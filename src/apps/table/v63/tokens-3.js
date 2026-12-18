// Who sees what, tokens, the ruler, spell areas and their marks and lasting effects, drawing tokens.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import './tokens-2.js'; // load order: this file's code runs after the one before it, as in v63
import { vs } from './vars.js';
import { V } from '../../../viewer/board.js';
import { draw } from '../../../viewer/frame.js';
import { toast } from './session.js';
import { sfxKit, spellSfx } from './sound.js';
import { CASTN, scarWet, sh42 } from './tokens-2.js';
import { DMGC, tokChanged, tokId, tplCells, tplIn, tplOrigin } from './tokens.js';
import { liveSend, tvPush } from './tv.js';
import { mapScene } from '../../../engine/scene/index.js';
import { CELL, TAU } from '../../../stamps/art/index.js';

/* ---------- v48: lingering spell effects. A spell area can carry an effect (T.fx) that stays on its squares, animated,
   for as long as the area is there (saved in the session like the area, synced to the TV): ground control (Entangle,
   Spike Growth, Grease, Web, Sleet Storm, Black Tentacles) is difficult terrain that the ruler and token moves count
   (10 ft per square; Wall of Thorns 20 ft; Wall of Ice/Stone blocks); clouds and darkness hide monsters inside them from
   the players; walls draw along the line or ring; Moonbeam, Flaming Sphere, Spiritual Weapon, Cloud of Daggers and
   Cloudkill can be dragged to move them. Fire cast over Grease sets it alight; fire burns Web away where it touches. ---------- */
export const FX = {
  entangle: {
    n: 'Entangle',
    g: 'Ground · difficult terrain',
    col: '#7cc04f',
    dt: 2,
    tip: 'Grasping roots and vines. Difficult terrain: moving through costs 10 ft per square.',
  },
  spikes: {
    n: 'Spike Growth',
    g: 'Ground · difficult terrain',
    col: '#b8a456',
    dt: 2,
    tip: 'Hidden thorns. Difficult terrain, and 2d4 piercing for every 5 ft moved through it.',
  },
  grease: {
    n: 'Grease',
    g: 'Ground · difficult terrain',
    col: '#d8c070',
    dt: 2,
    tip: 'Slippery grease. Difficult terrain. A fire spell cast over it sets it alight.',
  },
  web: {
    n: 'Web',
    g: 'Ground · difficult terrain',
    col: '#e6e6e0',
    dt: 2,
    tip: 'Sticky webbing. Difficult terrain. Fire burns it away where it touches.',
  },
  sleet: {
    n: 'Sleet Storm',
    g: 'Ground · difficult terrain',
    col: '#a8d8f0',
    dt: 2,
    obsc: 1,
    tip: 'Ice underfoot and driving sleet. Difficult terrain and heavily obscured: monsters inside are hidden from the players.',
  },
  tentacles: {
    n: "Evard's Black Tentacles",
    g: 'Ground · difficult terrain',
    col: '#9a78c0',
    dt: 2,
    tip: 'Writhing black tentacles. Difficult terrain.',
  },
  fog: {
    n: 'Fog Cloud',
    g: 'Clouds & zones',
    col: '#c8ccd2',
    obsc: 1,
    cloud: '214,218,222',
    tip: 'Heavily obscured: monsters inside are hidden from the players.',
  },
  stinking: {
    n: 'Stinking Cloud',
    g: 'Clouds & zones',
    col: '#d8c850',
    obsc: 1,
    cloud: '196,186,84',
    tip: 'Nauseating yellow gas. Heavily obscured: monsters inside are hidden from the players.',
  },
  cloudkill: {
    n: 'Cloudkill',
    g: 'Clouds & zones',
    col: '#8fd060',
    obsc: 1,
    cloud: '118,176,72',
    mv: 1,
    tip: 'Poison fog. Heavily obscured. Drag it to move it 10 ft away each turn.',
  },
  darkness: {
    n: 'Darkness',
    g: 'Clouds & zones',
    col: '#9a72b8',
    obsc: 1,
    dark: 1,
    tip: 'Magical darkness hides the map underneath and any monsters inside it from the players.',
  },
  hunger: {
    n: 'Hunger of Hadar',
    g: 'Clouds & zones',
    col: '#8a5ac8',
    obsc: 1,
    dark: 1,
    tip: 'A void of blackness and bitter cold. Hides monsters inside it from the players.',
  },
  silence: {
    n: 'Silence',
    g: 'Clouds & zones',
    col: '#b8c8e0',
    tip: 'No sound inside: no spells with a verbal component.',
  },
  wallfire: {
    n: 'Wall of Fire',
    g: 'Walls',
    col: '#ff7a2e',
    wall: 1,
    shapes: ['line', 'ring'],
    tip: 'The glow shows the burning side (10 ft). For a line, drag the other way to swap sides; a ring burns inwards.',
  },
  wallice: {
    n: 'Wall of Ice',
    g: 'Walls',
    col: '#a8e0ff',
    wall: 1,
    blk: 1,
    shapes: ['line', 'ring'],
    tip: 'A solid wall: the ruler and token moves show when a path goes through it.',
  },
  wallstone: {
    n: 'Wall of Stone',
    g: 'Walls',
    col: '#b8b0a0',
    wall: 1,
    blk: 1,
    shapes: ['line', 'ring'],
    tip: 'A solid wall: the ruler and token moves show when a path goes through it.',
  },
  wallthorns: {
    n: 'Wall of Thorns',
    g: 'Walls',
    col: '#6aa040',
    wall: 1,
    dt: 4,
    shapes: ['line', 'ring'],
    tip: 'A hedge of thorns: moving through costs 20 ft per square.',
  },
  moonbeam: {
    n: 'Moonbeam',
    g: 'Moving effects',
    col: '#d8e8ff',
    mv: 1,
    tip: 'Drag it to move it (up to 60 ft on your turn).',
  },
  flamesphere: {
    n: 'Flaming Sphere',
    g: 'Moving effects',
    col: '#ff9a3e',
    mv: 1,
    tip: 'Drag it to roll it (up to 30 ft on your turn).',
  },
  spiritweapon: {
    n: 'Spiritual Weapon',
    g: 'Moving effects',
    col: '#9ab8ff',
    mv: 1,
    tip: 'Drag it to move it (up to 20 ft on your turn).',
  },
  daggers: {
    n: 'Cloud of Daggers',
    g: 'Moving effects',
    col: '#d0d4dc',
    mv: 1,
    tip: 'Drag it to move it (up to 30 ft on your turn).',
  },
};
export function fxOf(T) {
  return (T && T.fx && FX[T.fx]) || null;
}
export function fxCol(T) {
  const F = fxOf(T);
  return F ? F.col : DMGC[T.dmg] || '#d9d4c4';
}
export function fxName(T) {
  const F = fxOf(T);
  return F ? F.n : '';
}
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
export function fxCells(T) {
  const c = tplCells(T);
  if (!T.gone || !T.gone.length) return c;
  const G = new Set(T.gone);
  return c.filter((q) => !G.has(q[0] + ',' + q[1]));
}
export function fxSeed(T) {
  let h = 7;
  const s = String(T.id || '');
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) % 100000;
}
/* difficult terrain and walls, for the ruler and token moves */
vs.FXCM = null;
vs.FXCK = '';
export function fxCostMap(lv) {
  const L = V.tpls.filter((T) => T.lv === lv && fxOf(T) && (FX[T.fx].dt || FX[T.fx].blk));
  const k =
    lv + '|' + L.map((T) => [T.id, T.x, T.y, T.ft, T.ang, T.sh, T.w, (T.gone || []).length].join(':')).join(';');
  if (k === vs.FXCK && vs.FXCM) return vs.FXCM;
  vs.FXCK = k;
  vs.FXCM = new Map();
  for (const T of L) {
    const F = FX[T.fx],
      m = F.blk ? Infinity : F.dt;
    for (const [x, y] of fxCells(T)) {
      const key = x + ',' + y,
        o = vs.FXCM.get(key);
      if (!o || m > o.m) vs.FXCM.set(key, { m, nm: F.n });
    }
  }
  return vs.FXCM;
}
export function feetInfo(pts, plain) {
  let ft = 0,
    dg = 0,
    dt = false,
    blk = null;
  const M = plain ? null : fxCostMap(mapScene.cur);
  for (let i = 1; i < pts.length; i++) {
    const ax = Math.floor(pts[i - 1][0] / CELL),
      ay = Math.floor(pts[i - 1][1] / CELL),
      dx = Math.floor(pts[i][0] / CELL) - ax,
      dy = Math.floor(pts[i][1] / CELL) - ay,
      n = Math.max(Math.abs(dx), Math.abs(dy));
    let px = ax,
      py = ay;
    for (let k = 1; k <= n; k++) {
      const cx = ax + Math.round((dx * k) / n),
        cy = ay + Math.round((dy * k) / n),
        diag = cx !== px && cy !== py;
      let st = 5;
      if (diag && V.diag === 'alt') {
        dg++;
        st = dg % 2 ? 5 : 10;
      }
      const m = M && M.get(cx + ',' + cy);
      if (m) {
        if (m.m === Infinity) blk = blk || m.nm;
        else {
          st *= m.m;
          dt = true;
        }
      }
      ft += st;
      px = cx;
      py = cy;
    }
  }
  return { ft, dt, blk };
}
export function feetOf(pts, plain) {
  return feetInfo(pts, plain).ft;
}
export function measureTxt(pts, plain) {
  const I = feetInfo(pts, plain);
  return I.ft + ' ft' + (I.blk ? ' · through ' + I.blk : I.dt ? ' · difficult terrain' : '');
}
/* clouds and darkness hide monsters inside them from the players */
export function fxHides(x, y) {
  const key = Math.floor(x / CELL) + ',' + Math.floor(y / CELL);
  for (const T of V.tpls) {
    if (T.lv !== mapScene.cur) continue;
    const F = fxOf(T);
    if (!(F && F.obsc) && !T.obs) continue; // TM1.10.1 (S15): or a heavily obscuring zone from a slot
    if (T.gone && T.gone.includes(key)) continue;
    if (tplIn(T, x, y)) return true;
  }
  return false;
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
/* ---------- drawing (units: 1 = one square) ---------- */
export const FXC = new Map();
vs.fxTO = 0;
export const fr = (i, c, k) => sh42(i, c.sd + k);
export function fxBlob(g, x, y, r, a, b) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, a);
  gr.addColorStop(1, b);
  g.fillStyle = gr;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
}
export function fxEach(c, f) {
  c.cells.forEach((q, i) =>
    f(
      q[0] + 0.5,
      q[1] + 0.5,
      i,
      !c.set.has(q[0] + 1 + ',' + q[1]) ||
        !c.set.has(q[0] - 1 + ',' + q[1]) ||
        !c.set.has(q[0] + ',' + (q[1] + 1)) ||
        !c.set.has(q[0] + ',' + (q[1] - 1)),
    ),
  );
}
export function fxRoot(g, x, y, a, l, w, col, sd) {
  const b = a + (sh42(1, sd) - 0.5) * 1.4,
    bend = (sh42(2, sd) - 0.5) * l * 0.7,
    mx = x + Math.cos(a) * l * 0.5 - Math.sin(a) * bend,
    my = y + Math.sin(a) * l * 0.5 + Math.cos(a) * bend,
    ex = x + Math.cos(b) * l,
    ey = y + Math.sin(b) * l;
  g.beginPath();
  g.moveTo(x, y);
  g.quadraticCurveTo(mx, my, ex, ey);
  g.strokeStyle = 'rgba(18,12,5,.55)';
  g.lineWidth = w * 1.6;
  g.stroke();
  g.strokeStyle = col;
  g.lineWidth = w;
  g.stroke();
  g.strokeStyle = 'rgba(175,135,80,.45)';
  g.lineWidth = w * 0.3;
  g.stroke();
}
export function fxLeaf(g, x, y, a, r, col) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.fillStyle = col;
  g.beginPath();
  g.ellipse(0, 0, r, r * 0.45, 0, 0, TAU);
  g.fill();
  g.strokeStyle = 'rgba(25,40,10,.6)';
  g.lineWidth = r * 0.12;
  g.stroke();
  g.beginPath();
  g.moveTo(-r, 0);
  g.lineTo(r * 0.8, 0);
  g.stroke();
  g.restore();
}
// a writhing tapered stalk (vine, tentacle); returns its points
export function fxStalk(g, x, y, a0, l, w, t, ph, col, amp) {
  const n = 8,
    pts = [[x, y]];
  let px = x,
    py = y;
  for (let k = 1; k <= n; k++) {
    const u = k / n,
      a = a0 + Math.sin(t / 650 + ph + u * 3.4) * (amp || 1.1) * u + u * 0.9 * Math.sin(ph * 1.7);
    px += (Math.cos(a) * l) / n;
    py += (Math.sin(a) * l) / n;
    pts.push([px, py]);
  }
  for (const pass of [0, 1])
    for (let k = 1; k <= n; k++) {
      const u = k / n;
      g.strokeStyle = pass ? col : 'rgba(10,8,4,.6)';
      g.lineWidth = w * (1 - u * 0.8) * (pass ? 1 : 1.45);
      g.beginPath();
      g.moveTo(pts[k - 1][0], pts[k - 1][1]);
      g.lineTo(pts[k][0], pts[k][1]);
      g.stroke();
    }
  return pts;
}
export function fxThorns(g, x, y, a, l, col, sd) {
  g.strokeStyle = 'rgba(20,14,6,.6)';
  g.lineWidth = 0.05;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
  g.stroke();
  g.strokeStyle = col;
  g.lineWidth = 0.03;
  g.stroke();
  for (let k = 1; k < 5; k++) {
    const u = (k / 5) * l,
      px = x + Math.cos(a) * u,
      py = y + Math.sin(a) * u,
      s = k % 2 ? 1 : -1,
      ta = a + s * 1.0;
    g.fillStyle = '#d8c8a0';
    g.beginPath();
    g.moveTo(px - Math.cos(a) * 0.02, py - Math.sin(a) * 0.02);
    g.lineTo(px + Math.cos(ta) * 0.07, py + Math.sin(ta) * 0.07);
    g.lineTo(px + Math.cos(a) * 0.02, py + Math.sin(a) * 0.02);
    g.fill();
  }
}
export function fxFlame(g, px, py, hgt, w, f, f2) {
  for (const [k, col, ww] of [
    [1, 'rgba(255,96,20,.92)', w],
    [0.62, 'rgba(255,215,90,.95)', w * 0.55],
  ]) {
    const hh = hgt * k,
      W = ww * (0.9 + 0.2 * f2),
      sw = (f - 0.5) * 0.05;
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(px - W, py);
    g.quadraticCurveTo(px - W, py - hh * 0.55, px + sw, py - hh);
    g.quadraticCurveTo(px + W, py - hh * 0.55, px + W, py);
    g.quadraticCurveTo(px, py + W * 0.6, px - W, py);
    g.fill();
  }
}
// wall geometry: the line (u along, v across) or the ring
export function fxWallPath(g, c, grow) {
  const T = c.T,
    O = c.O,
    L = T.ft / 5,
    a = T.ang || 0,
    w = ((T.w || 5) / 5) * 0.82 + (grow || 0);
  g.beginPath();
  if (T.sh === 'ring') {
    g.arc(O.x, O.y, L + w / 2, 0, TAU);
    g.moveTo(O.x + Math.max(0.05, L - w / 2), O.y);
    g.arc(O.x, O.y, Math.max(0.05, L - w / 2), 0, TAU, true);
    return;
  }
  const C = Math.cos(a),
    S = Math.sin(a),
    P = (u, v) => [O.x + u * C - v * S, O.y + u * S + v * C];
  [
    [0, -w / 2],
    [L, -w / 2],
    [L, w / 2],
    [0, w / 2],
  ].forEach((q, i) => {
    const p = P(q[0], q[1]);
    i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]);
  });
  g.closePath();
}
// points along the wall's middle, every `step` squares, with the direction of the wall there
export function fxWallPts(c, step) {
  const T = c.T,
    O = c.O,
    L = T.ft / 5,
    out = [];
  if (T.sh === 'ring') {
    const n = Math.max(6, Math.round((TAU * L) / step));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU;
      out.push([O.x + Math.cos(a) * L, O.y + Math.sin(a) * L, a + Math.PI / 2, k]);
    }
    return out;
  }
  const a = T.ang || 0,
    n = Math.max(1, Math.round(L / step));
  for (let k = 0; k <= n; k++) {
    const u = (k / n) * L;
    out.push([O.x + Math.cos(a) * u, O.y + Math.sin(a) * u, a, k]);
  }
  return out;
}
