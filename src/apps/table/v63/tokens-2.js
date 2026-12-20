// Who sees what, tokens, the ruler, spell areas and their marks and lasting effects, drawing tokens.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import './tokens.js'; // load order: this file's code runs after the one before it, as in v63
import { vs } from './vars.js';
import { $ } from './basics.js';
import { V } from '../../../viewer/board.js';
import { draw } from '../../../viewer/frame.js';
import './session.js'; // load order, as v63 ran
import { spellSfx } from '../sound/effects.js';
import './speed.js'; // load order, as v63 ran
import { fxFire, fxSnap, fxSound } from './tokens-3.js';
import { tokAt, tokChanged, tokId } from './tokens.js';
import { renderTplPanel } from './tv-2.js';
import { liveSend } from './tv.js';
import { mapScene, sceneVars } from '../../../engine/scene/index.js';
import { ANIM_STILL, CELL, TAU, fxPuff } from '../../../stamps/art/index.js';
import { toast } from '../screen/toast.js';
import { FX, tplCells, tplIn, tplOrigin } from '../screen/spell-areas.js';
import { SCARC, scarOwns, tplQuiet } from '../screen/scars.js';

export function tplAt(p) {
  for (let i = V.tpls.length - 1; i >= 0; i--) {
    const T = V.tpls[i];
    if (
      T.lv === mapScene.cur &&
      (tplIn(T, p.x, p.y) ||
        Math.hypot(p.x - (tplOrigin(T) || { x: 1e9 }).x, p.y - (tplOrigin(T) || { y: 1e9 }).y) < CELL * 0.4)
    )
      return T;
  }
  return null;
}
export function tplDown(p) {
  if (vs.TPLC.sh === 'emanation') {
    const t = tokAt(p);
    if (!t) {
      toast('Click a token: an emanation spreads out from a creature and moves with it.');
      return false;
    }
    spellSfx(vs.TPLC.dmg);
    V.tpls.push({
      id: tokId(),
      lv: mapScene.cur,
      sh: 'emanation',
      tok: t.id,
      x: t.x,
      y: t.y,
      ang: 0,
      ft: vs.TPLC.ft,
      w: vs.TPLC.w,
      dmg: vs.TPLC.dmg,
      nm: vs.TPLC.nm,
    });
    tokChanged();
    return false;
  }
  const q0 = fxSnap(vs.TPLC, p);
  vs.TPLP = {
    id: tokId(),
    lv: mapScene.cur,
    sh: vs.TPLC.sh,
    x: q0[0],
    y: q0[1],
    ang: vs.TPLC.ang || 0,
    ft: vs.TPLC.ft,
    w: vs.TPLC.w,
    dmg: vs.TPLC.dmg,
    nm: vs.TPLC.nm,
  };
  if (vs.TPLC.fx && FX[vs.TPLC.fx]) vs.TPLP.fx = vs.TPLC.fx;
  liveSend();
  draw();
  return true;
}
export function tplMove(p, e) {
  if (!vs.TPLP) return;
  const dx = p.x - vs.TPLP.x,
    dy = p.y - vs.TPLP.y;
  if (Math.hypot(dx, dy) > CELL * 0.3) {
    let a = Math.atan2(dy, dx);
    if (e.shiftKey) a = (Math.round(a / (Math.PI / 4)) * Math.PI) / 4;
    vs.TPLP.ang = a;
  }
  liveSend();
  draw();
}
export function tplUp() {
  if (!vs.TPLP) return;
  fxSound(vs.TPLP);
  fxFire(vs.TPLP);
  V.tpls.push(vs.TPLP);
  addScar(vs.TPLP);
  vs.TPLC.ang = vs.TPLP.ang;
  vs.TPLP = null;
  liveSend();
  tokChanged();
  if (!$('tplPanel').hidden) renderTplPanel();
}
/* ---------- v42: spell ground effects. When a spell area is cast it leaves marks on the ground (Fireball: ash, scorch and
   little flames; cold: frost and ice; acid: sizzling pools …) until the map is reloaded or Reset. Kept in memory only
   (never in the saved session), pushed to the TV with the rest of the table state. Each spell's area and marks can be
   removed on their own from the Spell areas panel, or by right-clicking them. ---------- */
vs.SCAR_ON = true;
export const SCAR_NONE = new Set(['Darkness', 'Fog Cloud', 'Web']);
export const scarable = (T) =>
  vs.SCAR_ON && T && !T.fx && T.sh !== 'emanation' && T.dmg && T.dmg !== 'other' && !SCAR_NONE.has(T.nm);
export const SCAR_WET = new Set(['water', 'pool', 'shallows', 'deepwater', 'abyss', 'sunken', 'lava']);
export const CASTN = new Map();
vs.castN = 0;
export const scarWet = (x, y) => SCAR_WET.has(mapScene.terrain[x + ',' + y] || mapScene.bg);
export function addScar(T) {
  CASTN.set(T.id, ++vs.castN);
  if (!scarable(T)) return;
  const cells = tplCells(T).filter(([x, y]) => T.dmg === 'cold' || !scarWet(x, y));
  if (!cells.length) return;
  V.scars = V.scars || [];
  V.scars = V.scars.filter((S) => S.id !== T.id);
  V.scars.push({
    id: T.id,
    lv: T.lv,
    dmg: T.dmg,
    nm: T.nm || '',
    ft: T.ft,
    sh: T.sh,
    cells,
    sd: (Math.random() * 1e4) | 0,
  });
}
export function scarAt(p) {
  const x = Math.floor(p.x / CELL),
    y = Math.floor(p.y / CELL),
    L = V.scars || [];
  for (let i = L.length - 1; i >= 0; i--) {
    const S = L[i];
    if (S.lv === mapScene.cur && S.cells.some((q) => q[0] === x && q[1] === y) && scarOwns(S, x, y)) return S;
  }
  return null;
}
export function removeScar(id) {
  V.scars = (V.scars || []).filter((S) => S.id !== id);
  SCARC.delete(id);
}
export function clearScars() {
  V.scars = [];
  SCARC.clear();
  vs.HOVT = null;
}
/* ---------- v43: one spell effect per square, outlines on hover.
   Each square shows only the newest spell's marks: a later spell takes over every square it covers from older ones
   (worked out from cast order, so the TV gets the same picture with no extra data; removing the newer marks shows
   the older ones again). Once a spell has left marks its outline, fill and label are hidden; hovering its marks
   (or its row in the Spell areas panel) shows the outline again, on this screen only. ---------- */
vs.HOVT = null;
// the spell under the mouse: whoever owns the marks on that square, else an area shape
export function tplPick(p) {
  const S = scarAt(p);
  if (S) {
    const T = V.tpls.find((t) => t.id === S.id && t.lv === mapScene.cur);
    if (T) return T;
  }
  return tplAt(p);
}
export function scarHover(p) {
  if (vs.ROLE === 'tv') return;
  const T = p ? tplPick(p) : null,
    id = T && tplQuiet(T) ? T.id : null;
  if (id !== vs.HOVT) {
    vs.HOVT = id;
    draw();
  }
}
