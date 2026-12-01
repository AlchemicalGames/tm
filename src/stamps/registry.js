// The stamp registry: one entry per stamp, carrying everything other code needs to know about it.
//
// TM0.1 holds only the facts the map loader needs (name, size, variants and a few flags), read
// from the generated v63 list. TM0.2 adds the art and the rest of the flags to the same entries.
import { V63_FLAME_MIGRATION, V63_STAMPS } from './v63-catalog.js';

const stamps = new Map();

/** Register a stamp. `flags` is an object such as { wall: true, link: true }. */
export function defineStamp(key, { name, cat, w, h, variants = 3, flags = {} }) {
  if (stamps.has(key)) throw new Error(`Stamp "${key}" is defined twice`);
  const stamp = { key, name, cat, w, h, variants, flags: { ...flags } };
  stamps.set(key, stamp);
  return stamp;
}

export const getStamp = (key) => stamps.get(key);
export const stampKeys = () => [...stamps.keys()];
export const stampsWithFlag = (flag) => [...stamps.values()].filter((stamp) => stamp.flags[flag]);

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
  const [type, variant] = V63_FLAME_MIGRATION[(+fields.v || 0) % V63_FLAME_MIGRATION.length];
  return { ...fields, type, v: variant };
}

for (const [key, name, cat, w, h, variants, flagText] of V63_STAMPS) {
  const flags = Object.fromEntries(flagText.split(' ').filter(Boolean).map((flag) => [flag, true]));
  defineStamp(key, { name, cat, w, h, variants, flags });
}
