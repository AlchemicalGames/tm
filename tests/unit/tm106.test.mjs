// TM1.0.6: a monster's damage after a save belongs to the rider (not the hit); alternate damage; Multiattack chains
// (Frightful Presence first, a Hydra's heads); big creatures in areas (every square they fill); upcasting read from the
// text (False Life, Wall of Ice); Archdruid's unlimited Wild Shape; the new network messages (reactions, death saves).
import '../helpers/classes.mjs'; // TM1.13.0: the class features are slots (loaded lazily in the browser)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { damageParts, multiChain, multiFirst } from '../../src/rules/monsters.js';
import { resourcesOf } from '../../src/rules/actions.js';
import { saveRider } from '../../src/rules/mon-fx.js';
import { squaresOf } from '../../src/rules/effects.js';
import { upcastOf, scaledDamage, spellInfo } from '../../src/rules/targeting.js';
import { loadSpells } from '../../src/rules/srd/load.js';
import { unpack } from '../../src/rules/srd/unpack.js';
import { SRD_GZ } from '../../src/rules/srd/monsters-data.js';
import { validate } from '../../src/net/schema.js';

const MON = (await unpack(SRD_GZ)).m;
const spells = await loadSpells();
const act = (k, n) => MON[k].ac2.find(([a]) => a.startsWith(n))[1];
const names = (k) => MON[k].ac2.map(([n]) => n);

test('A7: poison after a save is the rider’s, not the hit’s (Giant Spider); it poisons only at 0 HP', () => {
  const bite = act('giant-spider', 'Bite');
  assert.deepEqual([...damageParts(bite)], [{ dice: [8], bonus: 3, type: 'piercing' }], 'the hit is 1d8 + 3 piercing only');
  const r = saveRider(bite);
  assert.equal(r.dc, 11);
  assert.equal(r.a, 'con');
  assert.deepEqual(r.dmg[0].dice, [8, 8], '2d8 poison on the save');
  assert.equal(r.half, true);
  assert.equal(r.at0, 'poisoned', 'poisoned only while at 0 HP');
});

test('C6: a hit with two damage types keeps both (Azer: bludgeoning plus fire)', () => {
  assert.deepEqual(damageParts(act('azer', 'Warhammer')).map((p) => p.type), ['bludgeoning', 'fire']);
});

test('3.9: alternate damage ("or 1d8 + 1 if used with two hands") is offered beside the usual one', () => {
  const p = damageParts(act('guard', 'Spear'));
  assert.deepEqual(p[0].dice, [6]);
  assert.equal(p.alts.length, 1);
  assert.deepEqual(p.alts[0].part.dice, [8]);
  assert.match(p.alts[0].when, /two hands/);
});

test('N14: an adult red dragon’s Multiattack offers Frightful Presence first; a Hydra bites once per head', () => {
  const t = act('adult-red-dragon', 'Multiattack');
  assert.equal(multiFirst(t, names('adult-red-dragon')), 'Frightful Presence');
  assert.deepEqual(multiChain(t, names('adult-red-dragon')), [{ n: 'Bite', times: 1 }, { n: 'Claw', times: 2 }]);
  assert.deepEqual(multiChain(act('hydra', 'Multiattack'), names('hydra')), [{ n: 'Bite', times: 5, heads: 1 }]);
});

test('Q3: a big creature is in an area if any square it fills is (a Large token fills four)', () => {
  assert.deepEqual(squaresOf({ x: 120, y: 120, sz: 2 }, 60), ['1,1', '1,2', '2,1', '2,2']);
  assert.deepEqual(squaresOf({ x: 90, y: 90, sz: 1 }, 60), ['1,1']);
});

test('C11: False Life gives 5 more temporary HP per slot level; Wall of Ice 2d6 more damage', () => {
  const fl = spells.find((s) => s.n === 'False Life');
  assert.deepEqual(upcastOf(fl.higher, 1), { dice: [], add: 5, per: 'temp', from: 1 });
  const wi = spells.find((s) => s.n === 'Wall of Ice');
  const I = spellInfo({ n: wi.n, lvl: wi.lvl }, wi, null);
  assert.equal(scaledDamage(I, 6, 11).dice.length, 10);
  assert.equal(scaledDamage(I, 8, 15).dice.length, 14, '10d6 + 2d6 per level above 6th');
});

test('C13: Archdruid’s Wild Shape and a level-20 barbarian’s Rage are unlimited (shown as ∞)', () => {
  const res = (cls, lvl, id) => resourcesOf({ cls: `${cls} ${lvl}`, lvl, ab: {} }).find((r) => r.id === id).max;
  assert.equal(res('Druid', 19, 'ws'), 2);
  assert.equal(res('Druid', 20, 'ws'), 99);
  assert.equal(res('Barbarian', 20, 'rage'), 99);
});

test('reactions answered with a roll id, death save prompts and resent contests pass the schema', () => {
  assert.ok(validate('up', { t: 'act', k: 'react', c: 'shield', rid: 'r1', on: true, n: 3 }));
  assert.ok(validate('down', { t: 'prompt', kind: 'death', id: 'a', nm: 'B' }));
  assert.ok(validate('down', { t: 'prompt', kind: 'uncanny', id: 'a', nm: 'B', n: 12, rid: 'r9' }));
  assert.ok(validate('down', { t: 'contest', sid: 's1', why: 'Goblin tries to grapple you', opts: ['athletics'] }));
});
