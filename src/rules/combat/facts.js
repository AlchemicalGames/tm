// @ts-check
// Everything the combat outcomes need to know about one creature, worked out from its character sheet, its stat block,
// its token's conditions and lasting effects, and the uses it has spent. Outcomes take these facts, never the sheet.
import { fxDef } from '../blocks/fx.js';
import { characterHas, monsterHas } from './features.js';
import { DAMAGE_TYPES, characterDefences, legendaryResistance, monsterDefences } from './read.js';

/**
 * @typedef {import('./read.js').Defences} Defences
 * @typedef {{ id: string, max: number, left: number }} Uses
 * @typedef {{ defences: Defences, evasion: boolean, magicResistance: boolean, legendary: Uses | null, helpless: boolean }} Facts
 * evasion: it has it and can use it now; helpless: a hit from within 5 ft is a critical (paralyzed or unconscious).
 */

/** Evasion is lost while incapacitated. */
const INCAPACITATED = ['incapacitated', 'paralyzed', 'stunned', 'unconscious', 'petrified'];
const HELPLESS = ['paralyzed', 'unconscious'];

/**
 * @param {{ token?: { cond?: string[], wear?: string[] } | null, character?: import('./features.js').Character | null,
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
  if (conditions.includes('petrified')) defences.res.push(...DAMAGE_TYPES);
  const legend = legendaryResistance(monster);
  return {
    defences,
    evasion: has('evasion') && !INCAPACITATED.some((c) => conditions.includes(c)),
    magicResistance: has('magic-resistance'),
    legendary: legend && { ...legend, left: Math.max(0, legend.max - (used[legend.id] || 0)) },
    helpless: HELPLESS.some((c) => conditions.includes(c)),
  };
}
