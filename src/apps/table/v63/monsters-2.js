// Built-in SRD 5.1 monsters, the stat card and blood on the ground.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import './monsters.js'; // load order: this file's code runs after the one before it, as in v63
import { vs } from './vars.js';
import { PICS } from './basics.js';
import { picSet } from './combat.js';
import { gameLoad0 } from './game-2.js';
import { gameSnap0, setMonHp, tokBl } from './game.js';
import { goreSplat, mpSend } from './monsters.js';
import { V } from '../../../viewer/board.js';
import './session.js'; // load order, as v63 ran
import './speed.js'; // load order, as v63 ran
import { wantFrame } from '../../../viewer/still.js';
import { cellVisible } from '../../../viewer/roofs.js';
import { tokChanged } from '../tokens/place.js';
import './tv.js'; // load order, as v63 ran
import { isSolidCell, mapScene } from '../../../engine/scene/index.js';
import { CELL, SOLID, TAU, mulberry } from '../../../stamps/art/index.js';
import { tvSend } from '../screen/tv-link.js';
import { GORE_WET, PR, goreKind, prCtx, prints } from '../screen/gore.js';
import { toast } from '../screen/toast.js';

// footprints along the way a bleeding creature moved (pts = the drawn path, or just from → to)
/* TM1.0 (remote play, when the game clock runs: vs.clockS): flag prints, tile imprints that fade, ash and scorch — in
   ../prints.js, fetched the first time it's needed (it keeps the DM table's first download inside its budget). */
export const goreFlag = (t, k, turns) => prints((m) => m.goreFlag(prCtx(), t, k, turns));
export const goreHit = (t, dmg, before) => prints((m) => m.goreHit(prCtx(), t, dmg, before));
export const goreAsh = (T) => prints((m) => m.goreAsh(prCtx(), T));
export const goreFade = () => (PR ? PR.goreFade(prCtx()) : false);
export const FLAG = { blood: 0, oil: 1, mud: 2, snow: 3, sludge: 4, ash: 5, water: 6, leaves: 7 };
export function goreMove(t, pts) {
  if (!V.loaded || !t || (t.cond || []).includes('dead')) return;
  if (!pts || pts.length < 2) return;
  if (vs.clockS !== undefined) return prints((m) => m.printsTm1(prCtx(), t, pts));
  if (!(tokBl(t) || (t.cond || []).includes('bloodied'))) return;
  const kind = goreKind(t);
  if (kind < 0) return;
  const sz = Math.max(0.6, Math.sqrt(t.sz || 1)),
    step = CELL * 0.4 * sz,
    off = CELL * 0.09 * sz,
    F = V.gore.f,
    near = F.filter((q) => q[0] === t.lv);
  let side = Math.random() < 0.5 ? 0 : 1,
    add = 0,
    carry = step * 0.6;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1],
      [bx, by] = pts[i],
      L = Math.hypot(bx - ax, by - ay);
    if (L < 1) continue;
    const a = Math.atan2(by - ay, bx - ax),
      nx = -Math.sin(a),
      ny = Math.cos(a);
    for (let d = carry; d <= L; d += step) {
      const px = ax + ((bx - ax) * d) / L + nx * off * (side ? 1 : -1),
        py = ay + ((by - ay) * d) / L + ny * off * (side ? 1 : -1),
        cx = Math.floor(px / CELL),
        cy = Math.floor(py / CELL);
      if (cx < 0 || cy < 0 || cx >= mapScene.cols || cy >= mapScene.rows) {
        side ^= 1;
        continue;
      }
      const tt = t.lv === mapScene.cur ? String(mapScene.terrain[cx + ',' + cy] || mapScene.bg) : '';
      if (tt === SOLID || GORE_WET.has(tt)) {
        side ^= 1;
        continue;
      }
      if (near.some((q) => Math.abs(q[1] - px) < CELL * 0.16 && Math.abs(q[2] - py) < CELL * 0.16)) {
        side ^= 1;
        continue;
      }
      const q = [
        t.lv,
        Math.round(px),
        Math.round(py),
        Math.round(a * 100) / 100,
        kind,
        side,
        Math.floor(Math.random() * 1e6),
        Math.round(sz * 100) / 100,
      ];
      F.push(q);
      near.push(q);
      add++;
      side ^= 1;
    }
    carry = (carry - L) % step;
    if (carry < 0) carry += step;
  }
  if (add) {
    const per = new Map();
    for (let i = F.length - 1; i >= 0; i--) {
      const n = (per.get(F[i][0]) || 0) + 1;
      per.set(F[i][0], n);
      if (n > 2500) F.splice(i, 1);
    }
  }
}
/* ----- v63 hooks into the v62 functions ----- */
// damage of 5+ (10+ = big) leaves blood on the monster's square
export function tokSetHp(t, hp) {
  hpShow(t, setMonHp(t, hp));
}
/** What the map shows of a monster's HP change (the coordinator's result): blood, and word of its death. */
export function hpShow(t, { lost, was, died }) {
  if (died) toast(t.nm + ' is dead.');
  if (lost > 0 && vs.clockS !== undefined) goreHit(t, lost, was); // the blood flag
  if (lost >= 5 && t.k !== 'p') {
    goreSplat(t, lost >= 10);
    tokChanged();
  }
}
// game saves carry the monster pictures too; loading one keeps this browser's own monster pictures
export function gameSnap(name) {
  {
    const G = gameSnap0(name);
    mpSend((m) => {
      G.pics[m.id] = m.d;
    });
    return G;
  }
}
export function gameLoad(text, fname) {
  {
    const r = gameLoad0(text, fname);
    for (const k in vs.MPIC) if (!PICS.has('mp:' + k)) picSet('mp:' + k, vs.MPIC[k]);
    if (r && vs.ROLE === 'dm') mpSend((m) => tvSend(m));
    return r;
  }
}
