// The token menu (right-click or double-click a token): name, size, colour, conditions, spells and the like.
import { game } from '../game-link.js';
import { emit } from '../../../plugins/host.js';
import { $, view } from '../../../viewer/view.js';
import { conditionName, exhaustionOf } from '../../../rules/condition-rules.js';
import { deathOf, hpMenu } from '../combat/hp.js';
import { monMenu } from '../monsters/menu.js';
import { V } from '../../../viewer/board.js';
import { draw } from '../../../viewer/frame.js';
import { wake } from '../screen/map-session.js';
import { CONDS, KIND, mkEl, TOK_COLS } from './kinds.js';
import { freeSpots, snapTok, tokChanged, tokId } from './place.js';
import { numbered, saveParty } from './party.js';
import { scr } from '../screen/state.js';
import { renderTokPanel, szSelect } from '../screen/side-panels.js';
import { screenLink } from '../screen-link.js';
/* ---------- token menu (right-click or double-click a token) ---------- */
export function hideTokMenu() {
  $('tokMenu').hidden = true;
  scr.menuTok = null;
}
export function showTokMenu(t, cx, cy) {
  scr.menuTok = t;
  const M = $('tokMenu');
  M.textContent = '';
  scr.hoverTok = null;
  const hd = mkEl('div', 'row'),
    ni = mkEl('input');
  ni.type = 'text';
  ni.value = t.nm || '';
  ni.maxLength = 32;
  ni.style.flex = '1';
  ni.setAttribute('aria-label', 'Token name');
  ni.oninput = () => {
    t.nm = ni.value.slice(0, 32);
    draw();
  };
  ni.onchange = () => {
    t.nm = ni.value.trim() || KIND[t.k].name;
    if (t.pid) {
      const m = scr.PARTY.members.find((q) => q.id === t.pid);
      if (m) {
        m.nm = t.nm;
        saveParty();
      }
    }
    tokChanged();
  };
  ni.onkeydown = (e) => {
    if (e.key === 'Escape' || e.key === 'Enter') {
      e.stopPropagation();
      ni.blur();
      hideTokMenu();
      view.focus();
    }
  };
  const cb = mkEl('button', 'sm x', '×');
  cb.title = 'Close (Esc)';
  cb.setAttribute('aria-label', 'Close');
  cb.onclick = () => {
    hideTokMenu();
    view.focus();
  };
  hd.append(ni, cb);
  M.append(hd);
  const kr = mkEl('div', 'seg');
  for (const k of ['p', 'm', 'n']) {
    const b = mkEl('button', 'sm' + (t.k === k ? ' on' : ''), KIND[k].name);
    b.onclick = () => {
      t.k = k;
      if (k === 'p') t.hide = false;
      tokChanged();
      showTokMenu(t, cx, cy);
    };
    kr.append(b);
  }
  const sz = szSelect(t.sz);
  sz.onchange = () => {
    t.sz = +sz.value;
    const [x, y] = snapTok(t.x, t.y, t.sz);
    t.x = x;
    t.y = y;
    tokChanged();
  };
  kr.append(sz);
  M.append(kr);
  const sw = mkEl('div', 'sws');
  const auto = mkEl('button', 'sw auto' + (!t.col ? ' on' : ''), '');
  auto.title = 'Default colour for ' + KIND[t.k].name.toLowerCase() + 's';
  auto.style.background = KIND[t.k].col;
  auto.setAttribute('aria-label', 'Default colour');
  auto.onclick = () => {
    t.col = null;
    tokChanged();
    showTokMenu(t, cx, cy);
  };
  sw.append(auto);
  TOK_COLS.forEach((c) => {
    const b = mkEl('button', 'sw' + (t.col === c ? ' on' : ''));
    b.style.background = c;
    b.setAttribute('aria-label', 'Colour ' + c);
    b.onclick = () => {
      t.col = c;
      tokChanged();
      showTokMenu(t, cx, cy);
    };
    sw.append(b);
  });
  M.append(sw);
  if (t.k !== 'p') {
    monMenu(M, t, cx, cy);
    hpMenu(M, t, cx, cy);
  }
  M.append(mkEl('div', 'lbl', 'Conditions'));
  const ch = mkEl('div', 'chips');
  const level = (n) => {
    game.dispatch({ type: 'setExhaustion', tokenId: t.id, level: n, death: deathOf(t) });
    showTokMenu(t, cx, cy);
  };
  CONDS.forEach(([k, l, , col]) => {
    const on = (t.cond || []).includes(k),
      ex = k === 'exhaustion',
      b = mkEl('button', on ? 'on' : '', conditionName(t, k, l));
    b.style.setProperty('--cc', col);
    if (ex) b.title = on ? 'One more level (6 is death)' : 'Exhaustion, level 1';
    b.setAttribute('aria-pressed', on);
    b.onclick = () => {
      if (ex) return level(exhaustionOf(t) + 1);
      game.dispatch({ type: on ? 'removeCondition' : 'addCondition', tokenId: t.id, cond: k });
      showTokMenu(t, cx, cy);
    };
    ch.append(b);
    if (ex && on) {
      const less = mkEl('button', 'exLess', '\u2212');
      less.title = 'One level of exhaustion less';
      less.setAttribute('aria-label', less.title);
      less.onclick = () => level(exhaustionOf(t) - 1);
      ch.append(less);
    }
  });
  M.append(ch);
  const ar = mkEl('div', 'row');
  if (t.k !== 'p') {
    const hb = mkEl('button', 'sm' + (t.hide ? ' on' : ''), t.hide ? 'Hidden from players' : 'Hide from players');
    hb.title = 'Sneaking or invisible: the players don’t see this token even in a lit room';
    hb.onclick = () => {
      t.hide = !t.hide;
      tokChanged();
      showTokMenu(t, cx, cy);
    };
    ar.append(hb);
  }
  const du = mkEl('button', 'sm', 'Duplicate');
  du.onclick = () => {
    const base = String(t.nm || '').replace(/\s+\d+$/, '') || KIND[t.k].name,
      nm = numbered(base, 1)[0],
      sp = freeSpots(t.x, t.y, 2, null),
      c = { ...t, id: tokId(), nm, cond: [], pid: undefined, ...(t.hpMax > 0 ? { hp: t.hpMax + (t.exHp || 0), hpMax: t.hpMax + (t.exHp || 0) } : {}) };
    for (const field of ['pid', 'exh', 'exHp']) delete c[field];
    const q = sp.find((s) => Math.hypot(s[0] - t.x, s[1] - t.y) > 1) || sp[0];
    [c.x, c.y] = snapTok(q[0], q[1], c.sz);
    V.tokens.push(c);
    tokChanged();
    hideTokMenu();
  };
  const rb = mkEl('button', 'sm danger', 'Remove');
  rb.onclick = () => {
    V.tokens = V.tokens.filter((q) => q !== t);
    V.tpls = V.tpls.filter((T) => T.tok !== t.id);
    tokChanged();
    hideTokMenu();
    if (!$('tokPanel').hidden) renderTokPanel();
  };
  ar.append(du, rb);
  M.append(ar);
  emit('tokMenu', t, M); // inspiration (play plug-in, remote play)
  M.hidden = false;
  M.style.maxHeight = '';
  const r = M.getBoundingClientRect(),
    W = innerWidth,
    H = innerHeight,
    z = parseFloat(getComputedStyle(M).zoom) || 1;
  M.style.left = Math.max(8, Math.min(W - r.width - 8, cx + 12)) / z + 'px';
  const top = Math.max(8, Math.min(H - r.height - 8, cy - 20));
  M.style.top = top / z + 'px';
  M.style.maxHeight = (H - top - 8) / z + 'px'; // rows added late (Give item…) scroll instead of running off the screen
  wake();
  draw();
}

// the code under the screen calls these through ../screen-link.js
Object.assign(screenLink, { showTokMenu, hideTokMenu });
