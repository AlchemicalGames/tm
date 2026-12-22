// TM1.10.1 stage D: slot data fixes (SRD spells).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { rulesOf } from '../../src/rules/blocks/read.js';
import { scaledDamage, targetsAt } from '../../src/rules/targeting.js';

const MAIN = JSON.parse(readFileSync(new URL('../../src/rules/slots/main.slots.json', import.meta.url), 'utf8'));
const S = (id) => MAIN.slots.find((s) => s.id === id);
const R = (id) => rulesOf(S(id));
const zoneOf = (id) => S(id).always.find((b) => b.b === 'zone');

test('lasting areas whose text has no save on the cast save only on entering or a turn inside', () => {
  for (const id of ['spell.black-tentacles', 'spell.cloudkill', 'spell.blade-barrier', 'spell.gust-of-wind', 'spell.flaming-sphere', 'spell.guardian-of-faith']) {
    assert.equal(R(id).save, '', id + ': no save on the cast');
    assert.equal(R(id).dmg, null, id + ': no damage on the cast');
    assert.ok(zoneOf(id), id + ' has a zone');
  }
  assert.deepEqual(zoneOf('spell.black-tentacles').enter[0].fail.map((b) => b.cond || b.type), ['bludgeoning', 'restrained']);
  const bb = zoneOf('spell.blade-barrier');
  assert.equal(bb.start[0].fail[0].dice, '6d10');
  assert.equal(bb.enter[0].half, true);
  assert.ok(S('spell.blade-barrier').always.some((b) => b.b === 'terrain' && b.difficult));
  assert.equal(zoneOf('spell.gust-of-wind').start[0].a, 'str');
  assert.equal(zoneOf('spell.guardian-of-faith').enter[0].fail[0].bonus, 20);
});

test('areas with a save on the cast keep it and gain their lasting zone (Insect Plague)', () => {
  assert.equal(R('spell.insect-plague').save, 'con');
  const z = zoneOf('spell.insect-plague');
  assert.ok(z.enter && z.end && z.obscures === 'light');
  assert.equal(R('spell.incendiary-cloud').save, 'dex');
});

test('Wall of Fire burns with no save after it appears; Wall of Thorns slashes on entering and ending a turn', () => {
  const wf = zoneOf('spell.wall-of-fire');
  assert.deepEqual([wf.enter[0].b, wf.end[0].b], ['damage', 'damage']);
  assert.equal(R('spell.wall-of-fire').save, 'dex', 'the save when it appears stays');
  const wt = zoneOf('spell.wall-of-thorns');
  assert.equal(wt.enter[0].fail[0].type, 'slashing');
  assert.equal(wt.end[0].fail[0].type, 'slashing');
  assert.equal(R('spell.wall-of-thorns').dmg.type, 'piercing', 'piercing only when it appears');
});

test('damage that only happens on a mishap or a misuse is no longer the spell’s damage', () => {
  for (const id of ['spell.dimension-door', 'spell.teleport', 'spell.wish', 'spell.spike-growth']) assert.equal(R(id).dmg, null, id);
  assert.ok(S('spell.dimension-door').always.some((b) => b.b === 'teleport' && b.ft === 500));
});

test('Power Word Stun has no save on the cast (the table checks 150 HP); Contagion poisons on a hit', () => {
  const pws = R('spell.power-word-stun');
  assert.equal(pws.save, '');
  assert.equal(pws.cond, 'stunned');
  const c = R('spell.contagion');
  assert.equal(c.atk, 'm');
  assert.equal(c.save, '');
  assert.equal(c.cond, 'poisoned');
});

test('Chain Lightning upcasts to one more bolt a level; Delayed Blast Fireball has its 12d6', () => {
  const cl = { ...R('spell.chain-lightning'), multi: { n: 4, again: 0 } }; // its four bolts come from spellInfo
  assert.equal(targetsAt(cl, 6), 4);
  assert.equal(targetsAt(cl, 8), 6);
  const d = R('spell.delayed-blast-fireball');
  assert.deepEqual([d.dmg.dice.length, d.dmg.type], [12, 'fire']);
  assert.equal(scaledDamage(d, 9, 17).dice.length, 14);
});

test('Hypnotic Pattern also incapacitates; Storm of Vengeance deafens for 5 minutes at sight range', () => {
  assert.deepEqual(R('spell.hypnotic-pattern').also, ['incapacitated']);
  const sv = R('spell.storm-of-vengeance');
  assert.equal(sv.cdur, 300);
  assert.equal(sv.rng, 5280);
});

test('aims: Greater Invisibility any creature, Eyebite and Resilient Sphere a creature in range', () => {
  assert.equal(R('spell.greater-invisibility').aim, 'any');
  assert.equal(R('spell.resilient-sphere').aim, 'any');
  const e = R('spell.eyebite');
  assert.equal(e.aim, 'foe');
  assert.equal(e.rng, 60);
});

test('effects that depend on a choice are notes, not wrong automatic ones', () => {
  assert.equal(R('spell.enhance-ability').temp, null, 'temp HP only for Bear’s Endurance (a note)');
  assert.ok(S('spell.enhance-ability').always.some((b) => b.b === 'choose'));
  assert.equal(R('spell.divine-word').cond, '', 'no blinded for every failure');
  assert.equal(R('spell.antipathy-sympathy').save, '');
  assert.equal(R('spell.control-water').dmg, null);
  assert.equal(R('spell.blindness-deafness').cond, 'blinded');
  assert.ok(S('spell.blindness-deafness').fail.some((b) => b.b === 'choose'));
});

test('riders that were dropped are written down (Acid Arrow, Chill Touch, Guiding Bolt, Barkskin, Death Ward)', () => {
  const aa = S('spell.acid-arrow');
  assert.ok(aa.hit.some((b) => b.b === 'ongoing' && b.dice === '2d4' && b.type === 'acid'));
  assert.ok(aa.miss && aa.miss.length);
  assert.ok(S('spell.chill-touch').hit.some((b) => b.b === 'noHeal'));
  assert.ok(S('spell.guiding-bolt').hit.some((b) => b.b === 'buff' && b.has.some((x) => x.b === 'advantage' && x.on === 'attacks against it')));
  assert.ok(S('spell.barkskin').always.some((b) => b.b === 'ac' && b.min === 16));
  assert.ok(S('spell.death-ward').always.some((b) => b.b === 'revive' && b.how === 'drop to 1'));
  assert.equal(R('spell.barkskin').buff, 'bark', 'the marker stays');
});
