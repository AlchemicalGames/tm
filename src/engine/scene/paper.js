// Paper, grain and coffee-stain overlays, and the ground texture patterns by season.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import '../../stamps/kit/tables.js'; // load order: this file's code runs after the one before it, as in v63
import { newCanvas } from '../../core/canvas.js';
import {
  CELL,
  TAU,
  TEX_PX,
  TEX_WORLD,
  hsl2rgb,
  mulberry,
  rgb2hsl,
  speckle,
  wrap,
} from '../../terrain/art/texture-kit.js';
import { tex } from '../../terrain/art/transitions.js';
import { hash2 } from '../../stamps/kit/tables.js';
import { mapScene } from './level.js';

// Crumpled-paper overlay: faceted greys, softened, with crease highlights; applied with soft-light.
export const once = (f) => {
  let v,
    done = false;
  return () => {
    if (!done) {
      v = f();
      done = true;
    }
    return v;
  };
};
export const PAPER = once(() => {
  const S = 1024,
    n = 8,
    cs = S / n,
    R = mulberry(31),
    pt = [];
  for (let i = 0; i < n; i++) {
    pt[i] = [];
    for (let j = 0; j < n; j++) pt[i][j] = [(i + 0.2 + R() * 0.6) * cs, (j + 0.2 + R() * 0.6) * cs];
  }
  const P2 = (i, j) => {
    const q = pt[((i % n) + n) % n][((j % n) + n) % n];
    return [q[0] + Math.floor(i / n) * S, q[1] + Math.floor(j / n) * S];
  };
  const a = newCanvas();
  a.width = a.height = S;
  const g = a.getContext('2d');
  g.fillStyle = '#808080';
  g.fillRect(0, 0, S, S);
  for (let i = -1; i <= n; i++)
    for (let j = -1; j <= n; j++) {
      const p00 = P2(i, j),
        p10 = P2(i + 1, j),
        p01 = P2(i, j + 1),
        p11 = P2(i + 1, j + 1);
      for (const tri of [
        [p00, p10, p11],
        [p00, p11, p01],
      ]) {
        const v = (100 + R() * 56) | 0;
        g.fillStyle = `rgb(${v},${v},${v})`;
        g.beginPath();
        tri.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
        g.closePath();
        g.fill();
      }
    }
  const b = newCanvas();
  b.width = b.height = S;
  const h = b.getContext('2d');
  h.filter = 'blur(10px)';
  for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) h.drawImage(a, dx, dy);
  h.filter = 'none';
  h.lineCap = 'round';
  for (let i = -1; i <= n; i++)
    for (let j = -1; j <= n; j++) {
      const p = P2(i, j),
        q = P2(i + 1, j + 1),
        r = P2(i + 1, j);
      for (const [u, v] of [
        [p, q],
        [p, r],
      ]) {
        h.strokeStyle = 'rgba(255,255,255,.35)';
        h.lineWidth = 2;
        h.beginPath();
        h.moveTo(...u);
        h.lineTo(...v);
        h.stroke();
        h.strokeStyle = 'rgba(0,0,0,.18)';
        h.lineWidth = 1.5;
        h.beginPath();
        h.moveTo(u[0] + 2, u[1] + 2);
        h.lineTo(v[0] + 2, v[1] + 2);
        h.stroke();
      }
    }
  return b;
});
export const paperCache = new WeakMap();
// fine cold-press grain: tileable value noise at two scales plus paper fibres
export function tnoise(x, y, P) {
  const xi = Math.floor(x),
    yi = Math.floor(y),
    xf = x - xi,
    yf = y - yi,
    u = xf * xf * (3 - 2 * xf),
    v = yf * yf * (3 - 2 * yf),
    w = (i) => ((i % P) + P) % P;
  const a = hash2(w(xi), w(yi)),
    b = hash2(w(xi + 1), w(yi)),
    c = hash2(w(xi), w(yi + 1)),
    d = hash2(w(xi + 1), w(yi + 1));
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export const GRAIN = once(() => {
  const S = 512,
    c = newCanvas();
  c.width = c.height = S;
  const g = c.getContext('2d'),
    id = g.createImageData(S, S),
    d = id.data;
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const n = tnoise(x / 6.4, y / 6.4, 80) * 0.55 + tnoise(x / 2.56 + 7, y / 2.56, 200) * 0.45,
        v = 128 + (n - 0.5) * 80,
        i = (y * S + x) * 4;
      d[i] = d[i + 1] = d[i + 2] = v;
      d[i + 3] = 255;
    }
  g.putImageData(id, 0, 0);
  const R = mulberry(91);
  g.lineCap = 'round';
  for (let i = 0; i < 260; i++) {
    const x = R() * S,
      y = R() * S,
      l = 4 + R() * 10,
      a = R() * TAU;
    g.strokeStyle = R() < 0.5 ? 'rgba(255,255,255,.25)' : 'rgba(0,0,0,.18)';
    g.lineWidth = 0.8;
    wrap(S, x, y, l, (X, Y) => {
      g.beginPath();
      g.moveTo(X, Y);
      g.quadraticCurveTo(
        X + Math.cos(a + 0.5) * l * 0.5,
        Y + Math.sin(a + 0.5) * l * 0.5,
        X + Math.cos(a) * l,
        Y + Math.sin(a) * l,
      );
      g.stroke();
    });
  }
  return c;
});
export const grainCache = new WeakMap();
export function drawGrain(g, W, H) {
  let p = grainCache.get(g);
  if (!p) {
    p = g.createPattern(GRAIN(), 'repeat');
    p.setTransform(new DOMMatrix().scale((CELL * 3.5) / 512));
    grainCache.set(g, p);
  }
  g.save();
  g.globalCompositeOperation = 'soft-light';
  g.globalAlpha = 0.75;
  g.fillStyle = p;
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'multiply';
  g.globalAlpha = 0.12;
  g.fillRect(0, 0, W, H);
  g.restore();
}
// coffee rings and splashes, plus darkened, yellowed edges like an old handled map
export function drawCoffee(g, W, H) {
  const R = mulberry(mapScene.cols * 131 + mapScene.rows * 17 + 7),
    n = 2 + Math.round((mapScene.cols * mapScene.rows) / 160);
  g.save();
  g.globalCompositeOperation = 'multiply';
  g.lineCap = 'round';
  g.fillStyle = 'rgba(236,214,166,.22)';
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < n; i++) {
    const cx = R() * W,
      cy = R() * H,
      r = CELL * (1.1 + R() * 2.3),
      a0 = R() * TAU,
      span = TAU * (0.55 + R() * 0.45);
    if (R() < 0.75) {
      const gr = g.createRadialGradient(cx, cy, r * 0.15, cx, cy, r);
      gr.addColorStop(0, 'rgba(196,150,90,.1)');
      gr.addColorStop(0.88, 'rgba(170,112,58,.18)');
      gr.addColorStop(1, 'rgba(170,112,58,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(cx, cy, r, 0, TAU);
      g.fill();
    }
    for (let k = 0; k < 3; k++) {
      g.beginPath();
      for (let j = 0; j <= 72; j++) {
        const a = a0 + (span * j) / 72,
          rr = r * (1 + 0.03 * Math.sin(a * 5 + i) + 0.018 * Math.sin(a * 13 + k)) - k * 2.5,
          x = cx + Math.cos(a) * rr,
          y = cy + Math.sin(a) * rr;
        j ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.strokeStyle = `rgba(122,72,32,${0.3 - k * 0.08})`;
      g.lineWidth = (4.5 - k) * (0.8 + R() * 0.6);
      g.stroke();
    }
    for (let k = 0; k < 9; k++) {
      const a = R() * TAU,
        d = r * (1.05 + R() * 0.9);
      g.fillStyle = 'rgba(140,85,40,.28)';
      g.beginPath();
      g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 1.5 + R() * 4.5, 0, TAU);
      g.fill();
    }
  }
  const gr = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.32, W / 2, H / 2, Math.hypot(W, H) * 0.56);
  gr.addColorStop(0, 'rgba(200,160,100,0)');
  gr.addColorStop(1, 'rgba(140,92,45,.5)');
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);
  g.restore();
}
export function drawPaper(g) {
  const W = mapScene.cols * CELL,
    H = mapScene.rows * CELL;
  if (mapScene.grain) drawGrain(g, W, H);
  if (mapScene.coffee) drawCoffee(g, W, H);
  if (!mapScene.paper) return;
  let p = paperCache.get(g);
  if (!p) {
    p = g.createPattern(PAPER(), 'repeat');
    p.setTransform(new DOMMatrix().scale((CELL * 11) / 1024));
    paperCache.set(g, p);
  }
  g.save();
  g.globalCompositeOperation = 'soft-light';
  g.globalAlpha = 0.85;
  g.fillStyle = p;
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'multiply';
  g.globalAlpha = 1;
  const gr = g.createRadialGradient(W * 0.45, H * 0.4, Math.min(W, H) * 0.15, W / 2, H / 2, Math.hypot(W, H) * 0.6);
  gr.addColorStop(0, 'rgba(255,246,205,0)');
  gr.addColorStop(1, 'rgba(150,120,150,.35)');
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);
  g.restore();
}
export const patCache = new WeakMap();
export const SEASON_T = new Set([
  'grass',
  'lush',
  'meadow',
  'forest',
  'patchy',
  'stonygrass',
  'dunegrass',
  'patchysnow',
]);
export const seasonTex = {};
// grass textures re-tinted per season: spring fresher, autumn yellowing in patches, winter dead straw with frost
export function texFor(type) {
  const se = mapScene.season;
  if (!se || se === 'summer' || !SEASON_T.has(type)) return tex(type) || tex('grass');
  const k = type + '@' + se;
  if (seasonTex[k]) return seasonTex[k];
  const c = newCanvas();
  c.width = c.height = TEX_PX;
  const g = c.getContext('2d');
  g.drawImage(tex(type), 0, 0);
  const id = g.getImageData(0, 0, TEX_PX, TEX_PX),
    d = id.data;
  for (let y = 0; y < TEX_PX; y++)
    for (let x = 0; x < TEX_PX; x++) {
      const i = (y * TEX_PX + x) * 4,
        [h, sa, l] = rgb2hsl(d[i], d[i + 1], d[i + 2]);
      if (!(h > 48 && h < 178 && sa > 0.08)) continue;
      let out;
      if (se === 'spring') out = hsl2rgb(h + 6, Math.min(1, sa * 1.12), Math.min(0.9, l * 1.07));
      else if (se === 'autumn') {
        const t = Math.min(1, Math.max(0, (tnoise(x / 64, y / 64, 8) - 0.2) * 1.6));
        out = hsl2rgb(h + (44 - h) * (0.5 + 0.42 * t), sa * (0.9 - 0.2 * t), Math.min(0.9, l * (1.04 + 0.07 * t)));
      } else {
        const t = tnoise(x / 64, y / 64, 8);
        out = hsl2rgb(h + (42 - h) * 0.9, sa * (0.34 + 0.16 * t), Math.min(0.92, l * 1.08 + 0.03));
      }
      d[i] = out[0];
      d[i + 1] = out[1];
      d[i + 2] = out[2];
    }
  g.putImageData(id, 0, 0);
  if (se === 'winter') {
    const R = mulberry(type.length * 31 + 5);
    speckle(g, R, TEX_PX, 160, ['#eef2f4', '#e2e8ee'], 3, 10, 0.22);
    speckle(g, R, TEX_PX, 600, ['#ffffff'], 0.8, 1.8, 0.45);
  }
  return (seasonTex[k] = c);
}
export function pat(g, type) {
  let m = patCache.get(g);
  if (!m) {
    m = {};
    patCache.set(g, m);
  }
  const key = type + '|' + mapScene.season;
  if (!m[key]) {
    const p = g.createPattern(texFor(type), 'repeat');
    p.setTransform(new DOMMatrix().scale(TEX_WORLD / TEX_PX));
    m[key] = p;
  }
  return m[key];
}
