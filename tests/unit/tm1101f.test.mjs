// TM1.10.1 stage E: actions everyone has (S20) and book features on the bar (S16).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { attackMods, canPay, characterSlots } from '../../src/rules/actions.js';
import { featureBits } from '../../src/rules/slots.js';
import { rollMods, dodges } from '../../src/rules/effects.js';
import { monsterSlots } from '../../src/rules/monsters.js';
import { cleanCharacter } from '../../src/rules/character.js';

const ogre = { n: 'Ogre', ab: [19, 8, 16, 5, 7, 7], sk: '', tr: [], ac2: [['Greatclub', 'Melee Weapon Attack: +6 to hit, reach 5 ft., one target. Hit: 13 (2d8 + 4) bludgeoning damage.']] };
const thief = { n: 'Thief', ab: [10, 16, 10, 10, 10, 10], sk: 'Athletics +2, Acrobatics +5', tr: [], ac2: [] };

test('S20: a monster grapples, shoves and escapes with its own Athletics and Acrobatics, and can Shove as a bonus action', () => {
  const O = monsterSlots(ogre);
  const g = O.a.find((t) => t.id === 'grapple');
  assert.equal(g.bon, 4, 'STR 19: +4');
  assert.equal(g.acr, -1, 'DEX 8: -1');
  const T = monsterSlots(thief);
  const esc = T.a.find((t) => t.id === 'escape');
  assert.deepEqual([esc.bon, esc.acr], [2, 5], 'from its skills line');
  const sb = O.b.find((t) => t.id === 'shove-b');
  assert.ok(sb && sb.contest === 'shove' && sb.bon === 4);
});

test('S20: Dodge is lost while incapacitated or at speed 0', () => {
  assert.equal(dodges({ cond: ['dodging'] }), true);
  for (const c of ['incapacitated', 'stunned', 'grappled', 'restrained', 'paralyzed', 'unconscious']) assert.equal(dodges({ cond: ['dodging', c] }), false, c);
  assert.equal(attackMods({ cond: [] }, { cond: ['dodging', 'stunned'] }, null, 5).why.includes('target is dodging'), false);
  assert.deepEqual(rollMods({ cond: ['dodging', 'grappled'] }, 'save', 'dex').adv, []);
});

test('S20: Help works on ability checks too, and from any distance', () => {
  assert.deepEqual(rollMods({ cond: ['helped'] }, 'check', 'str').adv, ['helped']);
  assert.deepEqual(rollMods({ cond: ['helped'] }, 'atk').adv, ['helped']);
  const help = characterSlots(null).a.find((t) => t.id === 'help');
  assert.ok(help.rng > 5);
});

test('S20: a hidden attacker has advantage; attacking a hidden creature has disadvantage', () => {
  assert.equal(attackMods({ cond: ['hidden'] }, { cond: [] }, null, 5).adv, 1);
  assert.equal(attackMods({ cond: [] }, { cond: ['hidden'] }, null, 5).adv, -1);
});

test('S20: the off-hand attack drops only the ability modifier, and keeps it with the Two-Weapon Fighting style', () => {
  const base = { nm: 'Rogue', cls: 'Rogue 3', lvl: 3, ab: { str: 10, dex: 16, con: 12, int: 10, wis: 10, cha: 10 },
    atk: [{ n: 'Shortsword +1', hit: 6, dmg: '1d6+4 Piercing', notes: 'Finesse, Light' }, { n: 'Dagger', hit: 5, dmg: '1d4+3 Piercing', notes: 'Finesse, Light, Thrown, Range (20/60)' }] };
  const off = characterSlots(cleanCharacter(base)).b.find((t) => t.id === 'offhand');
  assert.equal(off.offAb, 3, 'DEX +3 comes off; a magic +1 would stay');
  const twf = characterSlots(cleanCharacter({ ...base, feats: 'Fighting Style: Two-Weapon Fighting' })).b.find((t) => t.id === 'offhand');
  assert.equal(twf.offAb, 0);
});

const pc = { prof: 3, ab: { str: 16, dex: 14, con: 12, int: 10, wis: 12, cha: 18 } };
test('S16: a book feature’s uses per rest, channel divinity and ki', () => {
  assert.deepEqual(featureBits({ id: 'book.x', cost: '1 channel divinity' }, pc).cost, { cd: 1 });
  assert.deepEqual(featureBits({ id: 'book.x', cost: '2 ki' }, pc).cost, { ki: 2 });
  const p = featureBits({ id: 'book.hungry-jaws', cost: 'prof / long rest' }, pc);
  const id = Object.keys(p.cost)[0];
  assert.match(id, /^ul[0-9a-z]{1,6}$/, 'fits the sheet’s counter ids');
  assert.deepEqual(p.uses, { id, max: 3 });
  assert.equal(featureBits({ id: 'book.y', cost: 'CHA / long rest' }, pc).uses.max, 4);
  assert.match(Object.keys(featureBits({ id: 'book.z', cost: '1 / short rest' }, pc).cost)[0], /^us/);
  assert.equal(featureBits({ id: 'book.w', cost: '-' }, pc).cost, undefined);
  assert.equal(canPay(p, { res: {}, max: {} }).ok, true);
  assert.equal(canPay(p, { res: { [id]: 3 }, max: {} }).ok, false, 'all three used');
});

test('S16: a book feature’s weapon-style attack, range and DC ability', () => {
  const jaws = featureBits({ id: 'book.j', roll: { attack: 'm' }, hit: [{ b: 'damage', dice: '1d6', type: 'piercing' }] }, pc);
  assert.deepEqual([jaws.k, jaws.hit, jaws.dmg, jaws.ranged, jaws.rng], ['atk', 6, '1d6+3 piercing', false, 5]);
  const bolt = featureBits({ id: 'book.b', roll: { attack: 'r' }, range: { ft: 30 }, hit: [{ b: 'damage', dice: '1d4', type: 'radiant' }] }, pc);
  assert.deepEqual([bolt.hit, bolt.dmg, bolt.ranged, bolt.rng], [5, '1d4+2 radiant', true, 30]);
  assert.equal(featureBits({ id: 'book.c', roll: { attack: 'm', ab: 'cha' } }, pc).hit, 7);
  const abj = featureBits({ id: 'book.a', roll: { save: 'wis' }, range: { ft: 60 }, dcAb: 'cha' }, pc);
  assert.deepEqual([abj.rng, abj.dcAb, abj.k], [60, 'cha', undefined]);
  assert.equal(featureBits({ id: 'book.p', roll: { save: 'con', dc: 14 } }, pc).dc, 14);
});
