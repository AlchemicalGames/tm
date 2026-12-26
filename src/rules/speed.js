// @ts-check
// How far a creature can move: the best way it has of getting about, from a stat block's words, and what its conditions do
// to it. Small: the table's drag paths load it on every screen. Pure.
import { SPEED_ZERO, exhaustedSpeed } from './condition-rules.js';

/** What each way of moving is called beside a number. @type {Record<string, string>} */
const BY = { walk: '', fly: 'flying', swim: 'swimming', climb: 'climbing', burrow: 'burrowing' };
/**
 * A stat block's speed ("30 ft., fly 60 ft. (hover)"): the farther of walking and flying, or for one that does neither the
 * best it has. `by`: how, '' on foot. Null when the words give no speed.
 * @param {string | undefined} words @returns {{ ft: number, by: string } | null}
 */
export function speedIn(words) {
  /** @type {Record<string, number>} */
  const ways = {};
  for (const m of String(words || '').matchAll(/(?:\b(fly|swim|climb|burrow)\w*\s+)?(\d+)\s*(?:ft|feet)/gi)) ways[(m[1] || 'walk').toLowerCase()] ??= +m[2];
  const names = Object.keys(ways);
  if (!names.length) return null;
  const pool = ways.walk || ways.fly ? ['walk', 'fly'] : names;
  const best = pool.filter((k) => ways[k] !== undefined).reduce((a, b) => (ways[b] > ways[a] ? b : a));
  return { ft: ways[best], by: BY[best] };
}
/** The condition that leaves it no speed at all (grappled, restrained…), or ''. @param {{ cond?: string[] } | null | undefined} t */
export const heldStill = (t) => SPEED_ZERO.find((c) => ((t && t.cond) || []).includes(c)) || '';
/** A speed with what the creature's conditions do to it. @param {any} t @param {number} ft */
export const speedLeft = (t, ft) => (heldStill(t) ? 0 : exhaustedSpeed(t, ft));
