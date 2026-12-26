// @ts-check
// What a `summon` or `transform` block may bring: which stat blocks, up to which challenge rating and how many, by the slot it was
// cast with or its user's level. Pure: the DM's table (plugins/dnd/dm-blocks.js) offers what this gives and the DM picks.
import { atLevel } from './class-level.js';

/** @typedef {{ t?: string, cr?: string | number, n: string, sp?: string }} Block a creature's stat block, as the monster list keeps it */
/** @typedef {{ has: string[], not: string[], cr: number, n: number, each: { cr: number, n: number }[], still: string[] }} Limits
 *  has, not: creature types it must, or can't, be; cr: the highest challenge rating; n: how many; each: how many of the weaker kinds; still: ways of moving it can't have */

/** The most creatures one card puts on the map (Conjure Animals at 9th level: 32). */
export const MOST = 32;
/** @param {string | number | undefined} cr */
export const crNum = (cr) => String(cr || '0').split('/').map(Number).reduce((a, b) => a / b);
/** @param {unknown} v */
const words = (v) => String(v || '').toLowerCase().split(/\s*,\s*/).filter(Boolean);
/** "fiend (demon)" → "fiend" @param {string | undefined} t */
const kindOf = (t) => String(t || '').toLowerCase().replace(/\s*\(.*$/, '');

/**
 * @param {Record<string, any>} b a summon or transform block: `type`, `not` (types, with commas), `cr` ("5@5,6@6" by slot, or "level", "half level"),
 *   `n` (by slot too), `each` ("2:1, 1:2, 1/2:4, 1/4:8": how many of each challenge rating), `times` ("2@5,3@7": that many times as many)
 * @param {{ slot?: number, level?: number, cr?: number, still?: string }} [by] slot: what it was cast with; level: of whoever changes shape, 0 for a
 *   creature with a challenge rating (`cr`) of its own; still: "fly, swim"
 * @returns {Limits}
 */
export function limits(b, { slot = 0, level = 0, cr = 0, still = '' } = {}) {
  const own = b.cr === 'level' ? level || cr : b.cr === 'half level' ? Math.floor(level / 2) || cr : b.cr === undefined || b.cr === '' ? 30 : +atLevel(b.cr, slot || 1);
  const times = b.times ? +atLevel(b.times, slot || 1) || 1 : 1;
  const each = words(b.each).map((x) => x.split(':')).map(([k, n]) => ({ cr: crNum(k), n: Math.min(MOST, +n * times) }));
  return { has: words(b.type), not: words(b.not), cr: own, n: Math.min(MOST, +atLevel(b.n || 1, slot || 1) || 1), each, still: words(still) };
}

/** May it be this creature? @param {Limits} L @param {Block} M */
export const fits = (L, M) => crNum(M.cr) <= L.cr && (!L.has.length || L.has.includes(kindOf(M.t))) && !L.not.includes(kindOf(M.t)) && !L.still.some((way) => new RegExp(`\\b${way}\\b`, 'i').test(M.sp || ''));

/** How many of a creature this strong come. @param {Limits} L @param {string | number | undefined} cr */
export function countOf(L, cr) {
  const weak = L.each.filter((x) => crNum(cr) <= x.cr).sort((a, b) => b.n - a.n)[0];
  return weak ? weak.n : L.n;
}

/**
 * A druid's Wild Shape by their features (class-read.js: the slot and the class level it is read at): the highest challenge rating any
 * of them gives (Circle of the Moon's too), how long it lasts, and the ways of moving a beast can't have yet. null: not a druid.
 * @param {{ s: { id: string, scale?: Record<string, any> }, L: number }[]} features
 * @returns {{ cr: number, dur: number, still: string } | null}
 */
export function wildShape(features) {
  const own = features.filter(({ s }) => /wild-shape/.test(s.id) && s.scale && s.scale.cr);
  if (!own.length) return null;
  const main = own.find(({ s }) => s.scale && s.scale.hours);
  const at = (/** @type {string} */ k) => (main && main.s.scale ? atLevel(main.s.scale[k], main.L) : '');
  return { cr: Math.max(...own.map(({ s, L }) => +atLevel(/** @type {any} */ (s.scale).cr, L) || 0)), dur: (+at('hours') || 1) * 3600, still: String(at('still') || '').replace(/ /g, ',') };
}
