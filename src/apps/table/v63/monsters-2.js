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
import { GORE, GORE_WET, goreKind, goreSplat, mpSend } from './monsters.js';
import { V } from '../../../viewer/board.js';
import { toast } from './session.js';
import { dmStill } from './speed.js';
import { wantFrame } from '../../../viewer/still.js';
import { cellVisible } from '../../../viewer/roofs.js';
import { dmOn, tokChanged, tplCells } from './tokens.js';
import { tvSend } from './tv.js';
import { isSolidCell, mapScene } from '../../../engine/scene/index.js';
import { CELL, SOLID, TAU, mulberry } from '../../../stamps/art/index.js';

// footprints along the way a bleeding creature moved (pts = the drawn path, or just from → to)
/* TM1.0 (remote play, when the game clock runs: vs.clockS): flag prints, tile imprints that fade, ash and scorch — in
   ../prints.js, fetched the first time it's needed (it keeps the DM table's first download inside its budget). */
let PR = null;
let prP = null;
const prCtx = () => ({ V, vs, mapScene, CELL, SOLID, TAU, mulberry, tplCells, goreKind, GORE_WET, isSolidCell, goreShown });
function prints(fn) {
  if (PR) return fn(PR);
  if (!prP) prP = import('../prints.js').then((m) => (PR = m)).then(() => wantFrame(16));
  prP.then(() => fn(PR));
  return undefined;
}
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
// drawing: footprints, then splatters; on the TV and remote screens only where the players can see
export function goreShown(x, y) {
  return (vs.ROLE === 'dm' && dmOn()) || cellVisible(x, y);
}
export function drawGore(g, s) {
  const G = V.gore;
  if (G && G.g && G.g.length) prints((m) => m.drawGround(prCtx(), g));
  if (!G || (!G.s.length && !G.f.length)) return;
  const now = performance.now(),
    cur = mapScene.cur,
    ready = GORE.ready;
  let anim = false;
  const fadeDm = (x, y) => vs.ROLE === 'dm' && dmOn() && !cellVisible(x, y);
  for (const q of G.f) {
    if (q[0] !== cur) continue;
    const x = q[1],
      y = q[2];
    const tm1 = q.length >= 10; // TM1.0 prints: everyone sees them, even in undiscovered areas, and they fade
    if (isSolidCell(Math.floor(x / CELL), Math.floor(y / CELL)) || (!tm1 && !goreShown(x, y))) continue;
    let fade = 1;
    let col = '';
    if (tm1) {
      if (!PR) {
        prints(() => {});
        continue;
      }
      [fade, col] = PR.printLook(vs, q);
      if (fade <= 0.01) continue;
    }
    const c = goreFootC(q[4], q[7], s, q[6] % 3, col);
    g.save();
    g.globalAlpha = (tm1 ? (q[8] === -1 ? 0.42 : 0.72) * fade : 0.5 + (q[6] % 100) / 400) * (fadeDm(x, y) ? 0.5 : 1);
    g.translate(x, y);
    g.rotate(q[3] + Math.PI / 2);
    if (q[5]) g.scale(-1, 1);
    const w = c.width / s,
      h = c.height / s;
    g.drawImage(c, -w / 2, -h / 2, w, h);
    g.restore();
  }
  for (const q of G.s) {
    if (q[0] !== cur) continue;
    const x = (q[1] + 0.5) * CELL,
      y = (q[2] + 0.5) * CELL;
    if (!goreShown(x, y)) continue;
    const id = q[4] + ':' + q[1] + ',' + q[2];
    let t0 = GORE.seen.get(id);
    if (t0 === undefined) {
      t0 = ready ? now : -1e9;
      GORE.seen.set(id, t0);
    }
    const k = Math.min(1, (now - t0) / 380);
    g.save();
    g.globalAlpha = fadeDm(x, y) ? 0.5 : 1;
    if (k < 1 && !(typeof dmStill === 'function' && dmStill())) {
      anim = true;
      g.translate(x, y);
      const e = 1 - (1 - k) ** 3;
      g.scale(CELL, CELL);
      goreSplatArt(g, q[3], q[4], 0.25 + 0.75 * e, k);
    } else {
      const c = goreSplatC(q[3], q[4], s),
        r = c.width / s / 2;
      g.drawImage(c, x - r, y - r, 2 * r, 2 * r);
    }
    g.restore();
  }
  GORE.ready = true;
  if (anim) wantFrame(16);
}
export function goreSplatC(big, seed, s) {
  const px = Math.max(8, Math.min(512, Math.round(CELL * s * (big ? 2.2 : 1.4)))),
    key = big + '|' + seed + '|' + px;
  let c = GORE.cache.get(key);
  if (c) return c;
  if (GORE.cache.size > 400) GORE.cache.clear();
  c = document.createElement('canvas');
  c.width = c.height = px;
  const g = c.getContext('2d'),
    u = px / (big ? 2.2 : 1.4);
  g.translate(px / 2, px / 2);
  g.scale(u, u);
  goreSplatArt(g, big, seed, 1, 1);
  GORE.cache.set(key, c);
  return c;
}
// the splatter itself, in square units around its middle (seeded, so every screen draws the same one)
export function goreSplatArt(g, big, seed, sc, k) {
  const r = mulberry(seed + 7),
    dir = r() * TAU,
    R0 = (big ? 0.34 : 0.2) * (0.85 + r() * 0.3);
  g.save();
  g.scale(sc, sc);
  const blob = (cx, cy, rad, n, j) => {
    g.beginPath();
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * TAU,
        q = rad * (1 - j / 2 + r() * j);
      const x = cx + Math.cos(a) * q,
        y = cy + Math.sin(a) * q;
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.closePath();
    g.fill();
  };
  g.fillStyle = 'rgba(98,9,6,.86)';
  blob(0, 0, R0, 14, 0.45);
  const ns = big ? 5 : 2;
  for (let i = 0; i < ns; i++) {
    const a = dir + (r() - 0.5) * 1.8,
      d = R0 * (0.7 + r() * 0.6);
    blob(Math.cos(a) * d, Math.sin(a) * d, R0 * (0.25 + r() * 0.3), 9, 0.5);
  }
  g.fillStyle = 'rgba(70,5,4,.55)';
  blob(-R0 * 0.12, -R0 * 0.08, R0 * 0.55, 10, 0.35);
  const nd = big ? 22 : 10;
  g.fillStyle = 'rgba(110,12,8,.9)';
  for (let i = 0; i < nd; i++) {
    const a = dir + (r() - 0.5) * (r() < 0.6 ? 1.6 : TAU),
      d = R0 * (1.15 + r() * (big ? 1.5 : 1.25)),
      q = (big ? 0.035 : 0.025) + r() * (big ? 0.05 : 0.03);
    g.beginPath();
    g.arc(Math.cos(a) * d, Math.sin(a) * d, q, 0, TAU);
    g.fill();
    if (r() < 0.35) {
      g.lineWidth = q * 0.9;
      g.strokeStyle = 'rgba(110,12,8,.75)';
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(Math.cos(a) * (d - q * 3), Math.sin(a) * (d - q * 3));
      g.lineTo(Math.cos(a) * (d - R0 * 0.45), Math.sin(a) * (d - R0 * 0.45));
      g.stroke();
    }
  }
  g.fillStyle = 'rgba(160,30,20,.35)';
  blob(R0 * 0.15, R0 * 0.12, R0 * 0.32, 8, 0.4); // a wet glint
  g.restore();
}
// one footprint picture per kind / size / zoom: 0 boot, 1 paw, 2 claw (drawn pointing up)
export function goreFootC(kind, sz, s, v, col = '') {
  const px = Math.max(6, Math.min(160, Math.round(CELL * s * 0.34 * sz))),
    key = kind + '|' + v + '|' + px + '|' + col;
  let c = GORE.fc.get(key);
  if (c) return c;
  if (GORE.fc.size > 200) GORE.fc.clear();
  c = document.createElement('canvas');
  c.width = c.height = px;
  const g = c.getContext('2d');
  g.translate(px / 2, px / 2);
  g.scale(px, px);
  g.fillStyle = col ? `rgba(${col},1)` : 'rgba(110,10,7,1)';
  const el = (x, y, rx, ry, a) => {
    g.beginPath();
    g.ellipse(x, y, rx, ry, a || 0, 0, TAU);
    g.fill();
  };
  if (kind === 0) {
    el(0, -0.12, 0.13, 0.24);
    el(0.005, 0.29, 0.1, 0.12);
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 4; i++) el((v - 1) * 0.015, -0.3 + i * 0.1, 0.1, 0.014);
    g.globalCompositeOperation = 'source-over';
  } else if (kind === 1) {
    el(0, 0.14, 0.17, 0.15);
    for (const [x, y] of [
      [-0.2, -0.1],
      [-0.07, -0.24],
      [0.07, -0.24],
      [0.2, -0.1],
    ])
      el(x, y, 0.065, 0.08);
  } else {
    el(0, 0.22, 0.13, 0.11);
    g.lineCap = 'round';
    g.lineWidth = 0.07;
    g.strokeStyle = col ? `rgba(${col},1)` : 'rgba(110,10,7,1)';
    for (const a of [-0.45, 0, 0.45]) {
      g.beginPath();
      g.moveTo(Math.sin(a) * 0.08, 0.12);
      g.lineTo(Math.sin(a) * 0.34, -0.3);
      g.stroke();
    }
  }
  GORE.fc.set(key, c);
  return c;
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
