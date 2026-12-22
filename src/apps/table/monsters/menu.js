// The token menu's monster part: which monster a token uses, its stat card, its picture.
import { hpWords } from '../../../rules/dummy.js';
import { MONSTERS, monFind, monOf } from '../../../rules/monster-list.js';
import { game } from '../game-link.js';
import { screenLink } from '../screen-link.js';
import { scr } from '../screen/state.js';
import { toast } from '../screen/toast.js';
import { mkEl } from '../tokens/kinds.js';
import { PICS, picKey } from '../tokens/pictures.js';
import { snapTok, tokChanged } from '../tokens/place.js';
import { monCardShow } from './card.js';
import { monPicDrop, monPicPick } from './pictures.js';
import { SZN, srdLoad } from './srd.js';


// token menu: which SRD monster this token uses, its stat card, its picture
export function monMenu(M, t, cx, cy) {
  if (!MONSTERS.data) {
    srdLoad().then(() => {
      if (scr.menuTok === t) screenLink.showTokMenu(t, cx, cy);
    });
    return;
  }
  const m = monOf(t);
  M.append(mkEl('div', 'lbl', 'Monster stats \u00b7 built-in SRD monsters'));
  const r = mkEl('div', 'row'),
    inp = mkEl('input');
  inp.type = 'text';
  inp.setAttribute('list', 'srdList');
  inp.value = m ? m.n : '';
  inp.placeholder = t.mon === '-' ? 'None (type a monster)' : 'Type a monster, e.g. Goblin';
  inp.style.flex = '1';
  inp.setAttribute('aria-label', 'SRD monster');
  inp.onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.stopPropagation();
      inp.blur();
    }
    if (e.key === 'Escape') {
      e.stopPropagation();
      inp.value = m ? m.n : '';
      inp.blur();
    }
  };
  inp.onchange = () => {
    const v = inp.value.trim();
    if (!v) {
      t.mon = '-';
      tokChanged();
      screenLink.showTokMenu(t, cx, cy);
      return;
    }
    const k = monFind(v);
    if (!k) {
      toast('There\u2019s no built-in monster called \u201c' + v + '\u201d. Pick one from the list.');
      inp.value = m ? m.n : '';
      return;
    }
    const old = m,
      n = MONSTERS.data.m[k];
    t.mon = k;
    if (!(t.hpMax > 0) || (old && t.hpMax === old.hp)) {
      game.dispatch({ type: 'setStats', tokenId: t.id, stats: { hp: n.hp, hpMax: n.hp, ...(t.exHp ? { exHp: undefined } : {}), cond: (t.cond || []).filter((c) => c !== 'dead') } });
    }
    t.sz = SZN[n.z] || 1;
    const [x, y] = snapTok(t.x, t.y, t.sz);
    t.x = x;
    t.y = y;
    tokChanged();
    screenLink.showTokMenu(t, cx, cy);
  };
  r.append(inp);
  if (m) {
    const sc = mkEl('button', 'sm', 'Stat card');
    sc.title = 'Show the full stat card (stays open)';
    sc.onclick = () => {
      screenLink.hideTokMenu();
      monCardShow(t, cx, cy, true);
    };
    r.append(sc);
  }
  M.append(r);
  if (m)
    M.append(
      mkEl(
        'p',
        'hint',
        'CR ' +
          m.cr +
          ' \u00b7 AC ' +
          m.ac.split(' (')[0] +
          ' \u00b7 ' +
          hpWords(m) +
          ' HP (' +
          m.hd +
          ') \u00b7 speed ' +
          m.sp,
      ),
    );
  const pr = mkEl('div', 'row'),
    own = t.pic && PICS.has(t.id),
    kind = picKey(t) && PICS.has(picKey(t)),
    pb = mkEl('button', 'sm', 'Picture\u2026'),
    ol = mkEl('label', 'check'),
    oc = mkEl('input');
  oc.type = 'checkbox';
  oc.checked = !!own;
  ol.append(oc, document.createTextNode(' only this one'));
  ol.title =
    'Off: every ' +
    (m ? m.n : 'one with this name') +
    ' gets the picture (remembered in this browser). On: just this token.';
  pb.title = 'Use your own picture instead of the silhouette';
  pb.onclick = () => monPicPick(t, oc.checked, cx, cy);
  pr.append(pb, ol);
  if (own || kind) {
    const rm = mkEl('button', 'sm', 'Remove picture');
    rm.title = own
      ? 'Remove this token\u2019s own picture'
      : 'Remove the picture for every ' + (m ? m.n : 'one like it');
    rm.onclick = () => monPicDrop(t, cx, cy);
    pr.append(rm);
  }
  M.append(pr);
}
