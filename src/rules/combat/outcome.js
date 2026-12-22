// @ts-check
// What an attack, a save or damage comes to (D&D 5e, 2014), from numbers and a creature's facts (facts.js). Every
// rounding is down, one step at a time. Rules help, never enforce: these are suggestions the DM can change.

/**
 * @typedef {import('./facts.js').Facts} Facts
 * @typedef {import('./read.js').Defences} Defences
 * @typedef {{ type: string, n: number }} Part damage of one type
 * @typedef {{ v: 'crit' | 'hit' | 'miss', why: string }} Verdict
 */

// ---- damage
/**
 * How a creature takes one damage type: ×0, ×½, ×1 or ×2, and why. Immunity beats resistance beats vulnerability.
 * @param {Defences} defences
 * @param {string | undefined} type
 */
export function defenceAgainst(defences, type) {
  const ty = String(type || '').toLowerCase();
  if (ty && defences.imm.includes(ty)) return { k: 0, w: `immune to ${ty}` };
  if (ty && defences.res.includes(ty)) return { k: 0.5, w: `resists ${ty}` };
  if (ty && defences.vul.includes(ty)) return { k: 2, w: `vulnerable to ${ty}` };
  return { k: 1, w: '' };
}
/**
 * Damage by type after the creature's defences: the total, and each reason.
 * @param {Part[]} parts
 * @param {Defences} defences
 */
export function applyDefences(parts, defences) {
  let n = 0;
  const why = [];
  for (const part of parts) {
    const d = defenceAgainst(defences, part.type);
    if (d.w && part.n) why.push(d.w);
    n += Math.floor(part.n * d.k);
  }
  return { n, why };
}
/**
 * One roll of several types' dice (a bite's piercing and fire) split back into its types; null when there is nothing to split.
 * @param {{ dice: number[], bonus?: number, type?: string }[]} damage
 * @param {{ res?: number[] } | null | undefined} roll
 * @returns {Part[] | null}
 */
export function splitParts(damage, roll) {
  if (!roll || !Array.isArray(roll.res) || damage.length < 2) return null;
  const rolled = roll.res;
  let at = 0;
  return damage.map((d) => {
    let n = d.bonus || 0;
    for (let i = 0; i < d.dice.length; i++) n += rolled[at++] || 0;
    return { type: d.type || '', n };
  });
}
const CHOICES = { apply: 1, half: 0.5, none: 0, double: 2 };
/**
 * The damage the DM's button lays on.
 * @param {number} total
 * @param {keyof typeof CHOICES} choice
 */
export const chosenDamage = (total, choice) => Math.floor(total * CHOICES[choice]);
/**
 * The button to suggest for damage of this type.
 * @param {string} type
 * @param {Facts | null} facts
 * @returns {{ v: keyof typeof CHOICES, why: string }}
 */
export function suggestDamage(type, facts) {
  if (!facts || !type) return { v: 'apply', why: '' };
  const d = defenceAgainst(facts.defences, type);
  return { v: d.k === 0 ? 'none' : d.k === 0.5 ? 'half' : d.k === 2 ? 'double' : 'apply', why: d.w || type };
}
/**
 * Damage after the target's reactions: Deflect Missiles comes off first, then Uncanny Dodge halves.
 * @param {number} total
 * @param {{ reduce?: number, halve?: boolean }} reactions
 */
export function afterReactions(total, { reduce = 0, halve = false }) {
  const n = Math.max(0, total - Math.max(0, reduce));
  return halve ? Math.floor(n / 2) : n;
}

// ---- attacks
/**
 * Does an attack hit? `natural`: the d20; `close`: the attacker is within 5 ft.
 * @param {{ natural: number | null, total: number, ac: number | null, close?: boolean, facts?: Facts | null }} attack
 * @returns {Verdict}
 */
export function attackOutcome({ natural, total, ac, close = false, facts = null }) {
  if (natural === 20) return { v: 'crit', why: 'a natural 20' };
  if (natural === 1) return { v: 'miss', why: 'a natural 1' };
  if (!ac) return { v: 'hit', why: 'no AC known' };
  if (total >= ac && close && facts && facts.helpless) return { v: 'crit', why: `${total} hits AC ${ac}; paralyzed or unconscious within 5 ft` };
  return { v: total >= ac ? 'hit' : 'miss', why: `${total} against AC ${ac}` };
}
/**
 * Would the Shield spell's +5 AC turn this hit into a miss?
 * @param {number} total
 * @param {number | null} ac
 */
export const shieldWouldStop = (total, ac) => !!ac && total < ac + 5;
/**
 * The verdict once Shield is up (its +5 already in `ac`).
 * @param {{ natural: number | null, total: number, ac: number | null }} attack
 * @returns {Verdict}
 */
export const withShield = ({ natural, total, ac }) =>
  ({ v: natural === 20 ? 'crit' : ac !== null && total >= ac ? 'hit' : 'miss', why: `${total} against AC ${ac} · +5 AC (Shield)` });

// ---- saving throws
/**
 * A save's result: null while it isn't rolled, or when there is no DC (the DM decides).
 * @param {{ total: number | null, lr?: boolean, auto?: string }} row lr: a Legendary Resistance was spent on it; auto: the
 *   condition that fails it without a roll (autoFails)
 * @param {number | null | undefined} dc
 * @returns {'saved' | 'failed' | 'legendary' | null}
 */
export function saveOutcome({ total, lr = false, auto = '' }, dc) {
  if (auto) return lr ? 'legendary' : 'failed';
  if (!dc || total === null) return null;
  return lr ? 'legendary' : total >= dc ? 'saved' : 'failed';
}
/**
 * Advantage (1), disadvantage (-1) or neither (0): one of each cancels out, however many there are.
 * @param {string[]} adv
 * @param {string[]} dis
 */
export const advantage = (adv, dis) => (adv.length && !dis.length ? 1 : dis.length && !adv.length ? -1 : 0);
/**
 * Why this creature has advantage on a save, beyond its conditions: Magic Resistance, against spells only.
 * @param {Facts} facts
 * @param {boolean} spell
 */
export const saveAdvantage = (facts, spell) => (spell && facts.magicResistance ? ['Magic Resistance'] : []);
/**
 * A save round's damage on one creature, and the words for the panel. half: half damage on a success; always: the save
 * doesn't change the damage (Heat Metal).
 * @param {{ a?: string, half?: boolean, always?: boolean, parts?: Part[] | null, type?: string, dmgTotal?: number | null }} round
 * @param {Facts} facts
 * @param {boolean} passed
 */
export function saveDamage(round, facts, passed) {
  let share = passed && !round.always ? (round.half ? 0.5 : 0) : 1;
  const why = [];
  if (round.half && round.a === 'dex' && facts.evasion && !round.always) {
    share = passed ? 0 : 0.5;
    why.push('Evasion');
  }
  const parts = round.parts && round.parts.length ? round.parts : [{ type: round.type || '', n: round.dmgTotal || 0 }];
  const taken = applyDefences(parts.map((p) => ({ type: p.type, n: Math.floor(p.n * share) })), facts.defences);
  return { n: taken.n, w: [...new Set([...why, ...taken.why])].join(', ') };
}
/**
 * Has every creature in the round rolled (or been skipped)?
 * @param {{ total: number | null, st: string }[]} rows
 */
export const allIn = (rows) => rows.every((row) => row.total !== null || row.st === 'skip' || row.st === 'done');
/**
 * Keeping concentration after damage: half the damage, at least 10.
 * @param {number} damage
 * @param {number} [lowest]
 */
export const concentrationDC = (damage, lowest = 10) => Math.max(lowest, Math.floor(damage / 2));
/**
 * Relentless Rage: 10, and 5 more each time until a rest.
 * @param {number} before times used since a rest
 */
export const relentlessDC = (before) => 10 + 5 * before;
/**
 * What Disciple of Life adds to a healing spell of this level (a cantrip: nothing).
 * @param {number | undefined} level
 */
export const discipleOfLife = (level) => (level ? 2 + level : 0);
