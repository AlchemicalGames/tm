// Blend masks for each ground layer, the rough rim of solid rock, then painting the ground: hard cells or blended layers, raised ground and cliffs.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import './terrain-blend.js'; // load order: this file's code runs after the one before it, as in v63
import { drawElevationTiles, hardTerrainTiles } from './tile-look.js';
import { newCanvas } from '../../core/canvas.js';
import { sceneVars } from './scene-vars.js';
import { CELL } from '../../terrain/art/texture-kit.js';
import { INK, INK_RGB } from '../../stamps/kit/draw.js';
import { rockShape } from '../../stamps/art/core-set.js';
import { NATURAL_EDGE, SHORE_WET, SOLID, UNDER_BG, blends, hash2 } from '../../stamps/kit/tables.js';
import { pat } from './paper.js';
import { drawBelow, mapScene } from './level.js';
import {
  MK,
  bankEdge,
  blur1,
  drawDiagHalves,
  drawFx,
  inkEdge,
  isSolidCell,
  marching,
  vnoise,
  worldPolys,
} from './terrain-edges.js';
import { carveData, terrainMasks } from './terrain-blend.js';

/* Rock wall rim, drawn on the rock side of the edge (normals point into the rock). Style is chosen per point:
   rough cave rock beside natural floors, dressed two-course blocks beside built floors. */
export function caveRim(g, pl, seed, part) {
  const n = pl.length;
  if (n < 4) return;
  const wd = pl.map(
    (q, i) =>
      CELL *
      (0.42 * q.b + (1 - q.b) * (0.36 + 0.22 * vnoise(i * 0.08 + seed, seed * 0.37) + 0.05 * Math.sin(i * 0.6 + seed))),
  );
  const path = (f, j) => {
    g.beginPath();
    pl.forEach((q, i) => {
      const d = wd[i] * f + (j ? (hash2(i, seed + j) - 0.5) * j * (1 - q.b * 0.85) : 0),
        x = q.x + q.nx * d,
        y = q.y + q.ny * d;
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    });
  };
  const strip = (f0, f1) => {
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const q = pl[i];
      g[i ? 'lineTo' : 'moveTo'](q.x + q.nx * wd[i] * f0, q.y + q.ny * wd[i] * f0);
    }
    for (let i = n - 1; i >= 0; i--) {
      const q = pl[i];
      g.lineTo(q.x + q.nx * wd[i] * f1, q.y + q.ny * wd[i] * f1);
    }
    g.closePath();
  };
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  if (part === 'floor') {
    // contact shadow (a single wide stroke, so corners don't double up); the caller trims the rock half
    path(0);
    g.strokeStyle = 'rgba(18,10,22,.14)';
    g.lineWidth = CELL * 0.9;
    g.stroke();
    g.strokeStyle = 'rgba(18,10,22,.14)';
    g.lineWidth = CELL * 0.38;
    g.stroke();
    g.restore();
    return;
  }
  if (part === 'ink') {
    path(0, 2.4);
    g.strokeStyle = INK;
    g.lineWidth = 3.1;
    g.stroke();
    g.restore();
    return;
  }
  if (part === 'stones') {
    g.restore();
    for (let i = 4; i < n - 4; i += 7) {
      if (pl[i].b > 0.5 || hash2(i, seed + 31) > 0.3) continue;
      const q = pl[i],
        d = 7 + hash2(i, seed + 9) * 10;
      g.save();
      g.translate(q.x - q.nx * d, q.y - q.ny * d);
      g.scale(CELL, CELL);
      rockShape(g, 0, 0, 0.035 + hash2(i, seed + 4) * 0.055, i + seed * 17, ['#a39b8e', '#8f877b', '#b4ac9f'][i % 3]);
      g.restore();
    }
    return;
  }
  // the rock face: lit top edge fading back into the dark
  strip(0, 1.5);
  g.fillStyle = '#655e54';
  g.fill();
  // volcanic floors get red-brown rock walls
  {
    let i = 0;
    while (i < n) {
      if (!(pl[i].v > 0.22)) {
        i++;
        continue;
      }
      let j = i;
      while (j < n - 1 && pl[j + 1].v > 0.22) j++;
      if (j > i) {
        g.beginPath();
        for (let k = i; k <= j; k++) {
          const q = pl[k];
          g[k > i ? 'lineTo' : 'moveTo'](q.x, q.y);
        }
        for (let k = j; k >= i; k--) {
          const q = pl[k];
          g.lineTo(q.x + q.nx * wd[k] * 1.5, q.y + q.ny * wd[k] * 1.5);
        }
        g.closePath();
        g.fillStyle = 'rgba(150,48,30,.6)';
        g.fill();
      }
      i = j + 1;
    }
  }
  strip(0, 0.38);
  g.fillStyle = 'rgba(228,218,198,.26)';
  g.fill();
  const seg = (i, f0, f1) => {
    const q = pl[i];
    g.moveTo(q.x + q.nx * wd[i] * f0, q.y + q.ny * wd[i] * f0);
    g.lineTo(q.x + q.nx * wd[i] * f1, q.y + q.ny * wd[i] * f1);
  };
  // dressed blocks: a course line and staggered joints
  g.strokeStyle = `rgba(${INK_RGB},.6)`;
  g.lineWidth = 1.3;
  g.beginPath();
  let pen = false;
  pl.forEach((q, i) => {
    if (q.b <= 0.5) {
      pen = false;
      return;
    }
    const x = q.x + q.nx * wd[i] * 0.5,
      y = q.y + q.ny * wd[i] * 0.5;
    if (pen) g.lineTo(x, y);
    else {
      g.moveTo(x, y);
      pen = true;
    }
  });
  let acc = 0;
  for (let i = 1; i < n; i++) {
    const dl = Math.hypot(pl[i].x - pl[i - 1].x, pl[i].y - pl[i - 1].y);
    acc += dl;
    if (pl[i].b <= 0.5) continue;
    const st = CELL * 0.42;
    if (acc % st < dl) seg(i, 0.04, 0.5);
    if ((acc + st / 2) % st < dl) seg(i, 0.5, 1);
  }
  g.stroke();
  // rough rock: strokes running back into the dark, plus small cross-hatched patches
  g.strokeStyle = `rgba(${INK_RGB},.62)`;
  g.lineWidth = 1.25;
  g.beginPath();
  for (let i = 1; i < n - 1; i += 2) {
    const q = pl[i];
    if (q.b > 0.5 || hash2((i / 6) | 0, seed + 8) < 0.15) continue;
    const l = wd[i] * (0.5 + 0.55 * hash2(i, seed + 2)),
      bend = (hash2(i, seed + 6) - 0.5) * 5;
    g.moveTo(q.x + q.nx * 2, q.y + q.ny * 2);
    g.quadraticCurveTo(
      q.x + q.nx * l * 0.5 - q.ny * bend,
      q.y + q.ny * l * 0.5 + q.nx * bend,
      q.x + q.nx * l,
      q.y + q.ny * l,
    );
  }
  g.stroke();
  g.strokeStyle = `rgba(${INK_RGB},.42)`;
  g.lineWidth = 1;
  g.beginPath();
  for (let i = 3; i < n - 3; i += 5) {
    const q = pl[i];
    if (q.b > 0.5 || hash2(i, seed + 19) < 0.45) continue;
    const t = wd[i] * (0.3 + 0.3 * hash2(i, seed + 3)),
      tx = -q.ny,
      ty = q.nx;
    for (let k = 0; k < 3; k++) {
      const o = t + k * 3.2;
      g.moveTo(q.x + q.nx * o - tx * 4, q.y + q.ny * o - ty * 4);
      g.lineTo(q.x + q.nx * (o + 4) + tx * 4, q.y + q.ny * (o + 4) + ty * 4);
    }
  }
  g.stroke();
  g.strokeStyle = `rgba(${INK_RGB},.5)`;
  g.lineWidth = 1.2;
  g.beginPath();
  pen = false;
  pl.forEach((q, i) => {
    if (q.b > 0.5 || hash2((i / 8) | 0, seed + 23) < 0.3) {
      pen = false;
      return;
    }
    const d = wd[i] * 0.22 + (hash2(i, seed + 5) - 0.5) * 3,
      x = q.x + q.nx * d,
      y = q.y + q.ny * d;
    if (pen) g.lineTo(x, y);
    else {
      g.moveTo(x, y);
      pen = true;
    }
  });
  g.stroke();
  g.restore();
}
export function drawCarve(g, s, ox, oy) {
  const d = carveData();
  if (!d || d.all) return;
  const vr = viewWorld(g, s, ox, oy),
    PL = d.polys.map((pl, i) => (plIn(pl, vr, CELL * 2) ? i : -1)).filter((i) => i >= 0);
  const W = mapScene.cols * CELL,
    H = mapScene.rows * CELL,
    cw = g.canvas.width,
    ch = g.canvas.height;
  sceneVars.layerC = scratchC(cw, ch);
  const lg = sceneVars.layerC.getContext('2d');
  const flush = () => {
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(sceneVars.layerC, 0, 0);
      g.restore();
    },
    fresh = () => {
      lg.globalCompositeOperation = 'source-over';
      lg.setTransform(1, 0, 0, 1, 0, 0);
      lg.clearRect(0, 0, cw, ch);
      lg.setTransform(s, 0, 0, s, ox, oy);
    };
  // floor-side contact shadow
  fresh();
  PL.forEach((i) => caveRim(lg, d.polys[i], i * 11 + 5, 'floor'));
  lg.globalCompositeOperation = 'destination-out';
  lg.drawImage(d.mask, 0, 0, W, H);
  flush();
  // unseen rock
  fresh();
  lg.fillStyle = pat(lg, SOLID);
  lg.fillRect(0, 0, W, H);
  lg.globalCompositeOperation = 'destination-in';
  lg.drawImage(d.mask, 0, 0, W, H);
  flush();
  PL.forEach((i) => caveRim(g, d.polys[i], i * 11 + 5, 'stones'));
  // rock faces on a layer masked by depth into the rock: they fade into the dark and can't fold back over the floor
  fresh();
  PL.forEach((i) => caveRim(lg, d.polys[i], i * 11 + 5, 'rock'));
  lg.globalCompositeOperation = 'destination-in';
  lg.drawImage(d.clip, 0, 0, W, H);
  flush();
  PL.forEach((i) => caveRim(g, d.polys[i], i * 11 + 5, 'ink'));
}
/* split a terrain contour into runs that don't border solid rock (the rock rim draws those edges) */
export function edgeRuns(pl) {
  const runs = [];
  let cur = [];
  for (const q of pl) {
    if (isSolidCell(Math.floor((q.x + q.nx * CELL * 0.4) / CELL), Math.floor((q.y + q.ny * CELL * 0.4) / CELL))) {
      if (cur.length > 3) runs.push(cur);
      cur = [];
    } else cur.push(q);
  }
  if (cur.length > 3) runs.push(cur);
  return runs;
}
export function hardTerrain(g) {
  if (sceneVars.tileLook) return hardTerrainTiles(g); // TM1: tile view is a look option, not a patch over this function
  const by = {};
  for (const k in mapScene.terrain) (by[mapScene.terrain[k]] ??= []).push(k);
  for (const t in by) {
    g.beginPath();
    for (const k of by[t]) {
      const [x, y] = k.split(',').map(Number);
      if (x < mapScene.cols && y < mapScene.rows) g.rect(x * CELL, y * CELL, CELL, CELL);
    }
    g.fillStyle = pat(g, t);
    g.fill();
  }
  g.beginPath();
  for (const k in mapScene.terrain) {
    const t = mapScene.terrain[k];
    const [x, y] = k.split(',').map(Number);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = x + dx,
        ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= mapScene.cols || ny >= mapScene.rows) continue;
      const nk = nx + ',' + ny,
        nt = mapScene.terrain[nk] || mapScene.bg;
      if (nt === t || (mapScene.terrain[nk] && (dx < 0 || dy < 0)) || blends(t, nt)) continue;
      const ex = dx > 0 ? x + 1 : x,
        ey = dy > 0 ? y + 1 : y;
      if (dx) {
        g.moveTo(ex * CELL, y * CELL);
        g.lineTo(ex * CELL, (y + 1) * CELL);
      } else {
        g.moveTo(x * CELL, ey * CELL);
        g.lineTo((x + 1) * CELL, ey * CELL);
      }
    }
  }
  g.strokeStyle = 'rgba(74,34,22,.7)';
  g.lineWidth = CELL * 0.05;
  g.lineCap = 'round';
  g.stroke();
}
/* drop the parts of a contour where two liquids meet (they fade into each other instead of getting an ink line) */
export function liquidRuns(pl, wet) {
  if (!wet) return [pl];
  const runs = [];
  let cur = [];
  for (const q of pl) {
    if (q.wk) {
      if (cur.length > 3) runs.push(cur);
      cur = [];
    } else cur.push(q);
  }
  if (cur.length > 3) runs.push(cur);
  return runs;
}
/* world rect the canvas shows (for skipping work off the edge of a tile or the screen) */
export function viewWorld(g, s, ox, oy) {
  return { x0: -ox / s, y0: -oy / s, x1: (g.canvas.width - ox) / s, y1: (g.canvas.height - oy) / s };
}
export function plIn(pl, vr, pad) {
  let b = pl.bb;
  if (!b) {
    let x0 = 1e9,
      y0 = 1e9,
      x1 = -1e9,
      y1 = -1e9;
    for (const q of pl) {
      if (q.x < x0) x0 = q.x;
      if (q.y < y0) y0 = q.y;
      if (q.x > x1) x1 = q.x;
      if (q.y > y1) y1 = q.y;
    }
    b = pl.bb = [x0, y0, x1, y1];
  }
  return b[2] + pad >= vr.x0 && b[0] - pad <= vr.x1 && b[3] + pad >= vr.y0 && b[1] - pad <= vr.y1;
}
export const cellsIn = (x, y, w, h, vr) =>
  (x + w) * CELL >= vr.x0 && x * CELL <= vr.x1 && (y + h) * CELL >= vr.y0 && y * CELL <= vr.y1;
// a rect in cells → whole device pixels on this canvas (rounded outward), or null if off the canvas
export function devCells(x, y, w, h, s, ox, oy, cw, ch) {
  const x0 = Math.max(0, Math.floor(x * CELL * s + ox)),
    y0 = Math.max(0, Math.floor(y * CELL * s + oy)),
    x1 = Math.min(cw, Math.ceil((x + w) * CELL * s + ox)),
    y1 = Math.min(ch, Math.ceil((y + h) * CELL * s + oy));
  return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}
/* one sparse mask layer: texture over its full rectangles and components, each component cut by its own mask */
export function maskPaint(g, lg, L, tex, s, ox, oy, vr) {
  if (!L.bb || !cellsIn(...L.bb, vr)) return;
  const cw = g.canvas.width,
    ch = g.canvas.height,
    dr = devCells(...L.bb, s, ox, oy, cw, ch);
  if (!dr) return;
  lg.globalCompositeOperation = 'source-over';
  lg.setTransform(1, 0, 0, 1, 0, 0);
  lg.clearRect(dr.x, dr.y, dr.w, dr.h);
  lg.setTransform(s, 0, 0, s, ox, oy);
  lg.beginPath();
  for (const r of L.fulls) if (cellsIn(...r, vr)) lg.rect(r[0] * CELL, r[1] * CELL, r[2] * CELL, r[3] * CELL);
  for (const c of L.comps)
    if (cellsIn(c.cx, c.cy, c.cw, c.ch, vr)) lg.rect(c.cx * CELL, c.cy * CELL, c.cw * CELL, c.ch * CELL);
  lg.fillStyle = pat(lg, tex);
  lg.fill();
  for (const c of L.comps) {
    const d = devCells(c.cx, c.cy, c.cw, c.ch, s, ox, oy, cw, ch);
    if (!d) continue;
    lg.save();
    lg.setTransform(1, 0, 0, 1, 0, 0);
    lg.beginPath();
    lg.rect(d.x, d.y, d.w, d.h);
    lg.clip();
    lg.setTransform(s, 0, 0, s, ox, oy);
    lg.globalCompositeOperation = 'destination-in';
    lg.drawImage(c.fill, c.x * CELL, c.y * CELL, c.w * CELL, c.h * CELL);
    lg.restore();
  }
  lg.globalCompositeOperation = 'source-over';
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(lg.canvas, dr.x, dr.y, dr.w, dr.h, dr.x, dr.y, dr.w, dr.h);
  g.restore();
}
sceneVars.layerC = null;
// scratch canvases exactly the size of the canvas being drawn (one per size, a few sizes kept): copying from an
// oversized scratch canvas was slow
export const scratchCs = new Map();
export function scratchC(w, h) {
  const k = w + 'x' + h;
  let c = scratchCs.get(k);
  if (!c) {
    c = newCanvas();
    c.width = w;
    c.height = h;
    if (scratchCs.size >= 4) scratchCs.delete(scratchCs.keys().next().value);
  } else scratchCs.delete(k);
  scratchCs.set(k, c);
  return c;
}
export function paintTerrain(g, s, ox, oy) {
  paintTerrain0(g, s, ox, oy);
  drawBelow(g, s, ox, oy);
}
export function paintTerrain0(g, s, ox, oy) {
  // draws base + painted terrain in world space at scale s, offset ox/oy (device px)
  const W = mapScene.cols * CELL,
    H = mapScene.rows * CELL;
  g.setTransform(s, 0, 0, s, ox, oy);
  g.fillStyle = pat(g, mapScene.bg);
  g.fillRect(0, 0, W, H);
  if (!mapScene.smooth) {
    hardTerrain(g);
    drawDiagHalves(g);
    drawElevation(g, s, ox, oy);
    drawCarve(g, s, ox, oy);
    return;
  }
  const cw = g.canvas.width,
    ch = g.canvas.height,
    vr = viewWorld(g, s, ox, oy);
  sceneVars.layerC = scratchC(cw, ch);
  const lg = sceneVars.layerC.getContext('2d');
  lg.imageSmoothingEnabled = true;
  lg.imageSmoothingQuality = 'high';
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  const masks = terrainMasks(),
    anyShore = masks.some((x) => x.shore),
    PAD = CELL * 1.2;
  for (const m of masks) {
    if (m.shore && mapScene.shore) {
      maskPaint(g, lg, m.shore, 'shore', s, ox, oy, vr);
      m.shore.polys.forEach((pl, i) => {
        if (plIn(pl, vr, PAD)) bankEdge(g, pl, i * 5 + 3);
      });
    }
    maskPaint(g, lg, m, m.t, s, ox, oy, vr);
    for (const c of m.comps) {
      const d = devCells(c.cx, c.cy, c.cw, c.ch, s, ox, oy, cw, ch);
      if (!d) continue;
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.beginPath();
      g.rect(d.x, d.y, d.w, d.h);
      g.clip();
      g.setTransform(s, 0, 0, s, ox, oy);
      g.drawImage(c.edge, c.x * CELL, c.y * CELL, c.w * CELL, c.h * CELL);
      g.restore();
    }
    const tuft = NATURAL_EDGE[m.t] && !(SHORE_WET.has(m.t) && anyShore && mapScene.shore) && !UNDER_BG[mapScene.bg];
    m.polys.forEach((pl, i) => {
      if (!plIn(pl, vr, PAD)) return;
      edgeRuns(pl).forEach((run, j) =>
        liquidRuns(run, true).forEach((r2, k2) => inkEdge(g, r2, tuft, i * 7 + j * 3 + k2 * 5 + m.t.length)),
      );
    });
  }
  drawFx(g, lg, masks.fx, s, ox, oy, vr);
  drawDiagHalves(g);
  drawElevation(g, s, ox, oy);
  drawCarve(g, s, ox, oy);
}
/* Raised ground: per level, a blurred + noise-roughened field gives the plateau outline; cliff faces are drawn
   outward from that outline (wider on south-facing edges), with hatching, an inked lip and foot, rocks and a cast shadow. */
sceneVars.elevCache = { key: null, levels: [] };
export function elevLevels() {
  const key = JSON.stringify([mapScene.cols, mapScene.rows, sceneVars.terrVer]);
  if (sceneVars.elevCache.key === key) return sceneVars.elevCache.levels;
  const cols = mapScene.cols,
    rows = mapScene.rows,
    W = cols * MK,
    H = rows * MK,
    vals = Object.values(mapScene.elev),
    max = vals.length ? Math.max(...vals) : 0,
    levels = [];
  const a = new Float32Array(W * H),
    b = new Float32Array(W * H);
  for (let L = 1; L <= max; L++) {
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++)
        a[y * W + x] = (mapScene.elev[((x / MK) | 0) + ',' + ((y / MK) | 0)] || 0) >= L ? 1 : 0;
    const r = Math.round(MK * 0.45);
    blur1(a, b, W, H, r, true);
    blur1(b, a, W, H, r, false);
    blur1(a, b, W, H, r, true);
    blur1(b, a, W, H, r, false);
    const F = new Float32Array(W * H),
      m = newCanvas();
    m.width = W;
    m.height = H;
    const id = m.getContext('2d').createImageData(W, H);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const p = y * W + x,
          cx = (x + 0.5) / MK,
          cy = (y + 0.5) / MK,
          v =
            a[p] -
            0.5 +
            (vnoise(cx * 1.1 + L * 9, cy * 1.1) - 0.5) * 0.3 +
            (vnoise(cx * 4 + L * 3, cy * 4 + 11) - 0.5) * 0.12;
        F[p] = v;
        const al = Math.max(0, Math.min(1, (v + 0.05) / 0.1));
        id.data[p * 4] = id.data[p * 4 + 1] = id.data[p * 4 + 2] = 255;
        id.data[p * 4 + 3] = al * 255;
      }
    m.getContext('2d').putImageData(id, 0, 0);
    levels.push({ L, mask: m, polys: worldPolys(marching(F, W, H), F, W, H) });
  }
  sceneVars.elevCache = { key, levels };
  return levels;
}
export function cliffFace(g, pl, seed) {
  const n = pl.length;
  if (n < 4) return;
  const w = pl.map(
    (q, i) =>
      CELL * (0.5 + 0.42 * Math.max(0, q.ny) + 0.06 * Math.sin(i * 0.23 + seed) + 0.04 * Math.sin(i * 0.9 + seed * 2)),
  );
  const Q = pl.map((q, i) => ({ x: q.x + q.nx * w[i], y: q.y + q.ny * w[i] }));
  const strip = (f) => {
    g.beginPath();
    pl.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)));
    for (let i = n - 1; i >= 0; i--) {
      const t = f(i);
      g.lineTo(t.x, t.y);
    }
    g.closePath();
  };
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  strip((i) => Q[i]);
  g.fillStyle = '#857d9a';
  g.fill();
  strip((i) => ({ x: pl[i].x + pl[i].nx * w[i] * 0.42, y: pl[i].y + pl[i].ny * w[i] * 0.42 }));
  g.fillStyle = 'rgba(205,198,222,.5)';
  g.fill();
  // vertical rock-face hatching, in uneven bundles
  g.strokeStyle = `rgba(${INK_RGB},.62)`;
  g.lineWidth = 1.3;
  g.beginPath();
  for (let i = 1; i < n - 1; i += 2) {
    const q = pl[i],
      l0 = 2.5,
      l1 = w[i] * (0.72 + 0.28 * hash2(i, seed + 2)),
      bend = (hash2(i, seed + 6) - 0.5) * 4;
    if (hash2((i / 5) | 0, seed + 8) < 0.18) continue;
    g.moveTo(q.x + q.nx * l0, q.y + q.ny * l0);
    g.quadraticCurveTo(
      q.x + q.nx * l1 * 0.5 - q.ny * bend,
      q.y + q.ny * l1 * 0.5 + q.nx * bend,
      q.x + q.nx * l1,
      q.y + q.ny * l1,
    );
  }
  g.stroke();
  // crack lines across the face
  g.strokeStyle = `rgba(${INK_RGB},.45)`;
  g.lineWidth = 1.1;
  g.beginPath();
  for (let i = 4; i < n - 4; i += 13) {
    if (hash2(i, seed + 12) < 0.5) continue;
    const t = 0.35 + hash2(i, seed) * 0.3,
      a = pl[i],
      b = pl[i + 3];
    g.moveTo(a.x + a.nx * w[i] * t, a.y + a.ny * w[i] * t);
    g.lineTo(b.x + b.nx * w[i + 3] * (t + 0.08), b.y + b.ny * w[i + 3] * (t + 0.08));
  }
  g.stroke();
  // jagged inked foot
  g.strokeStyle = INK;
  g.lineWidth = 2.4;
  g.beginPath();
  Q.forEach((q, i) => {
    const j = (hash2(i, seed + 1) - 0.5) * 5,
      x = q.x + pl[i].nx * j,
      y = q.y + pl[i].ny * j;
    i ? g.lineTo(x, y) : g.moveTo(x, y);
  });
  g.stroke();
  // bold lip with a pale highlight and grass tufts hanging over
  g.strokeStyle = 'rgba(240,236,245,.75)';
  g.lineWidth = 3;
  g.beginPath();
  pl.forEach((q, i) => {
    const x = q.x + q.nx * 4,
      y = q.y + q.ny * 4;
    i ? g.lineTo(x, y) : g.moveTo(x, y);
  });
  g.stroke();
  g.strokeStyle = INK;
  g.lineWidth = 3.4;
  g.beginPath();
  pl.forEach((q, i) => {
    const j = (hash2(i, seed + 3) - 0.5) * 1.4,
      x = q.x + q.nx * j,
      y = q.y + q.ny * j;
    i ? g.lineTo(x, y) : g.moveTo(x, y);
  });
  g.stroke();
  g.lineWidth = 1.5;
  g.beginPath();
  for (let i = 2; i < n - 2; i += 2) {
    if (hash2(i, seed + 15) > 0.4) continue;
    const q = pl[i],
      tx = -q.ny,
      ty = q.nx,
      l = 3 + hash2(i, seed + 16) * 5;
    for (const k of [-1, 1]) {
      g.moveTo(q.x + tx * k * 2, q.y + ty * k * 2);
      g.lineTo(q.x + q.nx * l + tx * k * 3, q.y + q.ny * l + ty * k * 3);
    }
  }
  g.stroke();
  g.restore();
  // loose rocks at the foot
  for (let i = 3; i < n - 3; i += 6) {
    if (hash2(i, seed + 7) > 0.42) continue;
    const q = Q[i];
    g.save();
    g.translate(q.x + pl[i].nx * (3 + hash2(i, seed + 9) * 8), q.y + pl[i].ny * (3 + hash2(i, seed + 9) * 8));
    g.scale(CELL, CELL);
    rockShape(g, 0, 0, 0.045 + hash2(i, seed + 4) * 0.07, i + seed * 31, ['#c9c2b4', '#b7b0a3', '#d6cfc2'][i % 3]);
    g.restore();
  }
}
export function drawElevation(g, s, ox, oy) {
  if (sceneVars.tileLook) return drawElevationTiles(g);
  const lv = elevLevels();
  if (!lv.length) return;
  const vr = viewWorld(g, s, ox, oy);
  const W = mapScene.cols * CELL,
    H = mapScene.rows * CELL,
    cw = g.canvas.width,
    ch = g.canvas.height;
  sceneVars.layerC = scratchC(cw, ch);
  let lg = sceneVars.layerC.getContext('2d');
  for (const L of lv) {
    // the DM table (v63 viewer) draws the cliff shadow at quarter size, which is much quicker; it sets sceneVars.quickShadow
    if (sceneVars.quickShadow) {
      const q = 4,
        qw = Math.ceil(cw / q),
        qh = Math.ceil(ch / q),
        SQ = scratchC(qw, qh),
        sq = SQ.getContext('2d'),
        BIG = W + CELL * 8;
      sq.setTransform(1, 0, 0, 1, 0, 0);
      sq.clearRect(0, 0, qw, qh);
      sq.setTransform(s / q, 0, 0, s / q, ox / q, oy / q);
      sq.shadowColor = 'rgba(38,22,78,.62)';
      sq.shadowBlur = (0.8 * CELL * s) / q;
      sq.shadowOffsetX = ((0.55 * CELL + BIG) * s) / q;
      sq.shadowOffsetY = (1.35 * CELL * s) / q;
      sq.drawImage(L.mask, -BIG, 0, W, H);
      sq.shadowColor = 'transparent';
      sq.shadowBlur = 0;
      sq.shadowOffsetX = sq.shadowOffsetY = 0;
      sceneVars.layerC = scratchC(cw, ch);
      lg = sceneVars.layerC.getContext('2d');
      lg.globalCompositeOperation = 'source-over';
      lg.setTransform(1, 0, 0, 1, 0, 0);
      lg.clearRect(0, 0, cw, ch);
      lg.imageSmoothingEnabled = true;
      lg.drawImage(SQ, 0, 0, qw * q, qh * q);
      lg.setTransform(s, 0, 0, s, ox, oy);
      lg.globalCompositeOperation = 'destination-out';
      lg.drawImage(L.mask, 0, 0, W, H);
      lg.globalCompositeOperation = 'source-over';
    } else {
    lg.globalCompositeOperation = 'source-over';
    lg.setTransform(1, 0, 0, 1, 0, 0);
    lg.clearRect(0, 0, cw, ch);
    lg.setTransform(s, 0, 0, s, ox, oy);
    lg.shadowColor = 'rgba(38,22,78,.62)';
    lg.shadowBlur = 0.8 * CELL * s;
    lg.shadowOffsetX = 0.55 * CELL * s;
    lg.shadowOffsetY = 1.35 * CELL * s;
    lg.drawImage(L.mask, 0, 0, W, H);
    lg.shadowColor = 'transparent';
    lg.shadowBlur = 0;
    lg.shadowOffsetX = lg.shadowOffsetY = 0;
    lg.globalCompositeOperation = 'destination-out';
    lg.drawImage(L.mask, 0, 0, W, H);
    lg.globalCompositeOperation = 'source-over';
    }
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(sceneVars.layerC, 0, 0);
    g.restore();
    g.save();
    g.globalCompositeOperation = 'soft-light';
    g.globalAlpha = 0.28;
    g.drawImage(L.mask, 0, 0, W, H);
    g.globalCompositeOperation = 'screen';
    g.globalAlpha = 0.035;
    g.drawImage(L.mask, 0, 0, W, H);
    g.restore();
    L.polys.forEach((pl, i) => {
      if (plIn(pl, vr, CELL * 2.5)) cliffFace(g, pl, i * 13 + L.L * 5);
    });
  }
}
