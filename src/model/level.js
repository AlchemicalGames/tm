// One level (floor) of a map: its ground, raised ground, objects and fog.
import { cellIndexFromKey, cellKeyFromIndex } from './cells.js';
import { MAX_ELEVATION, MOODS, defaultGround } from './constants.js';
import { normaliseObject, packObject, unpackObject } from './objects.js';
import { decodeTerrain, encodeTerrain } from './terrain-codec.js';

export function createLevel(levelNumber, cols, rows) {
  return {
    bg: defaultGround(levelNumber),
    terrain: new Uint8Array(cols * rows),
    palette: [''],
    elev: new Uint8Array(cols * rows),
    mood: { type: 'none', strength: 1 },
    objects: [],
    fogDefault: false,
    fog: new Uint8Array(cols * rows),
  };
}

function readElevation(data, cols, rows) {
  const elev = new Uint8Array(cols * rows);
  if (!data || typeof data !== 'object') return elev;
  for (const key of Object.keys(data)) {
    const height = +data[key];
    const index = cellIndexFromKey(key, cols, rows);
    if (index >= 0 && Number.isInteger(height) && height >= 1 && height <= MAX_ELEVATION) elev[index] = height;
  }
  return elev;
}

function readMood(data) {
  const source = data && typeof data === 'object' ? data : {};
  const strength = source.strength === undefined ? 1 : source.strength;
  return {
    type: MOODS.includes(source.type) ? source.type : 'none',
    strength: typeof strength === 'number' && Number.isFinite(strength) ? strength : 1,
  };
}

function readFog(data, cols, rows) {
  const fog = new Uint8Array(cols * rows);
  const revealed = data && Array.isArray(data.rev) ? data.rev : [];
  for (const key of revealed) {
    const index = typeof key === 'string' ? cellIndexFromKey(key, cols, rows) : -1;
    if (index >= 0) fog[index] = 1;
  }
  return { fogDefault: !!(data && data.on), fog };
}

/** Ids saved by TM1 ("ids": "ab12 cd34 ..."), one per file entry; ignored unless the count matches. */
function readSavedIds(data, entryCount) {
  if (typeof data !== 'string') return null;
  const ids = data ? data.split(' ') : [];
  return ids.length === entryCount ? ids : null;
}

/**
 * Read one level from a map file. Nothing in `data` is trusted: unknown stamps and terrains are
 * dropped and counted in `report`, numbers are tidied, and stale ids are replaced.
 */
export function parseLevel(data, cols, rows, catalog, ids, report) {
  const terrain = decodeTerrain(data.terrain, cols, rows, catalog.hasTerrain);
  for (const [type, count] of Object.entries(terrain.dropped)) {
    report.droppedTerrain[type] = (report.droppedTerrain[type] || 0) + count;
  }

  const entries = Array.isArray(data.objects) ? data.objects : [];
  const savedIds = readSavedIds(data.ids, entries.length);
  const objects = [];
  entries.forEach((entry, position) => {
    const loose = unpackObject(entry);
    const object = normaliseObject(loose, catalog);
    if (!object) {
      const type = loose && typeof loose.type === 'string' ? loose.type : '(unreadable)';
      report.droppedObjects[type] = (report.droppedObjects[type] || 0) + 1;
      return;
    }
    const savedId = savedIds ? savedIds[position] : '';
    if (ids.isId(savedId) && ids.source.claim(savedId)) {
      object.id = savedId;
    } else {
      object.id = '';
      report.idsAdded++;
    }
    objects.push(object);
  });

  return {
    bg: typeof data.bg === 'string' && catalog.hasTerrain(data.bg) ? data.bg : 'grass',
    terrain: terrain.cells,
    palette: terrain.palette,
    elev: readElevation(data.elev, cols, rows),
    mood: readMood(data.mood),
    objects,
    ...readFog(data.fog, cols, rows),
  };
}

/** The fields a level contributes to a map file, in v63's order (objects still unpacked). */
export function levelFileFields(level, cols) {
  const elev = {};
  const revealed = [];
  for (let index = 0; index < level.elev.length; index++) {
    if (level.elev[index]) elev[cellKeyFromIndex(index, cols)] = level.elev[index];
    if (level.fog[index]) revealed.push(cellKeyFromIndex(index, cols));
  }
  return {
    bg: level.bg,
    terrain: encodeTerrain(level.terrain, level.palette),
    elev,
    mood: { type: level.mood.type, strength: level.mood.strength },
    objects: level.objects.map(packObject),
    fog: level.fogDefault || revealed.length ? { on: level.fogDefault, rev: revealed } : undefined,
    ids: level.objects.map((object) => object.id).join(' '),
  };
}
