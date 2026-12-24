// TM1.40.1: pushes stop at walls and closed doors, a monster heals by the damage that landed, a successful save makes a
// creature immune to it for a day, and puddings split.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { pushEnd } from '../../src/rules/push.js';
import { wallStops } from '../../src/rules/space/path.js';
import { drainable, drained, immuneAfter, immuneNoMore, immuneNow, immuneTo, nextName, splitInto } from '../../src/rules/mon-after.js';
import { sizeRank } from '../../src/rules/effects.js';
import { rulesOf } from '../../src/rules/blocks/read.js';
import { fromRules } from '../../src/rules/blocks/convert.js';
import { checkBlocks, statusOf } from '../../src/rules/blocks/index.js';

const MON = JSON.parse(readFileSync(new URL('../../src/rules/slots/monster.slots.json', import.meta.url), 'utf8')).slots;
const slot = (id) => MON.find((s) => s.id === id);

/** An empty 10 × 10 level; `walls`: [edge, x, y] with 'v' the left edge of a square, 'h' its top edge, 'd' one through it. */
function level(...walls) {
  const g = { cols: 10, rows: 10, eh: new Uint8Array(110), ev: new Uint8Array(110), slant: new Uint8Array(100) };
  for (const [k, x, y] of walls) {
    if (k === 'v') g.ev[y * 11 + x] = 1;
    else if (k === 'h') g.eh[y * 10 + x] = 1;
    else g.slant[y * 10 + x] = 1;
  }
  return g;
}
const at = (x, y, sz = 1) => ({ x: (x + sz / 2) * 60, y: (y + sz / 2) * 60, sz });
const go = (grid, from, tgt, n, more) => pushEnd(from, tgt, n, { cell: 60, cols: 10, rows: 10, solid: () => false, wall: (x, y, dx, dy) => wallStops(grid, tgt.sz, x, y, dx, dy), ...more }).moved;

test('a push stops at a wall on the squares’ edge, whichever way it goes', () => {
  assert.equal(go(level(), at(2, 5), at(3, 5), 3), 3, 'nothing there');
  assert.equal(go(level(['v', 5, 5]), at(2, 5), at(3, 5), 3), 1, 'a wall on the right of the next square');
  assert.equal(go(level(['v', 4, 5]), at(2, 5), at(3, 5), 3), 0, 'already against it');
  assert.equal(go(level(['v', 3, 5]), at(5, 5), at(4, 5), 3), 1, 'to the left');
  assert.equal(go(level(['h', 5, 7]), at(5, 4), at(5, 5), 3), 1, 'down');
  assert.equal(go(level(['h', 5, 4]), at(5, 7), at(5, 5), 3), 1, 'up');
  assert.equal(go(level(['d', 5, 5]), at(2, 5), at(3, 5), 3), 1, 'a diagonal wall');
  assert.equal(go(level(['v', 4, 6]), at(2, 5), at(3, 5), 3), 3, 'a wall one row over isn’t in the way');
});
test('a push: a wall’s end at a corner, a Large creature, a pull', () => {
  assert.equal(go(level(['v', 5, 5]), at(3, 4), at(4, 5), 2), 0, 'not slipping past the end of a wall');
  assert.equal(go(level(['v', 6, 6]), at(1, 5), at(3, 5, 2), 3), 1, 'stopped by a wall in front of either of its squares');
  assert.equal(go(level(['v', 4, 5]), at(1, 5), at(6, 5), 9, { toward: true }), 2, 'a pull stops at it too');
  assert.equal(go(level(), at(5, 5), at(5, 5), 2), 0, 'on the same spot there is no way to go');
});

test('healing by the damage dealt: its own type, what really landed, a critical hit’s second dice', () => {
  const bite = [{ dice: [6], bonus: 4, type: 'piercing' }, { dice: [6, 6, 6], bonus: 0, type: 'necrotic' }];
  assert.equal(drainable(bite, [5, 1, 2, 3], 'necrotic'), 6);
  assert.equal(drainable(bite, [5, 1, 2, 3], ''), 15);
  assert.equal(drainable(bite, [5, 1, 2, 3, 6, 4, 4, 4], 'necrotic', 4), 18);
  assert.equal(drained(6, 15, 15), 6);
  assert.equal(drained(6, 15, 7), 2, 'halved: 6 × 7 / 15');
  assert.equal(drained(6, 15, 0), 0);
  assert.equal(drained(21, 21, 21, true), 10, 'half of it');
});

test('immune after a success: that monster only, its own kind for a mummy, until the time is up', () => {
  const dragon = { id: 'a', mon: 'Adult Red Dragon' };
  const other = { id: 'b', mon: 'Adult Red Dragon' };
  const had = immuneAfter([], dragon, 'Frightful Presence', { dur: 86400 }, 100);
  assert.ok(immuneTo(had, dragon, 'Frightful Presence', 200));
  assert.ok(!immuneTo(had, other, 'Frightful Presence', 200), 'another dragon');
  assert.ok(!immuneTo(had, dragon, 'Fire Breath (Recharge 5–6)', 200), 'another action');
  assert.ok(!immuneTo(had, dragon, 'Frightful Presence', 86500), 'a day later');
  const gaze = immuneAfter(had, { id: 'l', mon: 'Lich' }, 'Frightening Gaze (Costs 2 Actions)', {}, 100);
  assert.equal(gaze.length, 2);
  assert.ok(immuneTo(gaze, { id: 'l' }, 'Frightening Gaze', 200), 'the bracket doesn’t matter');
  const lord = immuneAfter([], { id: 'm', mon: 'Mummy Lord' }, 'Dreadful Glare', { of: 'Mummy; Mummy Lord' }, 0);
  assert.ok(immuneTo(lord, { id: 'x', mon: 'Mummy' }, 'Dreadful Glare', 5));
  const mummy = immuneAfter([], { id: 'm', mon: 'Mummy' }, 'Dreadful Glare', { of: 'Mummy' }, 0);
  assert.ok(!immuneTo(mummy, { id: 'x', mon: 'Mummy Lord' }, 'Dreadful Glare', 5), 'not a lord’s');
});
test('immune once the effect ends: not before, and not when the save is rolled again', () => {
  const lich = { id: 'l', mon: 'Lich' };
  const had = immuneAfter([], lich, 'Gaze', { dur: 600, over: true }, 0, 'frightened');
  assert.ok(!immuneTo(immuneNow(had, ['frightened'], 50), lich, 'Gaze', 50));
  const over = immuneNow(had, ['prone'], 100);
  assert.ok(immuneTo(over, lich, 'Gaze', 699) && !immuneTo(over, lich, 'Gaze', 701));
  assert.deepEqual(immuneNoMore(had, 'l'), []);
  assert.equal(immuneNoMore(over, 'l').length, 1, 'what already started stays');
});

test('a pudding splits: half the hit points, a size smaller, until it is Small or nearly gone', () => {
  const b = slot('black-pudding/r:Split').always[0];
  assert.deepEqual(splitInto(b, { hp: 85, rank: 3 }, ['slashing']), { hp: 42, sz: 1 });
  assert.deepEqual(splitInto(b, { hp: 42, rank: 2 }, ['lightning']), { hp: 21, sz: 1 }, 'Medium to Small');
  assert.equal(splitInto(b, { hp: 21, rank: 1 }, ['slashing']), null, 'Small');
  assert.equal(splitInto(b, { hp: 9, rank: 3 }, ['slashing']), null);
  assert.equal(splitInto(b, { hp: 85, rank: 3 }, ['bludgeoning', 'fire']), null);
  assert.equal(sizeRank({ mon: 'p', spl: 1, sz: 1 }, { m: { p: { z: 'L' } } }), 2);
  assert.equal(nextName('Ochre Jelly', ['Ochre Jelly', 'Goblin 7']), 'Ochre Jelly 2');
  assert.equal(nextName('Ochre Jelly 2', ['Ochre Jelly', 'Ochre Jelly 2', 'Ochre Jelly 5']), 'Ochre Jelly 6');
});

test('the slots say it: read, written back, and nothing left as a note', () => {
  assert.deepEqual(rulesOf(slot('vampire-spawn/m:Bite')).drain, { type: 'necrotic', half: false });
  assert.deepEqual(rulesOf(slot('adult-red-dragon/m:Frightful Presence')).rider.pass, [{ b: 'immune', dur: 86400, over: true }]);
  assert.equal(rulesOf(slot('bulette/m:Deadly Leap')).rider.pass[0].stuck, 'prone');
  assert.equal(rulesOf(slot('gelatinous-cube/m:Engulf')).rider.pass[0].ft, 5);
  assert.equal(statusOf(slot('ochre-jelly/r:Split')), 'full');
  for (const id of ['adult-red-dragon/m:Frightful Presence', 'aboleth/l:Psychic Drain (Costs 2 Actions)', 'mummy/m:Dreadful Glare']) {
    const s = slot(id);
    assert.deepEqual(rulesOf(fromRules({ ...s, rules: rulesOf(s) })), rulesOf(s), id);
    assert.deepEqual(checkBlocks(s), [], id);
  }
  const left = MON.filter((s) => JSON.stringify(s).match(/immune (?:to (?:this|the glare)[^"]*)?for 24 hours|regains HP equal/i)).map((s) => s.id);
  assert.deepEqual(left, []);
});
