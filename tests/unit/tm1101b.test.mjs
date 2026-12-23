// TM1.10.1 stage B: monsters. Riders on a hit or a failed save (S4), the stat-block reader's fixes (S13) and the DM's
// monster bar (S19). SRD 5.1 monsters only.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { statusOf } from '../../src/rules/blocks/index.js';
import { rulesOf } from '../../src/rules/blocks/read.js';
import { slotSet } from '../../src/rules/slots.js';
import { canPay, rangeOf } from '../../src/rules/actions.js';
import { hitFx } from '../../src/rules/mon-fx.js';
import { monsterSlots, monsterArea, damageParts, multiOptions } from '../../src/rules/monsters.js';
import { SRD_GZ } from '../../src/rules/srd/monsters-data.js';

const MON = JSON.parse(readFileSync(new URL('../../src/rules/slots/monster.slots.json', import.meta.url), 'utf8'));
const byId = (id) => MON.slots.find((s) => s.id === id);
const SRD = JSON.parse(gunzipSync(Buffer.from(SRD_GZ, 'base64')));
const M = (n) => Object.values(SRD.m).find((m) => m.n === n);
const A = slotSet(MON);
const bar = (n) => monsterSlots(M(n), [], [], A);
const slot = (n, name) => bar(n).a.find((t) => t.n === name);

test('S4: a grapple on a hit carries its escape DC and the restraint; the chain devil’s chain hurts each turn while held', () => {
  const t = slot('Constrictor Snake', 'Constrict');
  assert.deepEqual(t.on, [{ b: 'condition', cond: 'grappled', escape: 14 }, { b: 'condition', cond: 'restrained', escape: 14 }]);
  assert.equal(statusOf(byId('constrictor-snake/m:Constrict')), 'full');
  const c = slot('Chain Devil', 'Chain');
  assert.equal(c.parts.length, 1, 'the piercing is not added to every hit');
  assert.deepEqual(c.on.find((b) => b.b === 'ongoing'), { b: 'ongoing', dice: '2d6', bonus: 0, type: 'piercing', when: 'start of its turn', while: 'grappled' });
  assert.deepEqual(slot('Giant Spider', 'Web (Recharge 5–6)').on, [{ b: 'condition', cond: 'restrained', escape: 12 }], 'a web: restrained, Strength DC 12 to escape');
});

test('S4: failed-save riders — pull, swallow, damage each turn, max HP, at 0 HP a list', () => {
  assert.deepEqual(slot('Balor', 'Whip').rider.fx, [{ b: 'forcedMove', ft: 25, dir: 'toward' }]);
  const w = slot('Purple Worm', 'Bite').rider;
  assert.equal(w.cond, 'restrained');
  assert.deepEqual(w.also, ['blinded']);
  assert.ok(w.fx.some((b) => b.b === 'ongoing' && b.dice === '6d6' && b.when === "start of the attacker's turn"));
  assert.ok(slot('Wraith', 'Life Drain').rider.fx.some((b) => b.b === 'maxHP'));
  assert.deepEqual(slot('Giant Spider', 'Bite').rider.at0, ['poisoned', 'paralyzed']);
  assert.equal(slot('Kraken', 'Bite').rider, null, 'the DC 25 save is the kraken’s own, for regurgitating');
  const sw = slot('Behir', 'Swallow');
  assert.equal(sw.hit, 10, 'Swallow is a bite attack');
  assert.ok(sw.on.some((b) => b.b === 'ongoing' && b.dice === '6d6'));
  assert.equal(slot('Balor', 'Longsword').critX, 1, 'its dice three times on a critical hit');
  assert.equal(statusOf(byId('wraith/m:Life Drain')), 'part', 'a max-HP drop is the DM’s note');
});

test('S13: melee-or-ranged weapons, single ranges, flat damage, alternatives, the shapes of breaths', () => {
  assert.deepEqual(rangeOf('Melee or Ranged Weapon Attack: +4 to hit, reach 5 ft. or range 30/120 ft., one target.'), { rng: 30, lng: 120, ranged: false });
  assert.deepEqual(rangeOf('Ranged Spell Attack: +7 to hit, range 120 ft., one target.'), { rng: 120, lng: 0, ranged: true });
  const j = slot('Bugbear', 'Javelin');
  assert.equal(j.parts.length, 1);
  assert.equal(j.alts[0].when, 'at range');
  assert.equal(slot('Bat', 'Bite').dmg, '1 piercing');
  assert.equal(byId('bat/m:Bite').dmgSay, undefined, 'no "0dundefined"');
  assert.equal(slot('Druid', 'Quarterstaff').alts.length, 2, 'two hands, or shillelagh');
  assert.equal(slot('Oni', 'Glaive').alts[0].when, 'in Small or Medium form');
  assert.deepEqual(slot('Adult Brass Dragon', 'Fire Breath').area, { sh: 'line', ft: 60, w: 5, from: 'self' });
  const sleep = slot('Adult Brass Dragon', 'Sleep Breath');
  assert.equal(sleep.area.sh, 'cone');
  assert.equal(sleep.rider.cond, 'unconscious');
  assert.deepEqual(sleep.cost, slot('Adult Brass Dragon', 'Fire Breath').cost, 'both breaths share the recharge');
  assert.deepEqual(monsterArea('The behir exhales a line of lightning that is 20 ft. long and 5 ft. wide.'), { sh: 'line', ft: 20, w: 5, from: 'self' });
  assert.equal(damageParts('Hit: 10 (2d6 + 3) fire damage. It ignites and takes 5 (1d10) fire damage at the start of each of its turns.').length, 1);
  assert.deepEqual(hitFx('Hit: 5 (1d6 + 2) piercing damage.'), []);
});

test('S19: Multiattack choices, after-actions, the empty bar, spellcaster level and higher slots', () => {
  assert.deepEqual(multiOptions('The wight makes two longsword attacks or two longbow attacks. It can use its Life Drain in place of one longsword attack.', ['Longsword', 'Longbow', 'Life Drain']),
    [[{ n: 'Longsword', times: 2 }], [{ n: 'Longbow', times: 2 }]]);
  const man = bar('Manticore').a.find((t) => t.id === 'multi');
  assert.equal(man.opts.length, 2, 'bite and claws, or tail spikes');
  assert.deepEqual(bar('Roper').a.find((t) => t.id === 'multi').chain.map((c) => c.n), ['Tendril', 'Reel', 'Bite'], 'it reels them in before the bite');
  assert.equal(bar('Mummy').a.find((t) => t.id === 'multi').pre, 'Dreadful Glare');
  assert.deepEqual(bar('Purple Worm').a.find((t) => t.id === 'multi').chain.map((c) => c.n), ['Bite', 'Tail Stinger']);
  const none = monsterSlots(null);
  assert.ok(none.a.some((t) => t.id === 'dash') && none.r.some((t) => t.id === 'opportunity'), 'a creature without a stat block still has the standard actions');
  const lich = bar('Lich').a.concat(bar('Lich').b).find((t) => t.n === 'Ray of Frost');
  assert.equal(lich && lich.clvl, 18);
  assert.equal(canPay({ cost: { ms3: 1 } }, { res: { ms3: 3 }, max: { ms3: 3, ms4: 3 } }).ok, true, 'a spent 3rd level, a 4th free');
  assert.equal(canPay({ cost: { ms3: 1 } }, { res: { ms3: 3 }, max: { ms3: 3 } }).ok, false);
});

test('S4: rules read back from every monster slot hold no unknown riders', () => {
  for (const s of MON.slots) {
    const r = rulesOf(s) || {};
    for (const b of [...(r.on || []), ...((r.rider && r.rider.fx) || [])]) assert.ok(b && b.b, s.id);
  }
});
