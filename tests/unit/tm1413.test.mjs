// Monsters' own mechanics: what the traits and actions in a stat block are read as (made-up monsters here, and the SRD's by
// name), the blocks behind them, a lowered hit point maximum, and what being slowed or in a frenzy does to a turn or a roll.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SRD_GZ } from '../../src/rules/srd/monsters-data.js';
import { gunzipSync } from 'node:zlib';
import { attackMods } from '../../src/rules/actions.js';
import { checkBlocks, notesOf, statusOf } from '../../src/rules/blocks/index.js';
import { fromRules } from '../../src/rules/blocks/convert.js';
import { rulesOf } from '../../src/rules/blocks/read.js';
import { FX, fxSpeed } from '../../src/rules/blocks/fx.js';
import { monsterHas } from '../../src/rules/combat/features.js';
import { canReact, slowedDown } from '../../src/rules/effects.js';
import { endable, endWords } from '../../src/rules/endable.js';
import { fxIn, hitFx, raysIn, saveRider } from '../../src/rules/mon-fx.js';
import { burstOf, chargeOf, chargesWith, nearOf, ranAt, spared, sunHurts, touchOf } from '../../src/rules/mon-traits.js';
import { lowerMaxHp, removeCondition, restoreMaxHp, setMaxHp } from '../../src/game/creature.js';

const SRD = Object.values(JSON.parse(gunzipSync(Buffer.from(SRD_GZ, 'base64'))).m);
const having = (re) => SRD.filter((m) => (m.tr || []).some(([n]) => re.test(n)));
const beast = (n, text) => ({ n: 'Grubble', t: 'beast', tr: [[n, text]] });

test('a burst at death, a burning body, a stench, sunlight: read from the trait', () => {
  const b = burstOf(beast('Pop', 'When the grubble dies, it explodes in slime. Each creature within 10 feet of it must make a DC 12 Dexterity saving throw, taking 7 (2d6) acid damage on a failed save, or half as much damage on a successful one.'));
  assert.deepEqual([b.n, b.ft, b.rider.a, b.rider.dc, b.rider.half, b.rider.dmg[0].dice], ['Pop', 10, 'dex', 12, true, [6, 6]]);
  assert.deepEqual(touchOf(beast('Hot', 'A creature that touches the grubble or hits it with a melee attack while within 5 feet of it takes 5 (1d10) fire damage.')), [{ n: 'Hot', ft: 5, dmg: { dice: [10], bonus: 0, type: 'fire' } }]);
  const [s] = nearOf(beast('Reek', 'Any creature other than a grubble that starts its turn within 5 feet of the grubble must succeed on a DC 11 Constitution saving throw or be poisoned until the start of its next turn. On a successful saving throw, the creature is immune to the reek of all grubbles for 1 hour.'));
  assert.deepEqual([s.ft, s.rider.cond, s.rider.ctill, s.rider.pass], [5, 'poisoned', 'start of its next turn', [{ b: 'immune', dur: 3600, of: 'Grubble' }]]);
  assert.ok(spared(s, { n: 'Grubble', t: 'beast' }));
  assert.ok(!spared(s, { n: 'Ogre', t: 'giant' }));
  const [a] = nearOf(beast('Glow', "At the start of each of the grubble's turns, each creature within 5 feet of it takes 10 (3d6) fire damage."));
  assert.deepEqual([a.own, a.rider, a.dmg.dice], [true, null, [6, 6, 6]]);
  assert.deepEqual(sunHurts(beast('Pale', 'The grubble takes 20 radiant damage when it starts its turn in sunlight. While in sunlight, it has disadvantage on attack rolls.')).dmg, { dice: [], bonus: 20, type: 'radiant' });
  assert.deepEqual([burstOf(null), touchOf(null), nearOf(null), chargeOf(null), sunHurts(null)], [null, [], [], null, null]);
});

test('a mask it may put on with its reaction, and a gaze that turns to stone', () => {
  const [k] = nearOf({ n: 'Grubble', rx: [['Mask', 'When a creature the grubble can see starts its turn within 30 feet of the grubble, the grubble can wear a dreadful face. The creature must succeed on a DC 14 Wisdom saving throw or be frightened until the end of its turn.']] });
  assert.deepEqual([k.react, k.ft, k.rider.cond, k.rider.dc], [true, 30, 'frightened', 14]);
  const [g] = nearOf(beast('Stone Gaze', "If a creature starts its turn within 30 ft. of the grubble and the two of them can see each other, the grubble can force the creature to make a DC 12 Constitution saving throw if the grubble isn't incapacitated. On a failed save, the creature magically begins to turn to stone and is restrained. It must repeat the saving throw at the end of its next turn. On a success, the effect ends. On a failure, the creature is petrified until freed by magic."));
  assert.deepEqual([g.ft, g.rider.cond, g.rider.rep], [30, 'restrained', { when: 'end', n: 1, then: 'petrified' }]);
});

test('every SRD monster with one of these traits is read', () => {
  for (const m of having(/^death burst/i)) assert.ok(burstOf(m), m.n);
  for (const m of having(/^heated body/i)) assert.ok(touchOf(m).length, m.n);
  for (const m of having(/^stench/i)) assert.ok(nearOf(m).some((a) => a.rider && a.rider.cond === 'poisoned'), m.n);
  for (const m of having(/^(charge|pounce|trampling charge)\b/i)) assert.ok(chargeOf(m), m.n);
  for (const [re, id] of [[/^blood frenzy/i, 'blood-frenzy'], [/^sunlight sensitivity/i, 'sunlight'], [/^keen /i, 'keen-senses'], [/^flyby/i, 'flyby']]) {
    assert.ok(having(re).length, id);
    for (const m of having(re)) assert.ok(monsterHas(m, id), `${m.n}: ${id}`);
  }
  assert.ok(having(/^death burst/i).length > 2 && having(/^stench/i).length > 1);
});

test('a charge: the attack it is about, the extra damage, the save, the attack that follows', () => {
  const c = chargeOf(beast('Pounce', 'If the grubble moves at least 20 feet straight toward a creature and then hits it with a claw attack on the same turn, that target must succeed on a DC 13 Strength saving throw or be knocked prone. If the target is prone, the grubble can make one bite attack against it as a bonus action.'));
  assert.deepEqual([c.ft, c.with, c.rider.cond, c.then, c.dmg], [20, 'claw', 'prone', 'bite', null]);
  assert.ok(chargesWith(c, { n: 'Claws', hit: 5 }));
  assert.ok(!chargesWith(c, { n: 'Bite', hit: 5 }));
  assert.ok(!chargesWith(c, { n: 'Claw Toss', hit: 5, ranged: true }));
  const p = chargeOf(beast('Charge', 'If the grubble moves at least 10 feet straight toward a target and then hits it with a gore attack on the same turn, the target takes an extra 9 (2d8) piercing damage. If the target is a creature, it must succeed on a DC 14 Strength saving throw or be pushed up to 10 feet away and knocked prone.'));
  assert.deepEqual([p.dmg.dice, p.rider.fx], [[8, 8], [{ b: 'forcedMove', ft: 10, dir: 'away' }]]);
  assert.deepEqual([ranAt(25, 5, 20), ranAt(20, 5, 20)], [true, false]);
});

test('a save failed by 5 or more, and a second save that gets worse', () => {
  const r = saveRider('must succeed on a DC 13 Constitution saving throw or be poisoned for 1 hour. If the saving throw fails by 5 or more, the target is also unconscious while poisoned in this way. The target wakes up if it takes damage.');
  assert.deepEqual([r.cond, r.fx], ['poisoned', [{ b: 'worse', with: [{ b: 'condition', cond: 'unconscious' }] }]]);
  const g = saveRider('must make a DC 14 Constitution saving throw. If the saving throw fails by 5 or more, the creature is instantly petrified. Otherwise, a creature that fails the save begins to turn to stone and is restrained. The restrained creature must repeat the saving throw at the end of its next turn, becoming petrified on a failure or ending the effect on a success.');
  assert.deepEqual([g.cond, g.rep, g.fx[0].instead, g.fx[0].with[0].cond], ['restrained', { when: 'end', n: 1, then: 'petrified' }, true, 'petrified']);
  const [slow, stone] = raysIn('It shoots two random eye rays (d2) at a target within 60 feet. 1 Slowing: DC 13 Dexterity save or speed halved, no reactions and only an action or a bonus action for 1 minute (repeat save each turn). 2 Stone: DC 13 Dexterity save or restrained, then petrified if it fails again at the end of its next turn.').picks;
  assert.deepEqual([slow.rider.fx, slow.rider.rep], [[{ b: 'buff', look: 'sluggish' }], { when: 'end' }]);
  assert.deepEqual([stone.rider.cond, stone.rider.rep], ['restrained', { when: 'end', n: 1, then: 'petrified' }]);
  assert.equal(stone.rider.fx, undefined);
});

test('the maximum lowered, dropping to 0, swallowed whole: read from the text, and kept through a slot’s blocks', () => {
  assert.deepEqual(fxIn('its hit point maximum is reduced by an amount equal to the necrotic damage taken. The reduction lasts until the target finishes a long rest.'), [{ b: 'maxHP', dealt: true, type: 'necrotic', until: 'a long rest' }]);
  assert.deepEqual(saveRider('must succeed on a DC 13 Constitution saving throw or drop to 0 hit points.').fx, [{ b: 'kill', zero: true }]);
  const sw = hitFx('Melee Weapon Attack: +5 to hit, reach 5 ft., one target. Hit: 9 (2d8) piercing damage. The target is swallowed: blinded, restrained, and it takes 10 (3d6) acid damage at the start of each of the grubble\'s turns. If the grubble takes 20 damage or more on a single turn from a creature inside it, it must succeed on a DC 15 Constitution saving throw or regurgitate all swallowed creatures, which fall prone within 10 feet of it.');
  assert.deepEqual(sw.find((b) => b.b === 'remove'), { b: 'remove', how: 'swallowed', n: 20, dc: 15, ft: 10 });
  const who = { id: 'grubble/m:X', name: 'X', src: 'test', kind: 'monster', when: 'action', from: 'Grubble', icon: 'eye', for: 'monster' };
  for (const s of [
    { ...who, when: 'reaction', always: [{ b: 'ac', bonus: 3 }] },
    { ...who, aim: 'ally', always: [{ b: 'heal', dice: '2d8', bonus: 2 }, { b: 'end', what: 'disease, poisoned' }] },
    { ...who, always: [{ b: 'invisible', greater: true }] },
    { ...who, aim: 'foe', always: [{ b: 'save', a: 'con', dc: 12, fail: [{ b: 'condition', cond: 'restrained' }, { b: 'buff', look: 'sluggish' }, { b: 'worse', with: [{ b: 'condition', cond: 'paralyzed' }] }, { b: 'kill', zero: true }, { b: 'maxHP', dice: '3d6', until: 'a long rest' }, { b: 'save.repeat', then: 'petrified', lasts: 86400 }] }] },
  ]) {
    assert.deepEqual(checkBlocks(s), []);
    assert.equal(statusOf(s), 'full', JSON.stringify(notesOf(s)));
    assert.deepEqual(fromRules({ ...who, when: s.when, rules: rulesOf(s) }), s);
  }
  assert.ok(checkBlocks({ ...who, always: [{ b: 'buff', look: 'sluggish' }, { b: 'worse', with: [{ b: 'condition', cond: 'nonsense' }] }] }).length);
});

test('a lowered maximum: hit points follow it, it can kill, and it comes back', () => {
  const t = { id: 'a', k: 'm', hp: 30, hpMax: 40, cond: [] };
  const put = (o, r) => ({ ...o, ...r.fields });
  const a = put(t, lowerMaxHp(t, { amount: 15 }));
  assert.deepEqual([a.hpMax, a.hp, a.mxd, a.cond], [25, 25, 15, ['lifedrain']]);
  const b = put(a, lowerMaxHp(a, { amount: 5, lasts: true }));
  assert.deepEqual([b.hpMax, b.mxd, b.mxk], [20, 20, 5]);
  const rested = put(b, restoreMaxHp(b, { rest: true }));
  assert.deepEqual([rested.hpMax, rested.hp, rested.mxd, rested.cond], [35, 20, 5, ['lifedrain']], 'a clay golem’s stays');
  const back = put(rested, removeCondition(rested, { cond: 'lifedrain' }));
  assert.deepEqual([back.hpMax, back.mxd, back.cond], [40, undefined, []]);
  const typed = put(a, setMaxHp(a, { hpMax: 50 }));
  assert.deepEqual([typed.hpMax, typed.mxd, typed.cond], [50, undefined, []]);
  const gone = put(t, lowerMaxHp(t, { amount: 99 }));
  assert.ok(gone.cond.includes('dead') && gone.hp === 0);
  assert.deepEqual(endable({ ...a }, endWords('exhaustion, hit point maximum')).map((x) => x.cs), [['lifedrain']]);
});

test('slowed: half speed and no reactions, but only the spell takes AC; frenzy and sunlight on the roll', () => {
  for (const c of ['slowed', 'sluggish']) {
    assert.ok(slowedDown({ cond: [c] }));
    assert.ok(!canReact({ cond: [c] }, 0));
  }
  assert.ok(canReact({ cond: [] }, 0));
  assert.equal(fxSpeed({ cond: ['sluggish'] }, 30), 15);
  assert.ok(FX.get('lifedrain') && FX.get('swallowed'));
  const t = { cond: [] };
  assert.equal(attackMods({ cond: [], frenzy: true }, t, { rng: 5 }, 5).adv, 1);
  assert.equal(attackMods({ cond: [], frenzy: true }, t, { rng: 60, ranged: true }, 30).adv, 0);
  assert.equal(attackMods({ cond: [], sun: true }, t, { rng: 5 }, 5).adv, -1);
});
