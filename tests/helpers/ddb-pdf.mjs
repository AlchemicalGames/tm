// A made-up character sheet PDF shaped like D&D Beyond's export (TM0.9 tests): widgets with /T and /V, some values as
// UTF-16 hex strings; plain objects or a compressed object stream. No real character sheet is kept in the repo.
import { deflateSync } from 'node:zlib';

const utf16 = (text) => '<FEFF' + [...text].map((c) => c.charCodeAt(0).toString(16).padStart(4, '0')).join('') + '>';
const lit = (text) => '(' + text.replace(/[\\()]/g, (c) => '\\' + c) + ')';
// [name, value] pairs, as D&D Beyond writes them: widgets with /T and /V, some values as UTF-16 hex strings
export const SHEET = [
  ['CharacterName', 'Vex Ironvale'], ['CLASS  LEVEL', 'Fighter 3 / Wizard 2'], ['PLAYER NAME', 'Someone'], ['RACE', 'Hill Dwarf'],
  ['STR', '16'], ['STRmod', '+3'], ['DEX', '12'], ['CON', '15'], ['INT', '13'], ['WIS', '10'], ['CHA', '8'],
  ['StrProf', '•'], ['ST Strength', '+6'], ['ConProf', '•'], ['ST Constitution', '+5'], ['ST Dexterity', '+1'],
  ['ST Intelligence', '+1'], ['ST Wisdom', '+0'], ['ST Charisma', '-1'],
  ['AthleticsProf', 'P'], ['Athletics', '+6'], ['PerceptionProf', 'E'], ['Perception', '+6'], ['Stealth ', '+1'],
  ['AC', '18'], ['MaxHP', '44'], ['Init', '+1'], ['ProfBonus', '+3'], ['Speed', '25 ft. (Walking)'], ['Total', '3d10 + 2d6'],
  ['Passive1', '16'], ['AdditionalSenses', 'Darkvision 60 ft.'],
  ['Wpn Name', 'Warhammer'], ['Wpn1 AtkBonus', '+6'], ['Wpn1 Damage', '1d8+3 Bludgeoning'], ['Wpn Notes 1', 'Versatile'],
  ['Wpn Name 2', 'Fire Bolt'], ['Wpn2 AtkBonus ', '+4'], ['Wpn2 Damage ', '2d10 Fire'], ['Wpn Name 3', 'None'],
  ['spellCastingAbility0', 'INT'], ['spellSaveDC0', '12'], ['spellAtkBonus0', '+4'],
  ['spellHeader0', '=== CANTRIPS ==='], ['spellSlotHeader0', '(At Will)'], ['spellName0', 'Fire Bolt'], ['spellSaveHit0', '+4'],
  ['spellHeader1', '=== 1st LEVEL ==='], ['spellSlotHeader1', '3 Slots OOO'], ['spellName1', 'Shield'], ['spellSaveHit1', '--'],
  ['spellName2', 'Burning Hands'], ['spellSaveHit2', 'DEX 12'],
  ['FeaturesTraits1', '=== FIGHTER FEATURES ===\n* Second Wind • PHB 72'],
];

// TM1.0.1: a made-up multiclass Battle Master with Sentinel and an equipment list (the shapes D&D Beyond prints, in our own
// words): the Features & Traits text is cut across boxes between words (the space dropped), as D&D Beyond does; the shield is carried but the
// sheet's AC (16) is the chain mail alone
export const BATTLE_MASTER = [
  ['CharacterName', 'Brakk Stonehew'], ['CLASS  LEVEL', 'Fighter 3 / Barbarian 1'], ['RACE', 'Variant Human'],
  ['STR', '16'], ['DEX', '13'], ['CON', '14'], ['INT', '10'], ['WIS', '10'], ['CHA', '8'],
  ['AC', '16'], ['MaxHP', '37'], ['Init', '+1'], ['ProfBonus', '+2'], ['Speed', '30 ft. (Walking)'], ['Total', '3d10 + 1d12'],
  ['Wpn Name', 'Longsword'], ['Wpn1 AtkBonus', '+5'], ['Wpn1 Damage', '1d8+3 Slashing'], ['Wpn Notes 1', 'Martial, Versatile'],
  ['Wpn Name 2', 'Dagger'], ['Wpn2 AtkBonus ', '+5'], ['Wpn2 Damage ', '1d4+3 Piercing'], ['Wpn Notes 2', 'Simple, Finesse, Light, Thrown, Range (20/60)'],
  ['Actions1', '=== ACTIONS ===\nStandard Actions\n     Attack, Dash, Disengage, Dodge, Help, Hide\n\nSuperiority Dice • 4 / Short Rest\n     Dice for maneuvers.\n\n=== BONUS ACTIONS ===\nRage • 2 / Long Rest\n     Go into a'],
  ['Actions2', 'rage as a bonus action.'],
  ['FeaturesTraits1', '=== FIGHTER FEATURES ===\n\n* Hit Points • PHB 71\n\n* Fighting Style • PHB 72\nPick a style.\n\n   | Superior Technique • TCoE 41\nLearn one maneuver. You gain one superiority die, which is a d6, added to any others.\n\n' +
    '* Second Wind • PHB 72\nOnce per short rest, as a bonus action, regain 1d10 + 3 HP.\n\n   | 1 / Short Rest • 1 Bonus Action\n\n* Action Surge • PHB 72\nTake one more action this turn.\n\n   | 1 / Short Rest • Special\n\n' +
    '* Martial Archetype • PHB 72\n\n   | Battle Master\n\n* Combat Superiority • PHB 73\nYou have 4d8 superiority dice per short rest.\n\n   | Superiority Dice: 4 / Short Rest • 1 Action\n\n* Maneuvers • PHB 74\n\n   | Riposte • PHB\nWhen a creature misses you with a melee attack, use your reaction and expend one superiority'],
  ['FeaturesTraits2', 'die to attack it back.\n\n      | Maneuvers: Riposte: 1 Reaction\n\n   | Trip Attack • PHB\nWhen you hit with a weapon attack, expend one superiority die: the target makes a Strength saving throw or falls prone.\n\n      | Maneuvers: Trip Attack: Special\n\n' +
    '=== BARBARIAN FEATURES ===\n\n* Rage • PHB 48\nGo into a rage as a bonus action.\n\n   | 2 / Long Rest • 1 Bonus Action\n\n* Unarmored Defense • PHB 48\nWith no armour on: 10 + DEX + CON.'],
  ['FeaturesTraits4', '=== FEATS ===\n\n* Sentinel • PHB 169\nYour opportunity attacks stop creatures.\n\n   | Sentinel Attack: 1 Reaction'],
  ['Eq Name0', 'Chain Mail'], ['Eq Qty0', '1'], ['Eq Name1', 'Shield'], ['Eq Qty1', '1'], ['Eq Name2', 'Longsword'], ['Eq Qty2', '1'],
  ['Eq Name3', 'Dagger'], ['Eq Qty3', '2'], ['Eq Name4', 'Rope, Hempen (50 feet)'], ['Eq Qty4', '1'],
];
/** TM1.0.1: a made-up level 20 wizard (nine slot levels: the Resources column scrolls). */
export const WIZARD_20 = [
  ['CharacterName', 'Old Merrow'], ['CLASS  LEVEL', 'Wizard 20'], ['STR', '8'], ['DEX', '14'], ['CON', '14'], ['INT', '20'], ['WIS', '12'], ['CHA', '10'],
  ['AC', '12'], ['MaxHP', '102'], ['ProfBonus', '+6'], ['Speed', '30 ft. (Walking)'],
  ['spellCastingAbility0', 'INT'], ['spellSaveDC0', '19'], ['spellAtkBonus0', '+11'],
  ...[[1, 4], [2, 3], [3, 3], [4, 3], [5, 3], [6, 2], [7, 2], [8, 1], [9, 1]].flatMap(([L, n], i) => [
    ['spellHeader' + i, `=== ${L}${L === 1 ? 'st' : L === 2 ? 'nd' : L === 3 ? 'rd' : 'th'} LEVEL ===`], ['spellSlotHeader' + i, `${n} Slots ${'O'.repeat(n)}`], ['spellName' + i, ['Shield', 'Misty Step', 'Fireball', 'Ice Storm', 'Cone of Cold', 'Disintegrate', 'Finger of Death', 'Sunburst', 'Meteor Swarm'][i]]]),
];

export function makePdf(pairs, { compressed = false, hexAll = false } = {}) {
  const dicts = pairs.map(([name, value], i) => `<</Type/Annot/Subtype/Widget/FT/Tx/Rect[0 ${700 - i} 10 ${710 - i}]/T${lit(name)}/V${hexAll || /[^\x20-\x7e]/.test(value) ? utf16(value) : lit(value)}>>`);
  let body = '%PDF-1.7\n%\xe2\xe3\xcf\xd3\n';
  if (!compressed) {
    dicts.forEach((d, i) => {
      body += `${i + 10} 0 obj\n${d}\nendobj\n`;
    });
    body += '1 0 obj\n<</Type/Catalog>>\nendobj\ntrailer\n<</Root 1 0 R>>\n%%EOF\n';
    return Buffer.from(body, 'latin1');
  }
  let offsets = '';
  let content = '';
  dicts.forEach((d, i) => {
    offsets += `${i + 10} ${content.length} `;
    content += d + '\n';
  });
  const raw = Buffer.from(offsets + content, 'latin1');
  const z = deflateSync(raw);
  const head = Buffer.from(`%PDF-1.7\n5 0 obj\n<</Type/ObjStm/N ${dicts.length}/First ${Buffer.byteLength(offsets)}/Filter/FlateDecode/Length ${z.length}>>\nstream\n`, 'latin1');
  return Buffer.concat([head, z, Buffer.from('\nendstream\nendobj\ntrailer\n<</Root 1 0 R>>\n%%EOF\n', 'latin1')]);
}

