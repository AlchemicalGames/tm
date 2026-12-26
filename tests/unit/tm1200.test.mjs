// TM1.20.0: the backup reminder and "Saved … ago", the join gate's blocklist rules, the Armoury (entries become slots that
// match their base apart from what changed, magic armour's AC through gear.js, charges, single use, every entry priced,
// export → import) and the first save's index merge. Made-up data only.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { backupReminder, savedText, REMIND_DAYS, BACKUP_FOLDERS } from '../../src/library/backup.js';
import { addTurnAway, blockEntry, isBlocked, unblock, BLOCK_AFTER } from '../../src/net/join-gate.js';
import { compile, checkEntry, priceText, fileText, readFile, copyOf, gearTable, tabOf, guessPrice, PRICE_BANDS } from '../../src/rules/armoury.js';
import { setArmouryGear, itemKind } from '../../src/rules/gear.js';
import { mergeIndex } from '../../src/library/store.js';

const json = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const SRD = json('../../src/rules/slots/armoury.srd.json').entries;
const WEAPONS = json('../../src/rules/slots/weapons.slots.json').slots;
const ITEMS = json('../../src/rules/slots/items.slots.json').slots;
const BASE = new Map([...WEAPONS, ...ITEMS].map((s) => [s.id, s]));
const DAY = 86400000;

test('TM1.20.0: the backup reminder shows only for this browser, never backed up or over 7 days ago', () => {
  const now = 100 * DAY;
  assert.equal(backupReminder('browser', 0, now), 'Never backed up');
  assert.equal(backupReminder(null, 0, now), 'Never backed up'); // nothing chosen yet is this browser too
  assert.equal(backupReminder('browser', now - 3 * DAY, now), '');
  assert.equal(backupReminder('browser', now - (REMIND_DAYS + 2) * DAY, now), `Last backup ${REMIND_DAYS + 2} days ago`);
  assert.equal(backupReminder('folder', 0, now), '');
  assert.equal(backupReminder('github', 0, now), '');
  for (const f of ['characters', 'npcs', 'sessions', 'armoury']) assert.ok(BACKUP_FOLDERS.includes(f), f + ' is in Download all');
});

test('TM1.20.0: "Saved … ago" or "Not saved"', () => {
  const now = 10 * DAY;
  assert.equal(savedText(0, now), 'Not saved');
  assert.equal(savedText(now - 5000, now), 'Saved just now');
  assert.equal(savedText(now - 120000, now), 'Saved 2 min ago');
  assert.equal(savedText(now - 3 * 3600000, now), 'Saved 3 h ago');
  assert.equal(savedText(now - DAY * 2, now), 'Saved 2 days ago');
});

test('TM1.20.0: the third Turn away blocks that browser; Unblock lets it ask again', () => {
  let counts = {};
  for (let i = 1; i <= BLOCK_AFTER; i++) {
    const r = addTurnAway(counts, 'p1');
    counts = r.counts;
    assert.equal(r.n, i);
    assert.equal(r.block, i === BLOCK_AFTER);
  }
  assert.equal(addTurnAway(counts, 'p2').block, false, 'another browser has its own count');
  let list = [blockEntry('p1', 'Sam', 'Wizard', 5)];
  assert.ok(isBlocked(list, 'p1'));
  assert.ok(!isBlocked(list, 'p2'));
  list = unblock(list, 'p1');
  assert.ok(!isBlocked(list, 'p1'));
  assert.equal(blockEntry('x', 'A'.repeat(99)).name.length, 40);
});

test('TM1.20.0: every SRD Armoury entry checks out, is priced and compiles to a slot', () => {
  assert.ok(SRD.length > 500, 'the SRD gear and magic items');
  const ids = new Set();
  for (const e of SRD) {
    assert.deepEqual(checkEntry(e), [], e.id);
    assert.ok(!ids.has(e.id), 'one ' + e.id);
    ids.add(e.id);
    assert.equal(e.src, 'SRD');
    assert.ok(typeof e.price === 'number' && e.price >= 0, e.id + ' has a price');
    assert.notEqual(priceText(e), '', e.id);
    const s = compile(e, BASE);
    assert.ok(s.id && s.name && s.arm, e.id);
    assert.ok(tabOf(e));
  }
});

test('TM1.20.0: a magic weapon is its base weapon apart from what changed', () => {
  const base = BASE.get('weapon.longsword');
  const s = compile({ id: 'my.blade', name: 'Ember Blade', type: 'weapon', base: 'weapon.longsword', bonus: 1, extra: { dice: '1d6', type: 'fire' }, price: 900 }, BASE);
  const atk = s.hit.find((b) => b.b === 'attack');
  const baseAtk = base.hit.find((b) => b.b === 'attack');
  assert.equal(atk.magic, 1);
  assert.equal(atk.dice, baseAtk.dice);
  assert.equal(atk.type, baseAtk.type);
  assert.ok(s.hit.some((b) => b.b === 'rider' && b.dice === '1d6' && b.type === 'fire'));
  assert.equal(s.kind, 'attack');
  assert.equal(s.price, 900);
});

test('TM1.20.0: magic armour and shields get their AC through gear.js; plain SRD armour keeps the old table', () => {
  const rows = gearTable([...SRD, { id: 'my.ward', name: 'Wardplate', type: 'armour', base: 'plate', bonus: 2, src: 'yours', price: 9000 }, { id: 'my.buckler', name: 'Bright Buckler', type: 'shield', bonus: 1, src: 'yours', price: 600 }]);
  assert.equal(rows.find((r) => r.n === 'Plate').kind, 'plain', 'plain plate is gear.js\'s own');
  setArmouryGear(rows);
  try {
    const k = itemKind('Wardplate');
    assert.equal(k.kind, 'armour');
    assert.equal(k.a[2], 18);
    assert.equal(k.bonus, 2);
    assert.deepEqual(itemKind('Bright Buckler'), { kind: 'shield', bonus: 3, arm: 'my.buckler' });
    assert.equal(itemKind('Padded, +1').bonus, 1);
  } finally {
    setArmouryGear([]);
  }
});

test('TM1.20.0: charges come back as a resource; only consumables are used up', () => {
  const wand = compile(SRD.find((e) => e.id === 'arm.wand-of-magic-missiles'), BASE);
  const res = wand.always.find((b) => b.b === 'resource' && !b.item);
  assert.equal(res.max, '7');
  assert.equal(wand.charges.back, '1d6+1');
  const potion = compile({ id: 'my.p', name: 'Fizz', type: 'consumable', price: 20, use: [{ b: 'heal', dice: '1d4' }] }, BASE);
  assert.ok(potion.always.some((b) => b.b === 'resource' && b.item), 'used up');
  // Hugh (2026-12-12): only consumables count down; other items never do
  const once = compile({ id: 'my.o', name: 'Lucky Coin', type: 'item', uses: 1, price: 5 }, BASE);
  assert.ok(!once.always.some((b) => b.b === 'resource' && b.item));
  const keeps = compile({ id: 'my.k', name: 'Lantern', type: 'item', price: 5 }, BASE);
  assert.ok(!keeps.always.some((b) => b.b === 'resource' && b.item));
});

test('TM1.20.0: prices read well and rarity guesses stay in their band', () => {
  assert.equal(priceText({ price: 400, guess: true }), '~400 gp');
  assert.equal(priceText({ price: 0.5 }), '5 sp');
  assert.equal(priceText({ price: 0.02 }), '2 cp');
  for (const [r, [lo, hi]] of Object.entries(PRICE_BANDS)) {
    const p = guessPrice(r, 0.5);
    assert.ok(p >= lo && p <= hi, r);
  }
});

test('TM1.20.0: Export then Import gives the same entries; Copy to edit makes a free my. id', () => {
  const mine = [{ id: 'my.a', name: 'A', type: 'item', price: 1, src: 'yours' }, { id: 'my.b', name: 'B', type: 'weapon', base: 'weapon.dagger', price: 2, src: 'yours' }];
  assert.deepEqual(readFile(fileText(mine)), mine);
  assert.deepEqual(readFile(JSON.stringify(mine[0])), [mine[0]]);
  assert.equal(readFile('not json'), null);
  assert.equal(readFile('{"x":1}'), null);
  const c = copyOf({ id: 'arm.flame-tongue', name: 'Flame Tongue', src: 'SRD' }, new Set(['my.flame-tongue']));
  assert.equal(c.id, 'my.flame-tongue-2');
  assert.equal(c.src, 'yours');
});

test('TM1.20.0: the first save merges the browser\'s map index into the chosen place\'s', () => {
  const there = JSON.stringify([{ id: 'a', name: 'A' }, { id: 'b', name: 'B old' }]);
  const here = JSON.stringify([{ id: 'b', name: 'B new' }, { id: 'c', name: 'C' }]);
  assert.deepEqual(JSON.parse(mergeIndex(there, here)).map((e) => e.name), ['A', 'B new', 'C']);
  assert.deepEqual(JSON.parse(mergeIndex(null, here)).map((e) => e.id), ['b', 'c']);
});
