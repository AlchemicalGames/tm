// Trap animations and sounds for the "Preview trap" button (these move behind the effects plug-in API in TM0.6).
//
// Moved from the frozen v63 editor (the code is v63's own, reformatted; see tm1/tm0.3-notes.md "How the editor was moved").
// The map it works on is the level on the drawing board (mapScene); finished changes go through commit() in ../session.js.
import './basics.js'; // load order: this file's code runs after the one before it, as in v63
import { ed } from './vars.js';
import { isSolidCell, mapScene, trapKind } from '../../../engine/scene/index.js';
import { CELL, TAU, fxPuff, mulberry } from '../../../stamps/art/index.js';

/* ---------- Trap animations. trapFX(g,o,t,seed): frame at t∈[0,1] (t ≥ 1 = the aftermath that stays). World coords. ---------- */
export const tClamp = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));
export const tEase = (t) => t * t * (3 - 2 * t);
export function fxDust(g, R, n, t, rad, col, x0, y0, a0) {
  for (let i = 0; i < n; i++) {
    const a = R() * TAU,
      d = (0.25 + R() * 0.75) * rad * tEase(Math.min(1, t * 1.4)),
      r = 0.18 + R() * 0.2 + t * 0.35;
    fxPuff(g, (x0 || 0) + Math.cos(a) * d, (y0 || 0) + Math.sin(a) * d, r, (1 - t) * (a0 || 0.45), col);
  }
}
export function fxSpike(g, x, y, h) {
  if (h <= 0) return;
  g.fillStyle = 'rgba(8,6,4,.45)';
  g.beginPath();
  g.ellipse(x + 0.05 * h, y + 0.06 * h, 0.07 * h + 0.012, 0.055 * h + 0.012, 0.6, 0, TAU);
  g.fill();
  const r = 0.072 * Math.min(1, h * 1.3),
    gr = g.createRadialGradient(x - r * 0.4, y - r * 0.4, 0, x, y, r);
  gr.addColorStop(0, '#f6f8fc');
  gr.addColorStop(0.35, '#b9bdc4');
  gr.addColorStop(1, '#43464c');
  g.fillStyle = gr;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
  g.strokeStyle = 'rgba(18,18,22,.85)';
  g.lineWidth = 0.012;
  g.stroke();
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(x - r * 0.15, y - r * 0.15, r * 0.17, 0, TAU);
  g.fill();
}
export function fxRock(g, R, x, y, r, a) {
  const n = 6 + ((R() * 3) | 0),
    pts = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * TAU,
      rr = r * (0.75 + R() * 0.35);
    pts.push([x + Math.cos(t) * rr, y + Math.sin(t) * rr]);
  }
  g.save();
  g.globalAlpha *= a;
  g.fillStyle = 'rgba(10,8,6,.4)';
  g.beginPath();
  pts.forEach(([px, py], i) => (i ? g.lineTo(px + r * 0.25, py + r * 0.3) : g.moveTo(px + r * 0.25, py + r * 0.3)));
  g.fill();
  const gr = g.createRadialGradient(x - r * 0.4, y - r * 0.4, 0, x, y, r * 1.1);
  gr.addColorStop(0, '#b2aa9c');
  gr.addColorStop(1, '#5a544c');
  g.fillStyle = gr;
  g.beginPath();
  pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
  g.closePath();
  g.fill();
  g.strokeStyle = '#2a2622';
  g.lineWidth = 0.022;
  g.stroke();
  g.strokeStyle = 'rgba(40,34,28,.6)';
  g.lineWidth = 0.012;
  g.beginPath();
  g.moveTo(x - r * 0.3, y - r * 0.1);
  g.lineTo(x + r * 0.1, y + r * 0.25);
  g.stroke();
  g.restore();
}
export function fxDart(g, x, y, a, al) {
  g.save();
  g.globalAlpha *= al;
  g.translate(x, y);
  g.rotate(a);
  g.scale(1.6, 1.6);
  g.strokeStyle = '#6b4a2b';
  g.lineWidth = 0.03;
  g.beginPath();
  g.moveTo(-0.3, 0);
  g.lineTo(0, 0);
  g.stroke();
  g.fillStyle = '#c8ccd2';
  g.strokeStyle = '#2a2a2e';
  g.lineWidth = 0.01;
  g.beginPath();
  g.moveTo(0.09, 0);
  g.lineTo(0, -0.03);
  g.lineTo(0, 0.03);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = '#b8322a';
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(-0.3, 0);
    g.lineTo(-0.36, s * 0.05);
    g.lineTo(-0.22, 0);
    g.closePath();
    g.fill();
  }
  g.restore();
}
export function fxBlade(g, x, a) {
  g.save();
  g.translate(x, 0);
  g.globalAlpha *= a;
  g.fillStyle = 'rgba(8,6,4,.35)';
  g.beginPath();
  g.moveTo(0.08, -0.72);
  g.quadraticCurveTo(0.34, 0.06, 0.08, 0.82);
  g.quadraticCurveTo(0.18, 0.06, 0.08, -0.72);
  g.fill();
  const gr = g.createLinearGradient(-0.1, 0, 0.2, 0);
  gr.addColorStop(0, '#7c8088');
  gr.addColorStop(0.6, '#e8ebf0');
  gr.addColorStop(1, '#9aa0a8');
  g.fillStyle = gr;
  g.strokeStyle = '#1e1f23';
  g.lineWidth = 0.018;
  g.beginPath();
  g.moveTo(0, -0.78);
  g.quadraticCurveTo(0.26, 0, 0, 0.78);
  g.quadraticCurveTo(0.09, 0, 0, -0.78);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = '#3a3b40';
  g.fillRect(-0.05, -0.08, 0.1, 0.16);
  g.restore();
}
export function fxPitAfter(g, S, R) {
  const h = S / 2;
  g.fillStyle = 'rgba(10,8,6,.45)';
  g.beginPath();
  g.roundRect(-h - 0.04, -h - 0.04, S + 0.08, S + 0.08, 0.06);
  g.fill();
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, h * 1.35);
  gr.addColorStop(0, '#000');
  gr.addColorStop(0.55, '#060504');
  gr.addColorStop(1, '#2a2622');
  g.fillStyle = gr;
  g.beginPath();
  const n = 24;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU,
      c = Math.cos(a),
      s = Math.sin(a),
      m = 1 / Math.max(Math.abs(c), Math.abs(s)),
      rr = h * m * (0.9 + R() * 0.1);
    g.lineTo(c * rr, s * rr);
  }
  g.closePath();
  g.fill();
  g.strokeStyle = '#1a1715';
  g.lineWidth = 0.035;
  g.stroke();
  g.strokeStyle = 'rgba(150,140,125,.35)';
  g.lineWidth = 0.015;
  g.stroke();
  for (let i = 0; i < 5; i++) {
    const a = R() * TAU;
    fxRock(g, R, Math.cos(a) * h * 1.05, Math.sin(a) * h * 1.05, 0.05 + R() * 0.04, 1);
  }
}
export function fxNet(g, S, sag, R) {
  const h = S / 2,
    n = 8;
  g.lineCap = 'round';
  g.fillStyle = 'rgba(10,8,6,.22)';
  g.beginPath();
  g.rect(-h + 0.08, -h + 0.1, S, S);
  g.fill();
  for (const pass of [0, 1]) {
    g.strokeStyle = pass ? '#b89a66' : '#3a2a16';
    g.lineWidth = pass ? 0.018 : 0.034;
    for (let i = 0; i <= n; i++) {
      const u = -h + (S * i) / n;
      g.beginPath();
      for (let j = 0; j <= 12; j++) {
        const v = -h + (S * j) / 12,
          w = Math.sin((j / 12) * Math.PI) * sag * (i % 2 ? 1 : -1);
        j ? g.lineTo(u + w, v) : g.moveTo(u + w, v);
      }
      g.stroke();
      g.beginPath();
      for (let j = 0; j <= 12; j++) {
        const v = -h + (S * j) / 12,
          w = Math.sin((j / 12) * Math.PI) * sag * (i % 2 ? -1 : 1);
        j ? g.lineTo(v, u + w) : g.moveTo(v, u + w);
      }
      g.stroke();
    }
  }
  g.strokeStyle = '#4a3520';
  g.lineWidth = 0.05;
  g.strokeRect(-h, -h, S, S);
  for (const [x, y] of [
    [-h, -h],
    [h, -h],
    [h, h],
    [-h, h],
  ]) {
    g.fillStyle = '#55575c';
    g.strokeStyle = '#1c1c1f';
    g.lineWidth = 0.015;
    g.beginPath();
    g.arc(x, y, 0.07, 0, TAU);
    g.fill();
    g.stroke();
  }
}
export function trapFX(g, o, t, seed) {
  const K = trapKind(o),
    k = o.scale * CELL,
    done = t >= 1;
  t = Math.min(1, Math.max(0, t));
  const R = mulberry((seed | 0) + ((o.x * 7 + o.y * 13) | 0));
  g.save();
  g.translate(o.x, o.y);
  g.rotate((o.rot * Math.PI) / 180);
  g.scale(k, k);
  g.lineJoin = 'round';
  switch (K.k) {
    case 'spikes': {
      const holes = tClamp(t, 0, 0.12),
        up = tClamp(t, 0.12, 0.24),
        set = tClamp(t, 0.24, 0.36),
        h = up < 1 ? up * 1.22 : 1.22 - 0.22 * tEase(set);
      g.fillStyle = `rgba(18,16,14,${0.5 * holes})`;
      g.beginPath();
      g.roundRect(-0.44, -0.44, 0.88, 0.88, 0.05);
      g.fill();
      const P = [];
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 4; j++)
          P.push([-0.33 + i * 0.22 + (R() - 0.5) * 0.03, -0.33 + j * 0.22 + (R() - 0.5) * 0.03]);
      for (const [x, y] of P) {
        g.fillStyle = `rgba(0,0,0,${0.85 * holes})`;
        g.beginPath();
        g.arc(x, y, 0.045, 0, TAU);
        g.fill();
      }
      if (!done) fxDust(g, R, 8, tClamp(t, 0.14, 0.8), 0.7, '150,140,125', 0, 0, 0.35);
      for (const [x, y] of P) fxSpike(g, x, y, h);
      const gl = tClamp(t, 0.24, 0.42);
      if (gl > 0 && gl < 1) {
        const [x, y] = P[5];
        g.save();
        g.globalAlpha = Math.sin(gl * Math.PI);
        g.fillStyle = '#fff';
        g.translate(x - 0.02, y - 0.02);
        for (const a of [0, Math.PI / 2]) {
          g.rotate(a);
          g.beginPath();
          g.ellipse(0, 0, 0.16, 0.018, 0, 0, TAU);
          g.fill();
        }
        g.restore();
      }
      break;
    }
    case 'darts': {
      const rows = [
        [-0.24, 0],
        [0, 0.09],
        [0.24, 0.18],
      ];
      for (const [y, d] of rows) {
        const u = tClamp(t, d, d + 0.32),
          x = -3 + 6 * u;
        if (u > 0 && u < 1) {
          const gr = g.createLinearGradient(x - 1.2, 0, x, 0);
          gr.addColorStop(0, 'rgba(230,230,240,0)');
          gr.addColorStop(1, 'rgba(230,230,240,.55)');
          g.strokeStyle = gr;
          g.lineWidth = 0.04;
          g.beginPath();
          g.moveTo(x - 1.2, y);
          g.lineTo(x - 0.45, y);
          g.stroke();
          fxDart(g, x, y, 0, 1);
        }
        if (u >= 1) {
          const hx2 = 1.1 + R() * 1.3,
            hy = y + (R() - 0.5) * 0.25,
            a = (R() - 0.5) * 1.2 + (R() < 0.3 ? Math.PI : 0);
          fxDart(g, hx2, hy, a, 1);
          const sp = tClamp(t, d + 0.32, d + 0.45);
          if (sp > 0 && sp < 1) fxPuff(g, 3, y, 0.25 * sp + 0.05, 0.7 * (1 - sp), '255,230,170');
        } else {
          R();
          R();
          R();
          R();
        }
      }
      break;
    }
    case 'blade': {
      const s = tClamp(t, 0, 0.08),
        p = tClamp(t, 0.06, 0.94),
        fade = done ? 0 : 1 - tClamp(t, 0.9, 1);
      g.fillStyle = `rgba(6,5,4,${0.9 * s})`;
      g.beginPath();
      g.roundRect(-1.45, -0.07, 2.9, 0.14, 0.05);
      g.fill();
      g.strokeStyle = `rgba(150,150,155,${0.6 * s})`;
      g.lineWidth = 0.02;
      g.beginPath();
      g.moveTo(-1.4, -0.08);
      g.lineTo(1.4, -0.08);
      g.moveTo(-1.4, 0.08);
      g.lineTo(1.4, 0.08);
      g.stroke();
      if (fade > 0 && p > 0) {
        const pos = (q) => -1.3 * Math.cos(q * TAU * 2) * (1 - 0.3 * q);
        for (let j = 5; j >= 1; j--) {
          const q = Math.max(0, p - j * 0.012);
          fxBlade(g, pos(q), (0.1 * fade * (6 - j)) / 5);
        }
        fxBlade(g, pos(p), fade);
      }
      if (!done) {
        const sw = Math.abs(Math.sin(p * TAU * 2));
        if (sw > 0.92) fxPuff(g, 0, 0, 0.35, (0.25 * (sw - 0.92)) / 0.08, '255,255,255');
      }
      break;
    }
    case 'pit': {
      const S = 0.96,
        h = S / 2,
        cr = tClamp(t, 0, 0.32);
      if (t < 0.62) {
        g.strokeStyle = `rgba(20,14,10,${0.85 * Math.min(1, cr * 2)})`;
        g.lineWidth = 0.025;
        const R2 = mulberry(seed | 0);
        for (let i = 0; i < 7; i++) {
          const a = R2() * TAU,
            L2 = (0.35 + R2() * 0.45) * cr;
          g.beginPath();
          g.moveTo(0, 0);
          g.lineTo(Math.cos(a) * L2 * 0.5 + (R2() - 0.5) * 0.08, Math.sin(a) * L2 * 0.5 + (R2() - 0.5) * 0.08);
          g.lineTo(Math.cos(a) * L2, Math.sin(a) * L2);
          g.stroke();
        }
      }
      if (done || t > 0.75) {
        g.save();
        g.globalAlpha = done ? 1 : tClamp(t, 0.75, 1);
        fxPitAfter(g, S, mulberry((seed | 0) + 5));
        g.restore();
      }
      if (!done) {
        const tl = S / 3;
        for (let i = 0; i < 3; i++)
          for (let j = 0; j < 3; j++) {
            const ft = 0.3 + R() * 0.25,
              rr = R() - 0.5,
              f = tClamp(t, ft, ft + 0.3),
              x = -h + tl * (i + 0.5),
              y = -h + tl * (j + 0.5);
            if (f <= 0) continue;
            g.fillStyle = '#000';
            g.fillRect(x - tl / 2 - 0.005, y - tl / 2 - 0.005, tl + 0.01, tl + 0.01);
            if (f < 1) {
              const sc = 1 - 0.65 * f;
              g.save();
              g.translate(x, y);
              g.rotate(rr * f * 1.5);
              g.scale(sc, sc);
              g.globalAlpha = 1 - f * 0.8;
              g.fillStyle = `rgb(${(120 - 70 * f) | 0},${(114 - 68 * f) | 0},${(104 - 64 * f) | 0})`;
              g.strokeStyle = '#1d1a17';
              g.lineWidth = 0.02;
              g.beginPath();
              g.rect(-tl / 2, -tl / 2, tl, tl);
              g.fill();
              g.stroke();
              g.restore();
            }
          }
        fxDust(g, R, 9, tClamp(t, 0.4, 1), 0.75, '140,130,115', 0, 0, 0.4);
      }
      break;
    }
    case 'fire': {
      const e = tClamp(t, 0, 0.08) * (1 - tClamp(t, 0.78, 1)),
        sc = tClamp(t, 0.25, 1);
      g.save();
      g.globalAlpha = 0.6 * sc;
      const gr = g.createLinearGradient(0, 0, 3.2, 0);
      gr.addColorStop(0, 'rgba(10,6,4,.85)');
      gr.addColorStop(1, 'rgba(10,6,4,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.ellipse(1.5, 0, 1.7, 0.45, 0, 0, TAU);
      g.fill();
      g.restore();
      for (let i = 0; i < 5; i++) {
        const x = 0.6 + R() * 2.2,
          y = (R() - 0.5) * 0.5;
        fxPuff(g, x, y, 0.07, 0.9 * sc, '255,120,30');
        g.fillStyle = `rgba(255,200,120,${sc})`;
        g.beginPath();
        g.arc(x, y, 0.018, 0, TAU);
        g.fill();
      }
      if (e > 0) {
        g.save();
        g.globalCompositeOperation = 'lighter';
        fxPuff(g, 0.2, 0, 1.2, 0.35 * e, '255,140,40');
        fxPuff(g, 1.6, 0, 2.2, 0.18 * e, '255,110,30');
        for (let i = 0; i < 110; i++) {
          const b = R(),
            spd = 0.9 + R() * 0.6,
            u = (t * 3.2 * spd + b) % 1,
            d = u * 3.3 * (0.55 + 0.45 * e),
            y = (R() - 0.5) * 0.18 + (R() - 0.5) * u * 1.1,
            r = 0.1 + u * 0.38,
            col = u < 0.25 ? '255,240,190' : u < 0.55 ? '255,170,60' : u < 0.8 ? '235,80,25' : '90,60,50';
          fxPuff(g, d, y, r, (1 - u) * 0.5 * e, col);
        }
        g.restore();
      }
      break;
    }
    case 'gas': {
      const ex = tEase(tClamp(t, 0, 0.6)),
        env = tClamp(t, 0, 0.15) * (1 - tClamp(t, 0.7, 1));
      for (const [x, y] of [
        [-0.3, -0.3],
        [0.3, -0.3],
        [0.3, 0.3],
        [-0.3, 0.3],
      ]) {
        g.fillStyle = 'rgba(10,10,8,.8)';
        g.beginPath();
        g.arc(x, y, 0.05, 0, TAU);
        g.fill();
      }
      fxPuff(g, 0, 0, 1.8, done ? 0.16 : 0.16 * tClamp(t, 0.5, 1), '90,150,50');
      for (let i = 0; i < 28; i++) {
        const a = R() * TAU + t * (R() - 0.5) * 2,
          d = Math.sqrt(R()) * 2 * ex,
          r = 0.35 + 0.7 * ex * (0.6 + R() * 0.6);
        fxPuff(g, Math.cos(a) * d, Math.sin(a) * d, r, 0.42 * env, i % 3 ? '120,200,70' : '170,220,90');
      }
      if (!done) {
        const j = tClamp(t, 0, 0.25);
        for (const [x, y] of [
          [-0.3, -0.3],
          [0.3, -0.3],
          [0.3, 0.3],
          [-0.3, 0.3],
        ])
          fxPuff(g, x * 1.6, y * 1.6, 0.35, 0.5 * j * (1 - j) * 4, '200,240,150');
      }
      break;
    }
    case 'rocks': {
      const n = 8,
        rk = [];
      for (let i = 0; i < n; i++) {
        const a = R() * TAU,
          d = Math.sqrt(R()) * 0.85;
        rk.push({
          x: Math.cos(a) * d,
          y: Math.sin(a) * d,
          r: 0.15 + R() * 0.18,
          f: 0.12 + R() * 0.45,
          s: (R() * 1e6) | 0,
        });
      }
      for (const q of rk) {
        const sh = tClamp(t, q.f - 0.25, q.f);
        if (!done && sh > 0 && sh < 1) fxPuff(g, q.x + 0.05, q.y + 0.07, q.r * 1.4 * (0.5 + sh), 0.55 * sh, '0,0,0');
      }
      for (const q of rk) {
        const l = tClamp(t, q.f, q.f + 0.14);
        if (l <= 0) continue;
        const sc = 1 + 2.2 * (1 - l);
        g.save();
        g.translate(q.x, q.y);
        g.scale(sc, sc);
        fxRock(g, mulberry(q.s), 0, 0, q.r, Math.min(1, l * 1.5));
        g.restore();
        const im = tClamp(t, q.f + 0.14, q.f + 0.5);
        if (!done && im > 0 && im < 1) fxDust(g, mulberry(q.s + 1), 4, im, 0.6, '150,140,125', q.x, q.y, 0.5);
      }
      if (t > 0.5) {
        const Rp = mulberry((seed | 0) + 9);
        g.save();
        g.globalAlpha = tClamp(t, 0.5, 0.8);
        for (let i = 0; i < 14; i++) {
          const a = Rp() * TAU,
            d = 0.3 + Rp() * 0.9;
          fxRock(g, Rp, Math.cos(a) * d, Math.sin(a) * d, 0.03 + Rp() * 0.04, 1);
        }
        g.restore();
      }
      break;
    }
    case 'net': {
      const d = tEase(tClamp(t, 0, 0.55)),
        sc = 1 + (1 - d) * 1.3,
        bounce = Math.sin(tClamp(t, 0.55, 0.85) * Math.PI) * 0.05;
      g.save();
      g.scale(sc + bounce, sc + bounce);
      g.globalAlpha = Math.min(1, d * 1.6);
      fxNet(g, 1.8, 0.05 + 0.06 * (1 - d), R);
      g.restore();
      if (!done) fxDust(g, R, 6, tClamp(t, 0.5, 1), 0.9, '150,140,125', 0, 0, 0.3);
      break;
    }
    case 'boulder': {
      const p = Math.pow(t, 1.25),
        x = -5 + 10 * p,
        r = 0.75,
        ang = x / r;
      g.strokeStyle = `rgba(30,24,18,${0.3 * tClamp(t, 0.1, 0.5)})`;
      g.lineWidth = 0.03;
      g.beginPath();
      g.moveTo(-4.6, -0.35);
      g.lineTo(Math.min(4.6, x), -0.35);
      g.moveTo(-4.6, 0.38);
      g.lineTo(Math.min(4.6, x), 0.38);
      g.stroke();
      if (!done) {
        for (let j = 1; j < 9; j++) {
          const xx = x - 0.6 - j * 0.42,
            yy = (R() - 0.5) * 0.7;
          if (xx > -5) fxPuff(g, xx, yy, 0.35 + j * 0.07, 0.35 * (1 - j / 9), '150,140,125');
        }
        if (t < 0.98) {
          fxPuff(g, x + 0.18, r * 0.25, r * 1.25, 0.45, '0,0,0');
          const gr = g.createRadialGradient(x - r * 0.35, -r * 0.35, 0, x, 0, r);
          gr.addColorStop(0, '#a69e90');
          gr.addColorStop(1, '#4c463f');
          g.fillStyle = gr;
          g.beginPath();
          g.arc(x, 0, r, 0, TAU);
          g.fill();
          g.strokeStyle = '#221e1a';
          g.lineWidth = 0.04;
          g.stroke();
          g.save();
          g.beginPath();
          g.arc(x, 0, r * 0.97, 0, TAU);
          g.clip();
          g.strokeStyle = 'rgba(40,32,26,.65)';
          g.lineWidth = 0.03;
          for (let i = 0; i < 5; i++) {
            const cx = x + ((((i * 0.62 - ang * r * 0.55) % 3.1) + 3.1) % 3.1) - 1.55,
              cy = ((i % 3) - 1) * 0.35;
            g.beginPath();
            g.moveTo(cx - 0.15, cy - 0.1);
            g.lineTo(cx + 0.05, cy);
            g.lineTo(cx - 0.05, cy + 0.15);
            g.stroke();
          }
          g.fillStyle = 'rgba(255,255,255,.12)';
          g.beginPath();
          g.arc(x - r * 0.3, -r * 0.3, r * 0.35, 0, TAU);
          g.fill();
          g.restore();
        }
      }
      break;
    }
    case 'rune': {
      const up = tClamp(t, 0, 0.42),
        fl = tClamp(t, 0.4, 0.75),
        r = 0.9;
      if (done || t > 0.6) {
        g.save();
        g.globalAlpha = done ? 1 : tClamp(t, 0.6, 1);
        fxPuff(g, 0, 0, 1.1, 0.45, '20,12,10');
        g.strokeStyle = 'rgba(30,20,16,.7)';
        g.lineWidth = 0.05;
        g.beginPath();
        g.arc(0, 0, r, 0, TAU);
        g.stroke();
        g.strokeStyle = 'rgba(170,120,230,.35)';
        g.lineWidth = 0.02;
        g.beginPath();
        g.arc(0, 0, r * 0.78, 0, TAU);
        g.stroke();
        g.restore();
      }
      if (!done && t < 0.8) {
        const a = up * (1 - fl);
        g.save();
        g.globalCompositeOperation = 'lighter';
        fxPuff(g, 0, 0, 1.5, 0.35 * a, '170,110,255');
        g.strokeStyle = `rgba(200,160,255,${a})`;
        g.lineWidth = 0.04;
        g.beginPath();
        g.arc(0, 0, r, 0, TAU);
        g.stroke();
        g.beginPath();
        g.arc(0, 0, r * 0.78, 0, TAU);
        g.stroke();
        g.rotate(t * 3);
        for (let i = 0; i < 8; i++) {
          g.save();
          g.rotate((i / 8) * TAU);
          g.translate(r * 0.89, 0);
          g.beginPath();
          g.moveTo(-0.04, -0.05);
          g.lineTo(0.04, 0);
          g.lineTo(-0.04, 0.05);
          g.moveTo(0, -0.06);
          g.lineTo(0, 0.06);
          g.stroke();
          g.restore();
        }
        g.restore();
      }
      if (!done && fl > 0 && fl < 1) {
        g.save();
        g.globalCompositeOperation = 'lighter';
        fxPuff(g, 0, 0, 2.2 * fl + 0.3, 0.9 * (1 - fl), '235,215,255');
        g.strokeStyle = `rgba(230,215,255,${1 - fl})`;
        g.lineWidth = 0.04;
        for (let i = 0; i < 7; i++) {
          let a = R() * TAU,
            x = 0,
            y = 0;
          g.beginPath();
          g.moveTo(0, 0);
          for (let j = 0; j < 6; j++) {
            a += (R() - 0.5) * 0.9;
            x += Math.cos(a) * 0.3;
            y += Math.sin(a) * 0.3;
            g.lineTo(x, y);
          }
          if (((t * 40) | 0) % 2 === 0) g.stroke();
        }
        g.restore();
      }
      break;
    }
  }
  g.restore();
}
/* clip trap effects to open floor (they stop at rock walls) */
ed.FLOORCLIP = { t: null, n: -1, c: 0, r: 0, bg: '', p: null };
export function floorClip(g) {
  const n = Object.keys(mapScene.terrain).length;
  if (!(
    ed.FLOORCLIP.t === mapScene.terrain &&
    ed.FLOORCLIP.n === n &&
    ed.FLOORCLIP.c === mapScene.cols &&
    ed.FLOORCLIP.r === mapScene.rows &&
    ed.FLOORCLIP.bg === mapScene.bg
  )) {
    const p = new Path2D();
    for (let y = 0; y < mapScene.rows; y++) {
      let x0 = -1;
      for (let x = 0; x <= mapScene.cols; x++) {
        const open = x < mapScene.cols && !isSolidCell(x, y);
        if (open && x0 < 0) x0 = x;
        else if (!open && x0 >= 0) {
          p.rect(x0 * CELL - 1, y * CELL - 1, (x - x0) * CELL + 2, CELL + 2);
          x0 = -1;
        }
      }
    }
    ed.FLOORCLIP = { t: mapScene.terrain, n, c: mapScene.cols, r: mapScene.rows, bg: mapScene.bg, p };
  }
  g.clip(ed.FLOORCLIP.p);
}
/* screen shake (px) for a playing trap */
export const trapShake = (o, t) => {
  const s = trapKind(o).shake || 0;
  if (!s || t <= 0 || t >= 1) return [0, 0];
  const a = s * (1 - t) * (trapKind(o).k === 'rocks' ? Math.min(1, t * 4) : 1);
  return [(Math.random() - 0.5) * 2 * a, (Math.random() - 0.5) * 2 * a];
};
/* ---------- Trap sounds (synthesised, no files) ---------- */
ed.SFX_CTX = null;
export const SFX_ON = true;
