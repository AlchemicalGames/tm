// TM1.12.0: migration A (tm-maps project-docs/tm1/tm1.12.0-plan.md): the new and upgraded blocks (lasting effects,
// bonus, advantage, defence, AC, reroll, resource, trigger, toggle, attack, choose), the actions everyone has as slots
// (an exact round trip from the old code), the SRD weapons and items, and sheets matching them by name.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { FX, registerFx, fxRoll, fxAgainst, fxAc, fxDef, fxDamage, fxEnding, fits } from '../../src/rules/blocks/fx.js';
import { rollDice, cleanRequest } from '../../src/rules/dice.js';
import { STANDARD, OPPORTUNITY, READIED, actionSlot, characterSlots, attackMods, oaTrigger } from '../../src/rules/actions.js';
import { rollMods, acMods } from '../../src/rules/effects.js';
import { slotSet } from '../../src/rules/slots.js';
import { checkAll, BLOCKS, statusOf } from '../../src/rules/blocks/index.js';
import { matchSlot, weaponAttack, poolOf, triggered, carried, ammoLeft } from '../../src/rules/blocks/use.js';
import { magicOf } from '../../src/rules/item-name.js';
import { sheetState } from '../../src/rules/character.js';
import RECIPES from '../../src/engine/anim/recipes.js';
import * as OLD from '../fixtures/tm1120-old-actions.mjs';

const file = (n) => JSON.parse(readFileSync(new URL(`../../src/rules/slots/${n}.slots.json`, import.meta.url), 'utf8'));
const ACT = file('actions');
const WEAP = file('weapons');
const ITEMS = file('items');
const MAIN = file('main');
const SET = slotSet(ACT, MAIN, WEAP, ITEMS);
const seq = (...v) => () => v.shift() ?? 0.5; // a fixed list of random numbers for rollDice

test('the actions everyone has: an exact round trip from the old code, with the listed fixes', () => {
  // deliberate: Dodge puts its own marker on (self) and says it is lost while incapacitated; the opportunity attack
  // waits for "leaves reach" and uses a melee weapon; Ready asks which (a choose block); Search is free, and Use an object became
  // Object Interaction, which only says so (tests/unit/tm1400)
  const FIX = { dodge: { self: 'dodging' }, ready: { pick: 'action tab' }, search: { free: 1, f: 'Normally an action; at this table it’s free.', ann: 1 } };
  const SAME = OLD.STANDARD.filter((t) => t.id !== 'object');
  for (const o of SAME) {
    const n = STANDARD.find((t) => t.id === o.id);
    assert.ok(n, o.id);
    const { m: mn, ...rest } = n;
    const { m: mo, ...was } = o;
    if (FIX[o.id] && FIX[o.id].pick) delete was.nomech; // on purpose: they ask, then act, so no 'no mechanic' badge
    assert.deepEqual(rest, { ...was, ...(FIX[o.id] || {}) }, o.id);
    if (!['dodge', 'help'].includes(o.id)) assert.equal(mn, mo, o.id + ' words');
  }
  assert.deepEqual(STANDARD.map((t) => t.id).filter((id) => id !== 'cover' && id !== 'object'), SAME.map((t) => t.id), 'same order');
  assert.deepEqual(OPPORTUNITY, { ...OLD.OPPORTUNITY, trig: 'leaves reach', inv: 'melee weapon' });
  assert.deepEqual(READIED, { ...OLD.READIED, inv: 'readied' });
  assert.deepEqual(actionSlot('shove-b'), OLD.SHOVE_B);
  // they left main.slots.json, and every slot in the new files is sound
  assert.equal(MAIN.slots.some((s) => s.id.startsWith('action.')), false);
  for (const f of [ACT, WEAP, ITEMS, file('lab')]) for (const s of f.slots) assert.deepEqual(checkAll(s, RECIPES), [], s.id);
  assert.equal(statusOf(ACT.slots.find((s) => s.id === 'action.dodge')), 'full');
});

test('lasting effects: Dodge and Help act from their slots (advantage given, taken, used up, lost)', () => {
  assert.ok(FX.get('dodging') && FX.get('helped'), 'registered when actions.js loads');
  assert.deepEqual(rollMods({ cond: ['dodging'] }, 'save', 'dex').adv, ['dodging']);
  assert.deepEqual(rollMods({ cond: ['dodging'] }, 'save', 'wis').adv, []);
  assert.deepEqual(fxAgainst({ cond: ['dodging'] }).dis, ['target is dodging']);
  assert.equal(attackMods({ cond: [] }, { cond: ['dodging'] }, null, 5).adv, -1);
  assert.deepEqual(fxAgainst({ cond: ['dodging', 'restrained'] }).dis, [], 'lost at speed 0');
  const h = rollMods({ cond: ['helped'] }, 'check', 'athletics');
  assert.deepEqual([h.adv, h.used], [['helped'], ['helped']], 'Help is used up by the roll');
  assert.deepEqual(fxEnding('start of your next turn'), ['dodging']);
  assert.equal(FX.get('helped').dur, 6);
});

test('bonus, defence, AC, reroll and filters from a lasting effect', () => {
  registerFx([{ id: 'test.x', always: [{ b: 'buff', look: 'tx', n: 'Test', has: [
    { b: 'bonus', to: 'attack', n: 2, what: 'melee' }, { b: 'bonus', to: 'damage', dice: '1d4', what: 'weapon' }, { b: 'bonus', to: 'save', dice: '1d4' },
    { b: 'defence', kind: 'resistance', type: 'fire' }, { b: 'defence', kind: 'immunity', type: 'poison' }, { b: 'ac', bonus: 1 },
    { b: 'reroll', on: 'd20', le: 1 }, { b: 'reroll', on: 'damage dice', le: 2, what: 'melee' }, { b: 'advantage', on: 'checks', what: 'str' },
  ] }] }]);
  const t = { cond: ['tx'] };
  const sword = { w: 0, ranged: false, k: 'atk' };
  const bow = { w: 1, ranged: true, k: 'atk' };
  assert.deepEqual(fxRoll(t, 'atk', { aslot: sword }).bonus, [{ v: 2, k: 'Test' }]);
  assert.deepEqual(fxRoll(t, 'atk', { aslot: bow }).bonus, []);
  assert.deepEqual(fxRoll(t, 'save', { ab: 'wis' }).dice, [{ n: 4, k: 'Test', sign: 1 }]);
  assert.deepEqual(fxRoll(t, 'check', { ab: 'str', skill: 'athletics' }).adv, ['test']);
  assert.deepEqual(rollMods(t, 'check', 'athletics').adv, ['test'], 'a skill reaches its ability');
  assert.equal(fxRoll(t, 'save', {}).rr, 1);
  assert.deepEqual(fxDef(t), { res: ['fire'], imm: ['poison'], vul: [] });
  assert.deepEqual(fxAc(t), { v: 1, why: ['Test +1'] });
  assert.equal(acMods(t).v, 1);
  assert.deepEqual(fxDamage(t, sword), { bonus: [], dice: [{ n: 4, k: 'Test' }], rd: 2 });
  assert.deepEqual(fxDamage(t, bow).rd, 0);
  assert.equal(fits('finesse', { aslot: { props: 'finesse, light', w: 0 } }), true);
  // Potion of Resistance: one marker per damage type, the effect's '?' filled in
  registerFx(ITEMS.slots);
  assert.deepEqual(fxDef({ cond: ['resp.cold'] }).res, ['cold']);
});

test('rerolls: a die at or under the number is rolled again once; a d20 under the minimum counts as it', () => {
  assert.deepEqual(cleanRequest({ dice: [20], rr: 1, rd: 2, mn: 10 }).rr, 1);
  assert.equal(cleanRequest({ dice: [20], rr: 40 }).rr, undefined);
  // d20 shows 1 (0.0) → rolled again: 0.5 → 11
  const r = rollDice({ dice: [20], rr: 1 }, seq(0, 0.5));
  assert.deepEqual([r.res, r.rer], [[11], [0]]);
  const g = rollDice({ dice: [6, 6], rd: 2 }, seq(0.1, 0.9, 0.6));
  assert.deepEqual(g.res, [4, 6], 'only the 1 is rolled again');
  assert.equal(rollDice({ dice: [20], mn: 10 }, seq(0.1)).res[0], 10);
});

test('the SRD weapons: properties, ranges, ammunition, choices; a sheet weapon matches by name', () => {
  assert.equal(WEAP.slots.length, 37);
  const w = (id) => WEAP.slots.find((s) => s.id === 'weapon.' + id).hit[0];
  assert.deepEqual([w('longsword').dice, w('longsword').props], ['1d8', 'versatile']);
  assert.deepEqual([w('longbow').rng, w('longbow').lng, w('longbow').ammo], [150, 600, 'arrows']);
  assert.equal(w('glaive').reach, 10);
  assert.equal(w('rapier').ab, 'finesse');
  assert.equal(w('blowgun').bonus, 1);
  for (const [n, id] of [['Longsword +1', 'longsword'], ['Light Crossbow', 'crossbow-light'], ['Crossbow, hand', 'crossbow-hand'], ['Javelins', 'javelin'], ['Flame Tongue Greatsword', 'greatsword'], ['War Pick', 'war-pick'], ['Warhammer', 'warhammer']])
    assert.equal((matchSlot(WEAP.slots, n) || {}).id, 'weapon.' + id, n);
  assert.equal(matchSlot(WEAP.slots, 'Staff of the Magi'), null);
  assert.equal(magicOf('Longsword +2'), 2);
  // the sheet's row keeps its numbers; the weapon brings its properties, reach and choices
  const row = { n: 'Glaive', rng: 5, hit: 7, dmg: '1d10+4 slashing', r: [['To hit', '+7'], ['Damage', '1d10+4 slashing']] };
  SET.arm(row);
  assert.deepEqual([row.hit, row.dmg, row.rng, row.props, row.ranged], [7, '1d10+4 slashing', 10, 'heavy, reach, two-handed', false]);
  const ls = SET.arm({ n: 'Longsword', rng: 5, r: [] });
  assert.deepEqual(ls.tog, [{ label: 'Two hands', dice: '1d10' }]);
  // worked out when there is no sheet row: proficiency + the better of STR and DEX for finesse, + magic
  const c = { ab: { str: 10, dex: 16 }, prof: 3 };
  assert.deepEqual(weaponAttack(WEAP.slots.find((s) => s.id === 'weapon.rapier'), c, 1), { hit: 7, dmg: '1d8+4 piercing', dice: [8] });
  assert.equal(weaponAttack(ACT.slots.find((s) => s.id === 'action.improvised'), c).hit, 0, 'no proficiency');
});

test('a character’s bar: everyone has an unarmed strike; weapons get their properties once the slots load', () => {
  const c = { nm: 'Test', ab: { str: 14, dex: 12, con: 10, int: 10, wis: 10, cha: 10 }, prof: 2, cls: 'Fighter', lvl: 1, atk: [{ n: 'Shortsword', hit: 4, dmg: '1d6+2 piercing', notes: '' }, { n: 'Dagger', hit: 4, dmg: '1d4+2 piercing', notes: '' }], spells: [], feats: '', sk: {}, sv: {} };
  const T = characterSlots(c, [], { aslots: SET });
  const u = T.a.find((t) => t.id === 'unarmed');
  assert.deepEqual([u.hit, u.dmg], [4, '3 bludgeoning']);
  assert.equal(T.a.find((t) => t.n === 'Shortsword').props, 'finesse, light, monk');
  assert.ok(T.b.find((t) => t.id === 'offhand'), 'two light weapons: an off-hand attack');
  assert.equal(characterSlots({ ...c, atk: [...c.atk, { n: 'Unarmed Strike', hit: 4, dmg: '1 bludgeoning', notes: '' }] }, [], {}).a.filter((t) => /unarmed/i.test(t.n)).length, 1, 'the sheet’s own row wins');
});

test('items: what a character carries, counted down; ammunition; pools and triggers', () => {
  const gear = [{ n: 'Potion of Greater Healing', q: 2 }, { n: 'Potion of Healing', q: 1 }, { n: 'Healer’s Kit', q: 1 }, { n: 'Arrows', q: 20 }, { n: 'Rope, hempen (50 feet)', q: 1 }];
  assert.deepEqual(carried(ITEMS.slots, gear, { 'item.potion-of-healing': 1 }).map((x) => [x.s.id, x.q]), [['item.potion-of-greater-healing', 2], ['item.potion-of-healing', 0], ['item.healers-kit', 10], ['item.rope-hempen', 1]]);
  assert.equal(ammoLeft(gear, 'arrows', { 'ammo.arrow': 5 }), 15);
  assert.equal(ammoLeft(gear, 'bolts'), null);
  assert.deepEqual(sheetState({ iu: { 'item.potion-of-healing': 2, 'ammo.arrow': 3, 'BAD KEY': 1 } }).iu, { 'item.potion-of-healing': 2, 'ammo.arrow': 3 });
  const c = { lvl: 5, prof: 3, ab: { cha: 16 } };
  assert.deepEqual(poolOf({ b: 'resource', res: 'rage', max: '2@1,3@3,4@6', per: 'long' }, c), { id: 'rage', max: 3, per: 'long' });
  assert.equal(poolOf({ b: 'resource', max: 'cha' }, c).max, 3);
  assert.equal(poolOf({ b: 'resource', max: 'prof' }, c).max, 3);
  assert.deepEqual(triggered(ACT.slots, 'leaves reach').map((s) => s.id), ['action.opportunity']);
  assert.equal(oaTrigger(null), true);
  assert.equal(oaTrigger(new Map([['action.opportunity', { always: [] }]])), false, 'a book slot without the trigger turns it off');
  for (const k of ['bonus', 'trigger', 'rider', 'toggle', 'attack', 'advantage', 'defence', 'reroll', 'resource', 'grant', 'invoke', 'choose']) assert.equal(BLOCKS[k].acts, true, k);
});
