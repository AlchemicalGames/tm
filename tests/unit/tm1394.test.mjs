// TM1.39.4, single spells and the cantrips made with a weapon: damage a save doesn't change, areas that grow with the slot, using
// a spell again for something else than its cast, a weapon a spell puts in your hand, damage when the creature moves.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { validate } from '../../src/net/schema.js';
import { againInfo, chosen } from '../../src/rules/blocks/choice.js';
import { fxAgainst, fxSpeed, registerFx } from '../../src/rules/blocks/fx.js';
import { checkBlocks, statusOf } from '../../src/rules/blocks/index.js';
import { rulesOf } from '../../src/rules/blocks/read.js';
import { rollMods } from '../../src/rules/effects.js';
import { slotSet } from '../../src/rules/slots.js';
import { areaAt, detailRows, dmgSay, scaledDamage, stepAt } from '../../src/rules/targeting.js';

const read = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
const MAIN = read('../../src/rules/slots/main.slots.json');
registerFx(MAIN.slots);
const R = (id) => rulesOf(MAIN.slots.find((s) => s.id === 'spell.' + id));
const spell = (o) => ({ id: 'spell.test', name: 'Test', src: 'X', kind: 'spell', for: 'spell', when: 'action', level: 2, aim: 'foe', ...o });
const STEP = '0@1,1@5,2@11,3@17';

test('damage a successful save doesn’t change', () => {
  assert.equal(R('storm-of-vengeance').half, false);
  assert.equal(R('storm-of-vengeance').sure, undefined);
  for (const id of ['feeblemind', 'heat-metal']) {
    assert.equal(R(id).sure, 1, id);
    assert.deepEqual([R(id).half, !!R(id).save, !!R(id).dmg], [false, true, true], id);
  }
  assert.equal(R('fireball').sure, undefined);
  const row = detailRows({ ...R('heat-metal'), aim: 'foe' }).find(([k]) => k === 'Roll')[1];
  assert.match(row, /either way/);
});

test('Irresistible Dance is a foe’s, and holds until a save made with its action', () => {
  const D = R('irresistible-dance');
  assert.equal(D.aim, 'foe');
  assert.equal(D.save, '', 'no save when it is cast');
  assert.deepEqual([D.rep.when, D.rep.a], ['action', 'wis']);
  const t = { cond: [D.buff] };
  assert.equal(fxSpeed(t, 30), 0);
  assert.ok(rollMods(t, 'atk', '', { cond: [] }, { k: 'atk', n: 'Club' }).dis.length);
  assert.ok(rollMods(t, 'save', 'dex').dis.length);
  assert.equal(rollMods(t, 'save', 'wis').dis.length, 0);
  assert.ok(fxAgainst(t, { k: 'atk', n: 'Club' }).adv.length);
});

test('Power Word Stun repeats its save; Antimagic Field stays on its caster; Prismatic Wall saves on approach', () => {
  assert.deepEqual([R('power-word-stun').cond, R('power-word-stun').rep.a], ['stunned', 'con']);
  assert.deepEqual([R('antimagic-field').area.sh, R('antimagic-field').area.from], ['emanation', 'self']);
  assert.equal(R('prismatic-wall').save, '');
  const z = MAIN.slots.find((s) => s.id === 'spell.prismatic-wall').always.find((b) => b.b === 'zone');
  assert.equal(z.near, 20);
  assert.ok(z.enter && z.start && !z.end);
});

test('areas grow with the slot', () => {
  assert.deepEqual([1, 2, 4].map((L) => areaAt(R('fog-cloud'), L)), [20, 40, 80]);
  assert.equal(areaAt(R('confusion'), 6), 20);
  assert.equal(areaAt(R('fireball'), 9), 20);
  assert.match(detailRows({ ...R('fog-cloud'), aim: 'area' }).find(([k]) => k === 'Target')[1], /\+20 ft a slot level/);
});

test('the hover card names every die', () => {
  assert.match(dmgSay({ dice: [8, 8, 6], bonus: 0, type: '' }), /^2d8 \+ 1d6/);
  assert.match(dmgSay({ dice: [6], bonus: 0, type: 'bludgeoning', mod: 1 }), /^1d6 \+ mod bludgeoning/);
  assert.equal(R('spiritual-weapon').dmg.mod, 1);
});

test('used again for something else than its cast', () => {
  const s = spell({ level: 5, always: [{ b: 'damage.rider', dice: '1d8', type: 'cold', what: 'weapon' }, { b: 'choose', of: 'cold or fire' },
    { b: 'again', when: 'bonus', say: 'burst', aim: 'area', ends: true, save: 'con', half: true, sh: 'sphere', ft: 20, from: 'point', fail: [{ b: 'damage', dice: '2d8', type: '' }, { b: 'condition', cond: 'blinded', dur: 60 }] }] });
  assert.deepEqual(checkBlocks(s), []);
  const I = rulesOf(s);
  assert.deepEqual([I.save, I.dmg, !!I.onHit], ['', null, true], 'the cast only blesses the weapon');
  const U = againInfo(I, 1);
  assert.deepEqual([U.save, U.half, U.cond, U.onHit, U.area.ft, U.again.ends], ['con', true, 'blinded', null, 20, true]);
  assert.equal(U.dmg.type, 'fire', 'the type picked when it was cast');
  assert.deepEqual(againInfo(U, 1), U, 'worked out once');
  assert.deepEqual(againInfo(R('call-lightning'), -1), R('call-lightning'), 'the same again');
});

test('a weapon a spell puts in its caster’s hand', () => {
  const s = spell({ aim: '', always: [{ b: 'again', when: 'action', only: true, say: 'attack', hit: [{ b: 'attack', kind: 'melee', ab: 'finesse', dice: '1d6', type: 'cold', n: '1@2,2@4', props: 'finesse, light' }] }] });
  assert.deepEqual(checkBlocks(s), []);
  assert.equal(statusOf(s), 'full');
  const I = rulesOf(s);
  assert.equal(I.again.wpn.dice, '1d6');
  assert.deepEqual([2, 3, 4, 9].map((L) => stepAt(I.again.wpn.n, L)), [1, 1, 2, 2]);
  const w = slotSet(MAIN).weaponSlot({ id: 'again:test', name: 'Test', hit: [{ ...I.again.wpn }] }, { ab: { str: 10, dex: 16 }, prof: 3 }, 'Test');
  assert.deepEqual([w.hit, w.dmg, w.k], [6, '1d6+3 cold', 'atk']);
});

test('a cantrip made with a weapon you hold: its dice by level, a second creature, damage when it moves', () => {
  const s = spell({ level: 0, roll: { attack: 'w' }, hit: [{ b: 'damage', dice: '1d8', type: 'fire', n: STEP }, { b: 'damage', dice: '1d8', type: 'fire', n: STEP, mod: true, near: 5 },
    { b: 'buff', look: 'humming', n: 'Humming', dur: 6 }, { b: 'ongoing', dice: '1d8', type: 'fire', n: '1@1,2@5', when: 'when it moves', while: 'humming', once: true }] });
  assert.deepEqual(checkBlocks(s), []);
  assert.equal(statusOf(s), 'full');
  const I = rulesOf(s);
  assert.deepEqual([1, 5, 11, 17].map((L) => scaledDamage(I, 0, L).dice.length), [0, 1, 2, 3]);
  assert.equal(I.dmg.more, undefined, 'the leap is another creature’s');
  assert.deepEqual([I.leap.ft, I.leap.mod, I.leap.by], [5, 1, STEP]);
  assert.equal(I.land.hit[0].when, 'when it moves');
  assert.ok(checkBlocks(spell({ hit: [{ b: 'ongoing', dice: '1d8', while: 'humming' }] })).length, 'a marker nobody puts on is still a mistake');
});

test('a choice of type reaches every part that has none', () => {
  const I = { dmg: { dice: [6], type: 'thunder', more: [{ dice: [6], type: '' }] }, pick: [{ n: 'radiant', type: 'radiant' }] };
  assert.deepEqual([chosen(I, 0).dmg.type, chosen(I, 0).dmg.more[0].type, I.dmg.more[0].type], ['thunder', 'radiant', '']);
});

test('a player’s area may start at what their spell made', () => {
  assert.equal(validate('up', { t: 'spell', T: { sh: 'cone', x: 1, y: 2, ang: 0, ft: 60, w: 5, dmg: 'fire', nm: 'Test', fx: null, at: 'k1' } }), true);
});

const BOOKS = new URL('../../../tm-maps/slots/books.slots.json', import.meta.url);
test('the DM’s own book spells use these blocks', { skip: !existsSync(BOOKS) && 'no library beside this clone' }, () => {
  const L = JSON.parse(readFileSync(BOOKS, 'utf8')).slots;
  registerFx(L);
  const B = (id) => rulesOf(L.find((s) => s.id === 'spell.' + id));
  assert.equal(B('mental-prison').sure, 1);
  assert.equal(B('mental-prison').land.fail[0].forced, true);
  assert.ok(B('holy-weapon').again.ends && !B('holy-weapon').save && againInfo(B('holy-weapon'), -1).save);
  assert.equal(B('destructive-wave').dmg.more.length, 1);
  assert.deepEqual([B('booming-blade').atk, B('green-flame-blade').atk], ['w', 'w']);
  assert.ok(B('booming-blade').land.hit.length && B('green-flame-blade').leap);
  assert.ok(B('shadow-blade').again.wpn.n);
  assert.equal(B('magic-stone').dmg.mod, 1);
  assert.ok(B('immolation').rep.dmg.length);
  const D = B('illusory-dragon');
  assert.deepEqual([D.time, D.foes > 0, D.cond, againInfo(D, 1).dmg.type, againInfo(D, 1).area.sh], ['1 action', true, 'frightened', 'cold', 'cone']);
  assert.match(dmgSay(B('chaos-bolt').dmg), /d8 \+ 1d6/);
  for (const id of ['mental-prison', 'holy-weapon', 'destructive-wave', 'booming-blade', 'green-flame-blade', 'shadow-blade', 'magic-stone', 'immolation', 'illusory-dragon']) assert.deepEqual(checkBlocks(L.find((s) => s.id === 'spell.' + id)), [], id);
});
