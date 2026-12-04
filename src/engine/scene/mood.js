// Mood lighting: glow from light-casting stamps and from glowing ground.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import './markers.js'; // load order: this file's code runs after the one before it, as in v63
import { newCanvas } from '../../core/canvas.js';
import { sceneVars } from './scene-vars.js';
import { CELL, mulberry, speckle } from '../../terrain/art/texture-kit.js';
import { TERRAIN } from '../../terrain/art/grounds.js';
import { STAMPS } from '../../stamps/art/core-set.js';
import { MOODS } from '../../stamps/kit/tables.js';
import { once } from './paper.js';
import { mapScene, visibleObjects } from './level.js';
import { isSolidCell } from './terrain-edges.js';

export const FOG = once(() => {
  const c = newCanvas();
  c.width = c.height = 512;
  const g = c.getContext('2d');
  const R = mulberry(77);
  speckle(g, R, 512, 140, ['#ffffff'], 30, 95, 0.07);
  speckle(g, R, 512, 60, ['#ffffff'], 60, 140, 0.05);
  return c;
});
export const fogCache = new WeakMap();
export function fogPat(g) {
  let p = fogCache.get(g);
  if (!p) {
    p = g.createPattern(FOG(), 'repeat');
    p.setTransform(new DOMMatrix().scale((CELL * 8) / 512));
    fogCache.set(g, p);
  }
  return p;
}
export const rgba = (hex, a) =>
  `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;
/* Glow from lit terrain (lava, glowing fungus): soft blobs per cell, cached as two small canvases (alpha + colour). */
sceneVars.tglow = { key: null, d: null };
export function terrainGlow() {
  const key = JSON.stringify([mapScene.cols, mapScene.rows, mapScene.bg, sceneVars.terrVer]);
  if (sceneVars.tglow.key === key) return sceneVars.tglow.d;
  const cells = [];
  for (let y = 0; y < mapScene.rows; y++)
    for (let x = 0; x < mapScene.cols; x++) {
      const t = mapScene.terrain[x + ',' + y] || mapScene.bg,
        L = TERRAIN[t].light;
      if (L && !isSolidCell(x, y)) cells.push([x, y, L]);
    }
  if (!cells.length || cells.length > 6000) {
    sceneVars.tglow = { key, d: null };
    return null;
  }
  const R = 16,
    W = mapScene.cols * R,
    H = mapScene.rows * R,
    a = newCanvas(),
    c = newCanvas();
  a.width = c.width = W;
  a.height = c.height = H;
  const ag = a.getContext('2d'),
    cg = c.getContext('2d');
  cg.globalCompositeOperation = 'lighter';
  for (const [x, y, L] of cells) {
    const cx = (x + 0.5) * R,
      cy = (y + 0.5) * R,
      r = L.r * R * 1.6;
    let gr = ag.createRadialGradient(cx, cy, 0, cx, cy, r);
    gr.addColorStop(0, 'rgba(0,0,0,.55)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    ag.fillStyle = gr;
    ag.fillRect(cx - r, cy - r, 2 * r, 2 * r);
    gr = cg.createRadialGradient(cx, cy, 0, cx, cy, r);
    gr.addColorStop(0, `rgba(${L.c},.16)`);
    gr.addColorStop(1, `rgba(${L.c},0)`);
    cg.fillStyle = gr;
    cg.fillRect(cx - r, cy - r, 2 * r, 2 * r);
  }
  sceneVars.tglow = { key, d: { a, c } };
  return sceneVars.tglow.d;
}
export const lightOf = (o) => {
  const L = STAMPS[o.type].light;
  if (!L || (L.off && L.off.includes(o.v || 0))) return null;
  const m = o.lr === undefined ? 1 : o.lr;
  if (m <= 0) return null;
  return {
    x: o.x,
    y: o.y,
    r: (L.rv ? L.rv[(o.v || 0) % L.rv.length] : L.r) * CELL * o.scale * m,
    c: L.cv ? L.cv[(o.v || 0) % L.cv.length] : L.c,
  };
};
export const moodCs = new WeakMap();
export function drawMood(g, s, ox, oy) {
  const M = MOODS[mapScene.mood.type];
  if (!M || M === MOODS.none) return;
  const k = mapScene.mood.strength,
    W = mapScene.cols * CELL,
    H = mapScene.rows * CELL;
  // TM0.7: a caller drawing many small pictures (the table's swaying crowns) sets sceneVars.moodKeep = {} so the lights are
  // listed once for all of them; without the per-view cache only lights reaching the canvas are drawn (same pixels)
  const keep = sceneVars.moodKeep;
  if (keep && keep.M !== M) {
    keep.M = M;
    keep.lights = M.lights ? visibleObjects().map(lightOf).filter(Boolean) : [];
    keep.tg = M.lights ? terrainGlow() : null;
  }
  const cw = g.canvas.width,
    ch = g.canvas.height;
  const all = keep ? keep.lights : M.lights ? visibleObjects().map(lightOf).filter(Boolean) : [];
  const tg = keep ? keep.tg : M.lights ? terrainGlow() : null;
  // only lights reaching the canvas are drawn (same pixels); the cached layers are keyed on them all
  const x0 = -ox / s,
    y0 = -oy / s,
    x1 = (cw - ox) / s,
    y1 = (ch - oy) / s,
    lights = all.filter((o) => o.x + o.r > x0 && o.x - o.r < x1 && o.y + o.r > y0 && o.y - o.r < y1);
  let moodC = moodCs.get(moodCs);
  if (!moodC) {
    moodC = newCanvas();
    moodCs.set(moodCs, moodC);
  }
  if (moodC.width < cw || moodC.height < ch) {
    moodC.width = Math.max(cw, moodC.width);
    moodC.height = Math.max(ch, moodC.height);
  } // one shared scratch canvas
  const mg = moodC.getContext('2d');
  // the DM table keeps the mood layers per view (v63 viewer): it sets sceneVars.MOOD_CACHE and sceneVars.moodLayers
  // TM1.0.3: moodLayers answers { L: canvases, x, y }: the canvas pixel (x, y) is this canvas's (0, 0) (world-aligned cache)
  if (sceneVars.MOOD_CACHE) {
    const ML = sceneVars.moodLayers(M, cw, ch, s, ox, oy, k, all, tg);
    (M.layers || []).forEach((Ly, i) => {
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalCompositeOperation = Ly.m;
      g.globalAlpha = Math.min(1, Ly.a * k);
      g.drawImage(ML.L[i], ML.x, ML.y, cw, ch, 0, 0, cw, ch);
      g.restore();
    });
  } else for (const Ly of M.layers || []) {
    mg.globalCompositeOperation = 'source-over';
    mg.setTransform(1, 0, 0, 1, 0, 0);
    mg.clearRect(0, 0, cw, ch);
    mg.setTransform(s, 0, 0, s, ox, oy);
    mg.fillStyle = Ly.c;
    mg.fillRect(0, 0, W, H);
    if (Ly.lit) {
      mg.globalCompositeOperation = 'destination-out';
      if (tg) mg.drawImage(tg.a, 0, 0, W, H);
      for (const o of lights) {
        const r = o.r,
          gr = mg.createRadialGradient(o.x, o.y, 0, o.x, o.y, r);
        gr.addColorStop(0, 'rgba(0,0,0,1)');
        gr.addColorStop(0.45, 'rgba(0,0,0,.85)');
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        mg.fillStyle = gr;
        mg.fillRect(o.x - r, o.y - r, r * 2, r * 2);
      }
      mg.globalCompositeOperation = 'source-over';
    }
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = Ly.m;
    g.globalAlpha = Math.min(1, Ly.a * k);
    g.drawImage(moodC, 0, 0, cw, ch, 0, 0, cw, ch);
    g.restore();
  }
  g.save();
  g.setTransform(s, 0, 0, s, ox, oy);
  if (M.fog) {
    g.globalCompositeOperation = 'screen';
    g.globalAlpha = M.fog * k;
    g.fillStyle = fogPat(g);
    g.fillRect(0, 0, W, H);
    g.globalAlpha = 1;
  }
  if (tg) {
    g.globalCompositeOperation = 'screen';
    g.globalAlpha = Math.min(1, k * (M.glow || 1));
    g.drawImage(tg.c, 0, 0, W, H);
    g.globalAlpha = 1;
  }
  if (lights.length) {
    g.globalCompositeOperation = 'screen';
    for (const o of lights) {
      const r = o.r * 0.8,
        gr = g.createRadialGradient(o.x, o.y, 0, o.x, o.y, r);
      gr.addColorStop(0, `rgba(${o.c},${0.32 * k * (M.glow || 1)})`);
      gr.addColorStop(1, `rgba(${o.c},0)`);
      g.fillStyle = gr;
      g.fillRect(o.x - r, o.y - r, r * 2, r * 2);
    }
  }
  if (M.vig) {
    g.globalCompositeOperation = 'source-over';
    const gr = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.hypot(W, H) / 2);
    gr.addColorStop(0, rgba(M.vig[0], 0));
    gr.addColorStop(1, rgba(M.vig[0], M.vig[1] * k));
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
  }
  g.restore();
}
