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

