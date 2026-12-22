// TM1.39.0, the bar keeps count: item charges stay in the sheet state, only consumables count down (the Armoury decides),
// magic weapons' extra damage and own bonus, a hit's other effects, item names told apart by their numbers, Flurry of
// Blows as an attack, Action Surge's slot, and the log's words. SRD data only.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { CLASS_FILES } from '../helpers/classes.mjs';
import { characterSlots, STANDARD } from '../../src/rules/actions.js';
import { cleanCharacter, sheetState } from '../../src/rules/character.js';
import { armourySlots } from '../../src/rules/armoury.js';
import { slotSet } from '../../src/rules/slots.js';
import { matchSlot } from '../../src/rules/blocks/use.js';
import { validate } from '../../src/net/schema.js';
import { usedWords } from '../../src/plugins/dnd/bar-words.js';

const json = (n) => JSON.parse(readFileSync(new URL(`../../src/rules/slots/${n}.json`, import.meta.url), 'utf8'));
const ENTRIES = json('armoury.srd').entries;
const SET = slotSet(json('actions.slots'), json('weapons.slots'), json('items.slots'), json('lab.slots'));
const BARE = slotSet(json('items.slots'));
SET.add(armourySlots(ENTRIES, SET));
const item = (n) => matchSlot([...SET.values()], n, 'item');

test('item charges stay in the sheet state, beside the class counters', () => {
  const rs = { ki: 2, 'arm.wand-of-magic-missiles': 3, 'my.odd-wand': 1, 'BAD KEY': 4, 'arm.': 1 };
  assert.deepEqual(sheetState({ rs }).rs, { ki: 2, 'arm.wand-of-magic-missiles': 3, 'my.odd-wand': 1 });
  for (const e of ENTRIES.filter((x) => x.charges)) assert.equal(sheetState({ rs: { [e.id]: 1 } }).rs[e.id], 1, e.id);
  const many = Object.fromEntries(Array.from({ length: 40 }, (_, i) => ['arm.w' + i, 1]));
  assert.equal(Object.keys(sheetState({ rs: { ...many, ki: 1 } }).rs).length, 25, 'capped, and never at the class counters’ cost');
  const qn = Object.fromEntries(Array.from({ length: 70 }, (_, i) => [`item.a-rather-long-item-name-${i}`, 3]));
  assert.equal(validate('up', { t: 'chset', sh: sheetState({ rs: many, qn }) }), true, 'a full pack still reaches the DM table');
});

test('only a consumable counts down: the Armoury’s type wins, also over a basic item slot’s own tag', () => {
  for (const n of ['Caltrops', 'Ball bearings (bag of 1,000)', 'Healer’s Kit', 'Crowbar']) assert.equal(SET.consumable(item(n)), false, n);
  for (const n of ['Chalk (1 piece)', 'Piton', 'Rations (1 day)', 'Torch', 'Potion of Healing', 'Alchemist’s fire (flask)']) assert.equal(SET.consumable(item(n)), true, n);
  assert.equal(BARE.consumable(BARE.get('item.potion-of-healing')), true, 'without the Armoury: the slot’s own tag');
  assert.equal(BARE.consumable(BARE.get('item.crowbar')), false);
});

test('names that differ by a number are different items', () => {
  for (let i = 4; i <= 9; i++) assert.equal(item(`Spell Scroll (${i}th level)`).id, `arm.spell-scroll-${i}th-level`);
  for (const i of [1, 2, 3]) {
    assert.equal(item(`Wand of the War Mage, +${i}`).id, `arm.wand-of-the-war-mage-${i}`);
    assert.equal(item(`Arrow, +${i}`).id, `arm.arrow-${i}`);
  }
  assert.equal(item('Arrows').id, 'arm.arrows-20', 'no number: the plain one');
  assert.equal(item('Rope, hempen (50 feet)').id, 'item.rope-hempen', 'a length isn’t a kind');
});

test('magic weapons: extra damage and its save on a hit; the bonus when the name doesn’t say it', () => {
  const c = cleanCharacter({ nm: 'T', cls: 'Fighter 1', ab: { str: 16 }, prof: 2 });
  const w = (id) => SET.weaponSlot(SET.get(id), c, SET.get(id).name);
  assert.deepEqual(w('arm.flame-tongue').hitx.dice, [6, 6]);
  assert.equal(w('arm.flame-tongue').hitx.type, 'fire');
  const v = w('arm.dagger-of-venom').hitx;
  assert.deepEqual([v.dice, v.save, v.dc, v.cond], [[10, 10], 'con', 15, 'poisoned']);
  for (const e of ENTRIES.filter((x) => x.type === 'weapon' && x.extra)) assert.ok(w(e.id).hitx.dice.length, e.id);
  assert.deepEqual([w('lab.rider').hitx.dice, w('lab.rider').hitx.push], [[6], 10]);
  // Defender is +3 without saying so; a +1 in the name isn't counted twice
  assert.deepEqual([w('arm.defender').hit, w('arm.defender').magic], [8, 3]);
  assert.equal(w('arm.longsword-1').hit, 6);
});

test('a hit’s other effects come with the weapon or flask, for the DM table to carry out', () => {
  assert.deepEqual(SET.weaponSlot(SET.get('item.alchemists-fire'), {}, '').on.map((b) => b.b), ['ongoing']);
  assert.deepEqual(SET.arm({ n: 'Net', rng: 5, r: [] }).on.map((b) => b.cond), ['restrained']);
  assert.equal(SET.arm({ n: 'Longsword', rng: 5, r: [] }).on, undefined);
  assert.equal(validate('up', { t: 'act', k: 'onhit', to: 'g1', sp: 'Net', txt: 'weapon.net' }), true);
});

test('Flurry of Blows is two unarmed strikes; Use an object and Ready no longer say they do nothing', () => {
  assert.ok(CLASS_FILES.length);
  const T = characterSlots(cleanCharacter({ nm: 'M', cls: 'Monk 5', lvl: 5, ab: { dex: 16, wis: 14 }, prof: 3 }), []);
  const f = T.b.find((t) => t.id === 'flurry');
  assert.deepEqual([f.hit, f.dmg, f.flurry, f.cost], [6, '1d6+3 bludgeoning', 2, { ki: 1 }]);
  for (const id of ['object', 'ready']) assert.equal(STANDARD.find((t) => t.id === id).nomech, undefined, id);
});

test('the log: "used" only before a name', () => {
  assert.equal(usedWords('Dodge'), 'used Dodge');
  for (const s of ['used Potion of Healing', 'uses a crowbar', 'grapples Goblin (19 vs 14)', 'readied Dagger']) assert.equal(usedWords(s), s);
});
