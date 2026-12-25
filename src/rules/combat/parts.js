// @ts-check
// One damage roll of several types (a flaming sword's slashing and fire, Hex's necrotic on top of an arrow): which of what was
// rolled is of which type, so a creature's defences are judged for each by itself. A roll carries `types` (the types in it) and,
// where they aren't all the first, `dt` (for each die, which type) and `t` on a bonus.

/**
 * @typedef {import('./outcome.js').Part} Part
 * @typedef {{ dice?: number[], res: number[], total: number, bonus?: { v: number, k?: string, t?: number }[], types?: string[], dt?: number[],
 *   neg?: number[], ds?: number[], drop?: number }} TypedRoll
 */

/**
 * A roll's damage by type, or null when it doesn't say. `total`: what it comes to now, when that isn't what was rolled (the DM's
 * change, a die added since): the difference is on the first type, and past nothing on the next.
 * @param {TypedRoll} roll
 * @param {number} [total]
 * @returns {Part[] | null}
 */
export function partsOf(roll, total = roll.total) {
  if (!roll.types || !roll.types.length) return null;
  /** @type {Part[]} */
  const parts = roll.types.map((type) => ({ type, n: 0 }));
  const at = (/** @type {number | undefined} */ i) => parts[i || 0] || parts[0];
  roll.res.forEach((v, i) => {
    if (i === roll.drop || (roll.ds || []).includes(i)) return;
    at(roll.dt && roll.dt[i]).n += (roll.neg || []).includes(i) ? -v : v;
  });
  for (const b of roll.bonus || []) at(b.t).n += b.v;
  parts[0].n += total - sumOf(parts);
  return settled(parts);
}
/** What they come to together. @param {Part[]} parts */
export const sumOf = (parts) => parts.reduce((sum, p) => sum + p.n, 0);
/** No type does less than nothing: what one is short of comes off the next. @param {Part[]} parts */
function settled(parts) {
  let short = 0;
  const out = parts.map((p) => {
    const n = p.n - short;
    short = Math.max(0, -n);
    return { type: p.type, n: Math.max(0, n) };
  });
  for (const p of out) {
    const off = Math.min(p.n, short);
    p.n -= off;
    short -= off;
  }
  return out;
}
/** Damage taken off before anything judges its type (Deflect Missiles). @param {Part[]} parts @param {number} n */
export const lessParts = (parts, n) => settled(parts.map((p, i) => (i ? p : { ...p, n: p.n - Math.max(0, n) })));
/** All of it halved, rounded down once (Uncanny Dodge). @param {Part[]} parts */
export function halfParts(parts) {
  const out = parts.map((p) => ({ type: p.type, n: Math.floor(p.n / 2) }));
  let over = Math.floor(sumOf(parts) / 2) - sumOf(out);
  for (let i = 0; i < out.length && over > 0; i++) if (parts[i].n % 2) out[i].n++, over--;
  return out;
}
/**
 * A damage roll's dice and bonuses with their types, as the roll carries them. One with no type of its own is of the first, the attack's.
 * @param {string} main the attack's own type ('' when it isn't known)
 * @param {{ n: number, ty?: string }[]} dice
 * @param {{ v: number, k: string, ty?: string }[]} bonus
 */
export function typedRoll(main, dice, bonus) {
  const types = [main];
  const at = (/** @type {string | undefined} */ type) => {
    if (!type) return 0;
    const i = types.indexOf(type);
    return i >= 0 ? i : types.length < 6 ? types.push(type) - 1 : 0;
  };
  const dt = dice.map((d) => at(d.ty));
  const plus = bonus.map(({ ty, ...b }) => (at(ty) ? { ...b, t: at(ty) } : b));
  return { dice: dice.map((d) => d.n), bonus: plus, ...(types.some(Boolean) ? { types } : {}), ...(dt.some(Boolean) ? { dt } : {}) };
}
