// The rules under lasting areas: what an area gets to past walls, going into one on the way, once a turn, and what the
// slots of area spells say about choosing, spreading and moving.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { reached, stepsIn, touching, wentIn } from '../../src/rules/space/area-reach.js';
import { firstTime, turnOf } from '../../src/rules/combat/once.js';

const C = 60;
const box = (x0, y0, x1, y1) => {
  const out = new Set();
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.add(x + ',' + y);
  return out;
};
// a wall between columns 2 and 3, on rows 0 to 3
const wall = (x, y, dx) => y <= 3 && ((x === 2 && dx === 1) || (x === 3 && dx === -1));

test('a wall stops an area in straight lines; a gas goes round its end, and only through the squares of the area', () => {
  const cells = box(0, 0, 5, 5);
  const straight = reached([[1, 1]], cells, C, wall);
  assert.ok(straight.has('2,1') && !straight.has('3,1') && !straight.has('5,0'));
  const gas = reached([[1, 1]], cells, C, wall, true);
  assert.ok(gas.has('3,1'), 'round the end of the wall');
  assert.ok(!reached([[1, 1]], box(0, 0, 5, 3), C, wall, true).has('3,1'), 'the area ends before the wall does');
  assert.equal(reached([[1, 1]], cells, C, () => false).size, 36, 'nothing in the way: all of it');
});
test('a corner touches four squares, an edge two, a middle one', () => {
  assert.deepEqual([touching({ x: 60, y: 60 }, C).length, touching({ x: 60, y: 30 }, C).length, touching({ x: 30, y: 30 }, C).length], [4, 2, 1]);
});
test('running through an area is going into it; walking about inside is not', () => {
  const inside = ([x]) => x >= 2 && x <= 3;
  const way = [0, 1, 2, 3, 4, 5].map((x) => [x, 0]);
  assert.ok(wentIn(way, inside));
  assert.equal(stepsIn(way, inside), 2);
  assert.ok(!wentIn([[2, 0], [3, 0]], inside));
  assert.ok(wentIn([[2, 0], [1, 0], [2, 0]], inside), 'out and in again');
  assert.ok(!wentIn([], inside));
});
test('once a turn: again on the next one; the last turn of a round; outside a fight again after six seconds', () => {
  const CB = { on: true, started: true, round: 2, pos: 0, ord: [{ id: 'a' }, { id: 'b' }] };
  assert.equal(turnOf(CB), '2:a');
  assert.equal(turnOf(CB, 'b'), '1:b', 'b ended the round before');
  assert.equal(turnOf({ ...CB, on: false }), '');
  const marks = {};
  const at = { clock: 0, real: 1e6 };
  assert.ok(firstTime(marks, 'z', '2:a', at));
  assert.ok(!firstTime(marks, 'z', '2:a', at));
  assert.ok(firstTime(marks, 'z', '2:b', at));
  assert.ok(firstTime(marks, 'z', '', at), 'the fight is over');
  assert.ok(!firstTime(marks, 'z', '', { clock: 3, real: 1e6 + 3000 }));
  assert.ok(firstTime(marks, 'z', '', { clock: 9, real: 1e6 + 3000 }), 'the DM moved the clock on');
  assert.ok(firstTime(marks, 'z', '', { clock: 9, real: 1e6 + 9001 }), 'or time went by');
});
test('the slots of area spells say who may be chosen, what goes round corners and what moving costs', () => {
  const raw = JSON.parse(readFileSync(new URL('../../src/rules/slots/main.slots.json', import.meta.url), 'utf8'));
  const L = Array.isArray(raw) ? raw : raw.slots;
  const S = (n) => L.find((s) => s.name === n && s.for === 'spell');
  const block = (n, b) => S(n).always.find((x) => x.b === b);
  assert.equal(S('Slow').area.pick, 6);
  assert.ok(S('Divine Word').area.pick >= 12);
  assert.deepEqual([S('Acid Splash').roll.max, S('Acid Splash').roll.near], [2, 5]);
  assert.ok(S('Compulsion').roll.max >= 12);
  assert.equal(S('Plane Shift').roll.max, 1);
  for (const n of ['Fireball', 'Fog Cloud', 'Cloudkill', 'Stinking Cloud']) assert.equal(S(n).area.spreads, 1, n);
  assert.equal(block('Moonbeam', 'proxy').when, 'action');
  assert.equal(block('Flaming Sphere', 'proxy').when, 'bonus');
  assert.equal(block('Flaming Sphere', 'zone').onto, true);
});
