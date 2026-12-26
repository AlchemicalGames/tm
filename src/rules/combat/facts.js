// @ts-check
// Everything the combat outcomes need to know about one creature, worked out from its character sheet, its stat block,
// its token's conditions and lasting effects, and the uses it has spent. Outcomes take these facts, never the sheet.
import { fxDef, fxImmune } from '../blocks/fx.js';
import { characterHas, monsterHas, wardedFrom } from './features.js';
import { DAMAGE_TYPES, INCAPACITATED, addClause, characterDefences, conditionImmunities, legendaryResistance, monsterDefences, steadyAgainst } from './read.js';

/**
 * @typedef {import('./read.js').Defences} Defences
 * @typedef {{ id: string, max: number, left: number }} Uses
 * @typedef {{ defences: Defences, immune: string[], warded: boolean, evasion: boolean, avoidance: boolean, magicResistance: boolean, steady: { n: string, about: string[] }[], legendary: Uses | null, helpless: boolean,
 *   cut: { name: string, n: number, types: string[] }[], guard: string }} Facts
 * immune: the conditions it can't have; warded: Protection from Evil and Good is on it; evasion: it has it and can use it now; helpless: a hit from within 5 ft is a critical (paralyzed or unconscious); cut: what comes off a nonmagical weapon's damage;
 * avoidance: Evasion for any save; steady: what a trait gives it advantage on saves against (Brave: frightened);
 * guard: what lets it take no damage from a Dexterity save it made, while its reaction is free.
 */


const HELPLESS = ['paralyzed', 'unconscious'];

/**
 * @param {{ token?: { cond?: string[], wear?: string[], sh?: any } | null, character?: import('./features.js').Character | null,
 *   monster?: import('./features.js').StatBlock | null, used?: Record<string, number> }} creature
 *   used: uses spent today, by counter id. With a sheet, the features are the sheet's; defences add up from everywhere.
 * @returns {Facts}
 */
export function creatureFacts({ token = null, character = null, monster = null, used = {} }) {
  const conditions = (token && token.cond) || [];
  /** @param {import('./features.js').FeatureId} id */
  const has = (id) => (character ? characterHas(character, id) : monsterHas(monster, id));
  const defences = characterDefences(character, monsterDefences(monster));
  const effects = fxDef(token); // a Potion of Resistance, a worn item, the DM's own abilities
  for (const kind of /** @type {const} */ (['res', 'imm', 'vul'])) defences[kind].push(...effects[kind]);
  for (const clause of effects.when || []) addClause(defences, clause);
  if (conditions.includes('petrified')) defences.res.push(...DAMAGE_TYPES);
  const legend = legendaryResistance(monster);
  return {
    defences,
    immune: [...new Set([...conditionImmunities(monster, character), ...fxImmune(token), ...(conditions.includes('heroic') ? ['frightened'] : []), ...(conditions.includes('petrified') ? ['poisoned'] : [])])],
    warded: conditions.includes('warded'),
    evasion: has('evasion') && !INCAPACITATED.some((c) => conditions.includes(c)),
    avoidance: has('avoidance') && !INCAPACITATED.some((c) => conditions.includes(c)),
    magicResistance: has('magic-resistance'),
    steady: character ? [] : steadyAgainst(monster),
    legendary: legend && { ...legend, left: Math.max(0, legend.max - (used[legend.id] || 0)) },
    helpless: HELPLESS.some((c) => conditions.includes(c)),
    cut: effects.cut || [],
    guard: effects.saved && !(token && token.sh && token.sh.r) && ![...INCAPACITATED, 'surprised'].some((c) => conditions.includes(c)) ? effects.saved : '',
  };
}
/**
 * Why a creature can't be given this condition ("immune to being charmed"), or ''.
 * @param {Facts} facts
 * @param {string} condition
 * @param {import('./features.js').StatBlock | null} [by] the stat block of the creature causing it
 */
export function cantHave(facts, condition, by = null) {
  if (facts.immune.includes(condition)) return condition === 'exhaustion' || condition === 'prone' ? `immune to ${condition === 'prone' ? 'being knocked prone' : condition}` : `immune to being ${condition}`;
  if (facts.warded && ['charmed', 'frightened'].includes(condition) && wardedFrom(by)) return `protected from being ${condition} by it (Protection from Evil and Good)`;
  return '';
}
