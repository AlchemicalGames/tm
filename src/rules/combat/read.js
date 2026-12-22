// @ts-check
// The other free text combat needs, turned into data: damage types, defences, a stat block's save and skill bonuses,
// Legendary Resistance's uses and armour. Nothing outside these readers (and features.js) looks at that text.
import { mod } from '../character.js';
import { idOf } from '../monsters.js';
import { traitName } from './features.js';

/**
 * @typedef {import('./features.js').Character} Character
 * @typedef {import('./features.js').StatBlock} StatBlock
 * @typedef {{ res: string[], imm: string[], vul: string[] }} Defences damage types it resists, is immune or vulnerable to
 */

const TYPES = 'acid|bludgeoning|cold|fire|force|lightning|necrotic|piercing|poison|psychic|radiant|slashing|thunder';
/** Every damage type. */
export const DAMAGE_TYPES = TYPES.split('|');
const ORDER = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const SKILL_ABILITY = { athletics: 'str', acrobatics: 'dex' };

/**
 * The first damage type named in a text ("+3 Fire Longsword: damage" → 'fire'), or ''.
 * @param {string} text
 */
export const damageTypeIn = (text) => ((new RegExp(TYPES, 'i').exec(text) || [''])[0]).toLowerCase();

/** @returns {Defences} */
export const noDefences = () => ({ res: [], imm: [], vul: [] });

/**
 * Add the types a text names to a list. "Nonmagical attacks" with no type yet means the three weapon types.
 * @param {string[]} list
 * @param {string | undefined} text
 */
function addTypes(list, text) {
  for (const [type] of String(text || '').matchAll(new RegExp(TYPES, 'gi'))) list.push(type.toLowerCase());
  if (/nonmagical/i.test(text || '') && !list.length) list.push('bludgeoning', 'piercing', 'slashing');
}
/**
 * A stat block's defences, added to `out`.
 * @param {StatBlock | null | undefined} m
 * @param {Defences} [out]
 */
export function monsterDefences(m, out = noDefences()) {
  if (!m) return out;
  addTypes(out.res, m.re);
  addTypes(out.imm, m.im);
  addTypes(out.vul, m.vu);
  return out;
}
/**
 * A character's defences from the sheet's Defenses box, added to `out`.
 * @param {Character | null | undefined} c
 * @param {Defences} [out]
 */
export function characterDefences(c, out = noDefences()) {
  for (const part of String((c && c.def) || '').split(/[;\n]/)) {
    if (/resist/i.test(part)) addTypes(out.res, part);
    if (/immun/i.test(part)) addTypes(out.imm, part);
    if (/vulnerab/i.test(part)) addTypes(out.vul, part);
  }
  return out;
}

/**
 * The number after a name ("Dex +5, Con +9"), or null.
 * @param {string} name
 * @param {string | undefined} text
 */
const bonusIn = (name, text) => {
  const found = new RegExp(name + '\\s*([+-]\\d+)', 'i').exec(text || '');
  return found ? +found[1] : null;
};
/**
 * @param {StatBlock} m
 * @param {string} ability
 */
const abilityMod = (m, ability) => mod((m.ab && m.ab[ORDER.indexOf(ability)]) || 10);
/**
 * A monster's saving throw bonus: from its stat block's saves, else its ability.
 * @param {StatBlock | null | undefined} m
 * @param {string} ability 'str', 'dex'…
 */
export const monsterSave = (m, ability) => (m ? bonusIn(ability, m.sv) ?? abilityMod(m, ability) : 0);
/**
 * A monster's Athletics or Acrobatics: from its skills, else its ability.
 * @param {StatBlock | null | undefined} m
 * @param {'athletics' | 'acrobatics'} skill
 */
export const monsterSkill = (m, skill) => (m ? bonusIn(skill, m.sk) ?? abilityMod(m, SKILL_ABILITY[skill]) : 0);

/**
 * Legendary Resistance: its counter's id and its uses a day, or null.
 * @param {StatBlock | null | undefined} m
 */
export function legendaryResistance(m) {
  const name = traitName(m, 'legendary-resistance');
  if (!name) return null;
  const perDay = /(\d+)\s*\/\s*day/i.exec(name);
  return { id: 'pd' + idOf(name), max: (perDay && +perDay[1]) || 3 };
}
/**
 * Does its armour or shield stop a blow (a miss then shows as Blocked)?
 * @param {StatBlock | null | undefined} m
 */
export const heavyArmour = (m) => !!m && /\b(ring mail|chain mail|splint|plate|shield)\b/i.test(String(m.ac || ''));
