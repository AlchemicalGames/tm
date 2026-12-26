// @ts-check
// Which combat features a creature has, as IDs ('evasion', 'magic-resistance'). The names in a sheet's text, a stat
// block's traits and the class levels that bring a feature are read here and nowhere else (npm run health checks it).
// Small on purpose: the Action bar asks it, so it is in the players' first download.
import { classLevel } from '../character.js';
import { onSheet } from '../sheet-names.js';

/**
 * @typedef {'evasion' | 'magic-resistance' | 'legendary-resistance' | 'pack-tactics' | 'disciple-of-life' |
 *   'relentless-rage' | 'persistent-rage' | 'reliable-talent' | 'agonizing-blast' | 'two-weapon-fighting' |
 *   'magic-weapons' | 'ki-empowered-strikes' | 'blood-frenzy' | 'sunlight' | 'keen-senses' | 'flyby' |
 *   'avoidance' | 'displacement' | 'assassinate'} FeatureId
 * @typedef {{ cls?: string, lvl?: number, feats?: string, notes?: string, def?: string }} Character
 * @typedef {{ ac?: string | number, re?: string, im?: string, vu?: string, ci?: string, t?: string, sv?: string, sk?: string, ab?: number[],
 *   tr?: [string, string][] }} StatBlock a monster's stat block: the SRD's, a book's or an NPC's (one shape)
 */

/** @type {Partial<Record<FeatureId, string[]>>} the feature's name on a character's sheet */
const SHEET = {
  evasion: ['Evasion'],
  'magic-resistance': ['Magic Resistance'],
  'disciple-of-life': ['Disciple of Life', 'Life Domain'],
  'agonizing-blast': ['Agonizing Blast'],
  'two-weapon-fighting': ['Two-Weapon Fighting'],
};
/** @type {Partial<Record<FeatureId, [string, number][]>>} the class levels that bring it, whatever the text says */
const LEVELS = {
  evasion: [['rogue', 7], ['monk', 7]],
  'relentless-rage': [['barbarian', 11]],
  'persistent-rage': [['barbarian', 15]],
  'reliable-talent': [['rogue', 11]],
  'ki-empowered-strikes': [['monk', 6]], // unarmed strikes count as magical
};
/** The creature types Protection from Evil and Good keeps off. */
const WARDED_FROM = /\b(aberration|celestial|elemental|fey|fiend|undead)/i;
/** Does Protection from Evil and Good work against this creature? @param {StatBlock | null | undefined} m */
export const wardedFrom = (m) => WARDED_FROM.test((m && m.t) || '');
/** @type {Partial<Record<FeatureId, RegExp>>} the name of a monster's trait */
const TRAITS = {
  evasion: /^evasion/i,
  avoidance: /^avoidance/i,
  displacement: /^displacement/i,
  assassinate: /^assassinate/i,
  'magic-resistance': /^(magic resistance|limited magic immunity|antimagic shell)/i,
  'legendary-resistance': /^legendary resistance/i,
  'pack-tactics': /^pack tactics/i,
  'magic-weapons': /^(magic|hellish|angelic) weapons/i, // its weapon attacks are magical
  'blood-frenzy': /^blood frenzy/i,
  sunlight: /^sunlight (sensitivity|hypersensitivity|weakness)/i,
  'keen-senses': /^keen /i,
  flyby: /^flyby/i,
};

/**
 * Does this character have the feature (by class level, or named in the sheet)?
 * @param {Character | null | undefined} c
 * @param {FeatureId} id
 */
export function characterHas(c, id) {
  if (!c) return false;
  if ((LEVELS[id] || []).some(([cls, level]) => classLevel(c, cls) >= level)) return true;
  const names = SHEET[id];
  if (!names) return false;
  // an invocation may be in the notes instead; a subclass may be typed in the class box
  return onSheet({ feats: c.feats }, names) || (id === 'agonizing-blast' && /agonizing blast/i.test(String(c.notes || '')))
    || (id === 'disciple-of-life' && /cleric[^/,;]*\([^)]*\blife\b/i.test(String(c.cls || '')));
}
/**
 * The name of the monster's trait that is this feature ("Legendary Resistance (3/Day)"), or ''.
 * @param {StatBlock | null | undefined} m
 * @param {FeatureId} id
 */
export function traitName(m, id) {
  const name = TRAITS[id];
  const found = name && ((m && m.tr) || []).find(([n]) => name.test(n));
  return found ? found[0] : '';
}
/**
 * @param {StatBlock | null | undefined} m
 * @param {FeatureId} id
 */
export const monsterHas = (m, id) => traitName(m, id) !== '';
