// TM0.7.2: what a map tile's ground picture is drawn from (moved from the table's moved v63 code: src/apps/table/v63/
// screen.js baseSteps and the tile geometry, speed.js paintTerrainG, basics.js OPENABLE/CHESTS; the statements are
// v63's own), here in the engine so the same code draws tiles on the page and in the tile worker
// (src/apps/table/tile-worker.js). It reads the shared scene (mapScene, sceneVars) and nothing of the table's.
import { newCanvas } from '../core/canvas.js';
import { OPENABLE } from './room-facts.js';
import {
  bankEdge,
  devCells,
  drawBelow,
  drawCarve,
  drawDiagHalves,
  drawElevation,
  drawFx,
  drawGrid,
  drawObj,
  drawWallNet,
  edgeRuns,
  hardTerrain,
  inkEdge,
  liquidRuns,
  mapScene,
  maskPaint,
  pat,
  plIn,
  sceneVars,
  scratchC,
  terrainMasks,
  viewWorld,
} from './scene/index.js';
import { CELL, JOINW, NATURAL_EDGE, SHORE_WET, STAMPS, UNDER_BG } from '../stamps/art/index.js';

export const TB = 2; // the bleed round a tile's canvas (as the table's TB)
sceneVars.TILE_DL = 0; // the time a tile step should yield by (the table's pump sets it)
export const CHESTS = new Set(['chest', 'trunk']);
export const objR = (o) => {
  const d = STAMPS[o.type];
  return ((Math.max(d.w * (o.len || 1), d.h) / 2) * 1.45 + (d.light ? 1.8 : 0.6)) * o.scale * CELL;
};
export const inRect = (o, r, pad) => {
  const R = objR(o) + (pad || 0);
  return o.x + R >= r.x && o.x - R <= r.x + r.w && o.y + R >= r.y && o.y - R <= r.y + r.h;
};
export const tXf = (t) => ({ s: t.k, ox: -t.x * t.k + TB, oy: -t.y * t.k + TB });
export const tRect = (t) => {
  const p = TB / t.k;
  return { x: t.x - p, y: t.y - p, w: t.w + 2 * p, h: t.h + 2 * p };
};
// TM1.20.0 (F): canvases of tiles dropped far from the view are kept (up to POOL_MAX) and handed to the next tiles of
// the same size, cleared, instead of making new ones: fewer canvases for the browser to clean up mid-pan
const POOL = [];
const POOL_MAX = 48;
/** A dropped tile's canvases go back to the pool (call only once nothing draws the tile any more). */
export function releaseTile(t) {
  if (!t) return;
  const seen = new Set();
  for (const n of ['base', 'frame', 'dark', 'old']) {
    const c = t[n];
    t[n] = null;
    if (!c || !c.getContext || seen.has(c)) continue;
    if (POOL.length >= POOL_MAX) {
      c.width = 0; // its memory goes back now, not in one long clean-up later
      continue;
    }
    seen.add(c);
    POOL.push(c);
  }
}
function pooled(w, h) {
  const i = POOL.findIndex((c) => c.width === w && c.height === h);
  if (i < 0) return null;
  const c = POOL.splice(i, 1)[0];
  const g = c.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
  g.filter = 'none';
  g.clearRect(0, 0, w, h);
  return c;
}
export const tCan = (t, n) => {
  let c = t[n];
  if (!c || c.width !== t.cw || c.height !== t.ch || !c.getContext) {
    c = t[n] = pooled(t.cw, t.ch) || newCanvas(t.cw, t.ch);
  }
  return c;
};
/**
 * TM1.0.3: run a tile's drawing steps with its sway set in place: the trees that sway at the tile's zoom (sceneVars.swaySetFor(k),
 * which the table and the tile worker set) leave their crowns out of it; every other tree is drawn in like any stamp. Set
 * again at each step, as tiles' steps interleave.
 */
export function* swayedSteps(t, it) {
  for (;;) {
    const was = sceneVars.SWAYSET;
    sceneVars.SWAYSET = sceneVars.SWAY_ON && sceneVars.swaySetFor ? sceneVars.swaySetFor(t.k) || null : null;
    let r;
    try {
      r = it.next();
    } finally {
      sceneVars.SWAYSET = was;
    }
    if (r.done) return r.value;
    yield;
  }
}
// in steps: the ground, then the stamps ~60 at a time (pump() and rebuildAll() run the steps a few ms at a time)
export const baseSteps = (t, dpr = 1) => swayedSteps(t, baseStepsRaw(t, dpr));
function* baseStepsRaw(t, dpr = 1) {
  const g = tCan(t, 'base').getContext('2d'),
    { s, ox, oy } = tXf(t),
    R = tRect(t),
    W = mapScene.cols * CELL,
    H = mapScene.rows * CELL,
    ppc = s * CELL;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, t.cw, t.ch);
  g.fillStyle = '#000';
  g.fillRect(0, 0, t.cw, t.ch);
  g.setTransform(s, 0, 0, s, ox, oy);
  g.save();
  g.beginPath();
  g.rect(0, 0, W, H);
  g.clip();
  yield* paintTerrainG(g, s, ox, oy);
  g.setTransform(s, 0, 0, s, ox, oy);
  g.restore();
  yield;
  const objs = mapScene.objects.filter(
    (o) =>
      !o.hid &&
      !OPENABLE.has(o.type) &&
      !CHESTS.has(o.type) &&
      !STAMPS[o.type].top &&
      !STAMPS[o.type].roof &&
      !STAMPS[o.type].shelter &&
      !STAMPS[o.type].dm &&
      !STAMPS[o.type].anim,
  );
  let G = g;
  const step = () => {
    G.setTransform(s, 0, 0, s, ox, oy);
    G.save();
    G.beginPath();
    G.rect(0, 0, W, H);
    G.clip();
  };
  let n = 0;
  step();
  for (const o of objs)
    if (STAMPS[o.type].decal && inRect(o, R)) {
      drawObj(G, o, 1, ppc);
      if (++n % 60 === 0 || performance.now() > sceneVars.TILE_DL) {
        G.restore();
        yield;
        step();
      }
    }
  // v27: with water anims on the map, grid + stamps go on their own layer so ripples can sit under them
  if (mapScene.objects.some((o) => STAMPS[o.type].under)) {
    G.restore();
    G = tCan(t, 'objs').getContext('2d');
    G.setTransform(1, 0, 0, 1, 0, 0);
    G.clearRect(0, 0, t.cw, t.ch);
    step();
  } else t.objs = null;
  if (mapScene.grid.show && !t.noGrid) drawGrid(G, s, dpr); // grid on the ground, under every stamp
  const jws = objs.filter((o) => JOINW.has(o.type) && inRect(o, R, CELL * 2));
  let jDone = false;
  for (const o of objs) {
    const d = STAMPS[o.type];
    if (d.decal) continue;
    if (JOINW.has(o.type)) {
      if (!jDone) {
        drawWallNet(G, jws, ppc);
        jDone = true;
      }
      continue;
    }
    if (inRect(o, R)) {
      drawObj(G, o, 1, ppc);
      if (++n % 60 === 0 || performance.now() > sceneVars.TILE_DL) {
        G.restore();
        yield;
        step();
      }
    }
  }
  G.restore();
  if (G !== g) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(t.objs, 0, 0);
  }
  t.stage = 1;
}
export function* paintTerrainG(g, s, ox, oy) {
  const W = mapScene.cols * CELL,
    H = mapScene.rows * CELL,
    dl = () => performance.now() > sceneVars.TILE_DL;
  g.setTransform(s, 0, 0, s, ox, oy);
  g.fillStyle = pat(g, mapScene.bg);
  g.fillRect(0, 0, W, H);
  if (!mapScene.smooth) {
    hardTerrain(g);
    drawDiagHalves(g);
    drawElevation(g, s, ox, oy);
    drawCarve(g, s, ox, oy);
    drawBelow(g, s, ox, oy);
    return;
  }
  const cw = g.canvas.width,
    ch = g.canvas.height,
    vr = viewWorld(g, s, ox, oy),
    getLg = () => {
      sceneVars.layerC = scratchC(cw, ch);
      const lg = sceneVars.layerC.getContext('2d');
      lg.imageSmoothingEnabled = true;
      lg.imageSmoothingQuality = 'high';
      return lg;
    };
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  const masks = terrainMasks(),
    anyShore = masks.some((x) => x.shore),
    PAD = CELL * 1.2;
  for (const m of masks) {
    const lg = getLg();
    g.setTransform(s, 0, 0, s, ox, oy);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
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
    if (dl()) yield;
  }
  g.setTransform(s, 0, 0, s, ox, oy);
  drawFx(g, getLg(), masks.fx, s, ox, oy, vr);
  if (dl()) yield;
  g.setTransform(s, 0, 0, s, ox, oy);
  drawDiagHalves(g);
  drawElevation(g, s, ox, oy);
  if (dl()) yield;
  g.setTransform(s, 0, 0, s, ox, oy);
  drawCarve(g, s, ox, oy);
  drawBelow(g, s, ox, oy);
}
