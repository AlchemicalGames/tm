// Stamp art: ships and open water, roofs, volcanic caves, sewers, forest.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import './battle-castle-2.js'; // load order: this file's code runs after the one before it, as in v63
import { artVars } from '../kit/art-vars.js';
import { TAU, mulberry } from '../../terrain/art/texture-kit.js';
import { C, INK, L, P, RR, mute, tracePts } from '../kit/draw.js';
import { hx } from './core-set.js';
import { fixed } from './cabin-town.js';
import { blob } from './wear-details.js';

/* ---------- v14: ships & open water, roofs (slate, hipped, L, T, cone), volcanic caves, sewers, forest & road extras ---------- */
export const PLANK14 = ['#a47a4a', '#9a7044', '#ae8452'];
export const HULL_D = '#5a3a20';
export const CANVAS = '#e6dcc0';
export const SLATE = '#5d6670';
// ring of white foam where something sits in water
export const foamRing = (g, rx, ry, sd, n) =>
  fixed(() => {
    if (artVars.NOGLOW) return;
    for (let k = 0; k < (n || 3); k++) {
      const f = 1 + k * 0.13;
      g.beginPath();
      for (let i = 0; i <= 40; i++) {
        const a = (i / 40) * TAU,
          w = 1 + 0.07 * Math.sin(a * 5 + sd + k) + 0.04 * Math.sin(a * 11 + sd * 2);
        const x = Math.cos(a) * rx * f * w,
          y = Math.sin(a) * ry * f * w;
        i ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.strokeStyle = `rgba(255,255,255,${0.62 - k * 0.17})`;
      g.lineWidth = 0.035 - k * 0.008;
      g.stroke();
    }
    for (let i = 0; i < 12; i++) {
      const a = hx(i, sd) * TAU;
      blob(
        g,
        Math.cos(a) * rx * 1.05,
        Math.sin(a) * ry * 1.05,
        0.04 + hx(i, sd + 1) * 0.03,
        sd + i,
        'rgba(255,255,255,.6)',
      );
    }
  });
/* ship hull: bow points to −y, flat stern at +y. hw(y) gives the half-width of the deck at y. */
export function hullHW(L, W) {
  const yb = -L / 2,
    yf = -L / 2 + L * 0.32,
    ys = L / 2;
  return (y) => {
    if (y < yf) {
      const t = (yf - y) / (yf - yb);
      return W * Math.sqrt(Math.max(0, 1 - t * t));
    }
    if (y > L / 2 - L * 0.22) {
      const t = (y - (L / 2 - L * 0.22)) / (L * 0.22);
      return W * (1 - 0.16 * t * t);
    }
    return W;
  };
}
export function hullPts(L, W, inset) {
  const hw = hullHW(L, W),
    pts = [],
    n = 40,
    y0 = -L / 2 + inset * 1.6,
    y1 = L / 2 - inset;
  for (let i = 0; i <= n; i++) {
    const y = y0 + ((y1 - y0) * i) / n;
    pts.push([Math.max(0, hw(y) - inset), y]);
  }
  return pts.concat(
    pts
      .slice()
      .reverse()
      .map(([x, y]) => [-x, y]),
  );
}
export function shipHull(g, Ln, W, deckCol, burnt) {
  const outer = hullPts(Ln, W, 0),
    inner = hullPts(Ln, W, 0.16);
  fixed(() => {
    P(g, outer, burnt ? '#3a2a20' : HULL_D, INK, 0.05);
    P(g, inner, deckCol || PLANK14[0], null);
    g.save();
    tracePts(g, inner, true);
    g.clip();
    for (let x = -W; x < W; x += 0.2) {
      L(g, x, -Ln / 2, x, Ln / 2, 'rgba(60,35,15,.42)', 0.012);
      for (let y = -Ln / 2 + hx(Math.round(x * 10), 1400) * 1.2; y < Ln / 2; y += 1.3)
        L(g, x, y, x + 0.2, y, 'rgba(60,35,15,.4)', 0.01);
    }
    g.restore();
    P(g, inner, null, 'rgba(40,22,8,.7)', 0.02);
    const hw = hullHW(Ln, W);
    for (let y = -Ln / 2 + Ln * 0.2; y < Ln / 2 - 0.3; y += 0.55) {
      const x = hw(y) - 0.08;
      C(g, x, y, 0.035, '#3a240f');
      C(g, -x, y, 0.035, '#3a240f');
    }
  });
}
export function mastAt(g, y, span, mode, sd) {
  fixed(() => {
    if (mode !== 'broken') {
      for (const s of [-1, 1]) {
        L(g, s * span * 0.48, y, s * span * 0.43, y + 0.9, 'rgba(40,30,20,.6)', 0.012);
        L(g, s * span * 0.48, y, s * span * 0.43, y - 0.6, 'rgba(40,30,20,.5)', 0.012);
      }
    }
    if (mode === 'set') {
      g.beginPath();
      g.moveTo(-span / 2, y);
      g.quadraticCurveTo(0, y + 0.55, span / 2, y);
      g.lineTo((span / 2) * 0.88, y + 0.35);
      g.quadraticCurveTo(0, y + 0.95, (-span / 2) * 0.88, y + 0.35);
      g.closePath();
      g.fillStyle = mute(CANVAS);
      g.fill();
      g.strokeStyle = INK;
      g.lineWidth = 0.03;
      g.stroke();
      for (const f of [-0.25, 0.25]) L(g, span * f, y + 0.22, span * f * 0.9, y + 0.7, 'rgba(120,100,70,.4)', 0.012);
    }
    if (mode !== 'broken') {
      RR(g, -span / 2, y - 0.06, span, 0.12, 0.05, '#6b4524', INK, 0.025);
      if (mode === 'furled')
        for (let i = 0; i < 9; i++) {
          const x = -span / 2 + 0.2 + (i * (span - 0.4)) / 8;
          C(g, x, y + 0.02, 0.08, CANVAS, INK, 0.012);
        }
    }
    C(g, 0, y, 0.2, '#5a3a1e', INK, 0.03);
    C(g, 0, y, 0.12, '#7a5530', INK, 0.015);
    C(g, -0.05, y - 0.05, 0.04, 'rgba(255,255,255,.25)');
  });
}
export const shipWheel = (g, x, y, r) => {
  g.save();
  g.translate(x, y);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    L(g, Math.cos(a) * r * 0.3, Math.sin(a) * r * 0.3, Math.cos(a) * r * 1.25, Math.sin(a) * r * 1.25, '#6b4524', 0.03);
    C(g, Math.cos(a) * r * 1.3, Math.sin(a) * r * 1.3, 0.03, '#5a3a1e', INK, 0.01);
  }
  C(g, 0, 0, r, null, '#6b4524', 0.05);
  C(g, 0, 0, r, null, INK, 0.012);
  C(g, 0, 0, r * 0.3, '#8a5c32', INK, 0.015);
  g.restore();
};
export const grate = (g, x, y, w, h) => {
  RR(g, x - w / 2, y - h / 2, w, h, 0.03, '#5a3a1e', INK, 0.03);
  RR(g, x - w / 2 + 0.08, y - h / 2 + 0.08, w - 0.16, h - 0.16, 0, '#1a1210');
  for (let i = 1; i < 6; i++) {
    L(
      g,
      x - w / 2 + 0.08 + (i * (w - 0.16)) / 6,
      y - h / 2 + 0.08,
      x - w / 2 + 0.08 + (i * (w - 0.16)) / 6,
      y + h / 2 - 0.08,
      '#7a5530',
      0.035,
    );
    L(
      g,
      x - w / 2 + 0.08,
      y - h / 2 + 0.08 + (i * (h - 0.16)) / 6,
      x + w / 2 - 0.08,
      y - h / 2 + 0.08 + (i * (h - 0.16)) / 6,
      '#7a5530',
      0.035,
    );
  }
};
export const cannonAt = (g, x, y, a, burst) => {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  RR(g, -0.2, -0.16, 0.4, 0.42, 0.04, '#6b4524', INK, 0.02);
  for (const s of [-1, 1]) C(g, s * 0.2, 0.1, 0.07, '#4a2e14', INK, 0.012);
  RR(g, -0.08, -0.5, 0.16, 0.62, 0.06, burst ? '#3a3a3c' : '#2f3236', INK, 0.02);
  C(g, 0, 0.14, 0.07, '#2f3236', INK, 0.012);
  if (burst) {
    P(
      g,
      [
        [-0.1, -0.5],
        [-0.02, -0.38],
        [0.06, -0.52],
        [0.12, -0.36],
        [-0.12, -0.36],
      ],
      '#1a1a1c',
      INK,
      0.012,
    );
  } else L(g, 0, -0.46, 0, 0.05, 'rgba(255,255,255,.25)', 0.015);
  g.restore();
};
export const coil = (g, x, y, r) => {
  for (let k = 0; k < 3; k++) C(g, x, y, r - k * r * 0.28, null, '#c8b080', 0.035);
  C(g, x, y, r, null, INK, 0.01);
  L(g, x + r, y, x + r + 0.12, y + 0.1, '#c8b080', 0.03);
};
/* ---------- roofs ---------- */
export const ROOFMAT = {
  slate: { c: '#5d6670', rh: 0.15, tw: 0.22, ink: 'rgba(18,22,30,.6)', hi: '#7a848e' },
  shingle: { c: '#8a4a36', rh: 0.13, tw: 0.18, ink: 'rgba(40,18,10,.55)', hi: '#a2604a' },
  thatch: { c: '#c9a95e', rh: 0.24, tw: 0, ink: 'rgba(90,60,20,.5)', hi: '#dcc07a' },
  shake: { c: '#8a6a48', rh: 0.2, tw: 0.13, ink: 'rgba(50,30,15,.55)', hi: '#a2825c' },
};
export function roofFacet(g, pts, mat, dir, sd) {
  const M = ROOFMAT[mat],
    dx = dir[0],
    dy = dir[1],
    tx = -dy,
    ty = dx;
  let s0 = 1e9,
    s1 = -1e9;
  for (const [x, y] of pts) {
    const s = x * dx + y * dy;
    s0 = Math.min(s0, s);
    s1 = Math.max(s1, s);
  }
  tracePts(g, pts, true);
  g.fillStyle = mute(M.c);
  g.fill();
  g.save();
  g.clip();
  g.lineCap = 'round';
  const R = mulberry(sd * 131 + 7);
  let j = 0;
  for (let s = s1; s > s0 - 0.01; s -= M.rh, j++) {
    const ax = dx * s,
      ay = dy * s;
    if (mat === 'thatch') {
      g.strokeStyle = M.ink;
      g.lineWidth = 0.018;
      g.beginPath();
      for (let u = -4; u <= 4; u += 0.1) {
        const w = 0.025 * Math.sin(u * 9 + j);
        const x = ax + tx * u + dx * w,
          y = ay + ty * u + dy * w;
        u > -4 ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.stroke();
      g.strokeStyle = 'rgba(110,80,30,.4)';
      g.lineWidth = 0.01;
      g.beginPath();
      for (let k = 0; k < 60; k++) {
        const u = -3 + R() * 6,
          o = R() * M.rh;
        g.moveTo(ax + tx * u - dx * o, ay + ty * u - dy * o);
        g.lineTo(ax + tx * u - dx * (o - 0.09), ay + ty * u - dy * (o - 0.09));
      }
      g.stroke();
      continue;
    }
    g.strokeStyle = M.ink;
    g.lineWidth = 0.016;
    g.beginPath();
    g.moveTo(ax - tx * 4, ay - ty * 4);
    g.lineTo(ax + tx * 4, ay + ty * 4);
    g.stroke();
    g.lineWidth = 0.011;
    g.beginPath();
    const off = ((j % 2) * M.tw) / 2;
    for (let u = -4 + off; u < 4; u += M.tw * (0.8 + R() * 0.4)) {
      g.moveTo(ax + tx * u, ay + ty * u);
      g.lineTo(ax + tx * u - dx * M.rh, ay + ty * u - dy * M.rh);
      if (R() < 0.1) {
        const c = mute(R() < 0.5 ? M.hi : '#3a3f46');
        g.save();
        g.fillStyle = c;
        g.globalAlpha = 0.45;
        g.beginPath();
        g.moveTo(ax + tx * u, ay + ty * u);
        g.lineTo(ax + tx * (u + M.tw * 0.8), ay + ty * (u + M.tw * 0.8));
        g.lineTo(ax + tx * (u + M.tw * 0.8) - dx * M.rh, ay + ty * (u + M.tw * 0.8) - dy * M.rh);
        g.lineTo(ax + tx * u - dx * M.rh, ay + ty * u - dy * M.rh);
        g.fill();
        g.restore();
      }
    }
    g.stroke();
  }
  // light from the top-left: facets facing it are lit, the others shaded
  const sh = dx * -0.6 + dy * -0.8;
  g.fillStyle = sh > 0 ? `rgba(255,246,220,${0.16 * sh})` : `rgba(28,20,44,${0.34 * -sh})`;
  g.fillRect(-5, -5, 10, 10);
  g.restore();
  P(g, pts, null, INK, 0.03);
}
export const ridge = (g, pts, mat) => {
  const c = mat === 'thatch' ? '#8a6a32' : mat === 'slate' ? '#3e454e' : mat === 'shake' ? '#5a4028' : '#4a2418';
  for (let i = 0; i < pts.length - 1; i++) {
    L(g, ...pts[i], ...pts[i + 1], INK, 0.075);
    L(g, ...pts[i], ...pts[i + 1], c, 0.045);
  }
};
export const chimneyAt = (g, x, y, brick, smoke) => {
  RR(g, x - 0.17, y - 0.17, 0.34, 0.34, 0.02, brick ? '#9a5040' : '#7d786f', INK, 0.025);
  if (brick) {
    L(g, x - 0.17, y, x + 0.17, y, 'rgba(235,205,180,.5)', 0.01);
    L(g, x, y - 0.17, x, y, 'rgba(235,205,180,.5)', 0.01);
  }
  RR(g, x - 0.09, y - 0.09, 0.18, 0.18, 0.02, '#1a1716');
  if (smoke)
    fixed(() => {
      for (let i = 0; i < 4; i++)
        blob(
          g,
          x + 0.12 + i * 0.12,
          y - 0.12 - i * 0.14,
          0.07 + i * 0.035,
          1500 + i,
          `rgba(200,200,210,${0.42 - i * 0.07})`,
        );
    });
};
export const RMATS = ['slate', 'slate', 'shingle', 'shingle', 'thatch', 'shake'];
export function roofSet(g, facets, ridges, chims) {
  const mat = RMATS[artVars.VAR % 6];
  fixed(() => {
    facets.forEach(([pts, dir], i) => roofFacet(g, pts, mat, dir, i + artVars.VAR * 9));
    ridges.forEach((r) => ridge(g, r, mat));
    if ((artVars.VAR % 2 && artVars.VAR < 4) || artVars.VAR === 5)
      chims.forEach(([x, y]) => chimneyAt(g, x, y, mat === 'shingle', false));
  });
}
export function coneRoof(g, r, mat, sd) {
  const M = ROOFMAT[mat];
  fixed(() => {
    C(g, 0, 0, r, M.c, INK, 0.04);
    g.save();
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    g.clip();
    for (let k = 1; k * M.rh < r; k++) {
      const rr = r - k * M.rh;
      if (mat === 'thatch') {
        for (let i = 0; i < 40 * rr; i++) {
          const a = hx(i + k * 50, sd) * TAU,
            d = rr + hx(i, sd + 1) * M.rh;
          L(
            g,
            Math.cos(a) * d,
            Math.sin(a) * d,
            Math.cos(a) * (d - 0.1),
            Math.sin(a) * (d - 0.1),
            'rgba(110,80,30,.45)',
            0.01,
          );
        }
      }
      C(g, 0, 0, rr, null, M.ink, 0.015);
      if (M.tw) {
        const n = Math.max(6, Math.round((TAU * (rr + M.rh)) / M.tw));
        for (let i = 0; i < n; i++) {
          const a = ((i + (k % 2) * 0.5) / n) * TAU;
          L(g, Math.cos(a) * rr, Math.sin(a) * rr, Math.cos(a) * (rr + M.rh), Math.sin(a) * (rr + M.rh), M.ink, 0.01);
        }
      }
    }
    const gr = g.createLinearGradient(-r, -r, r, r);
    gr.addColorStop(0, 'rgba(255,246,220,.2)');
    gr.addColorStop(0.5, 'rgba(0,0,0,0)');
    gr.addColorStop(1, 'rgba(28,20,44,.38)');
    g.fillStyle = gr;
    g.fillRect(-r, -r, 2 * r, 2 * r);
    g.restore();
    C(g, 0, 0, r, null, INK, 0.04);
    C(g, 0, 0, 0.1, mat === 'thatch' ? '#8a6a32' : '#3e454e', INK, 0.02);
  });
}
export const stake = (g, x, y, a, l, c) => {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  P(
    g,
    [
      [-0.045, 0],
      [l - 0.07, -0.045],
      [l, 0],
      [l - 0.07, 0.045],
      [-0.045, 0],
    ],
    c || '#8a6a44',
    INK,
    0.015,
  );
  L(g, 0, 0, l - 0.08, 0, 'rgba(60,35,15,.35)', 0.008);
  g.restore();
};
export const lavaBlob = (g, x, y, r, sd, sq) =>
  fixed(() => {
    blob(g, x, y, r * 1.18, sd, '#2a1a18', INK, 0.03, sq);
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, '#ffe27a');
    gr.addColorStop(0.45, '#f59a2a');
    gr.addColorStop(0.85, '#c8401a');
    gr.addColorStop(1, '#7a2010');
    blob(g, x, y, r, sd, gr, null, 0, sq);
    for (let i = 0; i < 5; i++) {
      const a = hx(i, sd + 3) * TAU,
        d = hx(i, sd + 4) * r * 0.6;
      blob(g, x + Math.cos(a) * d, y + Math.sin(a) * d * (sq || 1), r * 0.18, sd + i + 9, 'rgba(60,20,12,.55)');
    }
  });
