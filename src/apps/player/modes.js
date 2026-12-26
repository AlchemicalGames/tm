// The toolbar's modes (move, ping, measure, spell) and a player's spell areas: the spell list above the toolbar, aiming,
// and the Cast / Cancel bar.
// drop. Every action is a request; the DM table checks it and applies it, and the page shows what the DM table sends back.
import { RP_DMV } from './state.js';
import { RPS, rpSend } from './state.js';
import { $, draw, FX, PRUL, toast, tokById, scr, V, viewRect } from '../table/table.js';
import { fxSnap } from '../table/screen/spell-cast.js';
import { mkEl, SHAPES, SPELLS } from '../table/tokens/kinds.js';
import { mapScene } from '../../engine/scene/index.js';
import { CELL } from '../../stamps/art/index.js';
// (dragging their token, doors and chests within reach, ruler, ping, pinch and wheel zoom).
export function rpMode(m) {
  RPS.mode = m;
  RPS.aim = null;
  if (scr.LIVE) scr.LIVE = { ...scr.LIVE, tpl: null };
  PRUL.delete('me');
  document.body.classList.toggle('rpAim', m === 'spell' || m === 'ping' || m === 'ruler');
  // no Spell panel: the spell comes from the Action bar and its area follows the mouse (Esc or a
  // right-click cancels); a lasting spell goes with a right-click on it → Remove
  rpPop(null);
  rpDmvSync();
  if (m === 'ping') toast('Tap a spot to ping it for everyone.', true);
  else if (m === 'ruler') toast('Drag to measure.', true);
  else if (m === 'spell') toast(matchMedia('(hover: hover)').matches ? 'Click to cast it. Esc or right-click cancels.' : 'Tap the map to place it and drag to aim.', true);
  draw();
}
// small pop-ups above the toolbar: spells, and the Cast / Cancel bar while aiming
export function rpPop(which) {
  for (const id of ['rpSpellP', 'rpCastP']) if ($(id)) $(id).hidden = true;
  if (which === 'spell') rpSpellPanel();
  else if (which === 'cast') rpCastBar();
}
export function rpSpellPanel() {
  let P = $('rpSpellP');
  if (!P) {
    P = mkEl('div', 'rpPop');
    P.id = 'rpSpellP';
    document.body.appendChild(P);
  }
  P.hidden = false;
  P.textContent = '';
  P.append(mkEl('h3', null, 'Spell'));
  const S = RPS.spell,
    r1 = mkEl('div', 'row'),
    sel = mkEl('select');
  sel.setAttribute('aria-label', 'Spell');
  const grp = {};
  SPELLS.forEach((sp, i) => {
    if (sp[5] && FX[sp[5]] && FX[sp[5]].move) return;
    const gn = sp[5] && FX[sp[5]] ? FX[sp[5]].g : 'Damage';
    let og = grp[gn];
    if (!og) {
      og = document.createElement('optgroup');
      og.label = gn;
      grp[gn] = og;
      sel.append(og);
    }
    const o = mkEl('option', null, sp[0] + ' \u00b7 ' + sp[2] + ' ft ' + sp[1]);
    o.value = i;
    if (S.nm === sp[0]) o.selected = true;
    og.append(o);
  });
  const oc = mkEl('option', null, 'Other shape\u2026');
  oc.value = 'custom';
  if (!S.nm) oc.selected = true;
  sel.append(oc);
  sel.onchange = () => {
    const sp = SPELLS[+sel.value];
    if (sel.value === 'custom') {
      RPS.spell = { ...S, nm: '', fx: null };
    } else if (sp) RPS.spell = { nm: sp[0], sh: sp[1], ft: sp[2], w: sp[3], dmg: sp[4], fx: sp[5] || null, ...(sp[1] === 'line' && /\bwall\b|barrier/i.test(sp[0]) ? { free: 1 } : {}) };
    rpSpellPanel();
  };
  r1.append(sel);
  P.append(r1);
  if (!S.nm) {
    const r2 = mkEl('div', 'row');
    for (const [k, l] of SHAPES) {
      const b = mkEl('button', S.sh === k ? 'primary' : null, l);
      b.onclick = () => {
        RPS.spell = { ...S, sh: k };
        rpSpellPanel();
      };
      r2.append(b);
    }
    P.append(r2);
  }
  const r3 = mkEl('div', 'row'),
    lab = mkEl(
      'label',
      null,
      S.sh === 'sphere' || S.sh === 'cylinder' || S.sh === 'emanation'
        ? 'Radius (ft)'
        : S.sh === 'cube' || S.sh === 'square'
          ? 'Side (ft)'
          : 'Length (ft)',
    ),
    ft = mkEl('input');
  ft.type = 'number';
  ft.min = 5;
  ft.max = 300;
  ft.step = 5;
  ft.value = S.ft;
  ft.onchange = () => {
    const v = Math.round((+ft.value || 5) / 5) * 5;
    RPS.spell = { ...RPS.spell, ft: Math.max(5, Math.min(300, v)) };
  };
  r3.append(lab, ft);
  P.append(r3);
  P.append(
    mkEl(
      'p',
      'hint',
      // with a mouse the area follows the pointer; a click casts it, a right-click cancels
      matchMedia('(hover: hover)').matches ? (S.sh === 'emanation' ? 'It spreads out from your token: click the map to cast it.' : S.free ? 'Click where it starts, then which way it runs.' : 'It follows your mouse' + (S.sh === 'cone' || S.sh === 'line' ? ' from your token' : '') + ': click to cast.') + ' Right-click or Cancel to stop.'
        : S.free ? 'Tap where it starts and drag the way it runs, then Cast.' : S.sh === 'cone' || S.sh === 'line' ? 'It starts at your token: tap the map and drag to aim.' : S.sh === 'emanation' ? 'It spreads out from your token: tap the map to cast it.' : 'Tap where it goes (anywhere you can see), drag to aim, then Cast.',
    ),
  );
  const rc = mkEl('div', 'row'),
    cx = mkEl('button', null, 'Cancel spell');
  cx.id = 'rpSpellCancel';
  cx.onclick = () => rpSpellCancel();
  rc.append(cx);
  P.append(rc);
  const L = mkEl('div');
  L.id = 'rpMine';
  P.append(L);
  rpSpellList();
}
export function rpSpellList() {
  const L = $('rpMine');
  if (!L) return;
  L.textContent = '';
  const mine = V.tpls.filter((T) => T.own === RPS.tok);
  if (!mine.length) return;
  L.append(mkEl('p', 'hint', 'Your spells on the map:'));
  for (const T of mine) {
    const r = mkEl('div', 'mine'),
      x = mkEl('button', null, 'Remove');
    x.onclick = () => rpSend({ t: 'spellDel', id: T.id });
    r.append(mkEl('span', null, (T.nm || T.sh) + ' \u00b7 ' + T.ft + ' ft'), x);
    L.append(r);
  }
}
/** Cast the aimed spell area (also straight from a mouse click). */
export function rpCastNow() {
  const T = RPS.aim;
  if (!T) return;
  rpSend({
    t: 'spell',
    T: { sh: T.sh, x: T.x, y: T.y, ang: T.ang, ft: T.ft, w: T.w, dmg: T.dmg, nm: T.nm, fx: T.fx || null, ...(T.o ? { o: T.o } : {}), ...(RPS.spell && RPS.spell.free ? { free: 1 } : {}), ...(RPS.spell && RPS.spell.at ? { at: RPS.spell.at.id } : {}) }
  });
  RPS.aim = null;
  if (scr.LIVE) scr.LIVE = { ...scr.LIVE, tpl: null };
  rpMode('move');
}
/**stop casting (the Cancel spell button, a right-click, Esc); rpMode drops the aimed area. */
export const rpSpellCancel = () => rpMode('move');
/** Is the aim kept as the pointer moves (it starts at your token, or, a wall, where you first click), and only turned? */
export const spellAtTok = () => ['cone', 'line', 'emanation'].includes(RPS.spell && RPS.spell.sh) || !!(RPS.spell && RPS.spell.self);
export function rpCastBar() {
  let P = $('rpCastP');
  if (!P) {
    P = mkEl('div', 'rpPop');
    P.id = 'rpCastP';
    document.body.appendChild(P);
  }
  P.hidden = false;
  P.textContent = '';
  const r = mkEl('div', 'row'),
    c = mkEl('button', 'primary', 'Cast'),
    x = mkEl('button', null, 'Cancel');
  c.style.flex = x.style.flex = '1';
  c.onclick = () => rpCastNow();
  x.onclick = () => {
    RPS.aim = null;
    if (scr.LIVE) scr.LIVE = { ...scr.LIVE, tpl: null };
    rpSpellCancel();
    draw();
  };
  r.append(c, x);
  P.append(mkEl('p', 'hint', ((RPS.aim && RPS.aim.nm) || 'Spell') + ': drag to adjust, then Cast.'), r);
}
export function rpAimAt(p, first) {
  const t = RPS.tok && tokById(RPS.tok);
  if (!t || t.lv !== mapScene.cur) {
    toast('Your character isn\u2019t on this level.', true);
    return false;
  }
  const S = RPS.spell;
  const o = S.at || t; // it starts at the caster, or at what they made (Illusory Dragon's breath)
  const atTok = S.sh === 'cone' || (S.sh === 'line' && !S.free) || S.sh === 'emanation' || !!S.self; // a self-origin cube (Thunderwave) starts at the caster
  let T = RPS.aim;
  if (first || !T) {
    T = { id: 'aim', lv: mapScene.cur, sh: S.sh, x: o.x, y: o.y, ang: 0, ft: S.ft, w: S.w || 5, dmg: S.dmg, nm: S.nm };
    if (S.fx) T.fx = S.fx;
    if (S.sh === 'emanation') T.tok = t.id;
    else if (atTok) T.o = S.at ? 1 : t.sz || 1; // from the edge of its space
    if (!atTok) {
      const q = fxSnap(T, p);
      T.x = q[0];
      T.y = q[1];
    }
    RPS.aim = T;
  }
  if (atTok) {
    if (S.sh !== 'emanation') T.ang = Math.atan2(p.y - o.y, p.x - o.x);
  } else if (S.free && T.put) {
    if (Math.hypot(p.x - T.x, p.y - T.y) > CELL * 0.3) T.ang = Math.atan2(p.y - T.y, p.x - T.x); // it stands where it was put: which way it runs
  } else if (S.sh === 'cube' && !first && !S.self) {
    const dx = p.x - T.x,
      dy = p.y - T.y;
    if (Math.hypot(dx, dy) > CELL * 0.3) T.ang = Math.atan2(dy, dx);
  } else if (S.sh !== 'cube') {
    const q = fxSnap(T, p);
    T.x = q[0];
    T.y = q[1];
  }
  scr.LIVE = { ...(scr.LIVE || {}), tpl: T };
  draw();
  return true;
}
export function rpDmvSync() {
  const b = $('rpDmv');
  if (!b) return;
  let far = false;
  if (V.loaded && RPS.dm) {
    const r = RPS.dm.r,
      v = viewRect(),
      d = Math.hypot(r.x + r.w / 2 - (v.x + v.w / 2), r.y + r.h / 2 - (v.y + v.h / 2)) / CELL,
      q = Math.max(r.w, v.w) / Math.max(1, Math.min(r.w, v.w));
    far = d > RP_DMV || q > 1.5;
  }
  if (b.hidden === far) b.hidden = !far;
  const T = $('rpBar');
  if (T) {
    for (const [id, k] of [
      ['rpMove', 'move'],
      ['rpSpellB', 'spell'],
      ['rpRulerB', 'ruler'],
      ['rpPingB', 'ping'],
    ]) {
      const x = $(id);
      if (x) x.classList.toggle('on', RPS.mode === k);
    }
  }
}
