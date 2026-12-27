// Stamp art: animated rivers, spray, bubbles, portals, fog, glowing life, mill sails and wheels.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import { artVars } from '../kit/art-vars.js';
import { TAU } from '../../terrain/art/texture-kit.js';
import { C, RR } from '../kit/draw.js';
import { STAMPS } from './core-set.js';
import { blob } from './wear-details.js';
import { fxPuff } from './traps.js';
import { ANIM_STILL, WIND } from './animated.js';
import { ST41, V41_KEYS, blit41, spr41 } from './lairs-dungeon.js';
import { millArms41, millBody41, millCap, millTail, millTower } from './curios-mills.js';
import { BUB, PORT, RIVER, bubbleFrame, fade41, halo41, mistFrame, riverFrame, sprayFrame } from './flames-effects.js';
import { hash2 } from '../kit/tables.js';

export const GLYPH = [
  [
    [-1, -1],
    [1, -1],
    [0, 1],
    [-1, -1],
  ],
  [
    [0, -1],
    [0, 1],
    [-1, 0],
    [1, 0],
  ],
  [
    [-1, 1],
    [-1, -1],
    [1, 1],
    [1, -1],
  ],
  [
    [-1, -1],
    [1, 0],
    [-1, 1],
  ],
  [
    [-1, 0],
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ],
  [
    [0, -1],
    [-1, 1],
    [1, 1],
    [0, -1],
    [0, 1],
  ],
  [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ],
  [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ],
];
export function portalFrame(g, v, t, sd) {
  const P = PORT[(v || 0) % PORT.length];
  g.lineCap = 'round';
  g.lineJoin = 'round';
  if (P.runes) {
    const n = 12,
      step = 260,
      cur = Math.floor(t / step) % n;
    halo41(g, 0, 0, 1, P.c, 0.18 + 0.06 * Math.sin(t / 600), 1);
    g.strokeStyle = `rgba(${P.c},.45)`;
    g.lineWidth = 0.02;
    for (const r of [0.62, 0.92]) {
      g.beginPath();
      g.arc(0, 0, r, 0, TAU);
      g.stroke();
    }
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU - Math.PI / 2,
        x = Math.cos(a) * 0.77,
        y = Math.sin(a) * 0.77,
        age = (((cur - i) % n) + n) % n,
        p = Math.max(0, 1 - age / 4),
        gl = GLYPH[(i + sd) % GLYPH.length];
      if (p > 0) halo41(g, x, y, 0.18, P.c, 0.55 * p, 1);
      g.save();
      g.translate(x, y);
      g.rotate(a + Math.PI / 2);
      g.beginPath();
      gl.forEach(([gx, gy], k) => (k ? g.lineTo(gx * 0.07, gy * 0.07) : g.moveTo(gx * 0.07, gy * 0.07)));
      g.strokeStyle = `rgba(${p > 0 ? P.m : P.c},${0.35 + 0.65 * p})`;
      g.lineWidth = 0.022 + 0.012 * p;
      g.stroke();
      g.restore();
    }
    const c = 0.5 + 0.5 * Math.sin(t / 700);
    halo41(g, 0, 0, 0.35, P.c, 0.25 * c, 1);
    return;
  }
  halo41(g, 0, 0, 1.05, P.c, 0.3 + 0.05 * Math.sin(t / 500), 1);
  const rot = t / 1400;
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, 0.8);
  gr.addColorStop(0, 'rgba(6,2,12,.95)');
  gr.addColorStop(0.35, `rgba(${P.c},.6)`);
  gr.addColorStop(1, `rgba(${P.c},0)`);
  g.fillStyle = gr;
  g.beginPath();
  g.arc(0, 0, 0.8, 0, TAU);
  g.fill();
  for (let k = 0; k < 6; k++) {
    g.beginPath();
    for (let i = 0; i <= 34; i++) {
      const u = i / 34,
        a = (k / 6) * TAU + u * 3.6 - rot * (1 + u * 0.2),
        rr = 0.08 + u * 0.7;
      i ? g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    g.strokeStyle = `rgba(${P.m},.32)`;
    g.lineWidth = 0.035;
    g.stroke();
    g.strokeStyle = `rgba(${P.c},.35)`;
    g.lineWidth = 0.08;
    g.stroke();
  }
  for (let i = 0; i < 16; i++) {
    const h = hash2(i + sd, 151),
      per = 2600 + h * 2000,
      e = (((t / per + h * 3) % 1) + 1) % 1,
      a = h * TAU + e * 4,
      r = 0.95 * (1 - e);
    fxPuff(g, Math.cos(a) * r, Math.sin(a) * r, 0.035, 0.9 * Math.sin(Math.PI * e), P.m);
  }
}
export const FOG41 = [
  { n: 'White fog', c: '236,240,244' },
  { n: 'Sickly green fog', c: '170,210,120' },
  { n: 'Blood-red fog', c: '190,50,50' },
];
export function fogFrame(g, v, t, sd) {
  const F = FOG41[(v || 0) % 3],
    W = 4,
    H = 3;
  for (let i = 0; i < 22; i++) {
    const h = hash2(i + sd * 7, 171),
      u = (((t * 0.000028 * (0.6 + h * 0.8) + h * 4) % 1) + 1) % 1,
      x = -W / 2 + u * W,
      y = (hash2(i, sd + 172) - 0.5) * H * 0.82 + 0.12 * Math.sin(t / 3100 + i * 1.3);
    const r = 0.55 + h * 0.5 + 0.08 * Math.sin(t / 1700 + i);
    fxPuff(g, x, y, r, 0.17 * fade41(u) * (1 - Math.pow(Math.abs(y) / (H * 0.5), 4)), F.c);
  }
}
export const MUSH = [
  { n: 'Teal', c: '#6fdcc0', d: '#2c6b5e', g: '110,230,190' },
  { n: 'Violet', c: '#b892f0', d: '#4e3378', g: '190,140,255' },
  { n: 'Amber', c: '#f2c66a', d: '#7a5420', g: '255,200,110' },
  { n: 'Mixed', mix: 1, g: '160,220,220' },
];
export const MUSH_PTS = [
  [-0.2, -0.12, 0.13],
  [0.15, -0.2, 0.1],
  [0.2, 0.12, 0.14],
  [-0.05, 0.22, 0.1],
  [-0.28, 0.18, 0.07],
  [0.02, -0.02, 0.08],
];
export function mushFrame(g, v, t, sd) {
  const M = MUSH[(v || 0) % 4],
    s = spr41('glowmush' + v, 1, 1, (gg) => {
      MUSH_PTS.forEach(([x, y, r], i) => {
        const m = M.mix ? MUSH[i % 3] : M;
        C(gg, x + 0.03, y + 0.04, r * 0.4, '#e8e0c8');
        C(gg, x, y, r, m.c, m.d, 0.02);
        for (let k = 0; k < 3; k++)
          C(gg, x + (hash2(k, i) - 0.5) * r, y + (hash2(k, i + 9) - 0.5) * r, r * 0.12, 'rgba(255,255,255,.7)');
      });
    });
  halo41(g, 0, 0, 0.9, M.g, 0.22 + 0.06 * Math.sin(t / 900 + sd), 1);
  blit41(g, s);
  MUSH_PTS.forEach(([x, y, r], i) => {
    const m = M.mix ? MUSH[i % 3] : M,
      p = 0.5 + 0.5 * Math.sin(t / (700 + i * 160) + i * 1.9 + sd);
    halo41(g, x, y, r * 2.4, m.g, 0.45 * p, 1);
  });
  for (let i = 0; i < 8; i++) {
    const h = hash2(i + sd, 181),
      per = 3000 + h * 2500,
      e = (((t / per + h * 3) % 1) + 1) % 1,
      [x, y] = MUSH_PTS[i % 6];
    fxPuff(
      g,
      x + Math.sin(e * 5 + i) * 0.1,
      y - e * 0.6,
      0.03,
      0.8 * Math.sin(Math.PI * e),
      M.mix ? MUSH[i % 3].g : M.g,
    );
  }
}
export const WORM = [
  { n: 'Ceiling glow-worms (blue)', c: '120,220,255', ceil: 1 },
  { n: 'Crawling glow-worms (green)', c: '150,255,120' },
  { n: 'Crawling glow-worms (amber)', c: '255,200,90' },
];
export function wormFrame(g, v, t, sd) {
  const W = WORM[(v || 0) % 3];
  if (W.ceil) {
    halo41(g, 0, 0, 1, W.c, 0.1, 1);
    for (let i = 0; i < 60; i++) {
      const a = hash2(i, 191 + sd) * TAU,
        r = Math.sqrt(hash2(i, 192 + sd)) * 0.95,
        x = Math.cos(a) * r,
        y = Math.sin(a) * r,
        p = 0.45 + 0.55 * Math.max(0, Math.sin(t / (900 + hash2(i, 193) * 1600) + i * 2.7));
      g.strokeStyle = `rgba(220,235,245,${0.18})`;
      g.lineWidth = 0.006;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + 0.01, y + 0.06 + hash2(i, 194) * 0.06);
      g.stroke();
      fxPuff(g, x, y, 0.05 + 0.03 * p, 0.55 * p, W.c);
      g.fillStyle = `rgba(240,252,255,${0.6 + 0.4 * p})`;
      g.beginPath();
      g.arc(x, y, 0.011, 0, TAU);
      g.fill();
    }
    return;
  }
  for (let i = 0; i < 9; i++) {
    const h = hash2(i + sd, 197),
      cx = (hash2(i, 198) - 0.5) * 1.5,
      cy = (hash2(i, 199) - 0.5) * 1.5,
      sp = t / (5000 + h * 4000) + h * TAU;
    for (let k = 0; k < 7; k++) {
      const s = sp - k * 0.035,
        x = cx + Math.cos(s) * 0.22 + Math.sin(s * 2.3) * 0.05,
        y = cy + Math.sin(s * 1.3) * 0.18 + Math.cos(t / 300 + k + i) * 0.006,
        a = 1 - k / 8;
      fxPuff(g, x, y, 0.08 * a, 0.4 * a, W.c);
      g.fillStyle = `rgba(${W.c},${0.95 * a})`;
      g.beginPath();
      g.arc(x, y, 0.024 * (k ? 1 : 1.25), 0, TAU);
      g.fill();
    }
  }
}
/* ===== Animated objects (Objects tool → "Animated objects") ===== */
export const MILLA = [
  { n: 'Tower mill, cloth sails', k: 0, v: 0, sp: 5200 },
  { n: 'Tower mill, lattice sails', k: 0, v: 1, sp: 4600 },
  { n: 'Post mill, cloth sails', k: 1, v: 0, sp: 5200 },
  { n: 'Smock mill, cloth sails', k: 2, v: 0, sp: 5200 },
  { n: 'Tower mill, strong wind', k: 0, v: 0, sp: 2300 },
];
// how far a live mill's cap is turned from the way it was placed, so its sails (local +y) face into the wind
function millTurn(o) {
  let a = WIND.mill - (o.rot * Math.PI) / 180;
  if (o.flip) a = Math.PI - a;
  return Math.atan2(Math.cos(a), -Math.sin(a));
}
export function sailsFrame(g, v, t, sd) {
  const M = MILLA[(v || 0) % MILLA.length],
    o = artVars.WIND_O;
  if (WIND.live && o && t !== ANIM_STILL) {
    const turn = millTurn(o),
      part = (name, draw) => blit41(g, spr41(name, 5, 5, draw)),
      turned = (draw) => {
        g.save();
        g.rotate(turn);
        draw();
        g.restore();
      };
    turned(() => part('milltail', millTail));
    if (M.k !== 1) part('milltower' + M.k, (gg) => millTower(gg, M.k));
    turned(() => {
      part('millcap' + M.k, (gg) => millCap(gg, M.k));
      millArms41(g, M.v, WIND.mt / M.sp + sd, false, turn);
    });
    return;
  }
  blit41(
    g,
    spr41('millbody' + M.k, 5, 5, (gg) => millBody41(gg, M.k)),
  );
  millArms41(g, M.v, (WIND.live && t !== ANIM_STILL ? WIND.mt : t) / M.sp + sd, false);
}
export function wheelFrame(g, v, t, sd) {
  v = (v || 0) % 2;
  const base = spr41('wheelbase' + v, 1.4, 3, (gg) => {
      RR(gg, -0.62, -1.45, 0.12, 2.9, 0.04, '#5e4024', '#1f1309', 0.03);
      RR(gg, 0.5, -1.45, 0.12, 2.9, 0.04, '#5e4024', '#1f1309', 0.03);
      RR(gg, -0.5, -1.42, 1, 2.84, 0.02, 'rgba(20,14,8,.45)');
      if (v)
        for (let i = 0; i < 12; i++)
          C(gg, (hash2(i, 960) - 0.5) * 1.1, (hash2(i, 961) - 0.5) * 2.8, 0.04 + hash2(i, 962) * 0.05, '#5f7a3a');
      RR(gg, -1.15, -0.07, 0.53, 0.14, 0.04, '#3a3d42', '#16171a', 0.02);
      C(gg, -0.62, 0, 0.09, '#4a4d52', '#16171a', 0.015);
    }),
    pad = spr41('paddle', 1.04, 0.1, (gg) => RR(gg, -0.52, -0.05, 1.04, 0.1, 0.02, '#8a6238', '#1f1309', 0.02));
  blit41(g, base);
  const n = 14,
    L = 2.8,
    off = (t / 2400 + sd * 0.1) % 1;
  for (let i = 0; i < n; i++) {
    const u = ((i + off) / n) % 1,
      y = -L / 2 + u * L,
      c = Math.cos((u - 0.5) * Math.PI);
    g.save();
    g.translate(0, y);
    g.scale(1, 0.55 + 0.45 * c);
    g.globalAlpha = 0.55 + 0.45 * c;
    blit41(g, pad);
    g.restore();
  }
  g.globalAlpha = 1;
  for (const sx of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const h = hash2(i, sd + 201 + sx),
        e = (((t / (600 + h * 500) + h * 3) % 1) + 1) % 1;
      fxPuff(g, sx * (0.72 + e * 0.3), (h - 0.5) * 0.6, 0.06 + e * 0.08, 0.7 * (1 - e), '255,255,255');
    }
}
export const ANTS = [
  { n: 'Red ants', c: '#8a2a18', hill: '#9a6a40' },
  { n: 'Black ants', c: '#1e1a18', hill: '#8a6a48' },
  { n: 'Ant trail only (no mound)', c: '#1e1a18', trail: 1 },
];
export function antFrame(g, v, t, sd) {
  const A = ANTS[(v || 0) % 3];
  if (!A.trail) {
    const s = spr41('anthill' + v, 1.5, 1.5, (gg) => {
      blob(gg, 0, 0, 0.62, 1101, A.hill, '#3a2414', 0.03);
      blob(gg, 0, 0, 0.42, 1102, '#a87a4c', null);
      for (let i = 0; i < 40; i++) {
        const a = hash2(i, 1103) * TAU,
          r = Math.sqrt(hash2(i, 1104)) * 0.6;
        C(gg, Math.cos(a) * r, Math.sin(a) * r, 0.012, 'rgba(60,40,20,.5)');
      }
      C(gg, 0, 0, 0.1, '#2a1a0c', '#1f1309', 0.015);
      C(gg, 0.04, 0.03, 0.06, '#120a04');
    });
    blit41(g, s);
  }
  const ant = (x, y, a, c) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.fillStyle = c;
    for (const [px, r] of [
      [-0.035, 0.018],
      [0, 0.012],
      [0.028, 0.014],
    ]) {
      g.beginPath();
      g.arc(px, 0, r, 0, TAU);
      g.fill();
    }
    g.strokeStyle = c;
    g.lineWidth = 0.005;
    g.beginPath();
    for (const px of [-0.01, 0, 0.01])
      for (const s of [-1, 1]) {
        g.moveTo(px, 0);
        g.lineTo(px + 0.012, s * 0.03);
      }
    g.stroke();
    g.restore();
  };
  const n = A.trail ? 26 : 22;
  for (let i = 0; i < n; i++) {
    const h = hash2(i + sd, 1110),
      out = i % 2 === 0,
      trail = i % 3,
      per = 9000 + h * 5000,
      e = (((t / per + h * 4) % 1) + 1) % 1,
      u = out ? e : 1 - e;
    let x, y, a;
    if (A.trail) {
      x = -1 + u * 2;
      y = 0.08 * Math.sin(u * 7 + trail) + (trail - 1) * 0.05;
      a = out ? 0 : Math.PI;
      const dx = 0.02,
        dy = (0.08 * 7 * Math.cos(u * 7 + trail) * dx) / 2;
      a += Math.atan2(dy, dx) * (out ? 1 : -1);
    } else {
      const ang = trail * 2.1 + 0.5 + Math.sin(u * 5 + trail) * 0.25,
        r = 0.12 + u * 0.9;
      x = Math.cos(ang) * r;
      y = Math.sin(ang) * r;
      const ang2 = trail * 2.1 + 0.5 + Math.sin((u + 0.01) * 5 + trail) * 0.25,
        r2 = 0.12 + (u + 0.01) * 0.9;
      a = Math.atan2(Math.sin(ang2) * r2 - y, Math.cos(ang2) * r2 - x) + (out ? 0 : Math.PI);
    }
    ant(x + Math.sin(t / 90 + i) * 0.004, y, a + Math.sin(t / 120 + i * 3) * 0.15, A.c);
  }
}

/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  ST41({
    river: {
      name: 'River current (animated)',
      cat: 'Ships & water',
      w: 4,
      h: 2,
      sh: 'none',
      noOutline: true,
      anim: 1,
      under: 1,
      fxs: 'Water',
      nv: 4,
      vn: RIVER.map((r) => r.n),
      af: riverFrame,
      draw(g) {
        riverFrame(g, artVars.VAR, ANIM_STILL, 0);
      },
    },
    rivermist: {
      name: 'River mist (animated)',
      cat: 'Ships & water',
      w: 4,
      h: 2,
      sh: 'none',
      noOutline: true,
      anim: 1,
      fxs: 'Water',
      nv: 1,
      vn: ['Thin mist drifting over water'],
      af: mistFrame,
      draw(g) {
        mistFrame(g, 0, ANIM_STILL, 0);
      },
    },
    wfspray: {
      name: 'Waterfall spray (animated)',
      cat: 'Ships & water',
      w: 2,
      h: 2.2,
      sh: 'none',
      noOutline: true,
      anim: 1,
      fxs: 'Water',
      nv: 3,
      vn: ['For waterfall 1 (medium)', 'For waterfall 2 (wide)', 'For waterfall 3 (narrow)'],
      af: sprayFrame,
      draw(g) {
        sprayFrame(g, artVars.VAR, ANIM_STILL, 0);
      },
    },
    bubbles: {
      name: 'Bubbling pool (animated)',
      cat: 'Rocks & caves',
      w: 1.5,
      h: 1.5,
      sh: 'none',
      noOutline: true,
      anim: 1,
      fxs: 'Bubbling pools',
      nv: 4,
      vn: BUB.map((b) => b.n),
      light: { r: 1.8, c: '255,140,50', cv: ['255,140,50', '160,200,90', '190,130,255', '0,0,0'], off: [1, 3] },
      af: bubbleFrame,
      draw(g) {
        bubbleFrame(g, artVars.VAR, ANIM_STILL, 0);
      },
    },
    portalfx: {
      name: 'Swirling portal & runes (animated)',
      cat: 'Dungeon',
      w: 2,
      h: 2,
      sh: 'none',
      noOutline: true,
      anim: 1,
      fx: 'magic',
      fxs: 'Magic & glow',
      nv: PORT.length,
      vn: PORT.map((p) => p.n),
      light: {
        r: 3,
        c: '180,120,255',
        cv: ['180,120,255', '110,160,255', '120,255,140', '255,110,60', '255,210,120', '140,220,255'],
      },
      af: portalFrame,
      draw(g) {
        portalFrame(g, artVars.VAR, ANIM_STILL, 0);
      },
    },
    groundfog: {
      name: 'Creeping ground fog (animated)',
      cat: 'Clutter & details',
      w: 4,
      h: 3,
      sh: 'none',
      noOutline: true,
      anim: 1,
      fxs: 'Smoke, steam & fog',
      nv: 3,
      vn: FOG41.map((f) => f.n),
      af: fogFrame,
      draw(g) {
        fogFrame(g, artVars.VAR, ANIM_STILL, 0);
      },
    },
    glowmush: {
      name: 'Glowing mushrooms (animated)',
      cat: 'Rocks & caves',
      w: 1,
      h: 1,
      sh: 'none',
      noOutline: true,
      anim: 1,
      fxs: 'Magic & glow',
      nv: 4,
      vn: MUSH.map((m) => m.n + ' glow'),
      light: { r: 2, c: '110,230,190', cv: MUSH.map((m) => m.g) },
      af: mushFrame,
      draw(g) {
        mushFrame(g, artVars.VAR, ANIM_STILL, 0);
      },
    },
    glowworms: {
      name: 'Cave glow-worms (animated)',
      cat: 'Rocks & caves',
      w: 2,
      h: 2,
      sh: 'none',
      noOutline: true,
      anim: 1,
      fxs: 'Magic & glow',
      nv: 3,
      vn: WORM.map((w) => w.n),
      light: { r: 2.2, c: '120,220,255', cv: WORM.map((w) => w.c), rv: [2.4, 1.6, 1.6] },
      af: wormFrame,
      draw(g) {
        wormFrame(g, artVars.VAR, ANIM_STILL, 0);
      },
    },
  });
  ST41({
    windmillsails: {
      name: 'Windmill (animated sails)',
      cat: 'Buildings & town',
      top: 1,
      aobj: 1,
      w: 5,
      h: 5,
      sh: 'none',
      noOutline: true,
      anim: 1,
      nv: MILLA.length,
      vn: MILLA.map((m) => m.n),
      af: sailsFrame,
      draw(g) {
        sailsFrame(g, artVars.VAR, ANIM_STILL, 0);
      },
    },
    waterwheelanim: {
      name: 'Water wheel (animated)',
      cat: 'Buildings & town',
      aobj: 1,
      w: 1.4,
      h: 3,
      sh: 'none',
      noOutline: true,
      anim: 1,
      nv: 2,
      vn: ['Wooden wheel', 'Mossy wheel'],
      af: wheelFrame,
      draw(g) {
        wheelFrame(g, artVars.VAR, ANIM_STILL, 0);
      },
    },
    anthill: {
      name: 'Ant hill (animated)',
      cat: 'Trees & plants',
      aobj: 1,
      w: 1.5,
      h: 1.5,
      sh: 'none',
      noOutline: true,
      anim: 1,
      nv: 3,
      vn: ANTS.map((a) => a.n),
      af: antFrame,
      draw(g) {
        antFrame(g, artVars.VAR, ANIM_STILL, 0);
      },
    },
  });
  for (const k of V41_KEYS) {
    const d = STAMPS[k];
    if (d.decal) {
      d.noOutline = 1;
      d.sh = 'none';
      d.noGen = 1;
    }
    d.nv = d.nv || 3;
  }
}
