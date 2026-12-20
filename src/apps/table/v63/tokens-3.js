// Who sees what, tokens, the ruler, spell areas and their marks and lasting effects, drawing tokens.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import './tokens-2.js'; // load order: this file's code runs after the one before it, as in v63
import { vs } from './vars.js';
import { V } from '../../../viewer/board.js';
import { draw } from '../../../viewer/frame.js';
import './session.js'; // load order, as v63 ran
import { sfxKit } from '../sound/kit.js';
import { spellSfx } from '../sound/effects.js';
import { CASTN, scarWet } from './tokens-2.js';
import { tokChanged, tokId } from './tokens.js';
import { liveSend, tvPush } from './tv.js';
import { mapScene } from '../../../engine/scene/index.js';
import { CELL, TAU } from '../../../stamps/art/index.js';
import { toast } from '../screen/toast.js';
import { FX, feetInfo, fxCells, fxName, fxOf, tplCells, tplIn, tplOrigin } from '../screen/spell-areas.js';

/* ---------- v48: lingering spell effects. A spell area can carry an effect (T.fx) that stays on its squares, animated,
   for as long as the area is there (saved in the session like the area, synced to the TV): ground control (Entangle,
   Spike Growth, Grease, Web, Sleet Storm, Black Tentacles) is difficult terrain that the ruler and token moves count
   (10 ft per square; Wall of Thorns 20 ft; Wall of Ice/Stone blocks); clouds and darkness hide monsters inside them from
   the players; walls draw along the line or ring; Moonbeam, Flaming Sphere, Spiritual Weapon, Cloud of Daggers and
   Cloudkill can be dragged to move them. Fire cast over Grease sets it alight; fire burns Web away where it touches. ---------- */
export function fxShapeOk(fx, sh) {
  const F = FX[fx];
  return !!F && (!F.shapes || F.shapes.includes(sh));
}
export function fxSnap(T, p) {
  const cl = (v, m) => Math.max(0, Math.min(m, v));
  if (T.sh === 'square') {
    const n = Math.max(1, Math.round(T.ft / 5));
    if (n % 2)
      return [
        (Math.floor(cl(p.x, mapScene.cols * CELL - 1) / CELL) + 0.5) * CELL,
        (Math.floor(cl(p.y, mapScene.rows * CELL - 1) / CELL) + 0.5) * CELL,
      ];
    return [cl(Math.round(p.x / CELL), mapScene.cols) * CELL, cl(Math.round(p.y / CELL), mapScene.rows) * CELL];
  }
  const H = CELL / 2;
  return [cl(Math.round(p.x / H) * H, mapScene.cols * CELL), cl(Math.round(p.y / H) * H, mapScene.rows * CELL)];
}
/* difficult terrain and walls, for the ruler and token moves */
export function feetOf(pts, plain) {
  return feetInfo(pts, plain).ft;
}
/* moving effects: drag them like tokens */
vs.FXD = null;
export function fxMovAt(p, anywhere) {
  for (let i = V.tpls.length - 1; i >= 0; i--) {
    const T = V.tpls[i];
    if (T.lv !== mapScene.cur) continue;
    const F = fxOf(T);
    if (!F || !F.mv) continue;
    const O = tplOrigin(T);
    if (!O) continue;
    const near = Math.hypot(p.x - O.x, p.y - O.y) < CELL * 0.75,
      small = T.ft <= (T.sh === 'square' ? 10 : 5);
    if (near || ((anywhere || small) && tplIn(T, p.x, p.y))) return T;
  }
  return null;
}
export function fxGrab(P, T, p) {
  P.mode = 'fxmv';
  P.fx = T;
  P.f0 = [T.x, T.y];
  P.g0 = [p.x, p.y];
}
export function fxMoveTo(P, p) {
  const T = P.fx,
    q = fxSnap(T, { x: P.f0[0] + p.x - P.g0[0], y: P.f0[1] + p.y - P.g0[1] });
  if (vs.FXD && q[0] === T.x && q[1] === T.y) return;
  T.x = q[0];
  T.y = q[1];
  vs.FXD = { id: T.id, from: P.f0, to: q };
  liveSend();
  tvPush();
  draw();
}
export function fxDrop(P, cancel) {
  const T = P.fx;
  if (cancel) {
    T.x = P.f0[0];
    T.y = P.f0[1];
  }
  const ft = vs.FXD && !cancel ? feetOf([vs.FXD.from, vs.FXD.to], true) : 0;
  vs.FXD = null;
  liveSend();
  tokChanged();
  if (ft) toast(fxName(T) + ' moved ' + ft + ' ft.');
}
/* fire meets grease (it catches) and web (it burns away where the fire touches) */
export function fxFire(T) {
  if (!T || T.dmg !== 'fire') return;
  const hit = new Set(tplCells(T).map((q) => q[0] + ',' + q[1]));
  let lit = 0,
    burnt = 0;
  for (const G of V.tpls.slice()) {
    if (G.lv !== T.lv || (G.fx !== 'grease' && G.fx !== 'web')) continue;
    const gc = fxCells(G),
      over = gc.filter((q) => hit.has(q[0] + ',' + q[1]));
    if (!over.length) continue;
    if (G.fx === 'grease') {
      V.tpls = V.tpls.filter((x) => x !== G);
      lit++;
      if (vs.SCAR_ON) {
        const cells = gc.filter(([x, y]) => !scarWet(x, y));
        if (cells.length) {
          const id = tokId();
          CASTN.set(id, ++vs.castN);
          V.scars = V.scars || [];
          V.scars.push({
            id,
            lv: G.lv,
            dmg: 'fire',
            nm: 'Burning grease',
            ft: G.ft,
            sh: G.sh,
            cells,
            sd: (Math.random() * 1e4) | 0,
          });
        }
      }
    } else {
      G.gone = [...new Set([...(G.gone || []), ...over.map((q) => q[0] + ',' + q[1])])];
      burnt++;
      if (!fxCells(G).length) V.tpls = V.tpls.filter((x) => x !== G);
    }
  }
  if (lit || burnt)
    setTimeout(
      () =>
        toast(
          lit && burnt
            ? 'The grease catches fire and the web burns away.'
            : lit
              ? 'The grease catches fire!'
              : 'The web burns away where the fire touched it.',
        ),
      60,
    );
}
/* sounds */
export function fxSound(T) {
  const F = fxOf(T);
  if (!F) {
    spellSfx(T.dmg);
    return;
  }
  const K = sfxKit(0.7, 0.12, 'spells');
  if (!K) return;
  const r = Math.random;
  switch (T.fx) {
    case 'entangle':
    case 'spikes':
    case 'wallthorns':
      K.noise(0, 1, 1400, 0.7, 'bandpass', 0.22, { att: 0.15 });
      for (let i = 0; i < 16; i++) K.noise(r() * 1.1, 0.03, 2600 + r() * 1500, 1.4, 'bandpass', 0.14);
      K.tone(0.05, 0.8, 110, 0.12, { type: 'triangle', f2: 75, att: 0.2 });
      break;
    case 'grease':
    case 'tentacles':
      K.noise(0, 0.6, 500, 0.8, 'lowpass', 0.28, { brown: 1, att: 0.05 });
      for (let i = 0; i < 7; i++) {
        const f = 170 + r() * 160;
        K.tone(r() * 0.8, 0.14, f, 0.16, { f2: f * 0.45 });
      }
      if (T.fx === 'tentacles') K.tone(0, 1.5, 52, 0.2, { att: 0.4, f2: 42 });
      break;
    case 'web':
      for (let i = 0; i < 4; i++) K.noise(i * 0.09, 0.2, 2600, 0.9, 'bandpass', 0.22, { f2: 700 });
      break;
    case 'sleet':
      spellSfx('cold');
      K.noise(0, 2.2, 700, 0.5, 'bandpass', 0.3, { att: 0.5, f2: 1300 });
      break;
    case 'fog':
    case 'stinking':
    case 'cloudkill':
      K.noise(0, 1.8, 1500, 0.6, 'bandpass', 0.24, { att: 0.35, f2: 500 });
      K.noise(0.2, 1.6, 300, 0.7, 'lowpass', 0.3, { brown: 1, att: 0.4 });
      break;
    case 'darkness':
    case 'hunger':
      spellSfx('necrotic');
      if (T.fx === 'hunger')
        for (let i = 0; i < 6; i++) {
          const f = 150 + r() * 120;
          K.tone(0.3 + r() * 1.2, 0.1, f, 0.1, { f2: f * 0.5 });
        }
      break;
    case 'silence':
      K.tone(0, 1.6, 1760, 0.05, { att: 0.02 });
      K.tone(0, 1.2, 2640, 0.025, { att: 0.02 });
      break;
    case 'wallfire':
    case 'flamesphere':
      spellSfx('fire');
      break;
    case 'wallice':
      spellSfx('cold');
      K.noise(0.1, 0.5, 2400, 1, 'bandpass', 0.2);
      break;
    case 'wallstone':
      K.noise(0, 1.3, 170, 0.7, 'lowpass', 0.65, { brown: 1, att: 0.12 });
      K.tone(0, 1, 60, 0.3, { f2: 44 });
      K.noise(0.9, 0.25, 600, 0.7, 'lowpass', 0.35);
      break;
    case 'moonbeam':
      spellSfx('radiant');
      break;
    case 'spiritweapon':
      spellSfx('force');
      K.tone(0.1, 1.2, 1568, 0.05, { att: 0.05 });
      K.tone(0.1, 1.2, 2093, 0.03, { att: 0.05 });
      break;
    case 'daggers':
      for (let i = 0; i < 7; i++) K.noise(i * 0.07, 0.14, 4200, 2, 'bandpass', 0.18, { f2: 1400 });
      K.tone(0.05, 0.5, 3100, 0.04);
      K.tone(0.2, 0.5, 3700, 0.03);
      break;
    default:
      spellSfx(T.dmg);
  }
}
