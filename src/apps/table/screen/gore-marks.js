// Blood and prints left on the ground: a splatter where a monster takes a big hit, footprints where a bleeding creature
// walks, and (when the game clock runs) the flags, fading prints, ash and scorch in ../prints.js.
import { mapScene } from '../../../engine/scene/index.js';
import { CELL, SOLID } from '../../../stamps/art/index.js';
import { V } from '../../../viewer/board.js';
import { tokBl } from '../tokens/kinds.js';
import { tokCells } from '../tokens/place.js';
import { GORE, GORE_WET, PR, goreKind, prCtx, prints } from './gore.js';
import { scr } from './state.js';


/* blood on the ground. A monster hit for 5 or more in one go leaves a blood splatter on its square (10 or more:
   a big one); a square only ever gets one. A bloodied creature (half HP or less, or marked Bloodied) leaves red footprints
   along the way it moves. Both stay until Reset, are kept with the session and game saves, and show on the TV and remote
   screens where the players can see them. */
V.gore = { s: [], f: [] };
export function goreReset() {
  V.gore = { s: [], f: [], g: [] };
  GORE.seen.clear();
  GORE.ready = false;
}
export function goreSplat(t, big) {
  if (!V.loaded) return;
  const cells = tokCells(t).filter(([x, y]) => x >= 0 && y >= 0 && x < mapScene.cols && y < mapScene.rows),
    has = new Set(V.gore.s.filter((q) => q[0] === t.lv).map((q) => q[1] + ',' + q[2]));
  const free = cells.filter(([x, y]) => !has.has(x + ',' + y));
  if (!free.length) return;
  const c = free[Math.floor(Math.random() * free.length)];
  V.gore.s.push([t.lv, c[0], c[1], big ? 1 : 0, Math.floor(Math.random() * 1e6), Date.now()]);
}
// footprints along the way a bleeding creature moved (pts = the drawn path, or just from → to)
/* (remote play, when the game clock runs: scr.clockS): flag prints, tile imprints that fade, ash and scorch — in
   ../prints.js, fetched the first time it's needed (it keeps the DM table's first download inside its budget). */
export const goreFlag = (t, k, turns) => prints((m) => m.goreFlag(prCtx(), t, k, turns));
export const goreHit = (t, dmg, before) => prints((m) => m.goreHit(prCtx(), t, dmg, before));
export const goreAsh = (T) => prints((m) => m.goreAsh(prCtx(), T));
export const goreFade = () => (PR ? PR.goreFade(prCtx()) : false);
export const FLAG = { blood: 0, oil: 1, mud: 2, snow: 3, sludge: 4, ash: 5, water: 6, leaves: 7 };
export function goreMove(t, pts) {
  if (!V.loaded || !t || (t.cond || []).includes('dead')) return;
  if (!pts || pts.length < 2) return;
  if (scr.clockS !== undefined) return prints((m) => m.printsTm1(prCtx(), t, pts));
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
