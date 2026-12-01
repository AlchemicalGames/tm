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

// TM0.7: bundles are also found by the level's content, so reopening a map (or loading a game save of it) reuses its blend
// masks and the other ground caches. v63 kept them across reopening an unchanged map; TM0.4 keyed them on the level object
// only (demo catalog: 5.7 s to reopen against v63's 1.0 s). A bundle whose ground was edited since it was made
// (terrVer moved on) is never reused.
const byContent = new Map(); // content key -> bundle, most recent last
const CONTENT_KEPT = 8;
function contentKey(map, level) {
  let a = 0x811c9dc5,
    b = 0x9747b28c;
  for (const cells of [level.terrain, level.elev]) {
    for (let i = 0; i < cells.length; i++) {
      a = Math.imul(a ^ cells[i], 0x01000193);
      b = Math.imul(b ^ cells[i], 0x5bd1e995) ^ (b >>> 13);
    }
    a = Math.imul(a ^ 0x1ff, 0x01000193);
  }
  let number = null;
  for (const [n, l] of map.levels) if (l === level) number = n;
  return [map.meta.cols, map.meta.rows, number, JSON.stringify(level.palette), a >>> 0, b >>> 0].join('|');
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
    const key = contentKey(map, level),
      old = byContent.get(key);
    if (old && old !== bundle && old.terrVer === old.keyVer && old.cols === cols && old.rows === rows) {
      // TM0.7: the same ground as a level seen before: its caches again (fog and the picture of the level below afresh)
      bundle = old;
      bundle.rev = rev;
      bundle.below = null;
      bundle.cells = { ...bundle.cells, fog: cellsToKeyed(level, cols).fog };
      bundle.fogRev = fogRev;
      bundle.fogVer = ++stamp;
    } else {
      bundle = { rev, cols, rows, fogRev: -1, terrVer: ++stamp, cells: cellsToKeyed(level, cols), below: null, ...emptyCaches() };
      bundle.keyVer = bundle.terrVer;
    }
    byContent.delete(key);
    byContent.set(key, bundle);
    while (byContent.size > CONTENT_KEPT) byContent.delete(byContent.keys().next().value);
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
    windMax: meta.windMax, weather: meta.weather,
    bg: level.bg, mood: level.mood, objects: level.objects, fogOn: level.fogDefault,
    terrain: bundle.cells.terrain, elev: bundle.cells.elev, cur: levelNumber,
  }, look);
  sceneVars.terrVer = bundle.terrVer;
  sceneVars.fogRev = bundle.cells.fog;
  sceneVars.fogVer = bundle.fogVer;
  for (const name of CACHE_NAMES) sceneVars[name] = bundle[name];
  shown = bundle;
  bundle.savedTerrVer = bundle.terrVer;
  bundle.savedFogVer = bundle.fogVer;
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

/**
 * A level's ground cells as the drawing code reads them (keyed "x,y"), without putting it on the board: for
 * questions about another level (TM0.5: which rooms a remote player on another level can see). Don't change them.
 */
export function levelCells(map, levelNumber) {
  const bundle = bundleFor(map, map.levels.get(levelNumber));
  return { terrain: bundle.cells.terrain, elev: bundle.cells.elev, fog: bundle.cells.fog, terrVer: bundle.terrVer };
}

/** The level a freshly opened map shows first: the one the editor was on, if it still exists. */
export const startLevel = (map) => (map.levels.has(map.meta.editorLevel) ? map.meta.editorLevel : 0);

// ---- Editing the level on the drawing board ------------------------------------------------------------
// The editor's tools (moved from v63) change the board itself: the scene's ground cells, raised ground,
// fog set, objects and look settings. While a change is in progress it tells the caches with touchGround()
// or touchFog(); when the change is finished, saveBoard() writes the board back into the map, where the
// undo history picks it up. Between showLevel() and saveBoard() the board may be ahead of the map, so
// call saveBoard() before showing another level.

/** The ground or raised ground on the board changed: pictures made from it are out of date. */
export function touchGround() {
  sceneVars.terrVer = ++stamp;
  if (shown) shown.terrVer = sceneVars.terrVer;
}

/** The fog cells on the board changed. */
export function touchFog() {
  sceneVars.fogVer = ++stamp;
  if (shown) shown.fogVer = sceneVars.fogVer;
}

const META_LOOK = ['season', 'smooth', 'shore', 'paper', 'grain', 'coffee', 'roofs', 'windMax', 'weather'];

/**
 * Write the level on the board back into `map`: look settings, base ground, mood, fog, objects, and the
 * cells that differ. Returns { ground, fog }: whether any ground or fog cell changed.
 */
export function saveBoard(map) {
  const level = map.levels.get(mapScene.cur);
  if (!level || !shown) return { ground: false, fog: false };
  const { meta } = map;
  for (const key of META_LOOK) meta[key] = mapScene[key];
  meta.grid.show = !!mapScene.grid.show;
  meta.grid.style = mapScene.grid.style;
  if (level.bg !== mapScene.bg) {
    level.bg = mapScene.bg;
    if (sceneVars.terrVer === shown.savedTerrVer) touchGround();
  }
  level.mood = mapScene.mood;
  level.fogDefault = !!mapScene.fogOn;
  level.objects = mapScene.objects;

  const { cols, rows } = meta;
  const codes = new Map(level.palette.map((type, code) => [type, code]));
  const { terrain, elev } = mapScene;
  let ground = false;
  for (let row = 0, index = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++, index++) {
      const key = col + ',' + row;
      const type = terrain[key] || '';
      let code = codes.get(type);
      if (code === undefined) {
        code = level.palette.push(type) - 1;
        codes.set(type, code);
      }
      const height = +elev[key] || 0;
      if (level.terrain[index] !== code || level.elev[index] !== height) {
        level.terrain[index] = code;
        level.elev[index] = height;
        ground = true;
      }
    }
  }
  const fogCells = new Uint8Array(cols * rows);
  for (const key of sceneVars.fogRev) {
    const comma = key.indexOf(',');
    const col = +key.slice(0, comma);
    const row = +key.slice(comma + 1);
    if (col >= 0 && row >= 0 && col < cols && row < rows) fogCells[row * cols + col] = 1;
  }
  let fog = false;
  for (let index = 0; index < fogCells.length; index++) {
    if (level.fog[index] !== fogCells[index]) {
      level.fog[index] = fogCells[index];
      fog = true;
    }
  }

  // the board already shows these changes, so its caches stay; only tell them if no tool did
  if (ground) {
    level.rev = (level.rev || 0) + 1;
    if (sceneVars.terrVer === shown.savedTerrVer) touchGround();
  }
  if (fog) {
    level.fogRev = (level.fogRev || 0) + 1;
    if (sceneVars.fogVer === shown.savedFogVer) touchFog();
  }
  shown.rev = level.rev || 0;
  shown.fogRev = level.fogRev || 0;
  shown.cells = { terrain, elev, fog: sceneVars.fogRev };
  shown.savedTerrVer = sceneVars.terrVer;
  shown.savedFogVer = sceneVars.fogVer;
  return { ground, fog };
}
