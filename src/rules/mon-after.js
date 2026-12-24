// @ts-check
// What a monster's action leaves behind: who can't be affected by it again for a while, how much it heals from the damage
// it dealt, and how a pudding or jelly splits. Pure; the DM table carries it out (plugins/dnd/dm-riders.js, dm-split.js).

/** An action's name without its bracket: "Frightening Gaze (Costs 2 Actions)" → "frightening gaze". */
const bare = (/** @type {string} */ n) => String(n || '').toLowerCase().replace(/\s*\(.*\)$/, '').trim();

/**
 * One thing a creature is immune to. n: the action; by: the monster's token; of: the kinds of monster it counts for instead
 * (every mummy's glare); until: when it ends (seconds on the clock); dur and cond: it starts when that condition ends.
 * @typedef {{ n: string, by: string, of?: string[], until?: number, dur?: number, cond?: string }} Immunity
 * @typedef {{ id: string, mon?: string }} Foe the monster's token, and its stat block's name
 */
/** @param {Immunity} e @param {Foe} foe @param {string} action */
const about = (e, foe, action) => e.n === bare(action) && (e.of ? e.of.includes(String(foe.mon || '').toLowerCase()) : e.by === foe.id);

/**
 * What it is immune to once an `immune` block takes hold, over what it had from that action before.
 * @param {Immunity[]} had @param {Foe} foe @param {string} action
 * @param {{ dur?: number, of?: string }} block @param {number} now @param {string} [cond] it failed its save: only from when this condition ends
 * @returns {Immunity[]}
 */
export function immuneAfter(had, foe, action, block, now, cond = '') {
  const dur = block.dur || 86400;
  const of = String(block.of || '').split(';').map((x) => x.trim().toLowerCase()).filter(Boolean);
  const e = { n: bare(action), by: foe.id, ...(of.length ? { of } : {}), ...(cond ? { dur, cond } : { until: now + dur }) };
  return [...had.filter((x) => !(x.n === e.n && x.by === e.by) && !(x.until && x.until <= now)), e];
}
/** What it had from that action of that monster is taken back (its save is rolled again). @param {Immunity[]} had @param {string} by */
export const immuneNoMore = (had, by) => had.filter((x) => !(x.by === by && x.cond));
/** The ones that waited for a condition that is over now start. @param {Immunity[]} had @param {string[]} conds @param {number} now @returns {Immunity[]} */
export const immuneNow = (had, conds, now) => had.map((x) => (x.cond && !conds.includes(x.cond) ? { n: x.n, by: x.by, ...(x.of ? { of: x.of } : {}), until: now + (x.dur || 86400) } : x));
/** Is it immune to this action of this monster? @param {Immunity[]} had @param {Foe} foe @param {string} action @param {number} now */
export const immuneTo = (had, foe, action, now) => had.some((x) => about(x, foe, action) && !!x.until && x.until > now);

/**
 * The part of a damage roll that heals who dealt it, before anything is taken off: the parts of one type, or all of them.
 * A critical hit rolled the attack's own dice a second time, `again` dice further on.
 * @param {{ dice: number[], bonus: number, type: string }[]} parts @param {number[]} res the dice as rolled
 * @param {string} type '' for all of it @param {number} [again]
 */
export function drainable(parts, res, type, again = 0) {
  let at = 0;
  let n = 0;
  for (const p of parts) {
    const end = at + p.dice.length;
    if (!type || p.type === type) {
      n += p.bonus || 0;
      for (let i = at; i < end; i++) n += (res[i] || 0) + (again ? res[i + again] || 0 : 0);
    }
    at = end;
  }
  return n;
}
/** What it regains: `part` of a roll of `total`, of which `landed` was really dealt. @param {number} part @param {number} total @param {number} landed @param {boolean} [half] */
export function drained(part, total, landed, half = false) {
  if (!(total > 0) || !(landed > 0)) return 0;
  return Math.floor((part * landed) / total / (half ? 2 : 1));
}

/** Token footprints by size, Tiny to Gargantuan. */
const FOOTPRINT = [0.5, 1, 1, 2, 3, 4];
/**
 * Hit by one of its damage types, does it split, and into what? Each half has half its hit points (rounded down) and is one size
 * smaller; a Small one, or one with fewer than `block.hp` hit points left, no longer does.
 * @param {{ types?: string, hp?: number }} block @param {{ hp: number, rank: number }} it rank: 0 Tiny … 5 Gargantuan
 * @param {string[]} types the damage it took @returns {{ hp: number, sz: number } | null}
 */
export function splitInto(block, it, types) {
  const by = String(block.types || '').split(',').map((x) => x.trim());
  if (!types.some((x) => by.includes(x)) || !(it.hp >= (block.hp || 10)) || it.rank < 2) return null;
  return { hp: Math.floor(it.hp / 2), sz: FOOTPRINT[it.rank - 1] };
}
/** The next free name of its kind: "Ochre Jelly" → "Ochre Jelly 2". @param {string} name @param {string[]} names */
export function nextName(name, names) {
  const base = String(name || '').replace(/\s+\d+$/, '');
  const used = names.filter((x) => x === base || (x.startsWith(base + ' ') && /^\d+$/.test(x.slice(base.length + 1)))).map((x) => +(x.slice(base.length + 1) || 1));
  return `${base} ${Math.max(1, ...used) + 1}`;
}
