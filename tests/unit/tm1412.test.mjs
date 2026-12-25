// Feats and features with a rule of their own (made-up names here): what the class reader makes of their blocks, and the pure
// rules under them: damage taken off, a resistance passed by, a save that spares, dice rolled again, a hit that is critical.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CLASS_FILES } from '../helpers/classes.mjs';
import { attackMods } from '../../src/rules/actions.js';
import { FX, fxAc, fxCrit, fxDef, fxRiders, fxRoll, fxTaken, registerFx, slipsAway, slipsFromStruck } from '../../src/rules/blocks/fx.js';
import { CLS } from '../../src/rules/blocks/cls.js';
import { checkBlocks, statusOf } from '../../src/rules/blocks/index.js';
import { cleanCharacter } from '../../src/rules/character.js';
import { useBooks, useClasses } from '../../src/rules/class-read.js';
import { creatureFacts } from '../../src/rules/combat/facts.js';
import { attackOutcome, cutDamage, saveDamage, suggestDamage } from '../../src/rules/combat/outcome.js';
import { cleanRequest, rollDice } from '../../src/rules/dice.js';
import { canReact, rollMods, saveAbout } from '../../src/rules/effects.js';
import { itemAct } from '../../src/rules/item-act.js';

const ITEMS = new Map(JSON.parse(readFileSync(new URL('../../src/rules/slots/items.slots.json', import.meta.url), 'utf8')).slots.map((s) => [s.id, s]));
const feat = (id, name, always, o = {}) => ({ id: 'book.' + id, name, src: 'Test', kind: 'feat', for: 'feature', when: 'passive', does: 'A made-up test feature.', always, ...o });
const wear = (look, n, has, more = {}) => ({ b: 'buff', look, n, wear: true, ...more, has });
const BOOK = [
  feat('t-hide', 'Iron Hide', [wear('t_hide', 'Iron Hide', [{ b: 'damageReduce', bonus: 3, type: 'bludgeoning,piercing,slashing' }], { worn: 'heavy armour' })]),
  feat('t-wall', 'Shield Wall', [wear('t_wall', 'Shield Wall', [{ b: 'bonus', to: 'save', n: '?', what: 'dex', against: 'only you' }, { b: 'damageReduce', saved: true }], { worn: 'shield' })]),
  feat('t-wits', 'Quick Wits', [{ b: 'bonus', to: 'initiative', n: 5 }, wear('t_wits', 'Quick Wits', [{ b: 'defence', from: 'unseen attackers' }])]),
  feat('t-dash', 'Fine Bow', [{ b: 'bonus', to: 'initiative', n: 'cha' }, { b: 'sneak', alone: true }]),
  feat('t-swing', 'Twin Swing', [{ b: 'reroll', on: 'damage dice', best: true }]),
  feat('t-ember', 'Ember Gift', [{ b: 'pierce', type: '?', min: 2 }]),
  feat('t-calm', 'Safe Casting', [wear('t_calm', 'Safe Casting', [{ b: 'advantage', on: 'saves', what: 'con', against: 'concentration' }]), { b: 'trigger', on: 'leaves reach', spell: true }]),
  feat('t-eye', 'Third Look', [wear('t_eye', 'Third Look', [{ b: 'reroll', on: 'd20', low: true, what: 'dex,int,wis,cha' }])]),
  feat('t-jump', 'Ambusher', [wear('t_jump', 'Ambusher', [{ b: 'advantage', on: 'attacks by it', against: 'not acted' }, { b: 'crit', against: 'surprised' }])]),
  feat('t-slip', 'Slip Past', [wear('t_slip2', 'Slip Past', [{ b: 'disengage', from: 'struck' }])]),
  feat('t-tough', 'Good Sleeper', [{ b: 'minMax', what: 'hit die', min: 2, ab: 'con' }]),
  feat('t-tusk', 'Tusks', [{ b: 'crit', dice: '1' }]),
  feat('t-blade', 'Bound Blade', [{ b: 'useAbility', ab: 'cha' }]),
  feat('t-focus', 'Hot Focus', [{ b: 'resource', res: 'tfoc', label: 'Hot Focus', max: '1', per: 'long' }, { b: 'reroll', on: 'd20', what: 'failed save', cost: 'tfoc', while: 'raging' }, { b: 'resource', res: 'tfoc', n: -1, on: 'rage' }]),
  feat('t-talk', 'Rousing Talk', [{ b: 'resource', res: 'ttalk', label: 'Rousing Talk', max: '1', per: 'short' }, { b: 'resource', res: 'ttalk', n: 1 }, { b: 'tempHP', ab: 'cha', lvl: true, each: 6 }], { when: 'action', free: true }),
];
useClasses(CLASS_FILES);
useBooks(BOOK);
registerFx([...ITEMS.values(), ...BOOK, ...CLASS_FILES.flatMap((f) => f.slots)]);
const pc = (cls, feats, o = {}) => cleanCharacter({ nm: 'Test', cls, lvl: +/(\d+)/.exec(cls)[1], ab: { str: 16, dex: 14, con: 16, int: 18, wis: 10, cha: 16 }, init: 2, feats, ...o });
const read = CLS.read;
const evoker = pc('Wizard 14 (School of Evocation)', '');
const list = (v) => ({ random: () => v.shift() }); // d20s and the like, one after another
const rolls = (...v) => { const q = list(v); return () => q.random(); };

/** Damage of one type. */
const one = (type, n = 10) => [{ type, n }];
test('every made-up feat is worked out in full', () => {
  assert.deepEqual(BOOK.filter((s) => statusOf(s) !== 'full').map((s) => s.name), []);
  assert.deepEqual(BOOK.flatMap(checkBlocks), [], 'and passes the library’s own check');
});

test('markers that need armour or a shield are there only while it is worn', () => {
  const c = pc('Fighter 5', 'Iron Hide\nShield Wall');
  assert.deepEqual(read.wears(c).map((w) => w.c), []);
  assert.deepEqual(read.wears(c, () => ({ heavy: true })).map((w) => w.c), ['t_hide']);
  assert.deepEqual(read.wears(c, () => ({ shield: true, sb: 2 })).map((w) => w.c), ['t_wall.2']);
});

test('a weapon’s damage is cut before it is halved; magic and spells aren’t', () => {
  const facts = creatureFacts({ token: { cond: [], wear: ['t_hide'] } });
  assert.deepEqual(cutDamage(one('slashing', 10), facts), { parts: one('slashing', 7), n: 7, cut: 3, why: '−3 (Iron Hide)' });
  assert.equal(cutDamage(one('slashing', 2), facts).n, 0);
  for (const [type, source] of [['fire', {}], ['slashing', { magic: true }], ['slashing', { spell: true }]]) assert.equal(cutDamage(one(type, 10), facts, source).n, 10);
  assert.equal(cutDamage(one('slashing', 10), null).n, 10);
});

test('a Dexterity save for half: none of it for the reaction, while there is one; allies spared', () => {
  const token = { cond: [], wear: ['t_wall.2'], sh: {} };
  const round = { a: 'dex', half: true, type: 'fire', dmgTotal: 20 };
  assert.equal(fxDef(token).saved, 'Shield Wall');
  assert.deepEqual(saveDamage(round, creatureFacts({ token }), true), { n: 0, w: 'Shield Wall', guard: 'Shield Wall' });
  assert.equal(saveDamage(round, creatureFacts({ token }), false).n, 20);
  assert.equal(saveDamage(round, creatureFacts({ token: { ...token, sh: { r: 1 } } }), true).n, 10, 'the reaction is spent');
  assert.equal(saveDamage({ ...round, a: 'con' }, creatureFacts({ token }), true).n, 10);
  const plain = saveDamage({ ...round, spare: 'Sculpt Spells' }, creatureFacts({ token: { cond: [] } }), true);
  assert.deepEqual([plain.n, plain.w, plain.guard], [0, 'Sculpt Spells', undefined]);
});

test('the shield helps a save that is only theirs; concentration has its advantage', () => {
  const t = { cond: [], wear: ['t_wall.2', 't_calm'] };
  assert.deepEqual(rollMods(t, 'save', 'dex', null, null, null, false, saveAbout({ alone: true })).bonus, [{ v: 2, k: 'Shield Wall' }]);
  assert.deepEqual(rollMods(t, 'save', 'dex', null, null, null, false, saveAbout({})).bonus, []);
  assert.equal(rollMods(t, 'save', 'con', null, null, null, false, saveAbout({ why: 'Brakk: concentration' })).adv.length, 1);
  assert.equal(rollMods(t, 'save', 'con', null, null, null, false, saveAbout({ why: 'Brakk: poison' })).adv.length, 0);
});

test('initiative: only what the sheet doesn’t have yet', () => {
  assert.deepEqual(read.initPlus(pc('Rogue 3', 'Quick Wits')), { v: 5, k: 'Quick Wits' });
  assert.equal(read.initPlus(pc('Rogue 3', 'Quick Wits', { init: 7 })), null);
  assert.equal(read.initPlus(pc('Rogue 3', 'Quick Wits\nFine Bow', { init: 7 })).v, 3);
  assert.equal(read.initPlus(pc('Rogue 3', '')), null);
  assert.equal(read.sneaksAlone(pc('Rogue 3', 'Fine Bow')), 'Fine Bow');
});

test('unseen attackers, surprise, and those who haven’t had a turn', () => {
  const target = { cond: [], wear: [] };
  const hidden = { cond: ['hidden'] };
  const sword = { k: 'atk', n: 'Sword', w: 0 };
  assert.ok(attackMods(hidden, target, sword, 5).plus.length);
  assert.equal(attackMods(hidden, { cond: [], wear: ['t_wits'] }, sword, 5).plus.length, 0);
  const me = { cond: [], wear: ['t_jump'] };
  assert.equal(fxRoll(me, 'atk', { aslot: sword, about: 'not acted' }).adv.length, 1);
  assert.equal(fxRoll(me, 'atk', { aslot: sword }).adv.length, 0);
  assert.equal(fxCrit(me, 'surprised,not acted'), 'Ambusher');
  assert.equal(fxCrit(me, 'not acted'), '');
  assert.equal(attackOutcome({ natural: 9, total: 15, ac: 14, sure: 'Ambusher' }).v, 'crit');
  assert.equal(attackOutcome({ natural: 9, total: 13, ac: 14, sure: 'Ambusher' }).v, 'miss');
  assert.equal(attackOutcome({ natural: 1, total: 30, ac: 14, sure: 'Ambusher' }).v, 'miss');
  assert.equal(canReact({ cond: ['surprised'] }, 0), false);
});

test('no opportunity attack from those it struck at is not the same as none at all', () => {
  const t = { cond: [], wear: ['t_slip2'] };
  assert.deepEqual([slipsAway(t), slipsFromStruck(t)], [false, true]);
});

test('with advantage the lower d20 again, for the abilities it is for', () => {
  const c = pc('Fighter 5', 'Third Look', { prof: 3 });
  const t = { cond: [], wear: ['t_eye'] };
  const tri = (aslot) => fxRoll(t, 'atk', { aslot, c }).tri;
  assert.equal(tri({ k: 'atk', w: 0, ranged: true, hit: 5 }), 1);
  assert.equal(tri({ k: 'atk', w: 0, hit: 6 }), undefined, 'Strength');
  assert.equal(tri({ k: 'atk', w: 0, props: 'finesse', hit: 6 }), undefined, 'a finesse weapon swung with the better Strength');
  const roll = rollDice(cleanRequest({ dice: [20], adv: 1, tri: 1, label: 'x' }), rolls(0.01, 0.5, 0.95));
  assert.ok(roll.total >= 19, 'the lowest became a 20: ' + roll.res);
  assert.ok(rollDice(cleanRequest({ dice: [20], tri: 1, label: 'x' }), rolls(0.01, 0.95)).total < 3, 'not without advantage');
});

test('a type nothing resists, read from the sheet; its 1s count as 2s', () => {
  const c = pc('Wizard 5', 'Ember Gift (Fire)\nEmber Gift (Cold)');
  assert.deepEqual(read.pierces(c).map((x) => x.type), ['fire', 'cold']);
  assert.deepEqual(read.pierces(pc('Wizard 5', 'Ember Gift')), []);
  const facts = creatureFacts({ monster: { re: 'fire', im: 'cold' } });
  assert.equal(suggestDamage(one('fire'), facts, { spell: true }).v, 'half');
  assert.equal(suggestDamage(one('fire'), facts, { spell: true, pierce: ['fire'] }).v, 'apply');
  assert.equal(suggestDamage(one('cold'), facts, { spell: true, pierce: ['cold'] }).v, 'none', 'immunity stays');
  assert.deepEqual(rollDice(cleanRequest({ dice: [6, 6], md: 2, label: 'x' }), rolls(0, 0.9)).res, [2, 6]);
  assert.deepEqual(rollDice(cleanRequest({ dice: [6, 8], mx: 1, label: 'x' }), rolls(0, 0)).res, [6, 8]);
});

test('an evoker’s spells', () => {
  assert.equal(read.halfOn(evoker), 'Potent Cantrip');
  assert.deepEqual(read.spares(evoker, 'evocation', 3), { n: 'Sculpt Spells', count: 4 });
  assert.equal(read.spares(evoker, 'illusion', 3), null);
  assert.deepEqual(read.spellPlus(evoker, 'fire', 'evocation'), [{ n: 'Empowered Evocation', v: 4 }]);
  assert.deepEqual(read.spellPlus(evoker, 'fire', 'conjuration'), []);
  const bar = read.bar(evoker);
  assert.equal([...bar.a, ...bar.b, ...bar.r].find((x) => x.n === 'Overchannel').over, 5);
});

test('the rest of the reader: dice again, hit dice, critical dice, a reroll only while raging, a talk for six', () => {
  assert.equal(read.damageAgain(pc('Fighter 5', 'Twin Swing')).n, 'Twin Swing');
  assert.equal(read.hitDieMin(pc('Fighter 5', 'Good Sleeper')), 6);
  assert.equal(read.critDice(pc('Barbarian 9', 'Tusks')), 2, 'both count');
  assert.equal(read.weaponAb(pc('Warlock 3', 'Bound Blade')), 'cha');
  assert.equal(read.oaSpell(pc('Wizard 5', 'Safe Casting')), 'Safe Casting');
  assert.deepEqual(read.saveRerolls(pc('Barbarian 6', 'Hot Focus')), [{ n: 'Hot Focus', res: 'tfoc', while: 'raging' }]);
  assert.deepEqual(read.backOn(pc('Barbarian 6', 'Hot Focus'), 'rage').map((b) => b.res), ['tfoc']);
  const talk = read.bar(pc('Bard 5', 'Rousing Talk')).a.find((x) => x.n === 'Rousing Talk');
  assert.deepEqual([talk.temp, talk.party, talk.free], [8, 6, 1]);
});

test('the hunter’s defence counts against the attacker it is for', () => {
  const t = { cond: ['multidef'], mkBy: { multidef: 'ogre' } };
  assert.deepEqual([fxAc(t, null, null, 'ogre').v, fxAc(t, null, null, 'wolf').v, fxAc(t).v], [4, 0, 0]);
  assert.deepEqual(read.onHitBuffs(pc('Ranger 7 (Hunter)', 'Defensive Tactics: Multiattack Defense')), ['multidef']);
});

test('poison to drink, poison on a blade, oil', () => {
  const p = itemAct(ITEMS.get('item.potion-of-poison'));
  assert.deepEqual([p.aim, p.dc, p.info.save, p.info.sure, p.info.cond, p.info.dmg.dice.length], ['', 13, 'con', 1, 'poisoned', 3]);
  assert.deepEqual([p.info.rep.n, p.info.rep.only], [3, 1]);
  assert.deepEqual(fxRiders({ cond: ['poisonblade'] }).map((r) => [r.dice, r.type, r.save, r.dc]), [['1d4', 'poison', 'con', 10]]);
  assert.deepEqual(fxTaken({ cond: ['oiled'] }, ['fire']).map((x) => [x.c, x.v]), [['oiled', 5]]);
  assert.deepEqual(fxTaken({ cond: ['oiled'] }, ['cold']), []);
  assert.ok(FX.get('oiled'));
  for (const id of ['potion-of-poison', 'oil-flask', 'basic-poison']) assert.equal(statusOf(ITEMS.get('item.' + id)), 'full', id);
});
