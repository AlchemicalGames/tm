// The Armoury's stored icons: ammunition, scrolls, weapons by kind and the common kit show their own drawing; magic
// items keep the icon of what they do; nothing in the SRD list falls back to the plain item icon by name.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { attackIcon } from '../../src/rules/attack-icon.js';
import { ICONS } from '../../src/plugins/dnd/icons.js';
import { ICONS2 } from '../../src/plugins/dnd/icons-more.js';
import { GEAR_ICONS, gearIcon } from '../../src/plugins/dnd/icons-gear.js';

const rows = JSON.parse(readFileSync(new URL('../../src/rules/slots/armoury.srd.json', import.meta.url), 'utf8')).entries;
const icon = (name) => {
  const e = rows.find((r) => r.name === name);
  assert.ok(e, `${name} is in the Armoury`);
  return e.icon || (e.type === 'weapon' ? attackIcon(e.name) : gearIcon(e.name));
};

test('ammunition, scrolls, weapons and kit show their own icon', () => {
  const cases = { 'Arrows (20)': 'ammo', 'Arrow, +1': 'ammo', 'Arrow of Slaying': 'ammo', 'Crossbow bolts (20)': 'ammo', 'Sling bullets (20)': 'stones',
    Quiver: 'quiver', 'Efficient Quiver': 'quiver', 'Crossbow, light': 'crossbow', 'Crossbow, heavy, +2': 'crossbow', Longbow: 'bow', Mace: 'mace', Flail: 'mace',
    Greataxe: 'battleaxe', Handaxe: 'axe', Halberd: 'polearm', Trident: 'trident', Sickle: 'sickle', Dagger: 'dagger', 'Spell Scroll (1st level)': 'scroll',
    'Ink pen': 'quill', Robes: 'clothes', Chest: 'chest', Sack: 'bag', Backpack: 'backpack', Bedroll: 'bedroll', Waterskin: 'waterskin', Shovel: 'shovel',
    'Grappling hook': 'hook', 'Magnifying glass': 'lens', 'Chalk (1 piece)': 'chalk', Manacles: 'chain', 'Mirror, steel': 'mirror', Spellbook: 'book' };
  for (const [n, k] of Object.entries(cases)) assert.equal(icon(n), k, n);
});

test('magic items keep the icon of what they do', () => {
  const cases = { 'Javelin of Lightning': 'lightning', 'Cloak of the Bat': 'dark', 'Staff of Withering': 'necrotic', 'Amulet of Health': 'heal', 'Wand of Lightning Bolts': 'lightning' };
  for (const [n, k] of Object.entries(cases)) assert.equal(icon(n), k, n);
  assert.equal(gearIcon('Wand of Lightning Bolts'), '', 'a wand is not ammunition');
  assert.equal(gearIcon('Ring of Resistance (acid)'), '', 'a ring is not a flask');
});

test('every item without a stored icon gets one by name, and every icon exists', () => {
  const ALL = { ...ICONS, ...ICONS2, ...GEAR_ICONS };
  for (const e of rows) {
    if (e.type === 'armour' || e.type === 'shield' || (!e.icon && /potion|elixir|philter/i.test(e.name))) continue;
    const k = icon(e.name);
    assert.ok(k && ALL[k], `${e.name} → ${k || 'nothing'}`);
  }
});
