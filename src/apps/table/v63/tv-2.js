// The DM table and the TV window talking to each other, tools, the party, the token menu, the spell and TV panels.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import './tv.js'; // load order: this file's code runs after the one before it, as in v63
import { vs } from './vars.js';
import { emit } from '../../../plugins/host.js';
import { RS, rsSyncUI } from '../net-link.js';
import { $, view } from './basics.js';
import { cbPanelRow } from './combat.js';
import { gameRow } from './game-2.js';
import { hpMenu } from './game.js';
import { monMenu, monPanelHook, monPlaceItem } from './monsters.js';
import { V } from './rooms.js';
import { draw } from './screen-2.js';
import { readFile, saveOpts, toast, toggleFull, wake } from './session.js';
import { CASTN, SCARC, removeScar } from './tokens-2.js';
import { FX, fxCol, fxName, fxShapeOk } from './tokens-3.js';
import { fxPanelLine } from './tokens-5.js';
import {
  CONDS,
  DMG,
  KIND,
  SHAPES,
  SPELLS,
  SZ_OPTS,
  TOK_COLS,
  TV,
  freeSpots,
  mkEl,
  snapTok,
  tokChanged,
  tokId,
} from './tokens.js';
import {
  becomeTv,
  loadPartyText,
  numbered,
  openTvWindow,
  partyFile,
  partyTok,
  placeParty,
  saveFileOut,
  saveParty,
  setLock,
  setScreens,
  setTool,
  showPanel,
  startPlace,
} from './tv.js';
import { mapScene } from '../../../engine/scene/index.js';

export function renderTokPanel() {
  const P = $('tokPanel');
  P.textContent = '';
  gameRow(P);
  cbPanelRow(P);
  // TM1.0.4: Save / Load game and Start combat are on the toolbar now; their rows stay here out of sight (same words)
  const moved = mkEl('div', 'moved');
  moved.append(...P.childNodes);
  P.append(moved);
  P.append(mkEl('h2', null, 'Party'));
  const nr = mkEl('div', 'row'),
    ni = mkEl('input');
  ni.type = 'text';
  ni.value = vs.PARTY.name;
  ni.maxLength = 40;
  ni.style.flex = '1';
  ni.setAttribute('aria-label', 'Party name');
  ni.onchange = () => {
    vs.PARTY.name = ni.value.trim() || 'My party';
    saveParty();
  };
  nr.append(ni);
  P.append(nr);
  const list = mkEl('div', 'mems');
  if (!vs.PARTY.members.length)
    list.append(mkEl('p', 'hint', 'No party members yet. Add them below, or load a party file.'));
  vs.PARTY.members.forEach((m) => {
    const r = mkEl('div', 'mem'),
      dot = mkEl('button', 'dot');
    dot.style.background = m.col;
    dot.title = 'Change colour';
    dot.setAttribute('aria-label', 'Colour for ' + m.nm);
    dot.onclick = () => {
      const i = TOK_COLS.indexOf(m.col);
      m.col = TOK_COLS[(i + 1) % TOK_COLS.length];
      const t = partyTok(m);
      if (t) {
        t.col = m.col;
        tokChanged();
      }
      saveParty();
      renderTokPanel();
    };
    const nm = mkEl('span', 'nm', m.nm),
      t = partyTok(m),
      st = mkEl('span', 'st', t ? (t.lv === mapScene.cur ? 'on map' : 'other level') : '');
    const pl = mkEl('button', 'sm', t ? 'Move' : 'Place');
    pl.onclick = () => startPlace([{ k: 'p', nm: m.nm, sz: m.sz, col: m.col, pid: m.id }], m.nm);
    const rm = mkEl('button', 'sm x', '×');
    rm.title = 'Remove from the party';
    rm.setAttribute('aria-label', 'Remove ' + m.nm);
    rm.onclick = () => {
      vs.PARTY.members = vs.PARTY.members.filter((q) => q !== m);
      V.tokens = V.tokens.filter((q) => q.pid !== m.id);
      saveParty();
      tokChanged();
      renderTokPanel();
    };
    r.append(dot, nm, st, pl, rm);
    list.append(r);
  });
  P.append(list);
  const ar = mkEl('div', 'row'),
    ai = mkEl('input');
  ai.type = 'text';
  ai.placeholder = 'New member, e.g. Aria';
  ai.maxLength = 32;
  ai.style.flex = '1';
  const asz = szSelect(1),
    ab = mkEl('button', 'sm', 'Add');
  const add = () => {
    const v = ai.value.trim();
    if (!v) return;
    vs.PARTY.members.push({
      id: tokId(),
      nm: v,
      col: TOK_COLS[vs.PARTY.members.length % TOK_COLS.length],
      sz: +asz.value,
    });
    saveParty();
    renderTokPanel();
    const n = $('tokPanel').querySelector('input[placeholder^="New member"]');
    if (n) n.focus();
  };
  ab.onclick = add;
  ai.onkeydown = (e) => {
    if (e.key === 'Enter') add();
  };
  ar.append(ai, asz, ab);
  P.append(ar);
  const br = mkEl('div', 'row'),
    pp = mkEl('button', 'primary sm', 'Place whole party');
  pp.onclick = placeParty;
  br.append(pp);
  P.append(br);
  const fr = mkEl('div', 'row'),
    nw = mkEl('button', 'sm', 'New party'),
    ld = mkEl('button', 'sm', 'Load party file…'),
    sv = mkEl('button', 'sm', 'Save party file');
  nw.onclick = () => {
    if (vs.PARTY.members.length && !confirmTwice(nw, 'Click again: start an empty party')) return;
    V.tokens = V.tokens.filter((t) => t.k !== 'p');
    vs.PARTY = { name: 'New party', members: [] };
    saveParty();
    tokChanged();
    renderTokPanel();
  };
  ld.onclick = () => $('partyIn').click();
  sv.onclick = () =>
    saveFileOut(
      (vs.PARTY.name || 'party')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') + '.party.json',
      partyFile(),
    );
  fr.append(nw, ld, sv);
  P.append(fr);
  P.append(mkEl('h2', null, 'Add monsters & NPCs'));
  const mr = mkEl('div', 'row'),
    mn = mkEl('input');
  mn.type = 'text';
  mn.value = renderTokPanel.last || 'Goblin';
  mn.maxLength = 28;
  mn.style.flex = '1';
  mn.setAttribute('aria-label', 'Name');
  const cnt = mkEl('input');
  cnt.type = 'number';
  cnt.min = 1;
  cnt.max = 20;
  cnt.value = 1;
  cnt.style.width = '56px';
  cnt.title = 'How many';
  cnt.setAttribute('aria-label', 'How many');
  mr.append(mn, cnt);
  P.append(mr);
  const kr = mkEl('div', 'row'),
    ks = mkEl('select');
  [
    ['m', 'Monster'],
    ['n', 'NPC'],
  ].forEach(([v, l]) => {
    const o = mkEl('option', null, l);
    o.value = v;
    ks.append(o);
  });
  ks.setAttribute('aria-label', 'Kind');
  const ms = szSelect(1),
    hid = mkEl('label', 'check'),
    hc = mkEl('input');
  hc.type = 'checkbox';
  hid.append(hc, document.createTextNode(' Hidden'));
  hid.title = 'Hidden from the players even in a lit room (sneaking, invisible). Toggle it later on the token.';
  const hpI = mkEl('input');
  hpI.type = 'number';
  hpI.min = 1;
  hpI.max = 9999;
  hpI.placeholder = 'HP';
  hpI.style.width = '64px';
  hpI.title = 'Max HP (optional): each one starts at full HP';
  hpI.setAttribute('aria-label', 'Max HP');
  if (renderTokPanel.hp) hpI.value = renderTokPanel.hp;
  kr.append(ks, ms, hpI, hid);
  P.append(kr);
  monPanelHook(mn, ks, ms, hpI, kr, P);
  const pr = mkEl('div', 'row'),
    pb = mkEl('button', 'primary sm', 'Place on map');
  pb.onclick = () => {
    const base = mn.value.trim() || 'Monster',
      n = Math.max(1, Math.min(20, +cnt.value || 1));
    renderTokPanel.last = base;
    const names = numbered(base, n),
      hp = Math.max(0, Math.min(9999, Math.round(+hpI.value || 0)));
    renderTokPanel.hp = hp || '';
    startPlace(
      names.map((nm) => monPlaceItem({ k: ks.value, nm, sz: +ms.value, hide: hc.checked, hp }, base)),
      n > 1 ? n + ' × ' + base : base,
    );
  };
  pr.append(pb);
  P.append(pr);
  const onLv = V.tokens.filter((t) => t.lv === mapScene.cur && t.k !== 'p').length;
  const cr = mkEl('div', 'row'),
    cl = mkEl('button', 'sm', 'Remove monsters & NPCs on this level');
  cl.disabled = !onLv;
  cl.onclick = () => {
    if (!confirmTwice(cl, 'Click again to remove ' + onLv)) return;
    V.tokens = V.tokens.filter((t) => !(t.lv === mapScene.cur && t.k !== 'p'));
    tokChanged();
    renderTokPanel();
  };
  cr.append(cl);
  P.append(cr);
  P.append(
    mkEl(
      'p',
      'hint',
      'Drag a token to move it; right-click or double-click it for HP, conditions, size, picture, hiding and more. With DM things showing (two screens, or T), hover a monster for its stat card; on a shared screen hold Shift. Monster stats: SRD 5.1, CC BY 4.0. Silhouettes: game-icons.net, CC BY 3.0.',
    ),
  );
}
export function szSelect(v) {
  const s = mkEl('select');
  SZ_OPTS.forEach(([n, l]) => {
    const o = mkEl('option', null, l);
    o.value = n;
    if (n === v) o.selected = true;
    s.append(o);
  });
  s.setAttribute('aria-label', 'Size');
  return s;
}
export function confirmTwice(btn, msg) {
  if (btn.dataset.armed) {
    return true;
  }
  btn.dataset.armed = '1';
  const old = btn.textContent;
  btn.textContent = msg;
  btn.classList.add('armed');
  setTimeout(() => {
    if (btn.isConnected) {
      delete btn.dataset.armed;
      btn.textContent = old;
      btn.classList.remove('armed');
    }
  }, 2500);
  return false;
}
/* ---------- token menu (right-click or double-click a token) ---------- */
vs.menuTok = null;
export function hideTokMenu() {
  $('tokMenu').hidden = true;
  vs.menuTok = null;
}
export function showTokMenu(t, cx, cy) {
  vs.menuTok = t;
  const M = $('tokMenu');
  M.textContent = '';
  vs.hoverTok = null;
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
      const m = vs.PARTY.members.find((q) => q.id === t.pid);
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
  CONDS.forEach(([k, l, ab, col]) => {
    const on = (t.cond || []).includes(k),
      b = mkEl('button', on ? 'on' : '', l);
    b.style.setProperty('--cc', col);
    b.setAttribute('aria-pressed', on);
    b.onclick = () => {
      t.cond = t.cond || [];
      if (t.cond.includes(k)) t.cond = t.cond.filter((x) => x !== k);
      else t.cond.push(k);
      tokChanged();
      showTokMenu(t, cx, cy);
    };
    ch.append(b);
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
      c = { ...t, id: tokId(), nm, cond: [], pid: undefined };
    if (c.hpMax > 0) c.hp = c.hpMax;
    delete c.pid;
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
  emit('tokMenu', t, M); // TM0.8: inspiration (play plug-in, remote play)
  M.hidden = false;
  const r = M.getBoundingClientRect(),
    W = innerWidth,
    H = innerHeight,
    z = parseFloat(getComputedStyle(M).zoom) || 1;
  M.style.left = Math.max(8, Math.min(W - r.width - 8, cx + 12)) / z + 'px';
  M.style.top = Math.max(8, Math.min(H - r.height - 8, cy - 20)) / z + 'px';
  wake();
  draw();
}
/* ---------- spell area panel ---------- */
export function renderTplPanel() {
  const P = $('tplPanel');
  P.textContent = '';
  P.append(mkEl('h2', null, 'Spell areas'));
  const pr = mkEl('div', 'row'),
    ps = mkEl('select');
  ps.style.flex = '1';
  ps.setAttribute('aria-label', 'Spell');
  const o0 = mkEl('option', null, 'Pick a spell…');
  o0.value = '';
  ps.append(o0);
  {
    const grp = {};
    SPELLS.forEach((sp, i) => {
      const gn = sp[5] && FX[sp[5]] ? FX[sp[5]].g : 'Damage';
      let og = grp[gn];
      if (!og) {
        og = document.createElement('optgroup');
        og.label = gn;
        grp[gn] = og;
        ps.append(og);
      }
      const o = mkEl('option', null, sp[0] + ' · ' + sp[2] + ' ft ' + sp[1]);
      o.value = i;
      if (vs.TPLC.nm === sp[0]) o.selected = true;
      og.append(o);
    });
  }
  ps.onchange = () => {
    const sp = SPELLS[+ps.value];
    if (!sp) return;
    vs.TPLC = { ...vs.TPLC, nm: sp[0], sh: sp[1], ft: sp[2], w: sp[3], dmg: sp[4], fx: sp[5] || null };
    renderTplPanel();
    draw();
  };
  pr.append(ps);
  P.append(pr);
  fxPanelLine(P);
  const sr = mkEl('div', 'seg');
  SHAPES.forEach(([k, l]) => {
    const b = mkEl('button', 'sm' + (vs.TPLC.sh === k ? ' on' : ''), l);
    b.onclick = () => {
      vs.TPLC = { ...vs.TPLC, sh: k, nm: '', fx: fxShapeOk(vs.TPLC.fx, k) ? vs.TPLC.fx : null };
      renderTplPanel();
      draw();
    };
    sr.append(b);
  });
  if (!(FX[vs.TPLC.fx] && FX[vs.TPLC.fx].shapes)) P.append(sr);
  const dr = mkEl('div', 'row'),
    lab = mkEl(
      'label',
      null,
      vs.TPLC.sh === 'sphere' || vs.TPLC.sh === 'cylinder' || vs.TPLC.sh === 'emanation' || vs.TPLC.sh === 'ring'
        ? 'Radius'
        : vs.TPLC.sh === 'cube' || vs.TPLC.sh === 'square'
          ? 'Side'
          : 'Length',
    ),
    fi = mkEl('input');
  fi.type = 'number';
  fi.min = 5;
  fi.max = 300;
  fi.step = 5;
  fi.value = vs.TPLC.ft;
  fi.style.width = '70px';
  fi.oninput = () => {
    const v = Math.max(5, Math.min(300, Math.round((+fi.value || 5) / 5) * 5));
    vs.TPLC.ft = v;
    vs.TPLC.nm = '';
    draw();
  };
  dr.append(lab, fi, mkEl('span', null, 'ft'));
  if (vs.TPLC.sh === 'line') {
    const wi = mkEl('input');
    wi.type = 'number';
    wi.min = 5;
    wi.max = 60;
    wi.step = 5;
    wi.value = vs.TPLC.w || 5;
    wi.style.width = '60px';
    wi.oninput = () => {
      vs.TPLC.w = Math.max(5, Math.min(60, Math.round((+wi.value || 5) / 5) * 5));
      draw();
    };
    dr.append(mkEl('label', null, 'Wide'), wi, mkEl('span', null, 'ft'));
  }
  P.append(dr);
  const cr = mkEl('div', 'sws');
  DMG.forEach(([k, c]) => {
    const b = mkEl('button', 'sw' + (vs.TPLC.dmg === k ? ' on' : ''));
    b.style.background = c;
    b.title = k.charAt(0).toUpperCase() + k.slice(1);
    b.setAttribute('aria-label', b.title);
    b.onclick = () => {
      vs.TPLC.dmg = k;
      renderTplPanel();
      draw();
    };
    cr.append(b);
  });
  P.append(cr);
  const mr = mkEl('label', 'row');
  mr.style.cursor = 'pointer';
  mr.title =
    'Fire leaves ash and little flames, cold leaves frost, acid sizzling pools… until the map is reloaded or Reset';
  const mc = mkEl('input');
  mc.type = 'checkbox';
  mc.checked = vs.SCAR_ON;
  mc.onchange = () => {
    vs.SCAR_ON = mc.checked;
  };
  mr.append(mc, mkEl('span', null, 'Leave marks on the ground'));
  P.append(mr);
  {
    const here = V.tpls.filter((T) => T.lv === mapScene.cur),
      sc = (V.scars || []).filter((S) => S.lv === mapScene.cur),
      ids = [];
    here.forEach((T) => ids.push(T.id));
    sc.forEach((S) => {
      if (!ids.includes(S.id)) ids.push(S.id);
    });
    ids.sort((a, b) => (CASTN.get(a) || 0) - (CASTN.get(b) || 0));
    if (ids.length) {
      const box = mkEl('div', 'tpll');
      box.style.cssText = 'display:flex;flex-direction:column;gap:4px;margin:6px 0;max-height:190px;overflow:auto';
      const cnt = {};
      ids.forEach((id) => {
        const T = here.find((x) => x.id === id),
          S = sc.find((x) => x.id === id),
          R = T || S,
          base = R.nm || fxName(R) || R.sh.charAt(0).toUpperCase() + R.sh.slice(1),
          num = (cnt[base] = (cnt[base] || 0) + 1);
        const row = mkEl('div', 'row');
        row.style.cssText = 'gap:6px;align-items:center';
        if (T) {
          row.onmouseenter = () => {
            if (vs.HOVT !== id) {
              vs.HOVT = id;
              draw();
            }
          };
          row.onmouseleave = () => {
            if (vs.HOVT === id) {
              vs.HOVT = null;
              draw();
            }
          };
        }
        const dot = mkEl('span');
        dot.style.cssText = 'width:10px;height:10px;border-radius:50%;flex:none;background:' + fxCol(R);
        const nm = mkEl('span', null, base + (num > 1 ? ' ' + num : '') + ' · ' + R.ft + ' ft' + (T ? '' : ' (marks)'));
        nm.style.cssText = 'flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
        row.append(dot, nm);
        if (T && S) {
          const a = mkEl('button', 'sm', 'Area');
          a.title = 'Remove the area (the outline you see when hovering), keep the marks on the ground';
          a.onclick = () => {
            V.tpls = V.tpls.filter((x) => x.id !== id);
            tokChanged();
            renderTplPanel();
          };
          row.append(a);
          const m = mkEl('button', 'sm', 'Marks');
          m.title = 'Remove the marks on the ground, keep the area';
          m.onclick = () => {
            removeScar(id);
            tokChanged();
            renderTplPanel();
          };
          row.append(m);
        }
        const x = mkEl('button', 'sm danger', '✕');
        x.title = 'Remove this spell (area and its marks)';
        x.setAttribute('aria-label', 'Remove ' + base);
        x.onclick = () => {
          V.tpls = V.tpls.filter((q) => q.id !== id);
          removeScar(id);
          tokChanged();
          renderTplPanel();
        };
        row.append(x);
        box.append(row);
      });
      P.append(box);
    }
  }
  const n = V.tpls.filter((T) => T.lv === mapScene.cur).length,
    nm2 = (V.scars || []).filter((S) => S.lv === mapScene.cur).length,
    xr = mkEl('div', 'row'),
    cl = mkEl('button', 'sm', 'Clear areas' + (n ? ' (' + n + ')' : ''));
  cl.disabled = !n;
  cl.onclick = () => {
    V.tpls = V.tpls.filter((T) => T.lv !== mapScene.cur);
    tokChanged();
    renderTplPanel();
  };
  const cm = mkEl('button', 'sm', 'Clear marks' + (nm2 ? ' (' + nm2 + ')' : ''));
  cm.disabled = !nm2;
  cm.onclick = () => {
    (V.scars || []).filter((S) => S.lv === mapScene.cur).forEach((S) => SCARC.delete(S.id));
    V.scars = (V.scars || []).filter((S) => S.lv !== mapScene.cur);
    tokChanged();
    renderTplPanel();
  };
  xr.append(cl, cm);
  P.append(xr);
  P.append(
    mkEl(
      'p',
      'hint',
      vs.TPLC.sh === 'emanation'
        ? 'Click a token: the area spreads from it and moves with it. A square is hit when its centre is inside.'
        : (FX[vs.TPLC.fx] && FX[vs.TPLC.fx].mv
            ? 'Click to place it. Drag it to move it: with this tool anywhere on it, or with no tool by its middle. '
            : 'Click to place (snaps to grid corners, edge middles and square centres), drag to aim. ') +
            'A square is hit when its centre is inside; creatures inside get a coloured ring.',
    ),
  );
}
/* ---------- TV panel ---------- */
export function syncTvUI() {
  const P = $('tvPanel');
  if (!P) return;
  const open = !!(TV.win && !TV.win.closed);
  $('tvStat').textContent = TV.linked || open ? 'TV window connected' : 'No TV window yet';
  $('tvStat').classList.toggle('ok', !!(TV.linked || open));
  $('scrTwo').checked = V.screens === 'two';
  $('scrOne').checked = V.screens !== 'two';
  $('lockChk').checked = !!V.lockTv;
  $('tvBtn').classList.toggle('linked', !!(TV.linked || open));
  if (RS) rsSyncUI();
}
setInterval(() => {
  if (vs.ROLE === 'dm' && TV.win && TV.win.closed) {
    TV.win = null;
    TV.linked = false;
    syncTvUI();
    draw();
  }
}, 2000);
$('tokBtn').onclick = () => {
  if (!V.loaded) {
    toast('Open a map first.');
    return;
  }
  showPanel('tokPanel');
};
$('rulerBtn').onclick = () => setTool(vs.vTool === 'ruler' ? null : 'ruler');
$('tplBtn').onclick = () => setTool(vs.vTool === 'tpl' ? null : 'tpl');
$('pingBtn').onclick = () => setTool(vs.vTool === 'ping' ? null : 'ping');
$('tvBtn').onclick = () => showPanel('tvPanel');
$('tvOpen').onclick = openTvWindow;
$('tvBecome').onclick = () => {
  if (!confirmTwice($('tvBecome'), 'Click again: this window becomes the TV')) return;
  becomeTv();
};
$('scrTwo').onchange = () => setScreens('two');
$('scrOne').onchange = () => setScreens('one');
$('lockChk').onchange = (e) => setLock(e.target.checked);
$('tvFull').onclick = toggleFull;
$('diagSel').onchange = (e) => {
  V.diag = e.target.value === 'alt' ? 'alt' : '5';
  saveOpts();
  draw();
};
$('partyIn').onchange = (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  const r = new FileReader();
  r.onload = () => loadPartyText(String(r.result));
  r.readAsText(f);
};
// drag and drop a map file
vs.dragN = 0;
window.addEventListener('dragenter', (e) => {
  if ([...(e.dataTransfer?.types || [])].includes('Files')) {
    vs.dragN++;
    $('drop').hidden = false;
  }
});
window.addEventListener('dragleave', () => {
  vs.dragN = Math.max(0, vs.dragN - 1);
  if (!vs.dragN) $('drop').hidden = true;
});
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => {
  e.preventDefault();
  vs.dragN = 0;
  $('drop').hidden = true;
  if (vs.ROLE === 'tv') return;
  const f = e.dataTransfer.files[0];
  if (f && /\.party\.json$/i.test(f.name)) {
    const r = new FileReader();
    r.onload = () => loadPartyText(String(r.result));
    r.readAsText(f);
    return;
  }
  readFile(f);
});
