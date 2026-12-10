// TM1.17.0: everyday gear as item slots (light, tools, packs; D&D Beyond's names match them) and coins (read from the
// PDF's CP/SP/EP/GP/PP boxes; the table's own coins win; changing and giving coins in whole coins only).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { readPdfFields } from '../../src/library/pdf-fields.js';
import { matchSlot, carried } from '../../src/rules/blocks/use.js';
import { checkAll, statusOf } from '../../src/rules/blocks/index.js';
import { registerFx, fxRoll } from '../../src/rules/blocks/fx.js';
import { fromDdbFields, cleanCharacter, sheetState } from '../../src/rules/character.js';
import { COIN_CP, coinsOf, coinTotalGp, exchange, giveCoins } from '../../src/rules/gear.js';
import RECIPES from '../../src/engine/anim/recipes.js';
import { SHEET, makePdf } from '../helpers/ddb-pdf.mjs';

const file = (n) => JSON.parse(readFileSync(new URL(`../../src/rules/slots/${n}.slots.json`, import.meta.url), 'utf8'));
const ITEMS = file('items').slots;
const WEAP = file('weapons').slots;
const item = (n) => (matchSlot(ITEMS, n, 'item') || {}).id || null;

test('the everyday gear slots are well formed; the m-only ones are DM notes', () => {
  assert.equal(ITEMS.length, 67);
  for (const s of ITEMS) assert.deepEqual(checkAll(s, RECIPES), [], s.id);
  const M = ['bedroll', 'rations', 'waterskin', 'piton', 'hammer', 'shovel', 'chain', 'chalk', 'mirror-steel', 'magnifying-glass', 'lock', 'bell', 'spellbook', 'component-pouch', 'holy-symbol', 'arcane-focus', 'thieves-tools', 'backpack', 'pouch'];
  for (const k of M) {
    const s = ITEMS.find((x) => x.id === 'item.' + k);
    assert.ok(s, k);
    assert.equal(statusOf(s), 'note', k);
    assert.deepEqual(s.always.map((b) => [b.b, b.tell]), [['note', true]], k);
  }
  for (const k of ['torch', 'candle', 'lamp', 'lantern-hooded', 'lantern-bullseye', 'basic-poison', 'crowbar']) assert.notEqual(statusOf(ITEMS.find((x) => x.id === 'item.' + k)), 'note', k);
  const torch = ITEMS.find((s) => s.id === 'item.torch');
  assert.deepEqual(torch.always[0].has, [{ b: 'light', bright: 20, dim: 20 }]);
  assert.ok(torch.always.some((b) => b.b === 'resource' && b.item), 'a torch burns down');
});

test('D&D Beyond gear names match the new slots', () => {
  const want = {
    'Rope, Hempen (50 feet)': 'rope-hempen', 'Rope, Silk (50 feet)': 'rope-silk', Torches: 'torch', Torch: 'torch', 'Rations (1 day)': 'rations', Crowbar: 'crowbar',
    Tinderbox: 'tinderbox', Backpack: 'backpack', 'Lantern, Hooded': 'lantern-hooded', 'Lantern, Bullseye': 'lantern-bullseye', Lamp: 'lamp', Candles: 'candle',
    'Poison, Basic (vial)': 'basic-poison', 'Hunting Trap': 'hunting-trap', Manacles: 'manacles', "Climber's Kit": 'climbers-kit', 'Signal Whistle': 'signal-whistle',
    'Grappling Hook': 'grappling-hook', Bedroll: 'bedroll', Waterskin: 'waterskin', 'Pitons (10)': 'piton', Hammer: 'hammer', Shovel: 'shovel', 'Chain (10 feet)': 'chain',
    'Chalk (1 piece)': 'chalk', 'Mirror, Steel': 'mirror-steel', 'Magnifying Glass': 'magnifying-glass', Lock: 'lock', Bell: 'bell', Spellbook: 'spellbook',
    'Component Pouch': 'component-pouch', 'Holy Symbol': 'holy-symbol', 'Arcane Focus': 'arcane-focus', "Thieves' Tools": 'thieves-tools', 'Thieves’ Tools': 'thieves-tools', Pouch: 'pouch', Pouches: 'pouch',
  };
  for (const [n, id] of Object.entries(want)) assert.equal(item(n), 'item.' + id, n);
});

test('the old matches still hold; nothing new steals a name', () => {
  const old = {
    'Oil (flask)': 'oil-flask', 'Holy Water (flask)': 'holy-water', "Healer's Kit": 'healers-kit', 'Healer’s Kit': 'healers-kit', 'Potion of Poison': 'potion-of-poison', 'Potion of Healing': 'potion-of-healing',
    'Acid (vial)': 'acid-vial', "Alchemist's Fire (flask)": 'alchemists-fire', 'Antitoxin (vial)': 'antitoxin', 'Caltrops (bag of 20)': 'caltrops', 'Ball Bearings (bag of 1,000)': 'ball-bearings',
  };
  for (const [n, id] of Object.entries(old)) assert.equal(item(n), 'item.' + id, n);
  // weapons and armour are never everyday items; the weapons still match their own slots
  for (const n of ['Light Hammer', 'Warhammer', 'Chain Mail', 'Chain Shirt', 'Longsword', 'Shield', 'Arrows (20)', 'Crossbow Bolts (20)', "Explorer's Pack"]) assert.equal(item(n), null, n);
  for (const [n, id] of [['Light Hammer', 'light-hammer'], ['Warhammer', 'warhammer'], ['Handaxes', 'handaxe'], ['Javelins', 'javelin'], ['Longsword +1', 'longsword']]) assert.equal((matchSlot(WEAP, n) || {}).id, 'weapon.' + id, n);
  const gear = [{ n: 'Torches', q: 10 }, { n: 'Rope, Hempen (50 feet)', q: 1 }, { n: 'Light Hammer', q: 1 }, { n: 'Chain Mail', q: 1 }];
  assert.deepEqual(carried(ITEMS, gear, { 'item.torch': 3 }).map((x) => [x.s.id, x.q]), [['item.torch', 7], ['item.rope-hempen', 1]]);
});

test('a crowbar gives advantage on the next Strength check', () => {
  registerFx(ITEMS);
  const r = fxRoll({ cond: ['crowbar'] }, 'check', { ab: 'str' });
  assert.deepEqual([r.adv, r.use], [['crowbar'], ['crowbar']]);
  assert.deepEqual(fxRoll({ cond: ['crowbar'] }, 'check', { ab: 'dex' }).adv, []);
});

test('coins: helpers', () => {
  assert.deepEqual(COIN_CP, { cp: 1, sp: 10, ep: 50, gp: 100, pp: 1000 });
  const c = { coins: { cp: 5, sp: 12, ep: 0, gp: 3, pp: 1 } };
  assert.deepEqual(coinsOf(c, {}), c.coins);
  assert.deepEqual(coinsOf(c, { coins: { gp: 9 } }), { cp: 0, sp: 0, ep: 0, gp: 9, pp: 0 }, 'the table’s coins replace the sheet’s');
  assert.deepEqual(coinsOf({}, null), { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 }, 'an old sheet with no coins');
  assert.equal(coinTotalGp(c.coins), 0.05 + 1.2 + 3 + 10);
  assert.deepEqual(exchange(c.coins, 'sp', 'gp', 10), { cp: 5, sp: 2, ep: 0, gp: 4, pp: 1 });
  assert.equal(exchange(c.coins, 'sp', 'gp', 3), null, 'not a whole gold piece');
  assert.deepEqual(exchange(c.coins, 'gp', 'sp', 1), { cp: 5, sp: 22, ep: 0, gp: 2, pp: 1 });
  assert.deepEqual(exchange(c.coins, 'pp', 'ep', 1), { cp: 5, sp: 12, ep: 20, gp: 3, pp: 0 });
  assert.equal(exchange(c.coins, 'gp', 'sp', 4), null, 'not enough');
  for (const bad of [['gp', 'gp', 1], ['gp', 'sp', 0], ['gp', 'sp', -1], ['gp', 'sp', 1.5], ['xx', 'sp', 1], ['toString', 'sp', 1]]) assert.equal(exchange(c.coins, ...bad), null, bad.join());
  assert.deepEqual(giveCoins(c.coins, { gp: 1 }, 'gp', 2), { from: { cp: 5, sp: 12, ep: 0, gp: 1, pp: 1 }, to: { cp: 0, sp: 0, ep: 0, gp: 3, pp: 0 } });
  assert.equal(giveCoins(c.coins, {}, 'gp', 4), null);
  assert.equal(giveCoins(c.coins, {}, 'gp', 0), null);
  assert.equal(giveCoins(c.coins, {}, 'zz', 1), null);
});

test('coins: read from the PDF; old sheets still load; the table keeps its own', async () => {
  const one = SHEET.slice(0, SHEET.findIndex((p, i) => i > 0 && p[0] === 'CharacterName'));
  const c = fromDdbFields(await readPdfFields(makePdf([...one, ['CP', '7'], ['SP', '1,250'], ['GP', ' 30 '], ['PP', '-2']])));
  assert.deepEqual(c.coins, { cp: 7, sp: 1250, ep: 0, gp: 30, pp: 0 });
  // a field map fed straight in, with close variants of the names
  const map = new Map([['CharacterName', 'Test'], ['STR', '10'], ['cp', '3'], ['Ep', '2'], ['GP1', '4']]);
  assert.deepEqual(fromDdbFields({ get: (n) => map.get(n) || '', fields: [...map] }).coins, { cp: 3, sp: 0, ep: 2, gp: 4, pp: 0 });
  // an old sheet (no coins) still loads, with none
  const old = cleanCharacter({ nm: 'Old', ab: {} });
  assert.deepEqual(old.coins, { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 });
  assert.equal(old.v, 1);
  assert.deepEqual(sheetState({ coins: { gp: '5', sp: -3, xx: 9 } }).coins, { cp: 0, sp: 0, ep: 0, gp: 5, pp: 0 });
  assert.equal('coins' in sheetState({}), false);
});
