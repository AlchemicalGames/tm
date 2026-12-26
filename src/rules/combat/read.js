// @ts-check
// The other free text combat needs, turned into data: damage types, defences, a stat block's save and skill bonuses,
// Legendary Resistance's uses and armour. Nothing outside these readers (and features.js) looks at that text.
import { mod } from '../character.js';
import { idOf } from '../monsters.js';
import { traitName } from './features.js';

/**
 * @typedef {import('./features.js').Character} Character
 * @typedef {import('./features.js').StatBlock} StatBlock
 * @typedef {{ kind: 'res' | 'imm' | 'vul', types: string[], from: 'nonmagical' | 'magic' | 'spell', but?: string[], if?: string }} Clause a
 *   defence with a condition: `from` nonmagical or magic attacks, or spells (no types: any damage); `but`: not from silvered or
 *   adamantine weapons; `if`: words only the DM can judge
 * @typedef {{ res: string[], imm: string[], vul: string[], when?: Clause[], cut?: { name: string, n: number, types: string[] }[], saved?: string }} Defences damage types it resists, is immune or vulnerable to
 */

const TYPES = 'acid|bludgeoning|cold|fire|force|lightning|necrotic|piercing|poison|psychic|radiant|slashing|thunder';
/** Every damage type. */
export const DAMAGE_TYPES = TYPES.split('|');
const WEAPON = ['bludgeoning', 'piercing', 'slashing'];
/** Every condition a creature can be immune to. */
const CONDITIONS = ['blinded', 'charmed', 'deafened', 'exhaustion', 'frightened', 'grappled', 'incapacitated', 'invisible', 'paralyzed', 'petrified', 'poisoned', 'prone', 'restrained', 'stunned', 'unconscious'];
const ORDER = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const SKILL_ABILITY = { athletics: 'str', acrobatics: 'dex' };

/** Every damage type a text names. @param {string} text */
export const damageTypesIn = (text) => [...new Set((String(text).match(new RegExp(TYPES, 'gi')) || []).map((x) => x.toLowerCase()))];
/**
 * The first damage type named in a text ("+3 Fire Longsword: damage" → 'fire'), or ''.
 * @param {string} text
 */
export const damageTypeIn = (text) => ((new RegExp(TYPES, 'i').exec(text) || [''])[0]).toLowerCase();

/** Can't act or react. */
export const INCAPACITATED = ['incapacitated', 'paralyzed', 'stunned', 'unconscious', 'petrified'];
/** Is this creature out of the fight for whoever stands beside it: dead, or unable to act? @param {{ cond?: string[] }} token */
export const outOfIt = (token) => (token.cond || []).some((c) => c === 'dead' || INCAPACITATED.includes(c));

/** @returns {Defences} */
export const noDefences = () => ({ res: [], imm: [], vul: [] });

/**
 * Add a defence with a condition.
 * @param {Defences} out
 * @param {Clause} clause
 */
export const addClause = (out, clause) => void (out.when = [...(out.when || []), clause]);
/**
 * Add the types a text names. "cold; bludgeoning, piercing, and slashing from nonmagical attacks that aren't silvered":
 * cold always, the weapon types only from such attacks ("nonmagical attacks" with no weapon type: all three).
 * @param {Defences} out
 * @param {'res' | 'imm' | 'vul'} kind
 * @param {string | undefined} text
 */
function addTypes(out, kind, text) {
  for (const part of String(text || '').split(';')) {
    const types = [...part.matchAll(new RegExp(TYPES, 'gi'))].map(([type]) => type.toLowerCase());
    if (/damage from spells/i.test(part)) {
      addClause(out, { kind, types, from: 'spell' });
      continue;
    }
    const from = /nonmagical/i.test(part) ? 'nonmagical' : /from magic/i.test(part) ? 'magic' : '';
    out[kind].push(...types.filter((type) => !from || !WEAPON.includes(type)));
    if (!from) continue;
    const named = types.filter((type) => WEAPON.includes(type));
    const but = ['silvered', 'adamantine'].filter((metal) => new RegExp(metal, 'i').test(part));
    const only = /(wielded by good creatures|(?:while )?in dim light or darkness)/i.exec(part);
    addClause(out, { kind, types: named.length ? named : [...WEAPON], from, ...(but.length ? { but } : {}), ...(only ? { if: only[1].toLowerCase() } : {}) });
  }
}
/**
 * The conditions a text names.
 * @param {string | undefined} text
 */
const conditionsIn = (text) => CONDITIONS.filter((c) => new RegExp('\\b' + c, 'i').test(text || ''));
/**
 * The conditions a creature can't have, from its stat block and its sheet's Defenses box.
 * @param {StatBlock | null | undefined} m
 * @param {Character | null | undefined} c
 */
export const conditionImmunities = (m, c) =>
  [...conditionsIn(m ? m.ci : ''), ...String((c && c.def) || '').split(/[;\n]/).filter((part) => /immun/i.test(part)).flatMap(conditionsIn)];
/**
 * A stat block's defences, added to `out`.
 * @param {StatBlock | null | undefined} m
 * @param {Defences} [out]
 */
export function monsterDefences(m, out = noDefences()) {
  if (!m) return out;
  addTypes(out, 'res', m.re);
  addTypes(out, 'imm', m.im);
  addTypes(out, 'vul', m.vu);
  return out;
}
/**
 * A character's defences from the sheet's Defenses box, added to `out`.
 * @param {Character | null | undefined} c
 * @param {Defences} [out]
 */
export function characterDefences(c, out = noDefences()) {
  for (const part of String((c && c.def) || '').split(/[;\n]/)) {
    if (/resist/i.test(part)) addTypes(out, 'res', part);
    if (/immun/i.test(part)) addTypes(out, 'imm', part);
    if (/vulnerab/i.test(part)) addTypes(out, 'vul', part);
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
 * What a stat block's traits give advantage on saves against: [{ n: 'Brave', about: ['frightened'] }] (Fey Ancestry, Two Heads…).
 * @param {StatBlock | null | undefined} m
 */
export function steadyAgainst(m) {
  const out = [];
  for (const [n, text] of (m && m.tr) || []) {
    const x = /advantage on [^.]*?(?:saving throws|saves) against being ([^.;]+)/i.exec(text);
    const about = x ? (x[1].split(/,? and magic/i)[0].toLowerCase().match(/blinded|charmed|deafened|frightened|paralyzed|poisoned|stunned|unconscious/g) || []) : [];
    if (about.length) out.push({ n: n.replace(/\s*\(.*\)$/, ''), about: [...about] });
  }
  return out;
}
/**
 * Does its armour or shield stop a blow (a miss then shows as Blocked)?
 * @param {StatBlock | null | undefined} m
 */
export const heavyArmour = (m) => !!m && /\b(ring mail|chain mail|splint|plate|shield)\b/i.test(String(m.ac || ''));
