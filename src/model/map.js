// The map document: what the editor edits and every screen draws.
//
//   MapDoc  { meta, levels: Map<levelNumber, Level> }
//   meta    { cols, rows, smooth, shore, season, windMax, weather, paper, grain, coffee, roofs,
//             grid: {show, style}, levelNames: {levelNumber: name}, editorLevel,
//             [checkIgnored]: ids of Check map findings the maker ignored (rules/space/map-check.js) }
//   Level   see level.js
//   Obj     { id, type, x, y, rot, scale, flip, v, [len], [lr], [to], [to2], [hid], [nm] }
//
// Map files keep v63's JSON format, plus "tm":1, an "ids" line and (when any) "checkIgnored", all of which v63 ignores.
import { createIdSource, isId } from '../core/ids.js';
import { clampInt } from '../core/maths.js';
import {
  DEFAULT_COLS, DEFAULT_ROWS, GRID_STYLES, LEVEL_NAME_LENGTH, MAP_FORMAT, MAX_SIZE, MAX_WIND, MIN_SIZE,
  SEASONS, isLevelNumber,
} from './constants.js';
import { createLevel, levelFileFields, parseLevel } from './level.js';

const IGNORED_MAX = 1000;
const IGNORED_LENGTH = 60;

/** Thrown when a file cannot be opened as a map. `message` is written for the person using the app. */
export class MapFileError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'MapFileError';
    this.code = code;
  }
}

export function createMap({ cols = DEFAULT_COLS, rows = DEFAULT_ROWS } = {}) {
  const width = clampInt(cols, MIN_SIZE, MAX_SIZE, DEFAULT_COLS);
  const height = clampInt(rows, MIN_SIZE, MAX_SIZE, DEFAULT_ROWS);
  return {
    meta: {
      cols: width,
      rows: height,
      smooth: true,
      shore: true,
      season: 'summer',
      windMax: MAX_WIND,
      weather: 1,
      paper: true,
      grain: true,
      coffee: false,
      roofs: true,
      grid: { show: true, style: 'lines' },
      levelNames: {},
      editorLevel: 0,
    },
    levels: new Map([[0, createLevel(0, width, height)]]),
  };
}

function parseMapText(source) {
  if (typeof source !== 'string') return source;
  try {
    return JSON.parse(source);
  } catch {
    throw new MapFileError('not-json', 'That file isn’t a map: it couldn’t be read.');
  }
}

function readMeta(data) {
  const grid = data.grid && typeof data.grid === 'object' ? data.grid : {};
  return {
    cols: clampInt(data.cols, MIN_SIZE, MAX_SIZE, DEFAULT_COLS),
    rows: clampInt(data.rows, MIN_SIZE, MAX_SIZE, DEFAULT_ROWS),
    smooth: data.smooth !== false,
    shore: data.shore !== false,
    season: SEASONS.includes(data.season) ? data.season : 'summer',
    windMax: Number.isInteger(data.windMax) && data.windMax >= 0 && data.windMax <= MAX_WIND ? data.windMax : MAX_WIND,
    weather: data.weather === 0 ? 0 : 1,
    paper: data.paper !== false,
    grain: data.grain !== false,
    coffee: data.coffee === true,
    roofs: data.roofs !== false,
    grid: { show: grid.show !== false, style: GRID_STYLES.includes(grid.style) ? grid.style : 'lines' },
    levelNames: {},
    editorLevel: 0,
  };
}

/**
 * Open a map file (text or already-parsed JSON). Returns { map, report } or throws MapFileError;
 * a map is never half-loaded. `catalog` says which stamps and terrains exist (see
 * src/stamps/map-catalog.js). `report` lists everything that was dropped or repaired:
 *   { droppedObjects: {type: count}, droppedTerrain: {type: count}, idsAdded, resized }
 */
export function loadMap(source, catalog, { idSource = createIdSource() } = {}) {
  const data = parseMapText(source);
  if (!data || typeof data !== 'object' || !Array.isArray(data.objects)) {
    throw new MapFileError('not-a-map', 'That map couldn’t be read.');
  }
  if (typeof data.tm === 'number' && data.tm > MAP_FORMAT) {
    throw new MapFileError('too-new', 'That map was saved by a newer version of the app. Reload the page to update, then open it again.');
  }

  const report = { droppedObjects: {}, droppedTerrain: {}, idsAdded: 0, resized: false };
  const meta = readMeta(data);
  report.resized = meta.cols !== data.cols || meta.rows !== data.rows;
  const ids = { source: idSource, isId };
  const levels = new Map([[0, parseLevel(data, meta.cols, meta.rows, catalog, ids, report)]]);

  const otherLevels = data.levels && typeof data.levels === 'object' ? data.levels : {};
  for (const key of Object.keys(otherLevels)) {
    const levelNumber = +key;
    const body = otherLevels[key];
    if (isLevelNumber(levelNumber) && levelNumber !== 0 && body && typeof body === 'object') {
      levels.set(levelNumber, parseLevel(body, meta.cols, meta.rows, catalog, ids, report));
    }
  }
  // Objects that had no usable saved id get a fresh one, after every saved id has been claimed.
  for (const level of levels.values()) {
    for (const object of level.objects) if (!object.id) object.id = idSource.next();
  }

  const names = data.levelNames && typeof data.levelNames === 'object' ? data.levelNames : {};
  for (const key of Object.keys(names)) {
    const levelNumber = +key;
    if (isLevelNumber(levelNumber) && typeof names[key] === 'string' && names[key].trim()) {
      meta.levelNames[levelNumber] = names[key].trim().slice(0, LEVEL_NAME_LENGTH);
    }
  }
  if (Array.isArray(data.checkIgnored)) {
    const ignored = data.checkIgnored.filter((id) => typeof id === 'string' && id.length <= IGNORED_LENGTH).slice(0, IGNORED_MAX);
    if (ignored.length) meta.checkIgnored = ignored;
  }
  const wanted = +data.lvl;
  meta.editorLevel = isLevelNumber(wanted) && levels.has(wanted) ? wanted : 0;

  return { map: { meta, levels }, report };
}

function levelForFile(level, cols, { withObjects }) {
  const fields = levelFileFields(level, cols);
  const body = { bg: fields.bg, terrain: fields.terrain, elev: fields.elev, mood: fields.mood };
  if (withObjects) body.objects = fields.objects;
  if (fields.fog) body.fog = fields.fog;
  if (withObjects && fields.ids) body.ids = fields.ids;
  return { body, fields };
}

/**
 * Write a map as file text. The layout is v63's (one line per top-level field, one line per
 * level-0 object) so files diff cleanly in the maps repo and v63 opens them unchanged.
 */
export function saveMap(map) {
  const { meta, levels } = map;
  const surface = levels.get(0) || createLevel(0, meta.cols, meta.rows);
  const top = levelForFile(surface, meta.cols, { withObjects: false });

  const file = {
    tm: MAP_FORMAT,
    cols: meta.cols,
    rows: meta.rows,
    bg: top.body.bg,
    terrain: top.body.terrain,
    elev: top.body.elev,
    smooth: meta.smooth,
    shore: meta.shore,
    season: meta.season,
  };
  if (meta.windMax < MAX_WIND) file.windMax = meta.windMax;
  if (meta.weather === 0) file.weather = 0;
  Object.assign(file, {
    paper: meta.paper,
    grain: meta.grain,
    coffee: meta.coffee,
    mood: top.body.mood,
    grid: { show: meta.grid.show, style: meta.grid.style },
    roofs: meta.roofs,
  });
  if (top.body.fog) file.fog = top.body.fog;

  const others = [...levels.keys()].filter((levelNumber) => levelNumber !== 0).sort((a, b) => b - a);
  if (others.length) {
    file.levels = Object.fromEntries(others.map((levelNumber) =>
      [levelNumber, levelForFile(levels.get(levelNumber), meta.cols, { withObjects: true }).body]));
  }
  const named = Object.keys(meta.levelNames).filter((key) => meta.levelNames[key] && levels.has(+key));
  if (named.length) file.levelNames = Object.fromEntries(named.map((key) => [key, meta.levelNames[key]]));
  if (meta.editorLevel && levels.has(meta.editorLevel)) file.lvl = meta.editorLevel;
  if (meta.checkIgnored && meta.checkIgnored.length) file.checkIgnored = meta.checkIgnored;
  if (top.fields.ids) file.ids = top.fields.ids;

  const lines = Object.keys(file).map((key) => JSON.stringify(key) + ':' + JSON.stringify(file[key]));
  const objectLines = top.fields.objects.map((entry) => JSON.stringify(entry));
  return '{' + lines.join(',\n') + ',\n"objects":[\n' + objectLines.join(',\n') + '\n]}';
}

/** Remove TM1's two additions ("tm" and "ids") from saved text, leaving exactly what v63 writes. */
export function withoutTm1Additions(text) {
  return text.replace('{"tm":' + MAP_FORMAT + ',\n', '{').replace(/,\n?"ids":"[^"]*"/g, '');
}

/** Totals for a "what's in this map" summary. */
export function mapSummary(map) {
  let objects = 0;
  for (const level of map.levels.values()) objects += level.objects.length;
  return {
    cols: map.meta.cols,
    rows: map.meta.rows,
    levels: [...map.levels.keys()].sort((a, b) => b - a),
    objects,
  };
}
