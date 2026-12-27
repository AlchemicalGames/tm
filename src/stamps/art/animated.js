// Stamp art: animated steam and smoke, wind values, animated water, flames and lights.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import { artVars } from '../kit/art-vars.js';
import { CELL, TAU } from '../../terrain/art/texture-kit.js';
import { STAMPS } from './core-set.js';
import { fxPuff } from './traps.js';
import { hash2 } from '../kit/tables.js';

/* ---------- v18: animated steam & smoke ----------
   A plume of soft puffs rising from the stamp's lower end toward its top (local −y), so rotation sets the drift direction.
   Variants: white steam, grey smoke, thick black smoke, green fumes. On screen it's drawn every frame on top of the cached
   scene (never baked into it); exports, and maps with animation switched off, show one still frame. */
export const PLUME = [
  { n: 'white steam', c: '244,246,248', a: 0.36, g: 1 },
  { n: 'grey smoke', c: '150,148,146', a: 0.38, g: 1.1 },
  { n: 'thick black smoke', c: '46,42,40', a: 0.42, g: 1.25 },
  { n: 'green fumes', c: '150,205,95', a: 0.34, g: 0.95 },
];
export const ANIM_STILL = 2600;
/* ---------- v53: wind. The viewer drives WIND (strength s 0..1, direction a in radians = where it blows TO, easing);
   stamps only read it through windL(). In the editor and in still frames WIND.live is false and wind-driven stamps show a
   steady light breeze. WIND_O = the animated stamp being drawn (set by drawObj) so windL() can turn the wind into its
   own rotated/flipped space and ask the viewer whether it stands somewhere sheltered (WIND.at). ---------- */
// mill: the way windmills face the wind; it follows `a` slowly (the wind plug-in turns it)
export const WIND = { s: 0, a: 0, live: false, mt: 0, mill: 0, at: null };
export const windT = () => (Date.now() % 1e7) / 1000;
export function windGust(x, y) {
  const s = WIND.s;
  if (s <= 0.001) return 0;
  const t = windT(),
    p = (x * Math.cos(WIND.a) + y * Math.sin(WIND.a)) / CELL;
  return s * (0.74 + 0.17 * Math.sin(p * 0.45 - t * (1.1 + s * 1.7)) + 0.09 * Math.sin(t * 0.53 + p * 0.13));
}
export function windL() {
  const o = artVars.WIND_O;
  let s = 0.42,
    a = -0.35;
  if (WIND.live) {
    a = WIND.a;
    s = o ? windGust(o.x, o.y) * (WIND.at ? WIND.at(o) : 1) : WIND.s;
  }
  if (o) a -= (o.rot * Math.PI) / 180;
  let x = Math.cos(a);
  const y = Math.sin(a);
  if (o && o.flip) x = -x;
  return { x, y, s, a: Math.atan2(y, x) };
}
export function plumeFrame(g, v, t, sd) {
  const W = windL(),
    P = PLUME[(v || 0) % PLUME.length],
    n = 24,
    L = 2.15,
    src = 0.95;
  fxPuff(g, 0, src, 0.2 * P.g, P.a * 0.7, P.c);
  for (let i = 0; i < n; i++) {
    const h = hash2(i + sd * 31, (v || 0) * 7 + 3),
      per = 2800 + h * 1500,
      e = (((t / per + i / n + h) % 1) + 1) % 1,
      y = src - e * L * (1 - W.s * 0.35) + e * e * W.y * W.s * 1.6,
      wob = Math.sin(e * 5.2 + i * 1.7 + t / 950) * 0.13 * e + (hash2(i, sd + 9) - 0.5) * 0.22 * e,
      x = wob + e * e * 0.16 * (1 - W.s) + e * e * W.x * W.s * 1.6,
      r = (0.13 + e * 0.44) * P.g,
      a = P.a * Math.sin(Math.PI * Math.min(1, e * 1.1)) * (e < 0.1 ? e / 0.1 : 1) * (1 - e * 0.3);
    fxPuff(g, x, y, r, a, P.c);
  }
}
/* ---------- v24: animated water ----------
   Ripple rings (around a rock or post, gentle rings, raindrops) and a tide line that rolls in and out (local −y = the
   land side, waves come from +y). Drawn live like steam: never baked into the cached scene; exports show a still frame. */
export function rippleRing(g, r, a, lw, sd, t) {
  if (a <= 0.004 || r <= 0.005) return;
  g.beginPath();
  for (let i = 0; i <= 40; i++) {
    const th = (i / 40) * TAU,
      rr = r * (1 + 0.035 * Math.sin(th * 3 + sd + t / 900) + 0.02 * Math.sin(th * 5 - sd));
    i ? g.lineTo(Math.cos(th) * rr, Math.sin(th) * rr) : g.moveTo(Math.cos(th) * rr, Math.sin(th) * rr);
  }
  g.strokeStyle = `rgba(16,52,64,${a * 0.5})`;
  g.lineWidth = lw * 1.9;
  g.stroke();
  g.strokeStyle = `rgba(255,255,255,${Math.min(1, a * 1.35)})`;
  g.lineWidth = lw;
  g.stroke();
}
export function rippleFrame(g, v, t, sd) {
  v = (v || 0) % 3;
  g.lineCap = 'round';
  if (v === 2) {
    for (let i = 0; i < 7; i++) {
      const h = hash2(i + sd * 13, 77),
        per = 1500 + h * 1100,
        e = (((t / per + h * 3.7) % 1) + 1) % 1,
        a0 = hash2(i, sd + 5) * TAU,
        d = 0.15 + hash2(i, sd + 6) * 0.7,
        x = Math.cos(a0) * d,
        y = Math.sin(a0) * d * 0.9;
      g.save();
      g.translate(x, y);
      rippleRing(g, 0.03 + e * 0.26, 0.8 * (1 - e) ** 1.2 * Math.min(1, e * 8), 0.032, i, t);
      if (e > 0.25) rippleRing(g, (e - 0.25) * 0.22, 0.4 * (1 - e), 0.016, i + 3, t);
      g.restore();
    }
    return;
  }
  const r0 = v === 0 ? 0.42 : 0.04,
    r1 = v === 0 ? 0.98 : 0.92,
    per = v === 0 ? 3400 : 4400,
    n = 3;
  for (let i = 0; i < n; i++) {
    const e = (((t / per + i / n + sd * 0.013) % 1) + 1) % 1;
    rippleRing(
      g,
      r0 + (r1 - r0) * e,
      (v === 0 ? 0.75 : 0.65) * (1 - e) ** 1.1 * Math.min(1, e * 6),
      0.05 * (1 - e * 0.4),
      i + sd,
      t,
    );
  }
  if (v === 0) {
    const a = 0.5 + 0.12 * Math.sin(t / 700 + sd);
    rippleRing(g, r0 - 0.02, a, 0.06, sd + 9, t);
  }
}
export const TIDES = [
  { amp: 0.26, per: 6400, foam: 0.3, lines: 2, a: 0.7 },
  { amp: 0.42, per: 5200, foam: 0.45, lines: 3, a: 0.85 },
  { amp: 0.12, per: 3300, foam: 0.16, lines: 1, a: 0.6 },
];
export function tideFrame(g, v, t, sd) {
  const P = TIDES[(v || 0) % 3],
    W = 1.95,
    N = 44,
    ph = (t / P.per) * TAU + sd * 0.31;
  g.lineCap = 'round';
  const fade = (u) => Math.pow(Math.sin(Math.PI * u), 0.6);
  const front = (x, lag) =>
    -0.05 + P.amp * Math.sin(ph - lag) + 0.07 * Math.sin(x * 2.7 + sd) + 0.035 * Math.sin(x * 6.3 - t / 800 + sd * 2);
  // wet sand left behind as the water pulls back: a darker band above the front
  const reach = -0.05 + P.amp;
  for (let i = 0; i < N; i++) {
    const u0 = i / N,
      u1 = (i + 1) / N,
      x0 = -W + u0 * 2 * W,
      x1 = -W + u1 * 2 * W,
      f0 = front(x0, 0),
      f1 = front(x1, 0),
      top = Math.min(f0, f1) - 0.06 - (reach - Math.min(f0, f1)) * 0.0;
    const wet = Math.max(0, Math.min(f0, f1) - (-0.05 - P.amp)) / (2 * P.amp + 1e-6);
    g.fillStyle = `rgba(25,45,50,${0.16 * fade((u0 + u1) / 2) * (1 - wet * 0.6)})`;
    g.fillRect(x0, top - 0.16, x1 - x0 + 0.002, 0.16);
  }
  // foam band at the front
  for (let i = 0; i < N; i++) {
    const u = (i + 0.5) / N,
      x0 = -W + (i / N) * 2 * W,
      x1 = -W + ((i + 1) / N) * 2 * W,
      a = P.a * fade(u),
      f0 = front(x0, 0),
      f1 = front(x1, 0);
    if (a < 0.02) continue;
    g.fillStyle = `rgba(255,255,255,${a * 0.6})`;
    g.beginPath();
    g.moveTo(x0, f0);
    g.lineTo(x1, f1);
    g.lineTo(x1, f1 + P.foam * (0.6 + 0.4 * hash2(i + 1, sd)));
    g.lineTo(x0, f0 + P.foam * (0.6 + 0.4 * hash2(i, sd)));
    g.closePath();
    g.fill();
    g.strokeStyle = `rgba(255,255,255,${a})`;
    g.lineWidth = 0.045;
    g.beginPath();
    g.moveTo(x0, f0);
    g.lineTo(x1, f1);
    g.stroke();
  }
  // trailing swells further out, a little behind in phase
  for (let k = 1; k <= P.lines; k++) {
    const lag = k * 0.55,
      off = k * 0.34;
    for (let i = 0; i < N; i++) {
      const u = (i + 0.5) / N,
        x0 = -W + (i / N) * 2 * W,
        x1 = -W + ((i + 1) / N) * 2 * W,
        a = P.a * 0.55 * fade(u) * (1 - k * 0.22) * (0.55 + 0.45 * hash2(i >> 2, k + sd));
      if (a < 0.03) continue;
      g.strokeStyle = `rgba(255,255,255,${a})`;
      g.lineWidth = 0.03;
      g.beginPath();
      g.moveTo(x0, front(x0, lag) + off);
      g.lineTo(x1, front(x1, lag) + off);
      g.stroke();
    }
  }
  // foam flecks
  for (let i = 0; i < 26; i++) {
    const u = hash2(i, sd + 40),
      x = -W + u * 2 * W,
      y = front(x, 0) + P.foam * (0.4 + hash2(i, sd + 41) * 1.6),
      a = P.a * 0.7 * fade(u);
    fxPuff(g, x, y, 0.04 + hash2(i, sd + 42) * 0.05, a, '255,255,255');
  }
}
/* ---------- v25: animated flames & lights (Effects tool) ----------
   Torch, candle, campfire, brazier, blue magic flame, ghost light, and a glow-only flicker to lay over any static light.
   Drawn live like steam and water (never baked into the cached scene); exports show a still frame. Each variant casts light. */
export const FLAMES = [
  {
    n: 'Torch flame',
    base: 'torch',
    s: 0.17,
    gr: 0.8,
    c: ['255,110,25', '255,185,60', '255,246,205'],
    glow: '255,150,60',
  },
  {
    n: 'Candle',
    base: 'candle',
    s: 0.085,
    gr: 0.42,
    c: ['255,140,40', '255,205,90', '255,250,225'],
    glow: '255,190,110',
  },
  { n: 'Campfire', base: 'camp', s: 0.27, gr: 1.25, c: ['240,80,20', '255,170,50', '255,240,190'], glow: '255,140,50' },
  {
    n: 'Brazier',
    base: 'brazier',
    s: 0.24,
    gr: 1.1,
    c: ['245,90,20', '255,180,55', '255,244,200'],
    glow: '255,150,60',
  },
  {
    n: 'Blue magic flame',
    base: 'magic',
    s: 0.19,
    gr: 0.9,
    c: ['50,90,255', '110,175,255', '235,248,255'],
    glow: '100,150,255',
  },
  {
    n: 'Ghost light (wisp)',
    base: 'wisp',
    s: 0.11,
    gr: 0.75,
    c: ['70,220,130', '150,255,190', '240,255,245'],
    glow: '120,255,170',
  },
  {
    n: 'Firelight flicker (glow only)',
    base: 'glow',
    s: 0,
    gr: 1.5,
    c: ['255,150,60', '255,150,60', '255,150,60'],
    glow: '255,150,60',
  },
];
export function flameBlob(g, x, y, r, t, sd, c, lean) {
  const W = windL(),
    wk = W.s * 1.3,
    n = 9,
    f = 1 + 0.12 * Math.sin(t / 83 + sd) + 0.07 * Math.sin(t / 41 + sd * 2.3);
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU,
      w = 0.78 + 0.3 * Math.sin(t / (70 + i * 9) + i * 2.1 + sd) + 0.12 * hash2(i, sd),
      up = Math.max(0, -Math.sin(a));
    const rr = r * f * w * (1 + up * lean * (0.9 + 0.35 * Math.sin(t / 57 + i + sd))),
      u2 = (1 - Math.sin(a)) * 0.5;
    pts.push([
      x + Math.cos(a) * rr + Math.sin(t / 120 + sd) * r * 0.12 * up + W.x * r * wk * u2,
      y + Math.sin(a) * rr + W.y * r * wk * u2,
    ]);
  }
  const path = () => {
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const p = pts[i],
        q = pts[(i + 1) % n],
        m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      i ? g.quadraticCurveTo(p[0], p[1], m[0], m[1]) : g.moveTo(m[0], m[1]);
    }
    const p = pts[0],
      q = pts[1];
    g.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
    g.closePath();
  };
  let gr = g.createRadialGradient(x, y, 0, x, y, r * f * 1.6);
  gr.addColorStop(0, `rgba(${c[1]},.95)`);
  gr.addColorStop(0.55, `rgba(${c[0]},.85)`);
  gr.addColorStop(1, `rgba(${c[0]},0)`);
  path();
  g.fillStyle = gr;
  g.fill();
  gr = g.createRadialGradient(x, y + r * 0.1, 0, x, y + r * 0.1, r * 0.62 * f);
  gr.addColorStop(0, `rgba(${c[2]},1)`);
  gr.addColorStop(1, `rgba(${c[2]},0)`);
  g.fillStyle = gr;
  g.beginPath();
  g.arc(x, y + r * 0.1, r * 0.62 * f, 0, TAU);
  g.fill();
}
export function flameSparks(g, x, y, k, t, sd, c, spread) {
  const W = windL();
  for (let i = 0; i < k; i++) {
    const h = hash2(i + sd * 7, 19),
      per = 900 + h * 900,
      e = (((t / per + h * 2.3) % 1) + 1) % 1,
      px = x + (hash2(i, sd + 3) - 0.5) * spread + Math.sin(e * 6 + i) * 0.06 + W.x * e * W.s * 0.9,
      py = y - e * (0.55 + h * 0.4) + W.y * e * W.s * 0.9,
      a = (1 - e) * Math.min(1, e * 6);
    if (a < 0.03) continue;
    g.fillStyle = `rgba(${c},${a})`;
    g.beginPath();
    g.arc(px, py, 0.018 + 0.012 * (1 - e), 0, TAU);
    g.fill();
  }
}
export function flameFrame(g, v, t, sd) {
  const F = FLAMES[(v || 0) % FLAMES.length],
    fl = 0.86 + 0.1 * Math.sin(t / 67 + sd) + 0.06 * Math.sin(t / 29 + sd * 3);
  let cx = 0,
    cy = 0;
  if (F.base === 'wisp') {
    cx = 0.2 * Math.sin(t / 1400 + sd) + 0.06 * Math.sin(t / 530 + sd * 2);
    cy = 0.16 * Math.sin(t / 1900 + sd * 1.3);
  }
  // soft light halo
  const hr = F.gr * (0.94 + 0.06 * fl),
    ga = F.base === 'glow' ? 0.3 : 0.36;
  let gr = g.createRadialGradient(cx, cy, 0, cx, cy, hr);
  gr.addColorStop(0, `rgba(${F.glow},${ga * fl})`);
  gr.addColorStop(0.45, `rgba(${F.glow},${ga * fl * 0.4})`);
  gr.addColorStop(1, `rgba(${F.glow},0)`);
  g.fillStyle = gr;
  g.beginPath();
  g.arc(cx, cy, hr, 0, TAU);
  g.fill();
  if (F.base === 'glow') return;
  // what the flame sits on
  if (F.base === 'torch') {
    g.fillStyle = '#3b2a1c';
    g.beginPath();
    g.arc(0, 0, 0.1, 0, TAU);
    g.fill();
    g.strokeStyle = '#22201e';
    g.lineWidth = 0.035;
    g.beginPath();
    g.arc(0, 0, 0.12, 0, TAU);
    g.stroke();
  } else if (F.base === 'candle') {
    g.fillStyle = '#6d6150';
    g.beginPath();
    g.arc(0, 0, 0.13, 0, TAU);
    g.fill();
    g.fillStyle = '#efe6cf';
    g.beginPath();
    g.arc(0, 0, 0.075, 0, TAU);
    g.fill();
  } else if (F.base === 'camp') {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + 0.3,
        r = 0.4 + hash2(i, 4) * 0.03;
      g.fillStyle = i % 2 ? '#6f6a63' : '#827c73';
      g.beginPath();
      g.ellipse(Math.cos(a) * r, Math.sin(a) * r, 0.085, 0.065, a, 0, TAU);
      g.fill();
      g.strokeStyle = 'rgba(0,0,0,.35)';
      g.lineWidth = 0.015;
      g.stroke();
    }
    g.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI + 0.4;
      g.strokeStyle = '#3c2717';
      g.lineWidth = 0.1;
      g.beginPath();
      g.moveTo(Math.cos(a) * 0.3, Math.sin(a) * 0.3);
      g.lineTo(-Math.cos(a) * 0.3, -Math.sin(a) * 0.3);
      g.stroke();
    }
    gr = g.createRadialGradient(0, 0, 0, 0, 0, 0.3);
    gr.addColorStop(0, `rgba(255,120,30,${0.7 * fl})`);
    gr.addColorStop(1, 'rgba(120,30,10,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(0, 0, 0.3, 0, TAU);
    g.fill();
  } else if (F.base === 'brazier') {
    g.fillStyle = '#26221f';
    g.beginPath();
    g.arc(0, 0, 0.36, 0, TAU);
    g.fill();
    g.strokeStyle = '#4d4740';
    g.lineWidth = 0.05;
    g.beginPath();
    g.arc(0, 0, 0.33, 0, TAU);
    g.stroke();
    for (let i = 0; i < 14; i++) {
      const a = hash2(i, 8) * TAU,
        d = Math.sqrt(hash2(i, 9)) * 0.26,
        p = 0.5 + 0.5 * Math.sin(t / (160 + i * 23) + i);
      g.fillStyle = `rgba(${Math.round(190 + 65 * p)},${Math.round(50 + 70 * p)},20,.95)`;
      g.beginPath();
      g.arc(Math.cos(a) * d, Math.sin(a) * d, 0.045, 0, TAU);
      g.fill();
    }
  } else if (F.base === 'magic') {
    g.strokeStyle = `rgba(120,170,255,${0.35 + 0.2 * Math.sin(t / 400 + sd)})`;
    g.lineWidth = 0.02;
    g.beginPath();
    g.arc(0, 0, 0.3, 0, TAU);
    g.stroke();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + t / 2600;
      g.fillStyle = 'rgba(170,210,255,.7)';
      g.beginPath();
      g.arc(Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.022, 0, TAU);
      g.fill();
    }
  }
  // the flames
  const S = F.s,
    C = F.c;
  if (F.base === 'camp') {
    flameBlob(g, -0.1, 0.05, S * 0.8, t, sd, C, 0.9);
    flameBlob(g, 0.1, 0.04, S * 0.75, t + 400, sd + 5, C, 0.9);
    flameBlob(g, 0, -0.06, S, t + 900, sd + 9, C, 1.1);
  } else if (F.base === 'brazier') {
    flameBlob(g, -0.07, 0.02, S * 0.8, t, sd, C, 0.9);
    flameBlob(g, 0.08, 0.03, S * 0.7, t + 500, sd + 4, C, 0.9);
    flameBlob(g, 0, -0.05, S, t + 1100, sd + 8, C, 1);
  } else if (F.base === 'wisp') {
    const b = 0.9 + 0.15 * Math.sin(t / 230 + sd);
    for (let i = 1; i <= 5; i++) {
      const tt = t - i * 120,
        x = 0.2 * Math.sin(tt / 1400 + sd) + 0.06 * Math.sin(tt / 530 + sd * 2),
        y = 0.16 * Math.sin(tt / 1900 + sd * 1.3);
      g.fillStyle = `rgba(${C[1]},${0.35 * (1 - i / 6)})`;
      g.beginPath();
      g.arc(x, y, S * (0.7 - i * 0.09), 0, TAU);
      g.fill();
    }
    gr = g.createRadialGradient(cx, cy, 0, cx, cy, S * 1.6 * b);
    gr.addColorStop(0, `rgba(${C[2]},1)`);
    gr.addColorStop(0.4, `rgba(${C[1]},.85)`);
    gr.addColorStop(1, `rgba(${C[0]},0)`);
    g.fillStyle = gr;
    g.beginPath();
    g.arc(cx, cy, S * 1.6 * b, 0, TAU);
    g.fill();
  } else flameBlob(g, 0, F.base === 'torch' ? -0.02 : 0, S, t, sd, C, F.base === 'candle' ? 0.7 : 1);
  if (F.base === 'camp' || F.base === 'brazier') flameSparks(g, 0, -0.05, 7, t, sd, '255,190,80', 0.4);
  else if (F.base === 'torch') flameSparks(g, 0, -0.08, 3, t, sd, '255,190,80', 0.15);
  else if (F.base === 'magic') flameSparks(g, 0, -0.06, 5, t, sd, '170,210,255', 0.3);
}

/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  artVars.WIND_O = null;
  STAMPS.steam = {
    name: 'Steam & smoke (animated)',
    cat: 'Clutter & details',
    w: 1.2,
    h: 2.6,
    sh: 'none',
    noOutline: true,
    noGen: 1,
    anim: 1,
    nv: PLUME.length,
    vn: PLUME.map((p) => p.n),
    draw(g) {
      plumeFrame(g, artVars.VAR, ANIM_STILL, 0);
    },
  };
  STAMPS.ripples = {
    name: 'Water ripples (animated)',
    cat: 'Ships & water',
    w: 2,
    h: 2,
    sh: 'none',
    noOutline: true,
    noGen: 1,
    anim: 1,
    under: 1,
    nv: 3,
    vn: ['Around a rock or post', 'Gentle rings', 'Raindrops'],
    af: rippleFrame,
    draw(g) {
      rippleFrame(g, artVars.VAR, ANIM_STILL, 0);
    },
  };
  STAMPS.tide = {
    name: 'Tide & surf (animated)',
    cat: 'Ships & water',
    w: 4,
    h: 2,
    sh: 'none',
    noOutline: true,
    noGen: 1,
    anim: 1,
    under: 1,
    nv: 3,
    vn: ['Gentle tide', 'Rolling surf', 'Lake lapping'],
    af: tideFrame,
    draw(g) {
      tideFrame(g, artVars.VAR, ANIM_STILL, 0);
    },
  };
  STAMPS.flames = {
    name: 'Flames & lights (animated)',
    cat: 'Dungeon',
    w: 1,
    h: 1,
    sh: 'none',
    noOutline: true,
    noGen: 1,
    anim: 1,
    fx: 'fire',
    nv: FLAMES.length,
    vn: FLAMES.map((f) => f.n),
    af: flameFrame,
    light: {
      r: 2.5,
      c: '255,170,80',
      cv: ['255,170,80', '255,190,120', '255,160,70', '255,165,75', '120,160,255', '140,255,180', '255,170,80'],
      rv: [2.5, 1.4, 3.5, 3.5, 2.5, 2, 0],
      off: [6],
    },
    draw(g) {
      flameFrame(g, artVars.VAR, ANIM_STILL, 0);
    },
  };
}
