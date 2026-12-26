// TM1.42.7, items and rests: what a name means, gifts, charges, thrown weapons, the lance and the rests' rules.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, test } from 'node:test';
import { closest, known } from '../../src/rules/item-name.js';
import { afterLong, backSay, chargesOf, rollBack, spendCharges, withCharges } from '../../src/rules/charges.js';
import { armourySlots, gearTable, checkEntry } from '../../src/rules/armoury.js';
import { matchSlot, weaponBits } from '../../src/rules/blocks/use.js';
import { acNow, itemKind, setArmouryGear, unequippedWeapons } from '../../src/rules/gear.js';
import { given, taken } from '../../src/rules/item-give.js';
import { allThrown, heldOf, notInHand, staysThrown } from '../../src/rules/thrown.js';
import { attackMods, characterSlots } from '../../src/rules/actions.js';
import { cleanCharacter, rest, sheetState } from '../../src/rules/character.js';
import { changeSheet, sheetChange } from '../../src/rules/sheet-merge.js';
import { itemAct } from '../../src/rules/item-act.js';

const read = (f) => JSON.parse(readFileSync(new URL('../../src/rules/slots/' + f, import.meta.url)));
const SRD = read('armoury.srd.json').entries;
const BASE = new Map(['weapons', 'items'].flatMap((f) => read(f + '.slots.json').slots).map((s) => [s.id, s]));
const SLOTS = [...BASE.values(), ...armourySlots(SRD, BASE).slots];
const slot = (id) => SLOTS.find((s) => s.id === id);
const C = (o = {}) => cleanCharacter({ nm: 'Test', cls: 'Fighter 5', lvl: 5, hp: 40, ab: { str: 16, dex: 14 }, ...o });
after(() => setArmouryGear([]));

test('every Armoury entry is what its own name means, in the slots and in the Armoury', () => {
  const rows = SRD.map((e) => known(e, { name: e.name, match: e.match, magic: !!e.rarity }));
  for (const e of SRD) {
    assert.equal(closest(rows, e.name)?.id, e.id, e.name);
    if (e.type !== 'weapon' && e.type !== 'item' && e.type !== 'consumable') continue;
    const got = matchSlot(SLOTS, e.name, e.type === 'weapon' ? 'weapon' : 'item');
    assert.ok(got && (got.id === e.id || got.id === e.ref), `${e.name} → ${got && got.id}`);
  }
});

test('a number in the name stays: +2 is never the +1, and one with no number is the plain thing', () => {
  const rows = ['Amulet', 'Amulet, +1', 'Amulet, +2', 'Amulet, +3'].map((n) => known(n, { name: n, match: 'Amulet' }));
  assert.equal(closest(rows, 'Amulet +2'), 'Amulet, +2');
  assert.equal(closest(rows, '+3 amulet'), 'Amulet, +3');
  assert.equal(closest(rows, 'Amulet'), 'Amulet');
  assert.equal(closest(rows.slice(1, 3), 'Amulet +3'), null);
  assert.equal(matchSlot(SLOTS, 'Potion of Storm Giant Strength', 'item').id, 'arm.potion-of-storm-giant-strength');
});

test('the Armoury says what a thing is, also with a weapon or armour word in its name', () => {
  setArmouryGear(gearTable(SRD));
  assert.equal(itemKind('Chain Mail').kind, 'armour');
  assert.equal(itemKind('Leather Boots').kind, 'item');
  assert.equal(itemKind('Shield +1').bonus, 3);
  for (const e of SRD) {
    const want = { weapon: 'weapon', armour: 'armour', shield: 'shield' }[e.type] || 'item';
    assert.equal(itemKind(e.name).kind, want, e.name);
  }
});

test('a gift is ready: its attack, its count, in hand; armour waits to be put on', () => {
  const c = C({ ac: 11, gear: [{ n: 'Dagger', q: 1 }], atk: [{ n: 'Dagger', hit: 5, dmg: '1d4+2 piercing', notes: 'finesse, light, thrown' }] });
  const sword = slot('weapon.longsword');
  const a = given({ eq: [0] }, c, 'Longsword', 1, { weapon: sword });
  assert.deepEqual([a.gx, a.eq, a.ax, a.axw], [['Longsword'], [0, 1], ['weapon.longsword'], ['weapon.longsword']]);
  assert.deepEqual(given({}, c, 'Dagger', 1, { weapon: slot('weapon.dagger') }).ax, [], 'the sheet has that attack');
  const potion = slot('item.potion-of-healing');
  assert.equal(given({ qn: { 'item.potion-of-healing': 2 } }, c, 'Potion of Healing', 3, { slot: potion }).qn['item.potion-of-healing'], 5, 'added to the count');
  assert.equal(acNow(c, { gx: ['Plate'] }).ac, 11, 'a gift of plate changes nothing until it is on');
  assert.ok(acNow(c, { gx: ['Plate'], eq: [0, 1] }).ac >= 18);
  // away again
  const t = taken({ ...a, gx: ['Longsword', 'Torch', 'Rapier'], eq: [0, 1, 3] }, c, 'Longsword', { weapon: sword });
  assert.deepEqual([t.gx, t.eq, t.ax, t.axw], [['Torch', 'Rapier'], [0, 2], [], []], 'the ones after it move up');
  const all = taken({ gx: ['Dagger'] }, c, 'Dagger', { all: true });
  assert.deepEqual([all.gx, all.eq, all.qn], [[], [], { 'n:dagger': 0 }]);
  assert.ok(unequippedWeapons(c, { gx: ['Rapier'], eq: [] }).has('Rapier'), 'a given weapon can be put away too');
});

test('charges: never, after days, rolled at dawn, for each one carried', () => {
  const max = (n) => n;
  const S = (charges) => ({ id: 'arm.x', name: 'X', charges });
  const long = (charges, used, o = {}) => afterLong({ rs: { 'arm.x': used, ki: 3 }, dy: o.dy }, { slot: () => S(charges), carried: () => o.q || 1, die: o.die || max });
  assert.deepEqual(long({ n: 5, per: 'never' }, 4).rs, { 'arm.x': 4 }, 'and the class’s own are back');
  assert.deepEqual(long({ n: 7, per: 'dawn' }, 7).rs, {});
  assert.deepEqual(long({ n: 7, per: 'dawn', back: '1d6+1' }, 7, { die: () => 2 }).rs, { 'arm.x': 4 });
  assert.deepEqual(long({ n: 7, per: 'dawn', back: '1d6+1' }, 7, { die: () => 2, q: 2 }).rs, { 'arm.x': 1 }, 'two wands roll twice');
  let sh = { rs: {} };
  spendCharges(sh, { id: 'arm.x', charges: { n: 1, per: 'long', days: 3 } });
  for (const left of [{ 'arm.x': 1 }, { 'arm.x': 1 }, {}]) {
    sh = afterLong(sh, { slot: () => S({ n: 1, per: 'long', days: 3 }) });
    assert.deepEqual(sh.rs, left);
  }
  assert.equal(chargesOf(S({ n: 7 }), 2), 14);
  assert.equal(rollBack('1d8+2', max), 10);
  assert.equal(rollBack(''), Infinity);
  assert.equal(backSay({ per: 'never' }), 'never come back');
  assert.ok(checkEntry({ id: 'my.x', name: 'X', type: 'item', charges: { n: 1, per: 'weekly' } }).some((x) => /charges/.test(x)));
});

test('more charges at once: the beads and the ram grow', () => {
  const beads = withCharges(slot('arm.necklace-of-fireballs'), 3);
  assert.equal(beads.always.find((b) => b.b === 'damage').dice, '10d6');
  assert.equal(itemAct(beads).info.dmg.n, 10);
  const ram = withCharges(slot('arm.ring-of-the-ram'), 3);
  assert.equal(ram.hit.find((b) => b.b === 'attack').dice, '6d10');
  assert.equal(ram.hit.find((b) => b.b === 'forcedMove').ft, 15);
  for (const id of ['necklace-of-fireballs', 'restorative-ointment', 'ring-of-three-wishes', 'chime-of-opening']) assert.equal(slot('arm.' + id).charges.per, 'never', id);
});

test('a thrown weapon is out of the hand until it is picked up', () => {
  const c = C({ gear: [{ n: 'Dagger', q: 2 }], atk: [{ n: 'Dagger', hit: 5, dmg: '1d4+2', notes: 'finesse, light, thrown (20/60)' }, { n: 'Handaxe', hit: 6, dmg: '1d6+3', notes: 'light, thrown' }] });
  assert.equal(heldOf(c, {}, 'Dagger'), 2);
  assert.equal(heldOf(c, { gx: ['Dagger'] }, 'Off-hand Dagger'), 3);
  assert.equal(allThrown(c, { th: { dagger: 1 } }, 'Dagger'), false);
  assert.equal(allThrown(c, { th: { dagger: 2 } }, 'Dagger'), true);
  assert.equal(allThrown(c, { th: { handaxe: 1 } }, 'Handaxe'), true, 'one when no item says so');
  assert.deepEqual([...notInHand(c, { th: { dagger: 2 } })], ['Dagger']);
  assert.equal(staysThrown({ k: 'atk', n: 'Handaxe' }), true);
  for (const t of [{ k: 'atk', n: 'Flask', item: 'x' }, { k: 'spell', n: 'Fire Bolt' }, { k: 'atk', n: 'Shortbow', ammo: 'arrows' }, { k: 'atk', ...weaponBits(slot('arm.dwarven-thrower')), n: 'Dwarven Thrower' }]) assert.equal(staysThrown(t), false, t.n);
  // it reaches the DM's table, and a saved character doesn't keep it
  const change = sheetChange({ th: { dagger: 1 } }, { th: { dagger: 2 }, dy: { di: 7 } });
  const { sh } = changeSheet({ th: { dagger: 1 } }, change);
  assert.deepEqual([sh.th, sh.dy], [{ dagger: 2 }, { di: 7 }]);
  assert.equal(cleanCharacter({ ...c, live: { hp: 4, sh: { th: { dagger: 1 } } } }).live.sh.th, undefined);
});

test('two of one light weapon: an off-hand attack; a lance is clumsy within 5 ft', () => {
  const atk = [{ n: 'Shortsword', hit: 5, dmg: '1d6+2 piercing', notes: 'finesse, light' }];
  const off = (c, sh) => characterSlots(c, [], { sh }).b.some((t) => t.id === 'offhand');
  assert.equal(off(C({ atk, gear: [{ n: 'Shortsword', q: 1 }] })), false);
  assert.equal(off(C({ atk, gear: [{ n: 'Shortsword', q: 2 }] })), true);
  assert.equal(off(C({ atk, gear: [{ n: 'Shortsword', q: 1 }] }), { gx: ['Shortsword'] }), true);
  const lance = { k: 'atk', ...weaponBits(slot('weapon.lance')) };
  assert.equal(attackMods({ cond: [] }, { cond: [] }, lance, 5).adv, -1);
  assert.equal(attackMods({ cond: [] }, { cond: [] }, lance, 10).adv, 0);
});

test('a short rest gives back only its own; the sheet keeps the days still to wait', () => {
  const c = C();
  const r = rest(c, { hp: 10, thp: 3, sh: { sl: { 1: 2 }, rs: { sw: 1, in: 1, 'arm.wand-of-web': 3 } } }, 'short', ['sw']);
  assert.deepEqual([r.hp, r.thp, r.sh.sl, r.sh.rs], [10, 3, { 1: 2 }, { in: 1, 'arm.wand-of-web': 3 }]);
  assert.deepEqual(afterLong({ rs: { di: 1 }, dy: { di: 7 } }).dy, { di: 6 });
  assert.deepEqual(afterLong({ rs: { di: 1 }, dy: { di: 1 } }).rs, {});
  assert.deepEqual(sheetState({ dy: { di: 7, x: 0 } }).dy, { di: 7 });
});
