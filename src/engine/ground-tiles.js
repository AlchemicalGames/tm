// The ground of a live, editable screen, kept as cached tiles.
//
// Painting the ground (blended edges, riverbanks, cliffs) is the slow part of drawing a map, so a screen
// that redraws often keeps it in 512-pixel tiles at the screen's own scale. When the ground changes, or the
// zoom, the old tiles stay on screen (stretched if need be) and the new ones replace them a few per frame,
// nearest the middle first. Cells a brush has just painted show flat at once and blend in when their tile
// is ready. This replaces v63's whole-map terrain bitmap: it is sharp at every zoom and its memory is capped.
import { CELL } from '../stamps/art/index.js';
import { newCanvas } from '../core/canvas.js';
import { LVPIC, diagKey, hardTerrain, mapScene, maskKey, maskSteps, paintTerrain, pat, sceneVars } from './scene/index.js';
import { TILE_PIXELS } from './tiles.js';

const MASK_SLICE_MS = 12; // blend masks are worked out in slices this long, as v63 did
const BRUSH_REST_MS = 250; // during a brush stroke the old picture stays until the brush has rested this long (v63's rule)
const QUICK_PIXELS_PER_CELL = 8;

/** Ground cells a brush changed that the tiles may not show yet: "x,y" -> [ground key, order]. */
export const pendingCells = new Map();
let pendingOrder = 0;

export function notePendingCell(cellKey, ground) {
  pendingCells.set(cellKey, [ground, ++pendingOrder]);
}

/**
 * Paint the board's ground at scale `scale`, shifted by (offsetX, offsetY) canvas pixels.
 * `tileLook` gives the editor's Tile view: plain squares, no blending.
 */
export function paintGround(g, scale, offsetX, offsetY, tileLook = false) {
  if (!tileLook) {
    paintTerrain(g, scale, offsetX, offsetY);
    return;
  }
  const smooth = mapScene.smooth;
  mapScene.smooth = false;
  sceneVars.tileLook = true;
  try {
    paintTerrain(g, scale, offsetX, offsetY);
  } finally {
    mapScene.smooth = smooth;
    sceneVars.tileLook = false;
  }
}

/**
 * createGroundLayer({ requestFrame, budgetMs, maxTiles, clearsPending, now })
 *
 *   paint(g, scale, offsetX, offsetY)   draw the ground from tiles (pass it to drawSceneBase as `ground`)
 *   stamp()                             changes whenever paint() would draw something different
 *   busy()                              true while tiles or blend masks are still being made
 *   wantsFrame()                        true when another paint() would build more tiles
 *   outOfDate()                         true while the screen shows older ground (the "working" sign)
 *   setTileLook(on), hold(on), reset()
 */
export function createGroundLayer({ requestFrame, budgetMs = 10, maxTiles = 160, clearsPending = false, now = () => performance.now() }) {
  let tileLook = false;
  let fresh = { key: '', scale: 0, tiles: new Map(), order: 0 }; // tiles of the ground as it is now
  let stale = null; // the tiles shown before, kept on screen until the fresh ones are ready
  let version = 0;
  let working = false;
  let outOfDate = false; // what is on screen is older ground, or a stand-in (not just a less sharp copy)
  let maskJob = null;
  let waiting = false; // nothing more can be built until the masks are ready or the brush rests
  let brushing = false; // a brush stroke is in progress (set by the screen through hold())
  let contentChangedAt = -Infinity;
  let restTimer = 0;
  let quick = null;
  const spare = [];

  const contentKey = () => JSON.stringify([mapScene.cols, mapScene.rows, mapScene.bg, mapScene.season, tileLook || mapScene.smooth,
    tileLook || mapScene.shore, sceneVars.terrVer, diagKey(), mapScene.cur,
    mapScene.cur > 0 ? (LVPIC.get(mapScene.cur) || { v: 0 }).v : 0, tileLook]);

  /** Something this layer was waiting for has happened: what paint() draws next will differ. */
  function wake() {
    version++;
    requestFrame('ground');
  }

  function recycle(set) {
    if (!set) return;
    for (const tile of set.tiles.values()) if (spare.length < 12) spare.push(tile);
    set.tiles.clear();
  }

  function retarget(key, scale) {
    if (fresh.key === key && fresh.scale === scale) return;
    if (fresh.tiles.size) {
      recycle(stale);
      stale = fresh;
    }
    if (fresh.key !== key) contentChangedAt = now();
    fresh = { key, scale, tiles: new Map(), order: pendingOrder };
    version++;
  }

  /**
   * The blend masks of the ground. They take a while on a big map, so they are worked out in short slices
   * between frames (as v63 did), and a frame is asked for when they are done. True when they are ready.
   */
  function masksReady() {
    if (tileLook || !mapScene.smooth) return true;
    const key = maskKey();
    if (sceneVars.maskCache.key === key) {
      maskJob = null;
      return true;
    }
    if (!maskJob || maskJob.key !== key) {
      maskJob = { key, steps: maskSteps(key) };
      const job = maskJob;
      const slice = () => {
        if (maskJob !== job) return; // the ground changed again: a newer job has taken over
        if (maskKey() !== job.key) { // another level or another ground is on the board now
          maskJob = null;
          requestFrame('ground');
          return;
        }
        const started = now();
        while (now() - started < MASK_SLICE_MS) {
          if (job.steps.next().done) {
            maskJob = null;
            wake();
            return;
          }
        }
        setTimeout(slice, 0);
      };
      setTimeout(slice, 0);
    }
    return false;
  }

  /**
   * A small flat-coloured picture of the whole level, shown where no tile exists yet. It is only a
   * stand-in for a few frames, so while older tiles are on screen it is not redrawn for every brush move.
   */
  function quickPicture() {
    const key = [mapScene.cols, mapScene.rows, mapScene.cur, mapScene.bg, mapScene.season, stale && stale.tiles.size ? '' : sceneVars.terrVer].join('|');
    if (quick && (quick.key === key || (stale && stale.tiles.size && quick.key.startsWith(key)))) return quick.canvas;
    const canvas = quick ? quick.canvas : newCanvas(1, 1);
    canvas.width = mapScene.cols * QUICK_PIXELS_PER_CELL;
    canvas.height = mapScene.rows * QUICK_PIXELS_PER_CELL;
    const context = canvas.getContext('2d');
    context.setTransform(QUICK_PIXELS_PER_CELL / CELL, 0, 0, QUICK_PIXELS_PER_CELL / CELL, 0, 0);
    context.fillStyle = pat(context, mapScene.bg);
    context.fillRect(0, 0, mapScene.cols * CELL, mapScene.rows * CELL);
    hardTerrain(context);
    quick = { key, canvas };
    return canvas;
  }

  function buildTile(col, row) {
    const canvas = spare.pop() || newCanvas(TILE_PIXELS, TILE_PIXELS);
    const context = canvas.getContext('2d');
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.globalAlpha = 1;
    context.globalCompositeOperation = 'source-over';
    context.clearRect(0, 0, TILE_PIXELS, TILE_PIXELS);
    paintGround(context, fresh.scale, -col * TILE_PIXELS, -row * TILE_PIXELS, tileLook);
    fresh.tiles.set(col + ',' + row, canvas);
    version++;
    return canvas;
  }

  function touch(set, key) { // most recently used last, so the oldest can be dropped first
    const tile = set.tiles.get(key);
    if (tile) {
      set.tiles.delete(key);
      set.tiles.set(key, tile);
    }
    return tile;
  }

  function trim() {
    while (fresh.tiles.size > maxTiles) {
      const oldest = fresh.tiles.keys().next().value;
      if (spare.length < 12) spare.push(fresh.tiles.get(oldest));
      fresh.tiles.delete(oldest);
    }
  }

  function tileRange(scale, offsetX, offsetY, width, height) {
    const size = TILE_PIXELS;
    const lastCol = Math.ceil((mapScene.cols * CELL * scale) / size) - 1;
    const lastRow = Math.ceil((mapScene.rows * CELL * scale) / size) - 1;
    return {
      col0: Math.max(0, Math.floor(-offsetX / size)), col1: Math.min(lastCol, Math.floor((width - 1 - offsetX) / size)),
      row0: Math.max(0, Math.floor(-offsetY / size)), row1: Math.min(lastRow, Math.floor((height - 1 - offsetY) / size)),
    };
  }

  function paint(g, scale, viewOffsetX, viewOffsetY) {
    const started = now();
    const { width, height } = g.canvas;
    const offsetX = Math.round(viewOffsetX); // whole pixels, so neighbouring tiles meet without a seam
    const offsetY = Math.round(viewOffsetY);
    const key = contentKey();
    retarget(key, scale);

    const range = tileRange(scale, offsetX, offsetY, width, height);
    const wanted = [];
    for (let row = range.row0; row <= range.row1; row++) {
      for (let col = range.col0; col <= range.col1; col++) {
        const centreX = offsetX + (col + 0.5) * TILE_PIXELS - width / 2;
        const centreY = offsetY + (row + 0.5) * TILE_PIXELS - height / 2;
        wanted.push({ col, row, far: centreX * centreX + centreY * centreY, tile: touch(fresh, col + ',' + row) });
      }
    }
    const missing = wanted.filter((entry) => !entry.tile).sort((a, b) => a.far - b.far);

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.imageSmoothingEnabled = true;
    if (missing.length) { // what was there before shows through until the new tiles are ready
      const picture = quickPicture();
      g.drawImage(picture, offsetX, offsetY, mapScene.cols * CELL * scale, mapScene.rows * CELL * scale);
      if (stale && stale.tiles.size) {
        const size = TILE_PIXELS * (scale / stale.scale);
        for (const [tileKey, tile] of stale.tiles) {
          const comma = tileKey.indexOf(',');
          const x = offsetX + +tileKey.slice(0, comma) * size;
          const y = offsetY + +tileKey.slice(comma + 1) * size;
          if (x < width && y < height && x + size > 0 && y + size > 0) g.drawImage(tile, x, y, size, size);
        }
      }
    }

    let left = missing.length;
    // mid-stroke, with the old picture to show: don't start work that the next brush move would throw away
    const resting = brushing && stale && stale.tiles.size && now() - contentChangedAt < BRUSH_REST_MS;
    if (resting) {
      clearTimeout(restTimer);
      restTimer = setTimeout(wake, BRUSH_REST_MS + 10);
    }
    if (left && !resting && masksReady()) {
      let built = 0;
      for (const entry of missing) {
        if (built && now() - started >= budgetMs) break;
        entry.tile = buildTile(entry.col, entry.row);
        built++;
        left--;
      }
      trim();
    }
    for (const entry of wanted) {
      if (entry.tile) g.drawImage(entry.tile, offsetX + entry.col * TILE_PIXELS, offsetY + entry.row * TILE_PIXELS);
    }

    if (pendingCells.size) { // cells painted since their tile was made show flat for now
      g.setTransform(scale, 0, 0, scale, offsetX, offsetY);
      const cellPixels = CELL * scale;
      for (const [cellKey, [ground, order]] of pendingCells) {
        const comma = cellKey.indexOf(',');
        const col = +cellKey.slice(0, comma);
        const row = +cellKey.slice(comma + 1);
        const tileKey = Math.floor(((col + 0.5) * cellPixels) / TILE_PIXELS) + ',' + Math.floor(((row + 0.5) * cellPixels) / TILE_PIXELS);
        if (order <= fresh.order && fresh.tiles.has(tileKey)) continue;
        g.fillStyle = pat(g, ground);
        g.fillRect(col * CELL, row * CELL, CELL, CELL);
      }
    }

    working = left > 0;
    outOfDate = working && !(stale && stale.tiles.size && stale.key === fresh.key);
    waiting = resting || !!maskJob;
    if (working) {
      if (!waiting) requestFrame('ground'); // tiles left to build next frame; a mask job or a resting brush asks later
    } else {
      if (stale) {
        recycle(stale);
        stale = null;
      }
      if (clearsPending) {
        for (const [cellKey, [, order]] of pendingCells) if (order <= fresh.order) pendingCells.delete(cellKey);
      }
    }
  }

  return {
    paint,
    stamp: () => contentKey() + '#' + version, // the content as it is now, even before paint() has caught up with it
    busy: () => working,
    /** True while the screen shows older ground or a stand-in; false when tiles are only being sharpened after a zoom. */
    outOfDate: () => outOfDate,
    /** True when painting again next frame would make progress (tiles left to build, masks ready). */
    wantsFrame: () => working && !waiting,
    setTileLook(on) {
      tileLook = !!on;
    },
    /** Tell the layer a brush stroke is in progress (true) or over (false). */
    hold(on) {
      if (brushing && !on && waiting) wake(); // the stroke is over: get on with it
      brushing = !!on;
    },
    /** Another level or another map is on the board: nothing shown so far is worth keeping on screen. */
    reset() {
      recycle(fresh);
      recycle(stale);
      stale = null;
      quick = null;
      maskJob = null;
      fresh = { key: '', scale: 0, tiles: new Map(), order: 0 };
      version++;
    },
    get tileLook() {
      return tileLook;
    },
    stats: () => ({ fresh: fresh.tiles.size, stale: stale ? stale.tiles.size : 0, version, masks: maskJob ? 'working' : 'idle' }),
  };
}
