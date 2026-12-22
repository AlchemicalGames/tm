// @ts-check
// What damage comes from, as a roll carries it from a player's bar to the DM's table: a short tag of letters. A creature's
// "resistance to nonmagical attacks that aren't silvered" is judged by it (outcome.js). Small: the Action bar loads it.

/** @typedef {import('./outcome.js').Source} Source */

/**
 * The tag for an attack or spell on the bar: m magic, s a spell, v silvered, a adamantine; '' for a plain weapon.
 * @param {{ k?: string, n?: string, spellAtk?: number, magic?: number, mg?: number } | null | undefined} aslot
 * @param {boolean} [magic] something else makes it magical (a monk's strikes, a monster's Magic Weapons trait)
 */
export function sourceTag(aslot, magic = false) {
  if (!aslot) return '';
  const name = String(aslot.n || '');
  return (aslot.k === 'spell' || aslot.spellAtk ? 's' : '') + (magic || aslot.magic || aslot.mg ? 'm' : '') + (/silver/i.test(name) ? 'v' : '') + (/adamant/i.test(name) ? 'a' : '');
}
/** @param {string | undefined} tag @returns {Source} */
export function sourceOf(tag) {
  const t = String(tag || '');
  const metals = [...(t.includes('v') ? ['silvered'] : []), ...(t.includes('a') ? ['adamantine'] : [])];
  return { ...(t.includes('m') ? { magic: true } : {}), ...(t.includes('s') ? { spell: true } : {}), ...(metals.length ? { metals } : {}) };
}
