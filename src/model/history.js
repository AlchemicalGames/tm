// Undo and redo for a map, kept as small patches instead of whole-map copies.
//
// The editor changes the map directly, then calls commit(). commit() compares the map with how it
// looked at the last commit and records only what differs: the changed cells, the changed fields of
// changed objects, the order of a level's objects, look settings, added or removed levels. A brush
// stroke or a moved object costs a few hundred bytes; nothing is recorded when nothing changed.
//
// Objects keep their identity through undo and redo (the same object comes back, with the same id),
// so other code can hold on to them.
import { createIdSource, isId } from '../core/ids.js';

const OBJECT_FIELDS = ['type', 'x', 'y', 'rot', 'scale', 'flip', 'v', 'len', 'lr', 'to', 'to2', 'hid', 'nm'];
const CELL_LAYERS = ['terrain', 'elev', 'fog'];
export const HISTORY_LIMIT = 150; // as v63

const fieldsText = (object) => JSON.stringify(OBJECT_FIELDS.map((field) => (object[field] === undefined ? null : object[field])));

function restoreFields(object, text) {
  const values = JSON.parse(text);
  OBJECT_FIELDS.forEach((field, position) => {
    if (values[position] === null) delete object[field];
    else object[field] = values[position];
  });
}

function captureLevel(level) {
  const fields = new Map();
  for (const object of level.objects) fields.set(object, fieldsText(object));
  return {
    level,
    refs: { terrain: level.terrain, elev: level.elev, fog: level.fog },
    cells: { terrain: level.terrain.slice(), elev: level.elev.slice(), fog: level.fog.slice() },
    scalars: JSON.stringify([level.bg, level.mood.type, level.mood.strength, !!level.fogDefault]),
    objects: level.objects.slice(),
    fields,
  };
}

function capture(map, ignoreMeta) {
  const levels = new Map();
  for (const [levelNumber, level] of map.levels) levels.set(levelNumber, captureLevel(level));
  const meta = JSON.stringify(map.meta, (key, value) => (ignoreMeta.includes(key) ? undefined : value));
  return { meta, levels };
}

function diffCells(before, after) {
  const at = [];
  for (let index = 0; index < after.length; index++) if (before[index] !== after[index]) at.push(index);
  if (!at.length) return null;
  const positions = Uint32Array.from(at);
  return { at: positions, before: Uint8Array.from(at, (index) => before[index]), after: Uint8Array.from(at, (index) => after[index]) };
}

const sameList = (a, b) => a.length === b.length && a.every((object, position) => object === b[position]);

/** What changed on one level between two captures of the same Level object, or null. */
function diffLevel(before, after) {
  const patch = {};
  let changed = false;
  const replaced = CELL_LAYERS.some((layer) => before.refs[layer] !== after.refs[layer] || before.cells[layer].length !== after.cells[layer].length);
  if (replaced) { // the level was resized: its cell arrays are new ones
    patch.arrays = { before: before.cells, after: after.cells };
    changed = true;
  } else {
    for (const layer of CELL_LAYERS) {
      const cells = diffCells(before.cells[layer], after.cells[layer]);
      if (cells) {
        (patch.cells ||= {})[layer] = cells;
        changed = true;
      }
    }
  }
  if (before.scalars !== after.scalars) {
    patch.scalars = [before.scalars, after.scalars];
    changed = true;
  }
  if (!sameList(before.objects, after.objects)) {
    patch.list = [before.objects, after.objects];
    changed = true;
  }
  const fields = [];
  for (const [object, text] of after.fields) {
    const was = before.fields.get(object);
    if (was !== undefined && was !== text) fields.push([object, was, text]);
  }
  if (fields.length) {
    patch.fields = fields;
    changed = true;
  }
  return changed ? patch : null;
}

function diff(before, after) {
  const patch = { levelSet: [], levels: [] };
  if (before.meta !== after.meta) patch.meta = [before.meta, after.meta];
  for (const levelNumber of new Set([...before.levels.keys(), ...after.levels.keys()])) {
    const was = before.levels.get(levelNumber);
    const now = after.levels.get(levelNumber);
    if (!was || !now || was.level !== now.level) {
      patch.levelSet.push([levelNumber, was ? was.level : null, now ? now.level : null]);
    } else {
      const levelPatch = diffLevel(was, now);
      if (levelPatch) patch.levels.push([was.level, levelPatch]);
    }
  }
  return patch.meta || patch.levelSet.length || patch.levels.length ? patch : null;
}

const bump = (level, counter) => {
  level[counter] = (level[counter] || 0) + 1;
};

/** Apply a patch to the map: side 0 puts back the "before" state (undo), side 1 the "after" state (redo). */
function apply(map, patch, side, ignoreMeta) {
  if (patch.meta) {
    const meta = JSON.parse(patch.meta[side]);
    for (const key of Object.keys(map.meta)) if (!ignoreMeta.includes(key)) delete map.meta[key];
    Object.assign(map.meta, meta);
  }
  for (const [levelNumber, was, now] of patch.levelSet) {
    const level = side ? now : was;
    if (level) map.levels.set(levelNumber, level);
    else map.levels.delete(levelNumber);
  }
  for (const [level, levelPatch] of patch.levels) {
    if (levelPatch.arrays) {
      const cells = side ? levelPatch.arrays.after : levelPatch.arrays.before;
      for (const layer of CELL_LAYERS) level[layer] = cells[layer].slice();
      bump(level, 'rev');
      bump(level, 'fogRev');
    }
    for (const layer of Object.keys(levelPatch.cells || {})) {
      const { at, before, after } = levelPatch.cells[layer];
      const values = side ? after : before;
      const target = level[layer];
      for (let position = 0; position < at.length; position++) target[at[position]] = values[position];
      bump(level, layer === 'fog' ? 'fogRev' : 'rev');
    }
    if (levelPatch.scalars) {
      const [bg, moodType, moodStrength, fogDefault] = JSON.parse(levelPatch.scalars[side]);
      level.bg = bg;
      level.mood = { type: moodType, strength: moodStrength };
      level.fogDefault = fogDefault;
      bump(level, 'rev');
    }
    if (levelPatch.list) level.objects = levelPatch.list[side].slice();
    for (const [object, was, now] of levelPatch.fields || []) restoreFields(object, side ? now : was);
    if (levelPatch.list || levelPatch.fields) bump(level, 'objectsRev');
  }
}

/** Rough size of a patch in bytes, for tests and the memory figure in the notes. */
export function patchBytes(patch) {
  let bytes = patch.meta ? patch.meta[0].length + patch.meta[1].length : 0;
  bytes += patch.levelSet.length * 16;
  for (const [, levelPatch] of patch.levels) {
    if (levelPatch.arrays) for (const layer of CELL_LAYERS) bytes += levelPatch.arrays.before[layer].length + levelPatch.arrays.after[layer].length;
    for (const cells of Object.values(levelPatch.cells || {})) bytes += cells.at.length * 6;
    if (levelPatch.scalars) bytes += levelPatch.scalars[0].length + levelPatch.scalars[1].length;
    if (levelPatch.list) bytes += (levelPatch.list[0].length + levelPatch.list[1].length) * 8;
    for (const [, was, now] of levelPatch.fields || []) bytes += was.length + now.length + 8;
  }
  return bytes;
}

/**
 * createHistory(map, { limit, ignoreMeta })
 *
 *   ignoreMeta   names of map.meta fields that are not part of the history (undo leaves them as they are)
 *
 *   commit(tag)  record what changed since the last commit; returns the new entry, or null if nothing did
 *   undo()       put back the state before the last entry; returns that entry, or null
 *   redo()       re-apply the entry undone last; returns it, or null
 *   discard()    throw away changes made since the last commit (a cancelled move, for example)
 *
 * An entry is { patch, tag }; `tag` is whatever commit() was given (the editor passes the level it was on).
 * commit() also gives every new object a stable id.
 */
export function createHistory(map, { limit = HISTORY_LIMIT, ignoreMeta = [] } = {}) {
  const idSource = createIdSource(); // remembers every id this history has seen, so an id is never handed out twice
  let entries = [];
  let position = 0; // entries before this index are done; the rest can be redone
  let shadow = null;

  const shadowOf = (level) => [...shadow.levels.values()].find((levelShadow) => levelShadow.level === level);

  /**
   * Every object gets an id that no other object of this map has or had. Objects that were on the map at
   * the last commit keep theirs; a new object keeps the id it came with (a freshly opened file) unless that
   * id is taken, as it is for a copy that still carries the id of the object it was copied from.
   */
  function giveIds() {
    const known = shadow ? [...shadow.levels.values()] : [];
    const used = new Set();
    const others = [];
    for (const level of map.levels.values()) {
      for (const object of level.objects) {
        if (isId(object.id) && !used.has(object.id) && known.some((levelShadow) => levelShadow.fields.has(object))) used.add(object.id);
        else others.push(object);
      }
    }
    for (const object of others) {
      if (!isId(object.id) || used.has(object.id) || !idSource.claim(object.id)) object.id = idSource.next();
      used.add(object.id);
    }
  }

  /** Objects taken off the map keep the state they had at the last commit, so undo brings them back unchanged. */
  function settleRemoved(patch) {
    for (const [level, levelPatch] of patch.levels) {
      if (!levelPatch.list) continue;
      const kept = new Set(levelPatch.list[1]);
      const before = shadowOf(level);
      for (const object of levelPatch.list[0]) {
        if (!kept.has(object)) restoreFields(object, before.fields.get(object));
      }
    }
  }

  function commit(tag = null) {
    giveIds();
    const current = capture(map, ignoreMeta);
    const patch = diff(shadow, current);
    if (!patch) {
      shadow = current;
      return null;
    }
    settleRemoved(patch);
    for (const [level, levelPatch] of patch.levels) if (levelPatch.list || levelPatch.fields) bump(level, 'objectsRev');
    shadow = current;
    entries = entries.slice(0, position);
    const entry = { patch, tag };
    entries.push(entry);
    if (entries.length > limit - 1) entries.shift();
    position = entries.length;
    return entry;
  }

  function step(side) {
    const entry = side ? entries[position] : entries[position - 1];
    if (!entry) return null;
    apply(map, entry.patch, side, ignoreMeta);
    position += side ? 1 : -1;
    shadow = capture(map, ignoreMeta);
    return entry;
  }

  function discard() {
    const patch = diff(shadow, capture(map, ignoreMeta));
    if (!patch) return false;
    apply(map, patch, 0, ignoreMeta);
    settleRemoved(patch);
    shadow = capture(map, ignoreMeta);
    return true;
  }

  giveIds();
  shadow = capture(map, ignoreMeta);

  return {
    commit,
    undo: () => step(0),
    redo: () => step(1),
    discard,
    canUndo: () => position > 0,
    canRedo: () => position < entries.length,
    stats: () => ({ entries: entries.length, position, bytes: entries.reduce((sum, entry) => sum + patchBytes(entry.patch), 0) }),
  };
}
