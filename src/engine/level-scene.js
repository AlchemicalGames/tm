// Puts one level of a map "on the drawing board": fills the scene the drawing code reads (ground cells,
// objects, look settings) and brings back that level's cached ground pictures.
//
// The drawing code moved from v63 draws one level at a time from a shared scene object. Every level keeps
// its own bundle of caches (blend masks, cave rims, cliffs, glow, fog, the picture of the level below), so
// switching back to a level is instant.
import { CELL } from '../stamps/art/index.js';
import { LVPIC, drawSceneBase, mapScene, sceneVars } from './scene/index.js';
import { newCanvas } from '../core/canvas.js';

const CACHED_LEVELS = 4; // levels whose ground pictures are kept at once (as v63 did)
const bundles = new WeakMap(); // Level -> bundle
const recent = []; // bundles with caches, oldest first
let stamp = 0; // never repeats, so cache keys from different levels or revisions can't collide
let shown = null; // the bundle on the drawing board

const emptyCaches = () => ({
  maskCache: { key: null, masks: [] },
  carveCache: { key: null, d: null },
  elevCache: { key: null, levels: [] },
  tglow: { key: null, d: null },
  fogC: { ver: -1, c: null },
});
const CACHE_NAMES = Object.keys(emptyCaches());

function cellsToKeyed(level, cols) {
  const terrain = {};
  const elev = {};
  const fog = new Set();
  for (let index = 0; index < level.terrain.length; index++) {
    const key = (index % cols) + ',' + Math.floor(index / cols);
    if (level.terrain[index]) terrain[key] = level.palette[level.terrain[index]];
    if (level.elev[index]) elev[key] = level.elev[index];
    if (level.fog[index]) fog.add(key);
  }
  return { terrain, elev, fog };
}

/**
 * The cache bundle of a level. It is rebuilt when the level changes: code that edits a level adds one to
 * `level.rev` (ground, raised ground or size) or `level.fogRev` (fog cells).
 */
function bundleFor(map, level) {
  const { cols, rows } = map.meta;
  const rev = level.rev || 0;
  const fogRev = level.fogRev || 0;
  let bundle = bundles.get(level);
  if (!bundle || bundle.rev !== rev || bundle.cols !== cols || bundle.rows !== rows) {
    bundle = { rev, cols, rows, fogRev: -1, terrVer: ++stamp, cells: cellsToKeyed(level, cols), below: null, ...emptyCaches() };
    bundles.set(level, bundle);
  }
  if (bundle.fogRev !== fogRev) {
    if (bundle.fogRev !== -1) bundle.cells.fog = cellsToKeyed(level, cols).fog;
    bundle.fogRev = fogRev;
    bundle.fogVer = ++stamp;
  }
  return bundle;
}

function stash() {
  if (shown) for (const name of CACHE_NAMES) shown[name] = sceneVars[name];
}

function adopt(map, levelNumber, look) {
  const level = map.levels.get(levelNumber);
  if (!level) throw new Error(`The map has no level ${levelNumber}`);
  stash();
  const bundle = bundleFor(map, level);
  const meta = map.meta;
  Object.assign(mapScene, {
    cols: meta.cols, rows: meta.rows, season: meta.season, smooth: meta.smooth, shore: meta.shore,
    paper: meta.paper, grain: meta.grain, coffee: meta.coffee, roofs: meta.roofs,
    grid: { show: meta.grid.show, style: meta.grid.style },
    bg: level.bg, mood: level.mood, objects: level.objects, fogOn: level.fogDefault,
    terrain: bundle.cells.terrain, elev: bundle.cells.elev, cur: levelNumber,
  }, look);
  sceneVars.terrVer = bundle.terrVer;
  sceneVars.fogRev = bundle.cells.fog;
  sceneVars.fogVer = bundle.fogVer;
  for (const name of CACHE_NAMES) sceneVars[name] = bundle[name];
  shown = bundle;
  const at = recent.indexOf(bundle);
  if (at >= 0) recent.splice(at, 1);
  recent.push(bundle);
  while (recent.length > CACHED_LEVELS) Object.assign(recent.shift(), emptyCaches(), { below: null });
  return bundle;
}

/** What the picture of the levels below `levelNumber` depends on. */
function belowKey(map, levelNumber, look) {
  const parts = [map.meta.cols, map.meta.rows, mapScene.season, mapScene.smooth, look.roofs ?? map.meta.roofs];
  for (let n = levelNumber - 1; n >= 0 && map.levels.has(n); n--) {
    const level = map.levels.get(n);
    parts.push(bundleFor(map, level).terrVer, level.objectsRev || 0, level.objects.length);
  }
  return parts.join('|');
}

/** Upper levels show the level below, dimmed, through open air: one small picture per upper level. */
function ensureBelowPicture(map, levelNumber, look) {
  if (levelNumber <= 0 || !map.levels.has(levelNumber - 1)) {
    LVPIC.delete(levelNumber);
    return;
  }
  const bundle = bundleFor(map, map.levels.get(levelNumber));
  const key = belowKey(map, levelNumber, look);
  if (!bundle.below || bundle.below.key !== key) {
    ensureBelowPicture(map, levelNumber - 1, look); // the level below shows the one under it through its own open air
    adopt(map, levelNumber - 1, look);
    const { cols, rows } = map.meta;
    const pixelsPerCell = Math.max(6, Math.min(16, Math.floor(Math.sqrt(4e6 / (cols * rows)))));
    const canvas = newCanvas(cols * pixelsPerCell, rows * pixelsPerCell);
    drawSceneBase(canvas.getContext('2d'), { s: pixelsPerCell / CELL, ox: 0, oy: 0, grid: false, px: 1 }, null, 0);
    bundle.below = { key, c: canvas, v: ++stamp };
  }
  LVPIC.set(levelNumber, bundle.below);
}

/**
 * Make `levelNumber` of `map` the level being drawn. `look` can override look settings for this screen,
 * for example { roofs: false }. Call it again after the level or the look changes.
 */
export function showLevel(map, levelNumber, look = {}) {
  ensureBelowPicture(map, levelNumber, look);
  adopt(map, levelNumber, look);
}

/** The level a freshly opened map shows first: the one the editor was on, if it still exists. */
export const startLevel = (map) => (map.levels.has(map.meta.editorLevel) ? map.meta.editorLevel : 0);
