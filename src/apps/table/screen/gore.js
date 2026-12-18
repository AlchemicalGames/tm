// Blood and other splashes, and footprints walked through them: kept with the session (GORE) and drawn on the ground.
import { tplCells } from './spell-areas.js';
import { dmOn, dmStill, scr } from './state.js';
import { isSolidCell, mapScene } from '../../../engine/scene/index.js';
import { monOf } from '../../../rules/monster-list.js';
import { CELL, SOLID, TAU, mulberry } from '../../../stamps/art/index.js';
import { V } from '../../../viewer/board.js';
import { cellVisible } from '../../../viewer/roofs.js';
import { wantFrame } from '../../../viewer/still.js';

export let PR = null;
export let prP = null;
export const prCtx = () => ({ V, vs: scr, mapScene, CELL, SOLID, TAU, mulberry, tplCells, goreKind, GORE_WET, isSolidCell, goreShown });
export function prints(fn) {
  if (PR) return fn(PR);
  if (!prP) prP = import('../prints.js').then((m) => (PR = m)).then(() => wantFrame(16));
  prP.then(() => fn(PR));
  return undefined;
}
// drawing: footprints, then splatters; on the TV and remote screens only where the players can see
export function goreShown(x, y) {
  return (scr.ROLE === 'dm' && dmOn()) || cellVisible(x, y);
}
export function drawGore(g, s) {
  const G = V.gore;
  if (G && G.g && G.g.length) prints((m) => m.drawGround(prCtx(), g));
  if (!G || (!G.s.length && !G.f.length)) return;
  const now = performance.now(),
    cur = mapScene.cur,
    ready = GORE.ready;
  let anim = false;
  const fadeDm = (x, y) => scr.ROLE === 'dm' && dmOn() && !cellVisible(x, y);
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
      [fade, col] = PR.printLook(scr, q);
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
export function goreSplatArt(g, big, seed, sc) {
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
// s: [level, col, row, big, seed, time]   f: [level, x, y, angle, kind, side, seed, size]
export const GORE = { seen: new Map(), ready: false, cache: new Map(), fc: new Map() };
export function goreClean(G) {
  const ok = (a) =>
    Array.isArray(a) && a.length >= 5 && a.slice(0, 5).every((v) => typeof v === 'number' && isFinite(v));
  return {
    s: G && Array.isArray(G.s) ? G.s.filter(ok).slice(0, 6000) : [],
    f: G && Array.isArray(G.f) ? G.f.filter(ok).slice(0, 12000) : [],
    g: G && Array.isArray(G.g) ? G.g.filter(ok).slice(0, 8000) : [], // ash and scorch (ground statuses)
  };
}
export const GORE_WET = new Set([
  'water',
  'deepwater',
  'abyss',
  'sunken',
  'shallows',
  'pool',
  'sludge',
  'lava',
  'void',
  'open',
]);
export function goreKind(t) {
  const m = monOf(t);
  if (!m) return 0;
  const ty = m.t.split(' ')[0];
  if (/dragon|wyrmling|hydra|wyvern|lizard|croc|basilisk|behir|rex|triceratops|plesio/i.test(m.n) || ty === 'dragon')
    return 2;
  if (ty === 'beast' || ty === 'monstrosity')
    return /\b(spiders?|scorpion|beetles?|centipedes?|crab|snakes?|worm|octopus|shark|whale|fish|quippers?|frog|toad|bats?|eagle|hawk|owl|ravens?|vulture|wasps?|insects|rats)\b/i.test(
      m.n,
    )
      ? -1
      : 1;
  if (ty === 'ooze' || ty === 'elemental' || ty === 'plant' || ty === 'swarm') return -1;
  return 0;
}
/** A map opened: the marks kept with its session (or none). */
export function goreLoad(S) {
  V.gore = goreClean(S && S.gore);
  GORE.seen.clear();
  GORE.ready = false;
}
