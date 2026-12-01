// Map objects (placed stamps): reading them from a file, tidying them, and writing them back.
//
// File form (same as v63): one short array per object,
//   [type, x, y, rot, scale, flip, variant, len, lightRadius, to, hidden, name, to2]
// with trailing defaults left off. Very old files hold {type, x, y, ...} objects; both load.
import { clamp } from '../core/maths.js';
import { OBJECT_NAME_LENGTH, isLevelNumber } from './constants.js';

const PACK_DEFAULTS = [null, null, null, 0, 1, 0, 0, 1];

/** Turn a file entry into loose fields. Returns null for anything that cannot be an object. */
export function unpackObject(entry) {
  if (!Array.isArray(entry)) return entry && typeof entry === 'object' ? { ...entry } : null;
  const fields = {
    type: entry[0],
    x: entry[1],
    y: entry[2],
    rot: entry[3] || 0,
    scale: entry[4] === undefined ? 1 : entry[4],
    flip: !!entry[5],
    v: entry[6] || 0,
  };
  if (entry[7] !== undefined) fields.len = entry[7];
  if (entry[8] !== undefined) fields.lr = entry[8];
  if (typeof entry[9] === 'number') fields.to = entry[9];
  if (entry[10]) fields.hid = true;
  if (typeof entry[11] === 'string' && entry[11]) fields.nm = entry[11];
  if (typeof entry[12] === 'number') fields.to2 = entry[12];
  return fields;
}

const finiteNumber = (value, fallback) => {
  const number = +value || fallback;
  return Number.isFinite(number) ? number : fallback;
};

/**
 * Build a clean object from loose fields, or return null if its stamp is unknown.
 * `catalog.stamp(type)` describes the stamp; `catalog.migrate(fields)` renames retired stamps.
 * Optional fields (len, lr, to, to2, hid, nm) are present only when they differ from the default.
 */
export function normaliseObject(loose, catalog) {
  if (!loose || typeof loose !== 'object') return null;
  const fields = catalog.migrate(loose);
  const stamp = typeof fields.type === 'string' ? catalog.stamp(fields.type) : undefined;
  if (!stamp) return null;

  const object = {
    id: '',
    type: fields.type,
    x: finiteNumber(fields.x, 0),
    y: finiteNumber(fields.y, 0),
    rot: finiteNumber(fields.rot, 0),
    scale: finiteNumber(fields.scale, 1),
    flip: !!fields.flip,
    v: clamp(finiteNumber(fields.v, 0), 0, stamp.variants - 1),
  };
  const length = finiteNumber(fields.len, 0);
  if (length && length !== 1) object.len = length;
  if (fields.lr !== undefined && +fields.lr !== 1 && !Number.isNaN(+fields.lr)) object.lr = clamp(+fields.lr, 0, 3);
  if (typeof fields.to === 'number' && isLevelNumber(fields.to)) {
    object.to = fields.to;
    if (typeof fields.to2 === 'number' && isLevelNumber(fields.to2) && fields.to2 !== fields.to) object.to2 = fields.to2;
  }
  if (fields.hid && (stamp.link || stamp.secretDoor || stamp.hideable)) object.hid = true;
  if (stamp.named && fields.nm) object.nm = String(fields.nm).slice(0, OBJECT_NAME_LENGTH);
  if (stamp.caveEntry) syncCaveEntryLength(object);
  return object;
}

/** A cave entrance's width in squares is its variant + 1, mirrored into `len`. Call when `v` changes. */
export function syncCaveEntryLength(object) {
  const width = (object.v || 0) % 5 + 1;
  if (width > 1) object.len = width;
  else delete object.len;
  return object;
}

/** Levels a stair, ladder or other connector leads to: none, one, or two (one up, one down). */
export function linkedLevels(object) {
  const levels = [];
  if (typeof object.to === 'number') levels.push(object.to);
  if (typeof object.to2 === 'number' && object.to2 !== object.to) levels.push(object.to2);
  return levels;
}

/** Write an object as v63 does, so files stay the same size and v63 can read them. */
export function packObject(object) {
  const entry = [object.type, object.x, object.y, object.rot || 0, object.scale === undefined ? 1 : object.scale,
    object.flip ? 1 : 0, object.v || 0, object.len === undefined ? 1 : object.len];
  const lightRadius = object.lr === undefined ? 1 : object.lr;
  const leadsTo = object.to === undefined ? null : object.to;
  if (object.nm || object.to2 !== undefined) {
    entry.push(lightRadius, leadsTo, object.hid ? 1 : 0, object.nm || 0);
    if (object.to2 !== undefined) entry.push(object.to2);
    return entry;
  }
  if (object.to !== undefined || object.hid) {
    entry.push(lightRadius, leadsTo);
    if (object.hid) entry.push(1);
    return entry;
  }
  if (object.lr !== undefined) {
    entry.push(object.lr);
    return entry;
  }
  while (entry.length > 3 && entry[entry.length - 1] === PACK_DEFAULTS[entry.length - 1]) entry.pop();
  return entry;
}
