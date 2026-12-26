// TM1.10.1 stage D: slot data fixes (monsters).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { checkBlocks } from '../../src/rules/blocks/index.js';
import { rulesOf } from '../../src/rules/blocks/read.js';
import { slotSet } from '../../src/rules/slots.js';
import { monsterSlots } from '../../src/rules/monsters.js';
import { SRD_GZ } from '../../src/rules/srd/monsters-data.js';

const MON = JSON.parse(readFileSync(new URL('../../src/rules/slots/monster.slots.json', import.meta.url), 'utf8'));
const byId = (id) => MON.slots.find((s) => s.id === id);
const SRD = JSON.parse(gunzipSync(Buffer.from(SRD_GZ, 'base64')));
const M = (n) => Object.values(SRD.m).find((m) => m.n === n);
const A = slotSet(MON);
const slot = (n, name) => monsterSlots(M(n), [], [], A).a.concat(monsterSlots(M(n), [], [], A).l).find((t) => t.n === name);

test('gazes and charms reach as far as the stat block says, not 5 ft', () => {
  for (const [n, name, ft] of [['Aboleth', 'Enslave (3/Day)', 30], ['Dryad', 'Fey Charm', 30], ['Succubus/Incubus', 'Charm', 30], ['Vampire, Vampire Form', 'Charm', 30],
    ['Mummy', 'Dreadful Glare', 60], ['Sea Hag', 'Death Glare', 30], ['Quasit', 'Scare (1/Day)', 20], ['Lich', 'Frightening Gaze (Costs 2 Actions)', 10], ['Solar', 'Blinding Gaze (Costs 3 Actions)', 30]])
    assert.equal(slot(n, name).rng, ft, `${n} ${name}`);
  assert.equal(slot('Dryad', 'Fey Charm').rider.dur, 86400, 'charmed for 24 hours');
});

test('Dreadful Glare frightens; paralysis only on failing by 5', () => {
  const r = slot('Mummy Lord', 'Dreadful Glare').rider;
  assert.equal(r.cond, 'frightened');
  assert.equal(r.also, undefined);
  assert.deepEqual(r.fx, [{ b: 'worse', with: [{ b: 'condition', cond: 'paralyzed' }] }]);
});

test('"each creature within N ft" actions are areas around the monster; a point far off for the storm giant', () => {
  assert.deepEqual(slot('Lich', 'Disrupt Life (Costs 3 Actions)').area, { sh: 'emanation', ft: 20, w: 5, from: 'self' });
  assert.equal(slot('Lich', 'Disrupt Life (Costs 3 Actions)').save, 'con');
  assert.deepEqual(slot('Ghost', 'Horrifying Visage').area, { sh: 'emanation', ft: 60, w: 5, from: 'self' });
  assert.deepEqual(slot('Mummy Lord', 'Blasphemous Word (Costs 2 Actions)').area, { sh: 'emanation', ft: 10, w: 5, from: 'self' });
  const sg = slot('Storm Giant', 'Lightning Strike (Recharge 5–6)');
  assert.deepEqual([sg.area.sh, sg.area.ft, sg.area.from, sg.rng], ['sphere', 10, 'point', 500]);
  assert.deepEqual(byId('solar/l:Searing Burst (Costs 2 Actions)').area, { sh: 'emanation', ft: 10, w: 5, from: 'self' });
  assert.deepEqual(slot('Gibbering Mouther', 'Blinding Spittle (Recharge 5–6)').area.from, 'point');
});

test('the Ice Devil’s wall does cold damage (half on a save) and no longer incapacitates', () => {
  const w = slot('Ice Devil', 'Wall of Ice');
  assert.equal(w.area.sh, 'line');
  assert.equal(w.rng, 60);
  assert.equal(w.rider.half, true);
  assert.equal(w.rider.cond, '');
  assert.equal(w.rider.dmg[0].type, 'cold');
});

test('half damage on a save: Whirlwind and Tentacle Slam; Whirlwind flings 20 ft', () => {
  const ww = slot('Air Elemental', 'Whirlwind (Recharge 4–6)').rider;
  assert.equal(ww.half, true);
  assert.deepEqual(ww.fx, [{ b: 'forcedMove', ft: 20, dir: 'away', prone: true }]);
  assert.equal(slot('Otyugh', 'Tentacle Slam').rider.half, true);
});

test('failed saves that did nothing now do something: Chuul, Engulf, Whelm, Stone Golem, metallic breaths', () => {
  const ch = slot('Chuul', 'Tentacles').rider;
  assert.deepEqual([ch.cond, ch.also, ch.rep && ch.rep.when], ['poisoned', ['paralyzed'], 'end']);
  const gc = slot('Gelatinous Cube', 'Engulf').rider;
  assert.ok(gc.fx.some((b) => b.b === 'remove' && b.how === 'engulfed' && b.escape === 12)); // engulfed brings restrained with it (dm-riders.js)
  assert.equal(gc.dmg[0].dice.length, 3);
  assert.ok(gc.fx.some((b) => b.b === 'ongoing' && b.dice === '6d6'));
  assert.ok(slot('Water Elemental', 'Whelm (Recharge 4–6)').rider.fx.some((b) => b.b === 'ongoing'));
  assert.equal(slot('Stone Golem', 'Slow (Recharge 5–6)').rider.rep.when, 'end');
  assert.deepEqual(slot('Adult Bronze Dragon', 'Repulsion Breath').rider.fx, [{ b: 'forcedMove', ft: 60, dir: 'away' }]);
  assert.equal(slot('Young Brass Dragon', 'Sleep Breath').rider.cdur, 300, 'asleep 5 minutes');
  assert.equal(slot('Adult Silver Dragon', 'Paralyzing Breath').rider.rep.when, 'end');
});

test('the swarm of centipedes has no poison save (only the at-0 note); the shadow’s Strength loss is a note', () => {
  const sw = slot('Swarm of Centipedes', 'Bites');
  assert.equal(sw.rider, null);
  assert.ok(byId('swarm-of-centipedes/m:Bites').hit.some((b) => b.b === 'note' && /paralyzed/.test(b.say)));
  assert.ok(!byId('shadow/m:Strength Drain').hit.some((b) => b.b === 'stat'), 'not a flat −1: it is 1d4');
});

test('Kraken Fling: no flat 1d6 on every throw; Psychic Drain aims at a charmed creature; every changed slot is well formed', () => {
  const f = slot('Kraken', 'Fling');
  assert.equal(f.parts.length, 0);
  assert.equal(f.rng, 30);
  const pd = slot('Aboleth', 'Psychic Drain (Costs 2 Actions)');
  assert.deepEqual([pd.aim, pd.rng, pd.parts[0].type], ['foe', 120, 'psychic']);
  for (const s of MON.slots) assert.deepEqual(checkBlocks(s), [], s.id);
  assert.equal(rulesOf(byId('rust-monster/m:Antennae')).rider.a, 'dex', 'Antennae: a DEX save for a worn or carried object, not a 1-ft cube');
});
