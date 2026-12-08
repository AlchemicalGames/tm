// TM1.10.1 stage C (S10): upcasting — smites, zones and lasting areas, Heal's +10, extra targets, upcasts from the rule.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { rulesOf } from '../../src/rules/blocks/read.js';
import { scaledHeal, scaledDamage, targetsAt, upDice, scaledSmite } from '../../src/rules/targeting.js';
import { repeatAt } from '../../src/rules/upcast.js';

const MAIN = JSON.parse(readFileSync(new URL('../../src/rules/slots/main.slots.json', import.meta.url), 'utf8'));
const R = (id) => rulesOf(MAIN.slots.find((s) => s.id === id));

test('S10: Heal adds 10 hit points for each slot level above 6th', () => {
  const I = R('spell.heal');
  assert.equal(scaledHeal(I, 6, null).bonus, 70);
  assert.equal(scaledHeal(I, 8, null).bonus, 90);
  assert.equal(scaledHeal(R('spell.cure-wounds'), 3, null).dice.length, 3, 'dice upcasts still work');
});

test('S10: a smite spell’s dice grow with the slot and keep their own damage type', () => {
  const I = R('spell.branding-smite');
  assert.deepEqual(scaledSmite(I, 2), { ...I.smite, dice: [6, 6] });
  const s = scaledSmite(I, 4);
  assert.deepEqual(s.dice, [6, 6, 6, 6]);
  assert.equal(s.type, 'radiant');
  assert.deepEqual(scaledSmite({ smite: { dice: [6], type: 'fire' }, lvl: 1, up: { dice: [6], per: 'dmg', every: 1 } }, 3).dice, [6, 6, 6], 'Searing Smite at 3rd: 3d6');
});

test('S10: zone and lasting-area damage upcast (Cloudkill +1d8, Moonbeam +1d10, Phantasmal Killer +1d10 each turn)', () => {
  assert.deepEqual(upDice(R('spell.cloudkill'), 7), [8, 8]);
  assert.deepEqual(upDice(R('spell.cloudkill'), 5), []);
  assert.deepEqual(upDice({ lvl: 2, up: { dice: [4, 4], per: 'dmg', every: 1 } }, 4), [4, 4, 4, 4], 'Cloud of Daggers: +2d4 a level');
  assert.deepEqual(upDice({ lvl: 3, up: { dice: [8], per: 'dmg', every: 2 } }, 6), [8], 'Spirit Shroud: +1d8 every two levels');
  assert.deepEqual(R('spell.moonbeam').up.dice, [10]);
  assert.equal(scaledDamage(R('spell.moonbeam'), 4, 5).dice.length, 4);
  const pk = repeatAt(R('spell.phantasmal-killer'), 6);
  assert.equal(pk.dmg[0].dice.length, 6);
  assert.equal(R('spell.phantasmal-killer').rep.dmg[0].dice.length, 4, 'the slot’s own rules are not changed');
});

test('S10: extra targets work without several-target data; upcasts the rule does not give are words only', () => {
  const cf = { lvl: 1, up: { dice: [], per: 'targets', from: 1 } };
  assert.equal(targetsAt(cf, 1), 1);
  assert.equal(targetsAt(cf, 3), 3, 'Cause Fear at 3rd: three creatures');
  for (const id of ['spell.aid', 'spell.color-spray', 'spell.sleep', 'spell.conjure-elemental', 'spell.conjure-fey']) {
    assert.equal(R(id).up.per, 'other', id);
    assert.equal(targetsAt(R(id), 5), 1, id + ' gets no extra targets');
  }
  assert.deepEqual(R('spell.arcane-hand').up.dice, [8, 8]);
});
