// Helpers for painting the tileable ground textures: seeded random, speckles, tiles, bonds, paint and recolour.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import { artVars } from '../../stamps/kit/art-vars.js';

export const CELL = 60;
// world units per grid cell (60px cell = 32×18 grid at 1920×1080)
export const TEX_PX = 512;
export const TEX_WORLD = CELL * 4;
export const TAU = Math.PI * 2;
export function mulberry(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/* ---------- Procedural terrain textures (tileable, 4 cells per tile) ---------- */
export function wrap(S, x, y, r, cb) {
  for (const dx of [-S, 0, S])
    for (const dy of [-S, 0, S]) {
      const X = x + dx,
        Y = y + dy;
      if (X + r < 0 || Y + r < 0 || X - r > S || Y - r > S) continue;
      cb(X, Y);
    }
}
export function speckle(g, R, S, n, cols, r0, r1, a) {
  g.globalAlpha = a;
  for (let i = 0; i < n; i++) {
    const x = R() * S,
      y = R() * S,
      r = r0 + R() * (r1 - r0);
    g.fillStyle = cols[(R() * cols.length) | 0];
    wrap(S, x, y, r, (X, Y) => {
      g.beginPath();
      g.arc(X, Y, r, 0, TAU);
      g.fill();
    });
  }
  g.globalAlpha = 1;
}
export const TINK = 'rgba(74,34,22,';
export function ticks(g, R, S, n, col, len) {
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = R() * S,
      y = R() * S,
      l = len * (0.6 + R() * 0.6),
      c = col[(R() * col.length) | 0];
    g.strokeStyle = c;
    g.lineWidth = 2;
    wrap(S, x, y, l * 1.5, (X, Y) => {
      g.beginPath();
      g.moveTo(X - l * 0.45, Y - l);
      g.lineTo(X, Y);
      g.lineTo(X + l * 0.5, Y - l * 1.1);
      g.moveTo(X + l * 0.05, Y);
      g.lineTo(X + l * 0.1, Y - l * 1.2);
      g.stroke();
    });
  }
}
export function scratches(g, R, S, n, col, l0, l1, lw) {
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = R() * S,
      y = R() * S,
      l = l0 + R() * (l1 - l0),
      a = (R() - 0.5) * 0.6,
      bend = (R() - 0.5) * 8;
    g.strokeStyle = col;
    g.lineWidth = lw;
    wrap(S, x, y, l, (X, Y) => {
      g.beginPath();
      g.moveTo(X - (Math.cos(a) * l) / 2, Y - (Math.sin(a) * l) / 2);
      g.quadraticCurveTo(X, Y + bend, X + (Math.cos(a) * l) / 2, Y + (Math.sin(a) * l) / 2);
      g.stroke();
    });
  }
}
/* Grid-aligned stone floor: every grid line falls on a wide mortar joint (texture = 4 cells, so S/4 = one cell).
   split = [chance of 2 halves, 4 quarters, half + 2 quarters]; the rest are whole one-cell stones. Joints inside a cell are thinner. */
export function gridTiles(g, R, S, mortar, cols, gap, rad, split, crack) {
  g.fillStyle = mortar;
  g.fillRect(0, 0, S, S);
  const c = S / 4,
    gi = gap * 0.45;
  split = split || [0, 0, 0];
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 4; i++) {
      const r = R(),
        v = R() < 0.5;
      let parts;
      if (r < split[0])
        parts = v
          ? [
              [0, 0, 0.5, 1],
              [0.5, 0, 0.5, 1],
            ]
          : [
              [0, 0, 1, 0.5],
              [0, 0.5, 1, 0.5],
            ];
      else if (r < split[0] + split[1])
        parts = [
          [0, 0, 0.5, 0.5],
          [0.5, 0, 0.5, 0.5],
          [0, 0.5, 0.5, 0.5],
          [0.5, 0.5, 0.5, 0.5],
        ];
      else if (r < split[0] + split[1] + split[2]) {
        const a = R() < 0.5;
        parts = v
          ? a
            ? [
                [0, 0, 0.5, 1],
                [0.5, 0, 0.5, 0.5],
                [0.5, 0.5, 0.5, 0.5],
              ]
            : [
                [0.5, 0, 0.5, 1],
                [0, 0, 0.5, 0.5],
                [0, 0.5, 0.5, 0.5],
              ]
          : a
            ? [
                [0, 0, 1, 0.5],
                [0, 0.5, 0.5, 0.5],
                [0.5, 0.5, 0.5, 0.5],
              ]
            : [
                [0, 0.5, 1, 0.5],
                [0, 0, 0.5, 0.5],
                [0.5, 0, 0.5, 0.5],
              ];
      } else parts = [[0, 0, 1, 1]];
      for (const [px, py, pw, ph] of parts) {
        const l = px === 0 ? gap : gi,
          t = py === 0 ? gap : gi,
          rr = px + pw >= 1 ? gap : gi,
          b = py + ph >= 1 ? gap : gi,
          x = i * c + px * c + l + R() * 1.5,
          y = j * c + py * c + t + R() * 1.5,
          w = pw * c - l - rr - R() * 1.5,
          h = ph * c - t - b - R() * 1.5,
          col = cols[(R() * cols.length) | 0];
        g.beginPath();
        g.roundRect(x, y, w, h, rad);
        g.fillStyle = col;
        g.fill();
        const gr = g.createLinearGradient(x, y, x + w, y + h);
        gr.addColorStop(0, 'rgba(255,250,225,.25)');
        gr.addColorStop(1, 'rgba(60,30,40,.22)');
        g.fillStyle = gr;
        g.fill();
        g.strokeStyle = TINK + '.85)';
        g.lineWidth = 3;
        g.stroke();
        if (R() < (crack ?? 0.35)) {
          g.lineWidth = 1.5;
          g.beginPath();
          const cx = x + w * (0.2 + R() * 0.6),
            cy = y + h * (0.2 + R() * 0.6);
          g.moveTo(cx, cy);
          g.lineTo(cx + (R() - 0.5) * 26, cy + (R() - 0.5) * 26);
          g.lineTo(cx + (R() - 0.5) * 40, cy + (R() - 0.5) * 40);
          g.stroke();
        }
        g.save();
        g.beginPath();
        g.roundRect(x, y, w, h, rad);
        g.clip();
        g.strokeStyle = TINK + '.28)';
        g.lineWidth = 1.3;
        g.beginPath();
        for (let k = 0; k < 5; k++) {
          const o = w * 0.55 + k * 6;
          g.moveTo(x + o, y + h);
          g.lineTo(x + w, y + h - (w - o));
        }
        g.stroke();
        g.restore();
      }
    }
}
/* Running-bond rows that still meet the grid: n stones per cell per row; odd rows go half, n−1 whole, half, so every grid line is a joint.
   Returns [x,w] spans in texture px across the whole tile (4 cells). */
export function bondSegs(S, n, odd) {
  const c = S / 4,
    u = c / n,
    out = [];
  for (let i = 0; i < 4; i++) {
    const x0 = i * c;
    if (!odd) for (let k = 0; k < n; k++) out.push([x0 + k * u, u]);
    else {
      out.push([x0, u / 2]);
      for (let k = 0; k < n - 1; k++) out.push([x0 + u / 2 + k * u, u]);
      out.push([x0 + c - u / 2, u / 2]);
    }
  }
  return out;
}
export function bondTiles(g, R, S, mortar, cols, n, gap, rad) {
  g.fillStyle = mortar;
  g.fillRect(0, 0, S, S);
  const rows = n * 4,
    h = S / rows;
  for (let j = 0; j < rows; j++)
    for (const [sx, sw] of bondSegs(S, n, j % 2)) {
      const x = sx + gap + R() * 0.8,
        y = j * h + gap + R() * 0.8,
        w = sw - gap * 2 - R() * 0.8,
        hh = h - gap * 2 - R() * 0.8,
        col = cols[(R() * cols.length) | 0];
      g.beginPath();
      g.roundRect(x, y, w, hh, rad);
      g.fillStyle = col;
      g.fill();
      const gr = g.createLinearGradient(x, y, x + w, y + hh);
      gr.addColorStop(0, 'rgba(255,250,225,.25)');
      gr.addColorStop(1, 'rgba(60,30,40,.22)');
      g.fillStyle = gr;
      g.fill();
      g.strokeStyle = TINK + '.85)';
      g.lineWidth = 2.5;
      g.stroke();
    }
}
/* A small watercolour paint box. Every colour is pulled toward the nearest paint (matched at the same lightness),
   then softened toward a warm grey. Greys stay grey. */
export const PAINTS = [
  [201, 154, 69],
  [185, 120, 60],
  [142, 74, 44],
  [94, 64, 48],
  [111, 138, 58],
  [122, 122, 58],
  [168, 162, 72],
  [79, 122, 90],
  [95, 156, 184],
  [77, 95, 154],
  [78, 85, 96],
  [156, 58, 62],
  [184, 85, 58],
  [227, 207, 148],
  [118, 104, 142],
];
export function paintMap(r, g, b) {
  const mx = Math.max(r, g, b),
    mn = Math.min(r, g, b),
    sat = mx ? (mx - mn) / mx : 0,
    L = r * 0.3 + g * 0.59 + b * 0.11;
  let best = null,
    bd = 1e12;
  for (const q of PAINTS) {
    const k = L / (q[0] * 0.3 + q[1] * 0.59 + q[2] * 0.11),
      t = [q[0] * k, q[1] * k, q[2] * k],
      d = (t[0] - r) ** 2 + (t[1] - g) ** 2 + (t[2] - b) ** 2;
    if (d < bd) {
      bd = d;
      best = t;
    }
  }
  const m = 0.55 * Math.min(1, sat / 0.25);
  r = r * (1 - m) + best[0] * m;
  g = g * (1 - m) + best[1] * m;
  b = b * (1 - m) + best[2] * m;
  const l2 = r * 0.3 + g * 0.59 + b * 0.11,
    k2 = 0.16;
  return [r * (1 - k2) + l2 * k2 + 6, g * (1 - k2) + l2 * k2 + 3, b * (1 - k2) + l2 * k2 - 3];
}
// per-variant tints so variants of an object read as different pieces (different wood, stone, cloth)
export function rgb2hsl(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const mx = Math.max(r, g, b),
    mn = Math.min(r, g, b),
    l = (mx + mn) / 2,
    d = mx - mn;
  let h = 0,
    s = 0;
  if (d) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (mx === r) h = ((g - b) / d + 6) % 6;
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
  }
  return [h * 60, Math.min(1, s), l];
}
export function hsl2rgb(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s,
    x = c * (1 - Math.abs(((h / 60) % 2) - 1)),
    m = l - c / 2;
  let r, g, b;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}
export function recolor(r, g, b, v) {
  if (!v) return [r, g, b];
  const [h, s, l] = rgb2hsl(r, g, b);
  let out;
  if (s < 0.16) {
    const T = [
      [0, 0, 1],
      [34, 0.22, 1.08],
      [212, 0.16, 0.95],
      [0, 0, 0.68],
      [95, 0.16, 0.95],
    ][v % 5];
    out = T[1] ? hsl2rgb(T[0], T[1], Math.min(0.94, l * T[2])) : [r * T[2], g * T[2], b * T[2]];
  } else if (h >= 175 && h <= 245)
    return [r, g, b]; // water / glass stays blue
  else if (h >= 10 && h <= 50) {
    if (s > 0.55 && l > 0.42) return [r, g, b]; // gold & brass stay gold
    const T = [
      [0, 1, 1],
      [-6, 0.85, 0.6],
      [8, 0.4, 1.32],
      [-12, 1.15, 0.9],
      [0, 0.18, 1.12],
    ][v % 5];
    out = hsl2rgb((h + T[0] + 360) % 360, Math.min(1, s * T[1]), Math.min(0.92, l * T[2]));
  } else if (h > 50 && h < 160) {
    const T = [
      [0, 1, 1],
      [-58, 1.1, 1.02],
      [18, 0.85, 0.68],
      [-18, 1.1, 1.15],
      [-82, 1, 0.9],
    ][v % 5];
    out = hsl2rgb((h + T[0] + 360) % 360, Math.min(1, s * T[1]), Math.min(0.9, l * T[2]));
  } else {
    const rot = [0, 205, 115, 50, 270][v % 5];
    out = hsl2rgb((h + rot) % 360, s, l);
  }
  const k = artVars.VSTR;
  return [r + (out[0] - r) * k, g + (out[1] - g) * k, b + (out[2] - b) * k];
}
export function hatchClusters(g, R, S, n, col) {
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = R() * S,
      y = R() * S,
      m = 3 + ((R() * 3) | 0),
      l = 7 + R() * 6;
    g.strokeStyle = col;
    g.lineWidth = 1.3;
    wrap(S, x, y, l + m * 4, (X, Y) => {
      g.beginPath();
      for (let k = 0; k < m; k++) {
        g.moveTo(X + k * 4, Y);
        g.lineTo(X + k * 4 + l * 0.7, Y - l * 0.7);
      }
      g.stroke();
    });
  }
}
/* Watercolour finish for every texture: soft blooms with darker rims, pigment granulation, muted colour. */
export function watercolorize(c, seed) {
  const g = c.getContext('2d'),
    S = c.width,
    R = mulberry(seed);
  for (let i = 0; i < 24; i++) {
    const x = R() * S,
      y = R() * S,
      r = 25 + R() * 75,
      lw = 3 + R() * 4;
    wrap(S, x, y, r + lw, (X, Y) => {
      const gr = g.createRadialGradient(X, Y, r * 0.2, X, Y, r);
      gr.addColorStop(0, i % 2 ? 'rgba(255,250,235,.06)' : 'rgba(70,45,25,.05)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(X - r, Y - r, 2 * r, 2 * r);
    });
  }
  speckle(g, R, S, 2200, ['rgba(60,40,20,1)', 'rgba(255,250,235,1)'], 0.6, 1.5, 0.1);
  const id = g.getImageData(0, 0, S, S),
    d = id.data,
    cache = new Map();
  for (let i = 0; i < d.length; i += 4) {
    const key = ((d[i] >> 2) << 12) | ((d[i + 1] >> 2) << 6) | (d[i + 2] >> 2);
    let v = cache.get(key);
    if (!v) {
      v = paintMap(d[i], d[i + 1], d[i + 2]);
      cache.set(key, v);
    }
    d[i] = v[0];
    d[i + 1] = v[1];
    d[i + 2] = v[2];
  }
  g.putImageData(id, 0, 0);
}

/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  /* Variants swap materials, not just shades: wood goes walnut / pale ash / cherry / weathered grey, stone goes sandstone /
     blue-grey / dark slate / mossy, foliage goes autumn / deep green / lime / red, cloth changes colour. Walls get a gentler version. */
  artVars.VSTR = 1;
  artVars.VAR = 0;
  artVars.NOGLOW = false;
  artVars.SEASON = '';
  artVars.STONE = 0;
  artVars.EVER = false;
  artVars.GRASSY = false;
  artVars.BARK = '#7a6048';
}
