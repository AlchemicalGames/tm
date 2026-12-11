// The stamp registry: one entry per stamp, carrying its art and every fact other code needs about it.
//
// Each entry is { key, name, cat, w, h, variants, flags, art }:
//   flags  true/false facts, read with stamp.flags.wall, stampsWithFlag('roof') and so on. Lists such as
//          "all stamps that link levels" are built from these, never kept by hand.
//   art    the drawing entry moved from v63: draw(g), and where present af (animation frame), light,
//          vn (variant names), sh (shadow shape) and snap.
// Flag groups still to come with the features that read them: movement (TM0.4), wildlife and sound (TM0.6).
import { FLAME_MIG, JOINW, LINKS, SECRET_DOORS, STAMPS, TM1_STAMPS } from './art/index.js';

// Facts v63 keeps on the stamp entry itself; copied across as flags.
const ART_FLAGS = ['dm', 'wall', 'roof', 'shelter', 'anim', 'legacy', 'top', 'under', 'decal', 'seasonal', 'ever',
  'grassy', 'nat', 'noOutline', 'noGen', 'nojit', 'hug', 'stay', 'aobj', 'wind', 'shOpen'];

const stamps = new Map();

function flagsFor(key, art) {
  const flags = {};
  for (const name of ART_FLAGS) if (art[name]) flags[name] = true;
  if (LINKS[key] !== undefined) flags.link = true; // stairs, ladders, trapdoors
  if (SECRET_DOORS.has(key)) flags.secretDoor = true;
  if (JOINW.has(key)) flags.joined = true; // drawn as part of the joined wall network
  if (art.light) flags.light = true;
  if (key === 'windowwall') flags.window = true;
  if (key === 'token') flags.named = true;
  if (key === 'caveentry') flags.caveEntry = true;
  if (key.includes('~')) flags.state = true; // a drawing state of another stamp (open chest, open tent), never placed on a map
  return flags;
}

/** Register a stamp. `art` is its drawing entry; `flags` is an object such as { wall: true, link: true }. */
export function defineStamp(key, { name, cat, w, h, variants = 3, flags = {}, art = null }) {
  if (stamps.has(key)) throw new Error(`Stamp "${key}" is defined twice`);
  const stamp = { key, name, cat, w, h, variants, flags: { ...flags }, art };
  stamps.set(key, stamp);
  return stamp;
}

/** Stamps added by TM1 after v63 (the v63 picture and catalog tests leave these out). */
export const tm1StampKeys = () => [...TM1_STAMPS];
export const isV63Stamp = (key) => !TM1_STAMPS.includes(key);

export const getStamp = (key) => stamps.get(key);
export const stampKeys = () => [...stamps.keys()];
export const stampsWithFlag = (flag) => [...stamps.values()].filter((stamp) => stamp.flags[flag]);

/** For a stamp that links levels: -1 leads down by default, 1 up, 0 either way. Undefined for other stamps. */
export const linkDirection = (key) => LINKS[key];

/** Can this stamp be ticked "Hidden from players"? (Doors and stairs have their own Secret tick.) */
export function isHideable(stamp) {
  const f = stamp.flags;
  return !(f.dm || f.wall || f.roof || f.shelter || f.anim || f.window || f.secretDoor || f.link);
}

/**
 * Retired stamps that old maps may still contain. Returns the fields to use instead
 * (the old "flames" stamp became separate torch, candle, campfire, brazier and magic-flame stamps).
 */
export function migrateRetiredStamp(fields) {
  if (fields.type !== 'flames') return fields;
  const [type, variant] = FLAME_MIG[(+fields.v || 0) % FLAME_MIG.length];
  return { ...fields, type, v: variant };
}

for (const [key, art] of Object.entries(STAMPS)) {
  defineStamp(key, { name: art.name || key, cat: art.cat || '', w: art.w, h: art.h, variants: art.nv || 3, flags: flagsFor(key, art), art });
}
