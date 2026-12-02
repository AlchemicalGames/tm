// Makes the rules library's data (TM0.9) from the 5e-bits/5e-database SRD 5.1 JSON (2014 rules), so the app carries
// it and needs nothing at run time. Run when the data should change:
//
//   git clone --depth 1 https://github.com/5e-bits/5e-database /tmp/5e-database
//   node tools/srd-rules.mjs /tmp/5e-database/src/2014/en
//
// Writes src/rules/srd/conditions.js (plain, small: rule tooltips and the character sheet use it), and two packed
// downloads fetched only when needed: spells-data.js (the library and "Show all" spells) and library-data.js
// (rules, equipment and magic items). Monsters stay in src/apps/table/srd-data.js (moved from v63).
// Content: System Reference Document 5.1 by Wizards of the Coast LLC, CC BY 4.0 (creativecommons.org/licenses/by/4.0).
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const REPO = resolve(fileURLToPath(import.meta.url), '../..');
const from = process.argv[2];
if (!from) throw new Error('Usage: node tools/srd-rules.mjs <5e-database/src/2014/en>');
const read = (name) => JSON.parse(readFileSync(join(from, `5e-SRD-${name}.json`), 'utf8'));
const LICENCE = '// System Reference Document 5.1 by Wizards of the Coast LLC, CC BY 4.0 (creativecommons.org/licenses/by/4.0).\n'
  + '// Made by tools/srd-rules.mjs from the 5e-bits/5e-database SRD JSON; do not edit by hand.\n';
const text = (list) => (Array.isArray(list) ? list : [list]).filter(Boolean).join('\n');
const pack = (data) => gzipSync(Buffer.from(JSON.stringify(data)), { level: 9 }).toString('base64');
const out = (file, body) => {
  writeFileSync(join(REPO, 'src/rules/srd', file), body);
  console.log(file, (body.length / 1024).toFixed(1), 'KB');
};

// conditions: { key: [name, text] }  (exhaustion's levels table stays as markdown)
const conditions = {};
for (const c of read('Conditions')) conditions[c.index] = [c.name, text(c.desc).replace(/^- /gm, '• ')];
out('conditions.js', LICENCE + `// The 2014 conditions (rule tooltips, the character sheet, the rules library).\nexport const CONDITIONS = ${JSON.stringify(conditions, null, 0)};\n`);

// spells: [name, level, school, time, range, components, duration, conc, ritual, classes, text, higher, save, attack]
const spells = read('Spells').map((s) => [
  s.name, s.level, s.school.name, s.casting_time, s.range,
  s.components.join(', ') + (s.material ? ` (${s.material.replace(/\.$/, '')})` : ''),
  s.duration, s.concentration ? 1 : 0, s.ritual ? 1 : 0, s.classes.map((c) => c.index),
  text(s.desc), text(s.higher_level), s.dc ? s.dc.dc_type.name : '', s.attack_type || '',
]);
out('spells-data.js', LICENCE + `// Spells packed as gzip+base64 JSON: [name, level, school, casting time, range, components, duration,\n// concentration, ritual, class keys, text, at higher levels, save ability, attack type]. Unpacked by load.js.\nexport const SPELLS_GZ = '${pack(spells)}';\n`);

// the library: rules sections (markdown), equipment and magic items
const money = (c) => (c ? `${c.quantity} ${c.unit}` : '');
const item = (e) => {
  const bits = [];
  if (e.weapon_category) bits.push(`${e.category_range} weapon`);
  if (e.damage) bits.push(`Damage: ${e.damage.damage_dice} ${e.damage.damage_type.name.toLowerCase()}`);
  if (e.two_handed_damage) bits.push(`Two-handed: ${e.two_handed_damage.damage_dice}`);
  if (e.range && e.weapon_range === 'Ranged') bits.push(`Range: ${e.range.normal}${e.range.long ? '/' + e.range.long : ''} ft.`);
  if (e.properties && e.properties.length) bits.push('Properties: ' + e.properties.map((p) => p.name).join(', '));
  if (e.armor_class) bits.push(`AC ${e.armor_class.base}${e.armor_class.dex_bonus ? ' + Dex modifier' + (e.armor_class.max_bonus ? ` (max ${e.armor_class.max_bonus})` : '') : ''}`);
  if (e.armor_category) bits.push(`${e.armor_category} armour`);
  if (e.str_minimum) bits.push(`Strength ${e.str_minimum}`);
  if (e.stealth_disadvantage) bits.push('Stealth: disadvantage');
  if (e.speed) bits.push(`Speed: ${e.speed.quantity} ${e.speed.unit}`);
  if (e.cost) bits.push('Cost: ' + money(e.cost));
  if (e.weight) bits.push(`Weight: ${e.weight} lb.`);
  return [e.name, e.equipment_category.name, [bits.join(' · '), text(e.desc)].filter(Boolean).join('\n')];
};
const library = {
  rules: read('Rule-Sections').map((r) => [r.name, r.desc]),
  items: read('Equipment').map(item),
  magic: read('Magic-Items').filter((m) => !m.variant).map((m) => [m.name, (m.rarity && m.rarity.name) || '', text(m.desc)]),
};
out('library-data.js', LICENCE + `// Rules sections (markdown), equipment [name, category, text] and magic items [name, rarity, text], packed as\n// gzip+base64 JSON { rules, items, magic }. Unpacked by load.js.\nexport const LIBRARY_GZ = '${pack(library)}';\n`);
