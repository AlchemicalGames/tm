// Stamp art: wind-driven objects (flags, washing lines, windsock, weathervane).
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import './flames-effects-2.js'; // load order: this file's code runs after the one before it, as in v63
import { artVars } from '../kit/art-vars.js';
import { TAU } from '../../terrain/art/texture-kit.js';
import { ANIM_STILL, WIND, windL } from './animated.js';

/* ---------- v53: wind-driven animated objects (they read the viewer's wind through windL(); still frames show a light breeze) ---------- */
export function w53Shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  let r = n >> 16,
    g = (n >> 8) & 255,
    b = n & 255;
  if (f >= 0) {
    r += (255 - r) * f;
    g += (255 - g) * f;
    b += (255 - b) * f;
  } else {
    r *= 1 + f;
    g *= 1 + f;
    b *= 1 + f;
  }
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}
export function w53Post(g, x, y, r, col) {
  g.fillStyle = 'rgba(20,14,8,.3)';
  g.beginPath();
  g.arc(x + r * 0.6, y + r * 0.8, r * 1.15, 0, TAU);
  g.fill();
  g.fillStyle = col || '#6b4a2a';
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
  g.strokeStyle = '#1d140b';
  g.lineWidth = r * 0.35;
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,.2)';
  g.beginPath();
  g.arc(x - r * 0.3, y - r * 0.3, r * 0.38, 0, TAU);
  g.fill();
}
// a piece of cloth fixed at 0,0 streaming along the local wind W: flags, banners, windsocks. Calm = hanging down the pole (short seen from above).
export function w53Cloth(g, W, t, C) {
  const T = t / 1000,
    N = 16,
    f = Math.max(0, Math.min(1, W.s * 1.3)),
    lim = 1 - f,
    st = C.stiff || 1;
  const dir = W.a + lim * Math.sin(T * 0.4 + C.sd) * 0.5,
    ux = Math.cos(dir),
    uy = Math.sin(dir),
    nx = -uy,
    ny = ux;
  const Lv = C.len * (0.24 + 0.76 * f),
    fr = 2.2 + f * 9,
    amp = (C.wid * (0.08 + 0.2 * f) + lim * C.wid * 0.12) * st,
    P = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N,
      ph = u * 5.2 - T * fr + C.sd,
      lat = Math.sin(ph) * amp * Math.pow(u, 0.8),
      w = C.wid * (1 - (C.taper || 0) * u) * (0.8 + 0.2 * f) * (1 - lim * 0.25 * u),
      cx = ux * u * Lv + nx * lat,
      cy = uy * u * Lv + ny * lat;
    P.push({
      x: cx,
      y: cy,
      lx: cx + (nx * w) / 2,
      ly: cy + (ny * w) / 2,
      rx: cx - (nx * w) / 2,
      ry: cy - (ny * w) / 2,
      sl: Math.cos(ph),
      u,
    });
  }
  const out = new Path2D();
  out.moveTo(P[0].lx, P[0].ly);
  for (const p of P) out.lineTo(p.lx, p.ly);
  if (C.tail === 'swallow') {
    const m = P[N - 3];
    out.lineTo(m.x, m.y);
  }
  for (let i = N; i >= 0; i--) out.lineTo(P[i].rx, P[i].ry);
  out.closePath();
  g.save();
  g.translate(0.1 + 0.06 * f, 0.14 + 0.06 * f);
  g.fillStyle = 'rgba(20,14,8,.22)';
  g.fill(out);
  g.restore();
  g.save();
  g.clip(out);
  const K = C.acr.length,
    lp = (p, q) => [p.lx + (p.rx - p.lx) * q, p.ly + (p.ry - p.ly) * q];
  for (let i = 0; i < N; i++) {
    const a = P[i],
      b = P[i + 1],
      sh = (a.sl + b.sl) * 0.5 * 0.24 * (0.35 + 0.65 * f);
    for (let k = 0; k < K; k++) {
      const col = C.alg ? C.alg[Math.min(C.alg.length - 1, Math.floor(a.u * C.alg.length))] : C.acr[k],
        p1 = lp(a, k / K),
        p2 = lp(b, k / K),
        p3 = lp(b, (k + 1) / K),
        p4 = lp(a, (k + 1) / K);
      g.beginPath();
      g.moveTo(p1[0], p1[1]);
      g.lineTo(p2[0], p2[1]);
      g.lineTo(p3[0], p3[1]);
      g.lineTo(p4[0], p4[1]);
      g.closePath();
      g.fillStyle = w53Shade(col, sh);
      g.fill();
      g.strokeStyle = g.fillStyle;
      g.lineWidth = 0.014;
      g.stroke();
    }
  }
  g.restore();
  g.strokeStyle = '#1d140b';
  g.lineWidth = 0.028;
  g.lineJoin = 'round';
  g.stroke(out);
  if (C.ring) {
    g.strokeStyle = '#2a2622';
    g.lineWidth = 0.05;
    g.beginPath();
    g.moveTo(P[0].lx, P[0].ly);
    g.lineTo(P[0].rx, P[0].ry);
    g.stroke();
  }
}
export const W53SOCK = [
  ['Red & white windsock', ['#c8382c', '#efe8da']],
  ['Orange windsock', ['#e0782a', '#f0a050']],
  ['Faded canvas windsock', ['#cdbf9e', '#b3a47e']],
  ['Blue & white windsock', ['#2f5a9e', '#efe8da']],
];
export function w53Sock(g, v, t) {
  const S = W53SOCK[v % W53SOCK.length][1],
    W = windL();
  w53Cloth(g, W, t, {
    len: 1.05,
    wid: 0.34,
    acr: [S[0]],
    alg: [S[0], S[1], S[0], S[1], S[0]],
    taper: 0.55,
    tail: 'flat',
    sd: v + 0.5,
    ring: 1,
    stiff: 0.45,
  });
  w53Post(g, 0, 0, 0.075, '#8a8a86');
}
export const W53FLAG = [
  ['Red flag', ['#b3302a']],
  ['Blue flag', ['#2f5a9e']],
  ['Green flag', ['#3d7a3a']],
  ['Gold flag', ['#d4a72c']],
  ['Black flag', ['#2a2624']],
  ['White flag', ['#e8e2d4']],
  ['Red & gold flag', ['#b3302a', '#d4a72c']],
  ['Blue & white flag', ['#2f5a9e', '#e8e2d4']],
  ['Red pennant', ['#b3302a'], 1],
  ['Blue pennant', ['#2f5a9e'], 1],
];
export function w53Flag(g, v, t) {
  const F = W53FLAG[v % W53FLAG.length];
  w53Cloth(g, windL(), t, { len: 0.95, wid: 0.55, acr: F[1], taper: F[2] ? 1 : 0, tail: 'flat', sd: v * 1.7 });
  w53Post(g, 0, 0, 0.065, '#7a6a52');
  g.fillStyle = '#d4a72c';
  g.beginPath();
  g.arc(0, 0, 0.03, 0, TAU);
  g.fill();
}
export const W53BAN = [
  ['Red & gold banner', '#b3302a', '#d4a72c'],
  ['Blue & silver banner', '#2f5a9e', '#c8ccd2'],
  ['Green & gold banner', '#3d7a3a', '#d4a72c'],
  ['Black & red banner', '#2a2624', '#b3302a'],
  ['Purple & gold banner', '#6a3a8a', '#d4a72c'],
  ['White & blue banner', '#e8e2d4', '#2f5a9e'],
];
export function w53Banner(g, v, t) {
  const B = W53BAN[v % W53BAN.length];
  w53Cloth(g, windL(), t, {
    len: 1.55,
    wid: 0.42,
    acr: [B[2], B[1], B[1], B[2]],
    tail: 'swallow',
    sd: v * 2.3 + 1,
    stiff: 0.8,
  });
  w53Post(g, 0, 0, 0.075, '#3a3530');
  g.fillStyle = '#d4a72c';
  g.beginPath();
  g.arc(0, 0, 0.035, 0, TAU);
  g.fill();
}
// weathervane: the figure points into the wind (where it comes from), swinging round with a little lag and overshoot
export const W53VANE = [
  { n: 'Iron rooster', k: 'rooster', c: '#2b2824', h: '#6a6256' },
  { n: 'Copper rooster', k: 'rooster', c: '#4f9a86', h: '#9ad6c0' },
  { n: 'Iron arrow', k: 'arrow', c: '#2b2824', h: '#6a6256' },
  { n: 'Copper fish', k: 'fish', c: '#4f9a86', h: '#9ad6c0' },
  { n: 'Iron ship', k: 'ship', c: '#2b2824', h: '#6a6256' },
  { n: 'Gilded dragon', k: 'dragon', c: '#b8902a', h: '#f0d880' },
];
export const W53VP = {};
export function w53VanePath(k) {
  if (W53VP[k]) return W53VP[k];
  const p = new Path2D();
  const arrow = () => {
    p.rect(-0.4, -0.018, 0.78, 0.036);
    p.moveTo(0.34, -0.1);
    p.lineTo(0.52, 0);
    p.lineTo(0.34, 0.1);
    p.closePath();
    p.moveTo(-0.5, -0.14);
    p.lineTo(-0.36, -0.14);
    p.lineTo(-0.26, -0.018);
    p.lineTo(-0.26, 0.018);
    p.lineTo(-0.36, 0.14);
    p.lineTo(-0.5, 0.14);
    p.lineTo(-0.4, 0);
    p.closePath();
  };
  if (k === 'arrow') arrow();
  else if (k === 'rooster') {
    arrow();
    const o = -0.2;
    p.ellipse(0, o + 0.03, 0.16, 0.095, 0, 0, TAU);
    p.ellipse(0.14, o - 0.05, 0.055, 0.08, 0.3, 0, TAU);
    p.arc(0.18, o - 0.13, 0.05, 0, TAU);
    p.moveTo(0.13, o - 0.17);
    p.lineTo(0.15, o - 0.23);
    p.lineTo(0.18, o - 0.18);
    p.lineTo(0.21, o - 0.235);
    p.lineTo(0.235, o - 0.16);
    p.closePath();
    p.moveTo(0.22, o - 0.15);
    p.lineTo(0.29, o - 0.125);
    p.lineTo(0.22, o - 0.105);
    p.closePath();
    p.moveTo(-0.1, o + 0.02);
    p.quadraticCurveTo(-0.33, -0.02 + o, -0.28, o - 0.27);
    p.quadraticCurveTo(-0.2, o - 0.13, -0.03, o - 0.04);
    p.closePath();
    p.rect(-0.02, o + 0.11, 0.025, 0.09);
    p.rect(0.05, o + 0.11, 0.025, 0.09);
  } else if (k === 'ship') {
    arrow();
    const o = -0.03;
    p.moveTo(-0.28, o);
    p.lineTo(0.3, o);
    p.lineTo(0.22, o - 0.1);
    p.lineTo(-0.22, o - 0.1);
    p.closePath();
    p.rect(-0.012, o - 0.42, 0.024, 0.34);
    p.moveTo(0.02, o - 0.4);
    p.quadraticCurveTo(0.2, o - 0.26, 0.2, o - 0.13);
    p.lineTo(0.02, o - 0.13);
    p.closePath();
    p.moveTo(-0.02, o - 0.36);
    p.quadraticCurveTo(-0.17, o - 0.24, -0.17, o - 0.13);
    p.lineTo(-0.02, o - 0.13);
    p.closePath();
    p.moveTo(0.012, o - 0.42);
    p.lineTo(0.1, o - 0.45);
    p.lineTo(0.012, o - 0.38);
    p.closePath();
  } else if (k === 'fish') {
    p.ellipse(0.06, 0, 0.27, 0.1, 0, 0, TAU);
    p.moveTo(-0.18, 0);
    p.lineTo(-0.4, -0.14);
    p.lineTo(-0.34, 0);
    p.lineTo(-0.4, 0.14);
    p.closePath();
    p.moveTo(0.0, -0.08);
    p.lineTo(0.1, -0.17);
    p.lineTo(0.16, -0.08);
    p.closePath();
  } else {
    p.moveTo(-0.46, 0.02);
    p.quadraticCurveTo(-0.27, -0.12, -0.1, 0);
    p.quadraticCurveTo(0.06, 0.1, 0.2, -0.04);
    p.lineTo(0.3, -0.1);
    p.lineTo(0.38, -0.08);
    p.lineTo(0.31, -0.03);
    p.lineTo(0.37, 0.01);
    p.lineTo(0.23, 0.03);
    p.quadraticCurveTo(0.06, 0.17, -0.1, 0.07);
    p.quadraticCurveTo(-0.27, -0.04, -0.46, 0.02);
    p.closePath();
    p.moveTo(-0.08, -0.01);
    p.lineTo(-0.02, -0.32);
    p.lineTo(0.05, -0.2);
    p.lineTo(0.12, -0.29);
    p.lineTo(0.13, -0.03);
    p.closePath();
    p.moveTo(-0.46, 0.02);
    p.lineTo(-0.53, -0.04);
    p.lineTo(-0.5, 0.06);
    p.closePath();
  }
  return (W53VP[k] = p);
}
export const W53VS = new WeakMap();
export function w53VaneAng(W, t) {
  const want = W.a + Math.PI,
    o = artVars.WIND_O;
  if (!WIND.live || !o || t === ANIM_STILL) return want;
  let S = W53VS.get(o);
  if (!S) {
    S = { a: want, v: 0, t };
    W53VS.set(o, S);
  }
  const dt = Math.min(0.1, Math.max(0, (t - S.t) / 1000));
  S.t = t;
  let d = want - S.a;
  while (d > Math.PI) d -= TAU;
  while (d < -Math.PI) d += TAU;
  const k = W.s < 0.04 ? 0 : 1.5 + W.s * 10,
    c = 1.8 + W.s * 2.5;
  S.v += (d * k - S.v * c) * dt;
  S.a += S.v * dt;
  const j = W.s > 0.6 ? (W.s - 0.6) * 2.5 : 0;
  return S.a + j * (Math.sin(t / 90 + o.x) * 0.08 + Math.sin(t / 37 + o.y) * 0.04);
}
export function w53Vane(g, v, t) {
  const D = W53VANE[v % W53VANE.length],
    W = windL(),
    o = artVars.WIND_O;
  // the compass cross always points north (up the map), whatever the stamp's rotation
  g.save();
  if (o) {
    if (o.flip) g.scale(-1, 1);
    g.rotate((-o.rot * Math.PI) / 180);
  }
  g.strokeStyle = 'rgba(20,14,8,.28)';
  g.lineWidth = 0.05;
  g.beginPath();
  g.moveTo(-0.4 + 0.05, 0.07);
  g.lineTo(0.4 + 0.05, 0.07);
  g.moveTo(0.05, -0.4 + 0.07);
  g.lineTo(0.05, 0.4 + 0.07);
  g.stroke();
  g.strokeStyle = '#1d140b';
  g.lineWidth = 0.045;
  g.beginPath();
  g.moveTo(-0.4, 0);
  g.lineTo(0.4, 0);
  g.moveTo(0, -0.4);
  g.lineTo(0, 0.4);
  g.stroke();
  g.strokeStyle = '#5a544a';
  g.lineWidth = 0.022;
  g.stroke();
  g.save();
  g.scale(0.01, 0.01);
  g.font = '700 17px Georgia,"Times New Roman",serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 4;
  g.strokeStyle = '#1d140b';
  g.fillStyle = '#e8d8a8';
  for (const [l, x, y] of [
    ['N', 0, -50],
    ['E', 50, 0],
    ['S', 0, 50],
    ['W', -50, 0],
  ]) {
    g.strokeText(l, x, y);
    g.fillText(l, x, y);
  }
  g.restore();
  g.restore();
  // the figure
  const a = w53VaneAng(W, t),
    P = w53VanePath(D.k);
  g.save();
  g.rotate(a);
  g.save();
  g.translate(0.06, 0.09);
  g.fillStyle = 'rgba(20,14,8,.3)';
  g.fill(P);
  g.restore();
  g.fillStyle = D.c;
  g.fill(P);
  g.strokeStyle = '#1d140b';
  g.lineWidth = 0.022;
  g.lineJoin = 'round';
  g.stroke(P);
  g.save();
  g.clip(P);
  g.translate(-0.012, -0.018);
  g.strokeStyle = D.h;
  g.lineWidth = 0.02;
  g.stroke(P);
  g.restore();
  g.restore();
  g.fillStyle = '#1d140b';
  g.beginPath();
  g.arc(0, 0, 0.05, 0, TAU);
  g.fill();
  g.fillStyle = D.h;
  g.beginPath();
  g.arc(-0.012, -0.012, 0.022, 0, TAU);
  g.fill();
}
// washing line between two posts: the washing hangs down (thin seen from above) and billows out downwind
export const W53WASH = [
  {
    n: 'Linen sheets',
    g: [
      [-1.28, -0.36, 0.95, '#efe9da'],
      [-0.26, 0.62, 1, '#e4ddcb'],
      [0.72, 1.28, 0.72, '#f2eee4'],
    ],
  },
  {
    n: 'Shirts and breeches',
    g: [
      [-1.3, -0.95, 0.46, '#c9b48a'],
      [-0.86, -0.46, 0.52, '#8a6a4a'],
      [-0.36, -0.06, 0.42, '#e8e2d4'],
      [0.04, 0.46, 0.56, '#5a6a8a'],
      [0.55, 0.86, 0.38, '#b85a3a'],
      [0.95, 1.3, 0.48, '#d8d0bc'],
    ],
  },
  {
    n: 'Mixed washing',
    g: [
      [-1.3, -0.62, 0.78, '#ebe5d6'],
      [-0.52, -0.22, 0.4, '#9a3a2a'],
      [-0.14, 0.1, 0.26, '#4a4a52'],
      [0.2, 0.76, 0.58, '#6a7a4a'],
      [0.86, 1.3, 0.42, '#d8c89a'],
    ],
  },
];
export function w53Wash(g, v, t) {
  const D = W53WASH[v % W53WASH.length],
    W = windL(),
    T = t / 1000,
    f = Math.min(1, W.s * 1.3),
    fr = 2.5 + f * 8,
    sg = W.y < -0.05 ? -1 : 1,
    sag = (x) => 0.05 * (1 - (x / 1.55) ** 2);
  const perp = Math.abs(W.y),
    side = W.x * f * 0.22;
  for (const sh of [1, 0])
    for (const [x0, x1, h, col] of D.g) {
      const out = h * (0.16 + 0.84 * f * (0.25 + 0.75 * perp)) * sg,
        n = 6,
        pts = [];
      for (let j = 0; j <= n; j++) {
        const x = x0 + ((x1 - x0) * j) / n,
          w = Math.sin(T * fr + j * 0.9 + x0 * 3);
        pts.push([x + side * h + w * 0.03 * f, sag(x) + out * (1 + 0.12 * f * w)]);
      }
      g.beginPath();
      g.moveTo(x0, sag(x0));
      g.lineTo(x1, sag(x1));
      for (let j = n; j >= 0; j--) g.lineTo(pts[j][0], pts[j][1]);
      g.closePath();
      if (sh) {
        g.save();
        g.translate(0.1, 0.14);
        g.fillStyle = 'rgba(20,14,8,.2)';
        g.fill();
        g.restore();
        continue;
      }
      g.fillStyle = col;
      g.fill();
      g.strokeStyle = '#1d140b';
      g.lineWidth = 0.02;
      g.lineJoin = 'round';
      g.stroke();
      g.strokeStyle = 'rgba(40,28,16,.22)';
      g.lineWidth = 0.014;
      const fm = (x0 + x1) / 2;
      g.beginPath();
      g.moveTo(fm, sag(fm));
      g.lineTo(fm + side * h * 0.8, sag(fm) + out * 0.85);
      g.stroke();
      g.fillStyle = '#8a6a44';
      for (const x of [x0 + 0.04, x1 - 0.04]) {
        g.beginPath();
        g.arc(x, sag(x), 0.022, 0, TAU);
        g.fill();
      }
    }
  g.strokeStyle = '#1d140b';
  g.lineWidth = 0.03;
  g.beginPath();
  for (let i = 0; i <= 20; i++) {
    const x = -1.55 + (i * 3.1) / 20;
    i ? g.lineTo(x, sag(x)) : g.moveTo(x, sag(x));
  }
  g.stroke();
  g.strokeStyle = '#d8ccb0';
  g.lineWidth = 0.012;
  g.stroke();
  w53Post(g, -1.55, 0, 0.07);
  w53Post(g, 1.55, 0, 0.07);
}
// ridge tents with door flaps that flap in the wind, and market awnings with fluttering edges
export const W53TENT = [
  { n: 'Canvas ridge tent', c: '#c9b58c', k: 'r' },
  { n: 'Striped ridge tent', c: '#d8c9a4', st: '#a8392c', k: 'r' },
  { n: 'Leather ridge tent', c: '#8d6440', k: 'r' },
  { n: 'Green ridge tent', c: '#66763f', k: 'r' },
  { n: 'Canvas awning', c: '#d4c39c', k: 'a' },
  { n: 'Striped market awning', c: '#e4d8bc', st: '#2f5a9e', k: 'a' },
];
export function w53Tent(g, v, t) {
  const D = W53TENT[v % W53TENT.length],
    W = windL(),
    T = t / 1000,
    f = Math.min(1, W.s * 1.3),
    fr = 2 + f * 9,
    ink = '#1d140b';
  g.lineJoin = 'round';
  if (D.k === 'r') {
    const hw = 0.78,
      hl = 1.05;
    g.strokeStyle = 'rgba(60,45,30,.8)';
    g.lineWidth = 0.015;
    for (const sx of [-1, 1])
      for (const sy of [-1, 1]) {
        g.beginPath();
        g.moveTo(sx * hw, sy * hl * 0.8);
        g.lineTo(sx * (hw + 0.3), sy * (hl * 0.8 + 0.12));
        g.stroke();
        g.fillStyle = '#5a4028';
        g.beginPath();
        g.arc(sx * (hw + 0.3), sy * (hl * 0.8 + 0.12), 0.025, 0, TAU);
        g.fill();
      }
    g.fillStyle = 'rgba(20,14,8,.25)';
    g.fillRect(-hw + 0.12, -hl + 0.16, hw * 2, hl * 2);
    // eaves flutter a little; the two roof halves
    const eave = (sx, y) => sx * hw + sx * Math.max(0, sx * W.x) * f * 0.05 * Math.sin(T * fr * 1.3 + y * 6);
    const half = (sx) => {
      g.beginPath();
      g.moveTo(0, -hl);
      for (let i = 0; i <= 10; i++) {
        const y = -hl + i * hl * 0.2;
        g.lineTo(eave(sx, y), y);
      }
      g.lineTo(0, hl);
      g.closePath();
    };
    for (const sx of [-1, 1]) {
      half(sx);
      g.fillStyle = w53Shade(D.c, sx < 0 ? -0.14 : 0.06);
      g.fill();
      if (D.st) {
        g.save();
        g.clip();
        g.fillStyle = w53Shade(D.st, sx < 0 ? -0.14 : 0.04);
        for (let y = -hl; y < hl; y += 0.3) g.fillRect(-hw - 0.1, y, hw * 2 + 0.2, 0.14);
        g.restore();
      }
      // ripples running over the canvas
      g.save();
      g.clip();
      for (let k = 0; k < 3; k++) {
        const x = sx * hw * (0.25 + k * 0.25) + Math.sin(T * fr + k * 1.7 + sx) * 0.035 * f;
        g.strokeStyle = k % 2 ? `rgba(255,250,235,${0.1 + 0.18 * f})` : `rgba(30,20,10,${0.08 + 0.16 * f})`;
        g.lineWidth = 0.03;
        g.beginPath();
        g.moveTo(x, -hl);
        g.lineTo(x + Math.sin(T * fr * 0.7 + k) * 0.03 * f, hl);
        g.stroke();
      }
      g.restore();
      half(sx);
      g.strokeStyle = ink;
      g.lineWidth = 0.03;
      g.stroke();
    }
    g.strokeStyle = ink;
    g.lineWidth = 0.04;
    g.beginPath();
    g.moveTo(0, -hl);
    g.lineTo(0, hl);
    g.stroke();
    // door flaps at the front (+y)
    for (const sx of [-1, 1]) {
      const ext = 0.06 + 0.3 * f * (0.6 + 0.4 * Math.sin(T * fr + sx * 1.3)),
        tip = [sx * (hw * 0.32 + 0.08 * f * Math.sin(T * fr * 1.4 + sx)) + W.x * f * 0.12, hl + ext];
      g.beginPath();
      g.moveTo(0, hl);
      g.lineTo(sx * hw * 0.62, hl);
      g.lineTo(tip[0], tip[1]);
      g.closePath();
      g.fillStyle = w53Shade(D.c, -0.24);
      g.fill();
      g.strokeStyle = ink;
      g.lineWidth = 0.025;
      g.stroke();
    }
    g.fillStyle = '#3a2a1c';
    for (const sy of [-1, 1]) {
      g.beginPath();
      g.arc(0, sy * hl, 0.045, 0, TAU);
      g.fill();
    }
    return;
  }
  const hw = 0.95,
    hl = 0.75,
    sc = 0.09;
  g.fillStyle = 'rgba(20,14,8,.22)';
  g.fillRect(-hw + 0.14, -hl + 0.18, hw * 2, hl * 2);
  g.beginPath();
  g.rect(-hw, -hl, hw * 2, hl * 2);
  g.fillStyle = D.c;
  g.fill();
  if (D.st) {
    g.save();
    g.clip();
    g.fillStyle = D.st;
    for (let x = -hw; x < hw; x += 0.32) g.fillRect(x, -hl, 0.16, hl * 2);
    g.restore();
  }
  g.save();
  g.beginPath();
  g.rect(-hw, -hl, hw * 2, hl * 2);
  g.clip();
  const bx = -W.x * 0.25 * f,
    by = -W.y * 0.25 * f,
    gr = g.createRadialGradient(bx, by, 0, bx, by, 1.2);
  gr.addColorStop(0, `rgba(255,250,235,${0.1 + 0.15 * f})`);
  gr.addColorStop(1, `rgba(30,20,10,${0.12 + 0.12 * f})`);
  g.fillStyle = gr;
  g.fillRect(-hw, -hl, hw * 2, hl * 2);
  g.restore();
  g.strokeStyle = ink;
  g.lineWidth = 0.03;
  g.strokeRect(-hw, -hl, hw * 2, hl * 2);
  // scalloped valance: the edges facing downwind lift and flutter
  const edge = (x0, y0, x1, y1, nx, ny) => {
    const L = Math.hypot(x1 - x0, y1 - y0),
      n = Math.round(L / (sc * 2)),
      lift = Math.max(0, nx * W.x + ny * W.y) * f * 0.14;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n,
        x = x0 + (x1 - x0) * u,
        y = y0 + (y1 - y0) * u,
        l = lift * (0.7 + 0.3 * Math.sin(T * fr + i * 0.8)) + 0.01;
      g.save();
      g.translate(x + nx * l, y + ny * l);
      g.rotate(Math.atan2(ny, nx) - Math.PI / 2);
      g.beginPath();
      g.arc(0, 0, sc * 0.95, 0, Math.PI);
      g.closePath();
      g.fillStyle = D.st && i % 2 ? D.st : w53Shade(D.c, -0.1);
      g.fill();
      g.strokeStyle = ink;
      g.lineWidth = 0.016;
      g.stroke();
      g.restore();
    }
  };
  edge(-hw, -hl, hw, -hl, 0, -1);
  edge(-hw, hl, hw, hl, 0, 1);
  edge(-hw, -hl, -hw, hl, -1, 0);
  edge(hw, -hl, hw, hl, 1, 0);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) w53Post(g, sx * hw, sy * hl, 0.05);
}
