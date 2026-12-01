// A map view: draws one level of a map on a canvas through a camera, from cached tiles.
//
// Back to front: a small overview picture (shown at once while tiles are still being built), the ground and
// stamp tiles, then paper, mood lighting, fog and DM markers. Tiles are built a few per frame, nearest the
// middle of the screen first, so opening a big map never freezes the page.
import { CELL } from '../stamps/art/index.js';
import { newCanvas } from '../core/canvas.js';
import { createCamera, fitMap } from './camera.js';
import { showLevel, startLevel } from './level-scene.js';
import { pixelRatio } from './quality.js';
import { drawGroundAndStamps, drawOverlays } from './static-scene.js';
import { TILE_PIXELS, createTileCache } from './tiles.js';

const SHARPEN_AFTER_MS = 150; // while zooming, the last tiles are stretched; sharp ones follow when the zoom rests
let viewCount = 0;

/**
 * createMapView({ canvas, scheduler, quality, tileBudgetMs, now })
 * Call setMap(), then the view redraws itself whenever something asks the scheduler for a frame.
 */
export function createMapView({ canvas, scheduler, quality = 'auto', tileBudgetMs = 10, now = () => performance.now() }) {
  const viewId = ++viewCount;
  const tiles = createTileCache();
  const camera = createCamera();
  const show = { grid: true, fog: 0, dmMarkers: false };
  let map = null;
  let levelNumber = 0;
  let look = {};
  let edits = 0; // bumped by invalidate(): the map changed in a way the tiles must pick up
  let overview = null; // { key, canvas, scale }
  let tileScale = 0; // the scale the tiles on screen were built at
  let zoomMovedAt = -Infinity;
  let lastScale = 0;
  const counters = { frames: 0, tilesBuilt: 0, lastFrameMs: 0 };

  const sceneKey = () => [viewId, edits, levelNumber, JSON.stringify(look), show.grid, map.meta.grid.show, map.meta.grid.style,
    map.meta.season, map.meta.smooth, map.meta.shore, map.meta.roofs].join('|');

  function resize() {
    const ratio = pixelRatio(quality);
    const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
    const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    return ratio;
  }

  function buildOverview(key) {
    const { cols, rows } = map.meta;
    const pixelsPerCell = Math.max(6, Math.min(16, Math.floor(Math.sqrt(4e6 / (cols * rows)))));
    const picture = newCanvas(cols * pixelsPerCell, rows * pixelsPerCell);
    const scale = pixelsPerCell / CELL;
    drawGroundAndStamps(picture.getContext('2d'), { scale, offsetX: 0, offsetY: 0, grid: show.grid, gridPixel: 1 });
    overview = { key, canvas: picture, scale };
  }

  function draw() {
    if (!map) return;
    const started = now();
    const ratio = resize();
    const g = canvas.getContext('2d');
    showLevel(map, levelNumber, look);
    const key = sceneKey();
    const scale = camera.zoom * ratio;
    const offsetX = Math.round(camera.panX * ratio);
    const offsetY = Math.round(camera.panY * ratio);
    tiles.keepOnly(key);

    let budget = tileBudgetMs;
    if (!overview || overview.key !== key) {
      buildOverview(key);
      budget = 0; // the overview is this frame's work; tiles start with the next frame
    }
    if (scale !== lastScale) {
      zoomMovedAt = started;
      lastScale = scale;
    }
    if (scale !== tileScale) {
      if (tileScale && started - zoomMovedAt < SHARPEN_AFTER_MS) scheduler.requestFrame('sharpen', SHARPEN_AFTER_MS + 10);
      else tileScale = scale;
    }
    const stretch = scale / tileScale;

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.imageSmoothingEnabled = true;

    // which tiles the screen needs
    const mapWidth = map.meta.cols * CELL * tileScale;
    const mapHeight = map.meta.rows * CELL * tileScale;
    const firstCol = Math.max(0, Math.floor(-offsetX / stretch / TILE_PIXELS));
    const firstRow = Math.max(0, Math.floor(-offsetY / stretch / TILE_PIXELS));
    const lastCol = Math.min(Math.ceil(mapWidth / TILE_PIXELS) - 1, Math.floor((canvas.width - offsetX) / stretch / TILE_PIXELS));
    const lastRow = Math.min(Math.ceil(mapHeight / TILE_PIXELS) - 1, Math.floor((canvas.height - offsetY) / stretch / TILE_PIXELS));
    const wanted = [];
    for (let row = firstRow; row <= lastRow; row++) {
      for (let col = firstCol; col <= lastCol; col++) {
        const centreX = offsetX + (col + 0.5) * TILE_PIXELS * stretch - canvas.width / 2;
        const centreY = offsetY + (row + 0.5) * TILE_PIXELS * stretch - canvas.height / 2;
        wanted.push({ col, row, far: centreX * centreX + centreY * centreY, tile: tiles.get(key, tileScale, col, row) });
      }
    }
    const missing = wanted.filter((entry) => !entry.tile).sort((a, b) => a.far - b.far);
    if (missing.length) { // the overview fills the gaps until their tiles are ready
      const k = scale / overview.scale;
      g.drawImage(overview.canvas, offsetX, offsetY, overview.canvas.width * k, overview.canvas.height * k);
    }
    let left = missing.length;
    for (const entry of missing) {
      if (now() - started >= budget) break;
      entry.tile = tiles.build(key, tileScale, entry.col, entry.row, (context, tileOffsetX, tileOffsetY) => {
        drawGroundAndStamps(context, { scale: tileScale, offsetX: tileOffsetX, offsetY: tileOffsetY, grid: show.grid, gridPixel: ratio });
      });
      counters.tilesBuilt++;
      left--;
    }
    for (const entry of wanted) {
      if (!entry.tile) continue;
      const size = TILE_PIXELS * stretch;
      g.drawImage(entry.tile, offsetX + entry.col * size, offsetY + entry.row * size, size, size);
    }
    drawOverlays(g, { scale, offsetX, offsetY, fog: show.fog, dmMarkers: show.dmMarkers });
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (left) scheduler.requestFrame('tiles');
    counters.frames++;
    counters.lastFrameMs = now() - started;
    counters.tilesMissing = left;
  }

  const stopListening = scheduler.onFrame(draw);

  return {
    camera,
    draw,
    /** Show a map. `level` defaults to the level the map was saved on. */
    setMap(newMap, level = startLevel(newMap)) {
      map = newMap;
      levelNumber = level;
      edits++;
      scheduler.requestFrame('map');
    },
    setLevel(level) {
      if (!map.levels.has(level)) return false;
      levelNumber = level;
      scheduler.requestFrame('level');
      return true;
    },
    /** Look overrides for this screen (for example { roofs: false }) and what to draw on top. */
    setLook(newLook) {
      look = { ...newLook };
      scheduler.requestFrame('look');
    },
    setShow(options) {
      Object.assign(show, options);
      scheduler.requestFrame('show');
    },
    /** The map was edited: rebuild the tiles. */
    invalidate() {
      edits++;
      scheduler.requestFrame('edit');
    },
    fit(margin = 0) {
      if (map) fitMap(camera, map.meta.cols, map.meta.rows, canvas.clientWidth, canvas.clientHeight, margin);
      scheduler.requestFrame('camera');
    },
    get level() { return levelNumber; },
    stats: () => ({ ...counters, ...tiles.stats() }),
    destroy() {
      stopListening();
      tiles.clear();
      overview = null;
      map = null;
    },
  };
}
