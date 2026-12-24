// Teleports, ending an effect, bringing back, hit points left, what hurts whoever hits it, a ward hurt first, death saves
// with a bonus: what the readers make of the blocks, and the pure rules under the DM's table.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { applyDamage } from '../../src/game/creature.js';
import { FX, fxEndsBy, fxFullHeal, fxRetaliate, registerFx } from '../../src/rules/blocks/fx.js';
import { rulesOf } from '../../src/rules/blocks/read.js';
import { deathSave } from '../../src/rules/character.js';
import { endWords, endable, knownEnds } from '../../src/rules/endable.js';
import { itemAct, itemReads } from '../../src/rules/item-act.js';

const read = (n) => JSON.parse(readFileSync(new URL(`../../src/rules/slots/${n}.slots.json`, import.meta.url), 'utf8')).slots;
const MAIN = new Map(read('main').map((s) => [s.id, s]));
const ITEMS = new Map(read('items').map((s) => [s.id, s]));
const rules = (id) => rulesOf(MAIN.get('spell.' + id));
registerFx([...MAIN.values(), ...ITEMS.values()]);

test('spells say what the table does at once', () => {
  assert.deepEqual(rules('misty-step').tele, { ft: 30, who: 'self', on: 'always' });
  assert.deepEqual(rules('revivify').back, { how: 'return to life' });
  assert.equal(rules('spare-the-dying').back.how, 'stabilise');
  assert.equal(rules('true-resurrection').back.full, 1);
  assert.deepEqual(rules('sleep').pool, { dice: [8, 8, 8, 8, 8], up: [8, 8], not: ['undead', 'immune to charmed', 'unconscious'] });
  assert.ok(rules('sleep').wakes);
  assert.deepEqual(rules('divine-word').under.map((l) => l.below), [20, 30, 40, 50], 'the lowest limit first');
  assert.deepEqual([rules('power-word-stun').gate, rules('power-word-stun').cond], [150, 'stunned']);
  assert.deepEqual(rules('dispel-magic').ends, [{ what: ['spell'], on: 'always' }]);
  assert.equal(rules('counterspell').counters, 60);
});

test('the words of an end block', () => {
  assert.deepEqual(endWords('blinded, deafened and any diseases'), ['blinded', 'deafened', 'disease']);
  assert.equal(knownEnds('charmed or frightened'), true);
  assert.equal(knownEnds('one memory'), false);
});

test('what is on a creature that a spell can end', () => {
  const caster = { id: 'c', ccId: 'k1', ccSp: 'Hold Person', ccL: 4 };
  const t = { id: 'a', cond: ['paralyzed', 'poisoned', 'blessed', 'concentrating', 'noheal'], cc: { paralyzed: 'k1' } };
  const all = (what) => endable(t, what, { tokens: [caster, t], levelOf: (n) => ({ Bless: 1 })[n] });
  assert.deepEqual(all(['spell']).map((e) => [e.n, e.lvl]), [['Hold Person', 4], ['Bless', 1]], 'poison came from no spell');
  assert.deepEqual(all(['poisoned', 'paralyzed']).map((e) => e.cs), [['paralyzed'], ['poisoned']]);
  assert.deepEqual(all(['curse']).map((e) => e.cs), [['noheal']], 'a mummy’s rot');
  assert.deepEqual(endable({ id: 'b', cond: ['exhaustion'], exh: 2 }, ['exhaustion']).length, 1);
  assert.deepEqual(endable({ id: 'b', cond: [] }, ['spell']), []);
});

test('a ward is hurt first; what it can’t take goes on to the creature', () => {
  const t = { k: 'm', hp: 20, hpMax: 20, thp: 0, cond: [], aw: 8 };
  const part = applyDamage(t, { amount: 5 });
  assert.deepEqual([part.fields.aw, part.info.soak, part.info.lost, part.fields.hp], [3, 5, 0, undefined]);
  const through = applyDamage(t, { amount: 12 });
  assert.deepEqual([through.fields.aw, through.info.soak, through.fields.hp], [0, 8, 16]);
  assert.equal(applyDamage({ ...t, aw: 0 }, { amount: 5 }).fields.hp, 15);
});

test('hits back, heals in full, ends with healing', () => {
  const shield = fxRetaliate({ cond: ['fshield.warm'] });
  assert.equal(shield.length, 1);
  assert.deepEqual([shield[0].b.dice, shield[0].b.type], ['2d8', 'fire'], 'the warm one burns (and keeps the cold out)');
  assert.deepEqual(fxRetaliate({ cond: ['blessed'] }), []);
  assert.equal(fxFullHeal({ cond: ['beaconofhope_a'] }), true);
  assert.equal(!!fxFullHeal({ cond: [] }), false);
  assert.deepEqual(fxEndsBy({ cond: ['caltropped'] }, 'healed'), ['caltropped']);
  assert.ok(FX.get('arcward'));
});

test('a death save counts what is added; a natural 1 and 20 go by the die', () => {
  assert.deepEqual(deathSave([0, 0], 8, 11).ds, [1, 0]);
  assert.deepEqual(deathSave([0, 0], 8).ds, [0, 1]);
  assert.deepEqual(deathSave([0, 0], 1, 12).ds, [0, 2]);
  assert.equal(deathSave([0, 0], 20, 20).outcome, 'up');
});

test('caltrops, ball bearings and a hunting trap are placed, with every block read', () => {
  for (const id of ['caltrops', 'ball-bearings', 'hunting-trap']) {
    const s = ITEMS.get('item.' + id);
    assert.ok(itemAct(s), id + ' acts');
    const zone = s.always.find((b) => b.b === 'zone');
    for (const b of zone.enter) assert.ok(itemReads(s, b, 'always.enter'), id);
  }
});
