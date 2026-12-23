// More item icons, body-part attacks never a sword, coins from a re-uploaded sheet, the name-only join messages.
// Made-up data only.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { attackIcon, iconsFor, naturalIcon, weaponIcon } from '../../src/rules/attack-icon.js';
import { ICONS } from '../../src/plugins/dnd/icons.js';
import { ICONS2 } from '../../src/plugins/dnd/icons-more.js';
import { GEAR_ICONS, gearIcon } from '../../src/plugins/dnd/icons-gear.js';
import { cleanCharacter, levelUp } from '../../src/rules/character.js';
import { validate } from '../../src/net/schema.js';
import { characterSlots } from '../../src/rules/actions.js';

test('body-part attacks get their own icon, never a sword', () => {
  const cases = { "Cat's Claws": 'claw', Claws: 'claw', Talons: 'claw', Bite: 'bite', Jaws: 'bite', Gore: 'horn', Tusk: 'horn', Ram: 'horn', Tail: 'tail',
    Tentacles: 'tentacle', Sting: 'sting', Slam: 'slam', Hooves: 'slam', 'Unarmed Strike': 'fist', Fist: 'fist' };
  for (const [n, k] of Object.entries(cases)) assert.equal(naturalIcon(n), k, n);
  assert.equal(naturalIcon('Longsword'), '');
  assert.equal(naturalIcon('Battering Ram'), 'horn', 'a ram is a ram');
});

test('weapons by kind; the sword only when nothing else fits', () => {
  const cases = { Dagger: 'dagger', Greataxe: 'battleaxe', Battleaxe: 'battleaxe', Handaxe: 'axe', Mace: 'mace', Morningstar: 'mace', Flail: 'mace',
    Warhammer: 'hammer', Club: 'hammer', Glaive: 'polearm', Halberd: 'polearm', Pike: 'polearm', Trident: 'trident', Javelin: 'spear',
    Quarterstaff: 'staff', Sling: 'sling', Whip: 'whip', 'Light Crossbow': 'crossbow', Longbow: 'bow', Longsword: 'sword', Scimitar: 'sword' };
  for (const [n, k] of Object.entries(cases)) assert.equal(weaponIcon(n), k, n);
  assert.equal(attackIcon("Cat's Claws"), 'claw');
});

test('slot icon fields: the first icon set at once, the better one when it loads; a slot file’s own wins', () => {
  assert.deepEqual(iconsFor("Cat's Claws"), { ic: 'claw', i: 'bite' });
  assert.deepEqual(iconsFor('Bite'), { i: 'bite' });
  assert.deepEqual(iconsFor('Unarmed Strike'), { i: 'fist' });
  assert.deepEqual(iconsFor('Longsword'), { i: 'sword' });
  assert.deepEqual(iconsFor('Dagger'), { ic: 'dagger', i: 'sword' });
  assert.deepEqual(iconsFor('Longbow', true), { i: 'bow' });
  assert.deepEqual(iconsFor('Light Crossbow', true), { ic: 'crossbow', i: 'bow' });
  assert.deepEqual(iconsFor('Spear', false, 'spear'), { ic: 'spear', i: 'sword' });
  for (const n of ['Claw', 'Gore', 'Tail', 'Sting', 'Slam', 'Tentacle']) assert.ok(ICONS[iconsFor(n).i], `${n}: shown at once`);
});

test('a sheet weapon named for a body part shows that body part', () => {
  const c = cleanCharacter({ nm: 'Kit', cls: 'Wizard 4', lvl: 4, ab: { str: 10, dex: 14, con: 12, int: 16, wis: 10, cha: 8 }, hp: 18, ac: 12,
    atk: [{ n: "Cat's Claws", hit: 4, dmg: '1d6+2 Slashing', notes: '' }, { n: 'Dagger', hit: 4, dmg: '1d4+2 Piercing', notes: 'Finesse, Light, Thrown' }] });
  const out = characterSlots(c);
  const all = (Array.isArray(out) ? out : Object.values(out)).flat();
  const claws = all.find((s) => s && s.n === "Cat's Claws");
  assert.ok(claws, 'the claws are on the bar');
  assert.equal(claws.ic, 'claw');
  assert.notEqual(claws.i, 'sword');
});

test('carried gear: ammunition, light and the common kit by name', () => {
  const cases = { Arrows: 'ammo', 'Crossbow bolts': 'ammo', 'Blowgun needles': 'ammo', 'Sling bullets': 'stones', Torch: 'torch', 'Hooded Lantern': 'lantern',
    'Oil Lamp': 'lantern', Candle: 'candle', 'Hempen Rope (50 feet)': 'rope', Crowbar: 'crowbar', Pitons: 'crowbar', 'Rations (1 day)': 'rations',
    'Flask of oil': 'flask', "Alchemist's Fire": 'flask', 'Holy water': 'flask', 'Ball bearings (bag of 1,000)': 'caltrops', Bell: 'bell', 'Ink pen': 'quill',
    Paper: 'quill', 'Scroll case': 'scroll', Chest: 'chest', 'Alms box': 'chest', 'Fine clothes': 'clothes', Vestments: 'clothes', 'Holy symbol': 'holy',
    'Component pouch': 'bag', 'Bag of sand': 'bag', "Thieves' tools": 'tool', 'Disguise kit': 'tool' };
  for (const [n, k] of Object.entries(cases)) assert.equal(gearIcon(n), k, n);
  assert.equal(gearIcon('Tinderbox'), 'tinderbox', 'not a box (its own drawing since TM1.39.8)');
  assert.equal(gearIcon('Something odd'), '');
});

test('every icon the pickers can name exists', () => {
  const all = { ...ICONS, ...ICONS2, ...GEAR_ICONS };
  const names = ['Claws', 'Bite', 'Gore', 'Tail', 'Tentacle', 'Sting', 'Slam', 'Fist', 'Dagger', 'Greataxe', 'Handaxe', 'Mace', 'Warhammer', 'Glaive', 'Trident',
    'Spear', 'Staff', 'Sling', 'Whip', 'Crossbow', 'Longbow', 'Longsword'];
  for (const n of names) assert.ok(all[attackIcon(n)], n);
  for (const k of ['ammo', 'stones', 'torch', 'lantern', 'candle', 'rope', 'crowbar', 'rations', 'flask', 'caltrops', 'bell', 'quill', 'scroll', 'chest',
    'clothes', 'holy', 'bag', 'tool', 'light', 'battleaxe', 'mace', 'polearm', 'trident']) assert.match(all[k] || '', /^<svg/, k);
  assert.ok(!/M9 18h6M10 21h4/.test(ICONS2.light), 'the Light cantrip is no longer a light bulb');
});

test('a re-uploaded sheet: its coins when they changed on D&D Beyond, else the table’s', () => {
  const base = { nm: 'Kit', cls: 'Wizard 4', lvl: 4, ab: { str: 10, dex: 14, con: 12, int: 16, wis: 10, cha: 8 }, hp: 18, ac: 12 };
  const fresh = cleanCharacter({ ...base, coins: { cp: 92, gp: 4 } });
  const before = cleanCharacter({ ...base, id: 'c-a', live: { hp: 18, sh: { coins: { gp: 0 } }, at: 1 } }); // saved before the sheet had coins
  assert.deepEqual([levelUp(before, fresh).live.sh.coins.cp, levelUp(before, fresh).live.sh.coins.gp], [92, 4]);
  const spent = cleanCharacter({ ...base, id: 'c-b', coins: { cp: 92, gp: 4 }, live: { hp: 18, sh: { coins: { cp: 92, gp: 1 } }, at: 1 } });
  assert.equal(levelUp(spent, fresh).live.sh.coins.gp, 1, 'the same coins on the sheet: what was spent at the table stays');
});

test('the join messages: the DM says whether a name alone may join; a player says they bring a sheet', () => {
  assert.ok(validate('down', { t: 'roster', list: [], taken: [], nameOk: false }));
  assert.ok(!validate('down', { t: 'roster', list: [], nameOk: 'yes' }));
  assert.ok(validate('up', { t: 'join', pid: 'abcdefghijkl', ver: 'x', ddb: 1 }));
  assert.ok(!validate('up', { t: 'join', pid: 'abcdefghijkl', ver: 'x', ddb: 2 }));
  assert.ok(validate('down', { t: 'end', why: 'nameonly' }));
});
