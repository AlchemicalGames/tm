// Stamp art: dungeon and lairs, more traps and puzzles.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import './animated.js'; // load order: this file's code runs after the one before it, as in v63
import { newCanvas } from '../../core/canvas.js';
import { artVars } from '../kit/art-vars.js';
import { TAU } from '../../terrain/art/texture-kit.js';
import { C, INK, L, P, mute } from '../kit/draw.js';
import { STAMPS, hx } from './core-set.js';
import { blob } from './wear-details.js';

/* ---------- v41: new stamps — lairs, traps, interiors, town & workshops, nature; animated objects; more animated effects ---------- */
export const V41_KEYS = [];
export function chain41(g, x1, y1, x2, y2, rust) {
  const n = Math.max(2, Math.round(Math.hypot(x2 - x1, y2 - y1) / 0.06)),
    a = Math.atan2(y2 - y1, x2 - x1);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n,
      x = x1 + (x2 - x1) * t,
      y = y1 + (y2 - y1) * t;
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.beginPath();
    if (i % 2) g.ellipse(0, 0, 0.036, 0.01, 0, 0, TAU);
    else g.ellipse(0, 0, 0.038, 0.022, 0, 0, TAU);
    g.strokeStyle = '#16171a';
    g.lineWidth = 0.022;
    g.stroke();
    g.strokeStyle = rust ? '#8a5a3a' : '#7a7e86';
    g.lineWidth = 0.011;
    g.stroke();
    g.restore();
  }
}
export function bone41(g, x1, y1, x2, y2, w, col) {
  col = col || '#e3dcc8';
  L(g, x1, y1, x2, y2, '#6d6450', w * 1.5);
  L(g, x1, y1, x2, y2, col, w);
  const a = Math.atan2(y2 - y1, x2 - x1) + Math.PI / 2,
    k = w * 0.55;
  for (const [x, y] of [
    [x1, y1],
    [x2, y2],
  ]) {
    g.fillStyle = mute(col);
    for (const s of [-1, 1]) {
      g.beginPath();
      g.arc(x + Math.cos(a) * k * s, y + Math.sin(a) * k * s, w * 0.72, 0, TAU);
      g.fill();
    }
  }
}
export function ell41(rx, ry, n, j, sd) {
  return Array.from({ length: n || 16 }, (_, i) => {
    const t = (i / (n || 16)) * TAU,
      k = 1 + (j || 0) * (hx(i, sd || 1) - 0.5);
    return [Math.cos(t) * rx * k, Math.sin(t) * ry * k];
  });
}
export const tr41 = (pts, x, y, a, s) =>
  pts.map(([px, py]) => {
    px *= s || 1;
    py *= s || 1;
    const c = Math.cos(a || 0),
      n = Math.sin(a || 0);
    return [x + px * c - py * n, y + px * n + py * c];
  });
export function leaves41(g, n, R, sd, pal) {
  pal = pal || ['#b06a2a', '#8a4a22', '#c9a23a', '#6f7a2a', '#9a5a2a'];
  for (let i = 0; i < n; i++) {
    const a = hx(i, sd) * TAU,
      r = Math.sqrt(hx(i, sd + 1)) * R,
      x = Math.cos(a) * r,
      y = Math.sin(a) * r,
      ang = hx(i, sd + 2) * TAU,
      s = 0.045 + hx(i, sd + 3) * 0.035;
    g.save();
    g.translate(x, y);
    g.rotate(ang);
    g.beginPath();
    g.ellipse(0, 0, s, s * 0.5, 0, 0, TAU);
    g.fillStyle = mute(pal[i % pal.length]);
    g.fill();
    g.strokeStyle = 'rgba(60,30,10,.5)';
    g.lineWidth = 0.006;
    g.beginPath();
    g.moveTo(-s, 0);
    g.lineTo(s, 0);
    g.stroke();
    g.restore();
  }
}
export function teeth41(g, x0, x1, y, h, n, col) {
  g.fillStyle = mute(col || '#f1ead6');
  g.strokeStyle = 'rgba(40,20,10,.6)';
  g.lineWidth = 0.008;
  for (let i = 0; i < n; i++) {
    const a = x0 + ((x1 - x0) * i) / n,
      b = x0 + ((x1 - x0) * (i + 1)) / n;
    g.beginPath();
    g.moveTo(a, y);
    g.lineTo((a + b) / 2, y + h * (0.8 + 0.3 * hx(i, n * 7)));
    g.lineTo(b, y);
    g.closePath();
    g.fill();
    g.stroke();
  }
}
/* small sprite cache for animated objects: the still parts are drawn once with the normal ink outline, then rotated or moved each frame */
export const SPR41 = new Map();
export function spr41(key, w, h, draw, res) {
  res = res || 128;
  let c = SPR41.get(key);
  if (c) return c;
  const pad = 0.35,
    W = Math.ceil((w + 2 * pad) * res),
    H = Math.ceil((h + 2 * pad) * res);
  const mk = () => {
    const k = newCanvas();
    k.width = W;
    k.height = H;
    return k;
  };
  const sv = [artVars.VAR, artVars.VSTR, artVars.NOGLOW];
  artVars.VAR = 0;
  artVars.VSTR = 0;
  const art = mk(),
    ag = art.getContext('2d');
  ag.setTransform(res, 0, 0, res, W / 2, H / 2);
  artVars.NOGLOW = true;
  draw(ag);
  artVars.NOGLOW = false;
  const out = mk(),
    og = out.getContext('2d'),
    t = (0.013 + 0.0085 * Math.sqrt(w * h)) * res;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU,
      b = 1 + 0.55 * Math.max(0, Math.cos(a - Math.PI / 4));
    og.drawImage(art, Math.cos(a) * t * b, Math.sin(a) * t * b);
  }
  og.globalCompositeOperation = 'source-in';
  og.fillStyle = INK;
  og.fillRect(0, 0, W, H);
  og.globalCompositeOperation = 'source-over';
  og.setTransform(res, 0, 0, res, W / 2, H / 2);
  draw(og);
  [artVars.VAR, artVars.VSTR, artVars.NOGLOW] = sv;
  c = { c: out, x: -W / 2 / res, y: -H / 2 / res, w: W / res, h: H / res };
  SPR41.set(key, c);
  return c;
}
export const blit41 = (g, s) => g.drawImage(s.c, s.x, s.y, s.w, s.h);
export function swirl41(g, r, col, t) {
  t = t || 0;
  if (artVars.NOGLOW) return;
  let gr = g.createRadialGradient(0, 0, 0, 0, 0, r);
  gr.addColorStop(0, 'rgba(8,4,16,.95)');
  gr.addColorStop(0.35, `rgba(${col},.85)`);
  gr.addColorStop(0.8, `rgba(${col},.35)`);
  gr.addColorStop(1, `rgba(${col},0)`);
  g.fillStyle = gr;
  g.beginPath();
  g.arc(0, 0, r, 0, TAU);
  g.fill();
  g.lineCap = 'round';
  for (let k = 0; k < 5; k++) {
    g.beginPath();
    for (let i = 0; i <= 30; i++) {
      const u = i / 30,
        a = (k / 5) * TAU + u * 3.4 + t,
        rr = r * (0.12 + u * 0.85);
      i ? g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    g.strokeStyle = `rgba(255,255,255,${0.28})`;
    g.lineWidth = r * 0.05;
    g.stroke();
    g.strokeStyle = `rgba(${col},.6)`;
    g.lineWidth = r * 0.1;
    g.globalAlpha = 0.4;
    g.stroke();
    g.globalAlpha = 1;
  }
}
export const ST41 = (o) => {
  for (const k in o) {
    V41_KEYS.push(k);
    STAMPS[k] = Object.assign({ noGen: 1 }, o[k]);
  }
};
/* ===== Dungeon & lairs ===== */
export function web41(g, anchors, rings, torn) {
  const c = 'rgba(238,236,228,.66)';
  g.lineCap = 'round';
  const sp = anchors.map(([x, y]) => ({ a: Math.atan2(y, x), x, y })).sort((p, q) => p.a - q.a),
    cut = (s) => torn && s.a > -0.2 && s.a < 1.5;
  g.strokeStyle = c;
  g.lineWidth = 0.016;
  g.beginPath();
  for (const s of sp) {
    g.moveTo(0, 0);
    const f = cut(s) ? 0.3 : 1;
    g.lineTo(s.x * f, s.y * f);
  }
  g.stroke();
  g.lineWidth = 0.011;
  g.beginPath();
  for (let r = 1; r <= rings; r++) {
    const f = (r / (rings + 1)) * (1 - 0.04 * Math.sin(r * 2.3));
    for (let i = 0; i < sp.length; i++) {
      const s = sp[i],
        q = sp[(i + 1) % sp.length];
      if (torn && f > 0.3 && (cut(s) || cut(q))) continue;
      const ax = s.x * f,
        ay = s.y * f,
        bx = q.x * f,
        by = q.y * f;
      g.moveTo(ax, ay);
      g.quadraticCurveTo(((ax + bx) / 2) * 0.9, ((ay + by) / 2) * 0.9, bx, by);
    }
  }
  g.stroke();
  if (torn) {
    g.lineWidth = 0.01;
    g.beginPath();
    for (let i = 0; i < 7; i++) {
      const a = hx(i, 740) * 1.6 - 0.2,
        r = 0.35 + hx(i, 741) * 0.5;
      g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      g.quadraticCurveTo(
        Math.cos(a) * (r + 0.1),
        Math.sin(a) * r + 0.15,
        Math.cos(a + 0.15) * (r + 0.05),
        Math.sin(a + 0.15) * (r + 0.05) + 0.25,
      );
    }
    g.stroke();
  }
  C(g, 0, 0, 0.035, 'rgba(238,236,228,.6)');
}
export function egg41(g, x, y, r, a, col, spot, st, sd) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  const ink = '#3a2a1a';
  if (st === 2) {
    for (let i = 0; i < 5; i++) {
      const ang = hx(i, sd) * TAU,
        d = r * (0.5 + hx(i, sd + 1) * 1.1),
        s = r * (0.25 + hx(i, sd + 2) * 0.25);
      P(
        g,
        tr41(
          [
            [-1, -0.6],
            [1, -0.8],
            [0.6, 0.9],
          ],
          Math.cos(ang) * d,
          Math.sin(ang) * d,
          ang,
          s,
        ),
        col,
        ink,
        0.012,
      );
    }
    blob(g, 0, 0, r * 0.75, sd + 5, '#e0a032', null);
    C(g, r * 0.1, -r * 0.05, r * 0.3, '#f0c040');
    g.restore();
    return;
  }
  P(g, ell41(r * 0.76, r, 18), col, ink, 0.018);
  if (spot)
    for (let i = 0; i < 7; i++)
      C(g, (hx(i, sd) - 0.5) * r * 1.1, (hx(i, sd + 1) - 0.5) * r * 1.5, r * (0.06 + hx(i, sd + 2) * 0.08), spot);
  if (st === 1) {
    const z = [];
    for (let i = 0; i <= 10; i++) {
      const t = (i / 10) * TAU;
      z.push([Math.cos(t) * r * (i % 2 ? 0.5 : 0.62), Math.sin(t) * r * (i % 2 ? 0.62 : 0.78) - r * 0.05]);
    }
    P(g, z, '#2a2018', 'rgba(40,30,20,.7)', 0.012);
    for (let i = 0; i < 3; i++)
      P(
        g,
        tr41(
          [
            [-1, -0.5],
            [1, -0.7],
            [0.4, 0.8],
          ],
          (hx(i, sd + 9) - 0.5) * r * 3,
          r * 1.3 + hx(i, sd + 8) * r * 0.4,
          hx(i, sd + 7) * 6,
          r * 0.2,
        ),
        col,
        ink,
        0.01,
      );
  } else {
    g.save();
    g.beginPath();
    g.ellipse(-r * 0.25, -r * 0.35, r * 0.18, r * 0.28, -0.4, 0, TAU);
    g.fillStyle = 'rgba(255,255,255,.35)';
    g.fill();
    g.restore();
  }
  g.restore();
}
export function nestRing41(g, bone) {
  if (bone) {
    C(g, 0, 0, 0.9, '#5a4a3a', '#2a2018', 0.035);
    C(g, 0, 0, 0.56, '#3a2e24');
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU + hx(i, 780) * 0.3,
        r = 0.58 + hx(i, 781) * 0.3,
        l = 0.16 + hx(i, 782) * 0.14,
        ta = a + Math.PI / 2 + (hx(i, 783) - 0.5) * 1.2;
      bone41(
        g,
        Math.cos(a) * r - Math.cos(ta) * l,
        Math.sin(a) * r - Math.sin(ta) * l,
        Math.cos(a) * r + Math.cos(ta) * l,
        Math.sin(a) * r + Math.sin(ta) * l,
        0.035,
        i % 3 ? '#d8d0bb' : '#c8bea4',
      );
    }
    for (const [x, y, an] of [
      [-0.62, -0.45, 0.6],
      [0.55, 0.52, -2.2],
    ]) {
      g.save();
      g.translate(x, y);
      g.rotate(an);
      P(
        g,
        [
          [-0.12, -0.13],
          [0.12, -0.13],
          [0.13, 0],
          [0.06, 0.16],
          [-0.06, 0.16],
          [-0.13, 0],
        ],
        '#e3dcc8',
        '#4a3a26',
        0.018,
      );
      C(g, -0.05, -0.02, 0.03, '#2a2018');
      C(g, 0.05, -0.02, 0.03, '#2a2018');
      g.restore();
    }
    return;
  }
  C(g, 0, 0, 0.92, '#8a6a3a', '#3a2a14', 0.035);
  C(g, 0, 0, 0.56, '#5a4024');
  g.lineCap = 'round';
  for (let i = 0; i < 170; i++) {
    const a = hx(i, 790) * TAU,
      r = 0.5 + hx(i, 791) * 0.44,
      ta = a + Math.PI / 2 + (hx(i, 792) - 0.5) * 0.9,
      l = 0.08 + hx(i, 793) * 0.1,
      x = Math.cos(a) * r,
      y = Math.sin(a) * r;
    g.strokeStyle = mute(['#c9a85a', '#a8843e', '#d8c070', '#8a6a34', '#b89a52'][i % 5]);
    g.lineWidth = 0.016;
    g.beginPath();
    g.moveTo(x - Math.cos(ta) * l, y - Math.sin(ta) * l);
    g.lineTo(x + Math.cos(ta) * l, y + Math.sin(ta) * l);
    g.stroke();
  }
  for (let i = 0; i < 30; i++) {
    const a = hx(i, 795) * TAU,
      r = Math.sqrt(hx(i, 796)) * 0.5;
    g.strokeStyle = mute('#c9a85a');
    g.lineWidth = 0.01;
    g.beginPath();
    g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    g.lineTo(Math.cos(a) * r + 0.06, Math.sin(a) * r + 0.02);
    g.stroke();
  }
}
export function spider41(g, x, y, s, a) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.strokeStyle = '#1e1a18';
  g.lineWidth = (0.008 * s) / 0.1;
  for (let i = 0; i < 4; i++)
    for (const k of [-1, 1]) {
      const an = -0.9 + i * 0.6;
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(k * s * 0.7, an * s * 0.6 - s * 0.2, k * s * 1.1, an * s * 0.9);
      g.stroke();
    }
  g.fillStyle = '#2a2420';
  g.beginPath();
  g.ellipse(0, s * 0.25, s * 0.32, s * 0.4, 0, 0, TAU);
  g.fill();
  g.beginPath();
  g.arc(0, -s * 0.2, s * 0.2, 0, TAU);
  g.fill();
  g.restore();
}
export function skull41(g, k) {
  const B = k === 0 ? '#efe9da' : '#e3dcc8',
    I = '#4a3a26',
    hole = '#2a2018';
  if (k === 0 || k === 4) {
    const s = k === 4 ? 1.25 : 1;
    g.save();
    g.scale(s, s);
    const horn = (sx) =>
      P(
        g,
        [
          [sx * 0.15, -0.2],
          [sx * 0.28, -0.27],
          [sx * 0.42, -0.3],
          [sx * 0.48, -0.42],
          [sx * 0.44, -0.47],
          [sx * 0.38, -0.36],
          [sx * 0.27, -0.33],
          [sx * 0.16, -0.28],
        ],
        '#d8ccb0',
        I,
        0.016,
      );
    horn(1);
    horn(-1);
    if (k === 4) {
      for (const sx of [-1, 1])
        P(
          g,
          [
            [sx * 0.12, -0.28],
            [sx * 0.16, -0.48],
            [sx * 0.1, -0.6],
            [sx * 0.06, -0.45],
            [sx * 0.05, -0.3],
          ],
          '#4a4038',
          I,
          0.016,
        );
    }
    P(
      g,
      [
        [-0.2, -0.28],
        [0.2, -0.28],
        [0.22, -0.05],
        [0.13, 0.14],
        [0.09, 0.4],
        [-0.09, 0.4],
        [-0.13, 0.14],
        [-0.22, -0.05],
      ],
      k === 4 ? '#cfc6ae' : B,
      I,
      0.022,
    );
    for (const sx of [-1, 1]) {
      C(g, sx * 0.1, -0.06, 0.06, hole);
      C(g, sx * 0.035, 0.33, 0.025, hole);
    }
    L(g, 0, -0.26, 0, -0.12, 'rgba(90,70,40,.5)', 0.01);
    if (k === 4) {
      L(g, -0.05, -0.2, 0.05, 0.1, 'rgba(40,30,20,.7)', 0.012);
      for (let i = 0; i < 4; i++)
        P(
          g,
          [
            [-0.08 + i * 0.05, 0.4],
            [-0.06 + i * 0.05, 0.5],
            [-0.04 + i * 0.05, 0.4],
          ],
          '#f1ead6',
          null,
        );
    }
    g.restore();
    return;
  }
  if (k === 1) {
    g.lineCap = 'round';
    for (const sx of [-1, 1]) {
      const st = [
        [sx * 0.12, -0.18],
        [sx * 0.3, -0.35],
        [sx * 0.38, -0.5],
      ];
      L(g, st[0][0], st[0][1], st[1][0], st[1][1], '#8a6a44', 0.035);
      L(g, st[1][0], st[1][1], st[2][0], st[2][1], '#8a6a44', 0.03);
      L(g, sx * 0.22, -0.27, sx * 0.42, -0.25, '#8a6a44', 0.025);
      L(g, sx * 0.33, -0.43, sx * 0.48, -0.42, '#8a6a44', 0.02);
      L(g, sx * 0.3, -0.35, sx * 0.24, -0.5, '#8a6a44', 0.02);
    }
    P(
      g,
      [
        [-0.14, -0.2],
        [0.14, -0.2],
        [0.15, 0],
        [0.07, 0.12],
        [0.05, 0.38],
        [-0.05, 0.38],
        [-0.07, 0.12],
        [-0.15, 0],
      ],
      B,
      I,
      0.02,
    );
    for (const sx of [-1, 1]) {
      C(g, sx * 0.085, -0.04, 0.045, hole);
      C(g, sx * 0.025, 0.32, 0.018, hole);
    }
    return;
  }
  if (k === 2) {
    P(
      g,
      [
        [-0.17, -0.3],
        [0.17, -0.3],
        [0.2, -0.08],
        [0.1, 0.1],
        [0.07, 0.42],
        [-0.07, 0.42],
        [-0.1, 0.1],
        [-0.2, -0.08],
      ],
      B,
      I,
      0.02,
    );
    for (const sx of [-1, 1]) {
      P(
        g,
        [
          [sx * 0.17, -0.12],
          [sx * 0.28, -0.02],
          [sx * 0.18, 0.05],
        ],
        B,
        I,
        0.016,
      );
      C(g, sx * 0.09, -0.05, 0.05, hole);
      C(g, sx * 0.025, 0.36, 0.02, hole);
      P(
        g,
        [
          [sx * 0.07, 0.3],
          [sx * 0.1, 0.38],
          [sx * 0.065, 0.4],
        ],
        '#f6f0de',
        I,
        0.008,
      );
    }
    L(g, 0, -0.29, 0, -0.1, 'rgba(90,70,40,.5)', 0.012);
    return;
  }
  // ram: curled horns
  for (const sx of [-1, 1]) {
    g.beginPath();
    for (let i = 0; i <= 24; i++) {
      const u = i / 24,
        a = u * 5.2,
        r = 0.2 * (1 - u * 0.7);
      const x = sx * (0.22 + Math.cos(a) * r * 1.1),
        y = -0.1 + Math.sin(a) * r;
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.strokeStyle = INK;
    g.lineWidth = 0.09;
    g.lineCap = 'round';
    g.stroke();
    g.strokeStyle = mute('#c8b896');
    g.lineWidth = 0.065;
    g.stroke();
    g.strokeStyle = 'rgba(90,70,40,.5)';
    g.lineWidth = 0.01;
    g.setLineDash([0.012, 0.02]);
    g.stroke();
    g.setLineDash([]);
  }
  P(
    g,
    [
      [-0.15, -0.26],
      [0.15, -0.26],
      [0.17, -0.04],
      [0.1, 0.13],
      [0.07, 0.38],
      [-0.07, 0.38],
      [-0.1, 0.13],
      [-0.17, -0.04],
    ],
    B,
    I,
    0.02,
  );
  for (const sx of [-1, 1]) {
    C(g, sx * 0.085, -0.05, 0.05, hole);
    C(g, sx * 0.025, 0.32, 0.02, hole);
  }
}
export function bonePile41(g, v) {
  if (v === 1) {
    bone41(g, -0.42, 0, 0.42, 0, 0.05);
    for (let i = 0; i < 7; i++) {
      const x = -0.3 + i * 0.1,
        c = Math.min(1, 1.4 - Math.abs(x) * 2);
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(x, 0);
        g.quadraticCurveTo(x + 0.06, s * 0.22 * c, x - 0.02, s * 0.34 * c);
        g.strokeStyle = INK;
        g.lineWidth = 0.04;
        g.lineCap = 'round';
        g.stroke();
        g.strokeStyle = mute('#e3dcc8');
        g.lineWidth = 0.026;
        g.stroke();
      }
    }
    C(g, 0.42, 0, 0.06, '#d8d0bb', INK, 0.015);
    return;
  }
  if (v === 3) {
    for (let k = 0; k < 3; k++) {
      g.save();
      g.translate([-0.2, 0.2, 0][k], [-0.18, -0.05, 0.25][k]);
      g.rotate(k * 2.1);
      L(g, -0.12, 0, 0.12, 0, '#e3dcc8', 0.014);
      for (let i = 0; i < 5; i++) L(g, -0.08 + i * 0.04, -0.04, -0.08 + i * 0.04, 0.04, '#e3dcc8', 0.008);
      P(
        g,
        [
          [0.12, -0.03],
          [0.2, 0],
          [0.12, 0.03],
        ],
        '#e3dcc8',
        INK,
        0.008,
      );
      L(g, -0.12, 0, -0.25, 0.04, '#d8d0bb', 0.006);
      g.restore();
    }
    return;
  }
  const list =
    v === 2
      ? [
          [-0.3, -0.1, 0.25, 0.2, 0.05],
          [-0.2, 0.2, 0.3, -0.15, 0.045],
          [0, -0.3, 0.1, 0.3, 0.04],
        ]
      : [
          [-0.35, -0.15, 0.1, -0.3, 0.04],
          [0.05, 0.1, 0.38, 0.25, 0.045],
          [-0.3, 0.25, -0.05, 0.15, 0.03],
          [0.15, -0.25, 0.3, -0.05, 0.03],
          [-0.1, -0.02, 0.05, 0.05, 0.025],
        ];
  for (const [a, b, c, d, w] of list) bone41(g, a, b, c, d, w);
  if (v === 2) {
    for (const [x, y] of [
      [0.32, 0.24],
      [-0.28, -0.18],
    ])
      P(
        g,
        [
          [x - 0.05, y - 0.04],
          [x + 0.05, y - 0.04],
          [x + 0.06, y + 0.05],
          [x - 0.06, y + 0.05],
        ],
        '#3a3028',
        INK,
        0.012,
      );
    for (let i = 0; i < 6; i++)
      L(
        g,
        -0.2 + i * 0.07,
        -0.05 + hx(i, 808) * 0.1,
        -0.17 + i * 0.07,
        -0.01 + hx(i, 808) * 0.1,
        'rgba(60,40,20,.6)',
        0.008,
      );
  }
}
