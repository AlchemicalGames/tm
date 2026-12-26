// The rules under moving: the way walked and its feet, reach left on the way, squeezing and crawling, speeds, pushes and
// held creatures, walls that stop a step but not a shot.
import test from 'node:test';
import assert from 'node:assert/strict';
import { feetAlong, feetApart, joinLegs, straightWay } from '../../src/rules/space/way.js';
import { findPath, gridWith, groundOf, wallStops } from '../../src/rules/space/path.js';
import { cameAlong, clearLine, leftAlong } from '../../src/rules/combat/opportunity.js';
import { heldPlace, pushEnd } from '../../src/rules/push.js';
import { heldStill, speedIn, speedLeft } from '../../src/rules/speed.js';
import { movementLeft, splitAt } from '../../src/apps/table/move-limit.js';
import { FACTS } from '../../src/engine/room-facts.js';

const C = 60;
const p = (x, y) => [x * C + 30, y * C + 30];
const at = (x, y, o = {}) => ({ id: 't', x: x * C + (o.sz === 2 ? 60 : 30), y: y * C + (o.sz === 2 ? 60 : 30), sz: 1, ...o });

test('feet between two creatures and along a way, with every second diagonal at 10 ft when the table plays so', () => {
  assert.equal(feetApart(at(0, 0), at(1, 1), C), 5);
  assert.equal(feetApart(at(0, 0), at(4, 4), C), 20);
  assert.equal(feetApart(at(0, 0), at(4, 4), C, true), 30);
  assert.equal(feetApart(at(0, 0), at(5, 1), C, true), 25);
  assert.equal(feetApart(at(0, 0, { sz: 2 }), at(2, 0), C), 5, 'beside a Large one');
  assert.equal(feetApart(at(0, 0, { sz: 2 }), at(3, 0), C), 10);
  assert.equal(feetApart(at(3, 3), at(3, 3), C), 5, 'on the same square');
  const way = straightWay(p(0, 0), p(3, 3));
  assert.deepEqual(way, [p(0, 0), p(1, 1), p(2, 2), p(3, 3)]);
  assert.deepEqual([feetAlong(way), feetAlong(way, { alt: true }), feetAlong(way, { crawl: true })], [15, 20, 30]);
  const rough = (q) => (q[0] === p(2, 2)[0] ? 2 : 1);
  assert.deepEqual([feetAlong(way, { rough }), feetAlong(way, { rough, crawl: true })], [20, 35], 'rough ground on a straight line');
  assert.deepEqual(straightWay([60, 60], [90, 90]), [[60, 60]], 'half a square, when its size changes, is no step');
});
test('several drops between two looks join up into one way; one that leads elsewhere does not', () => {
  const a = { lv: 0, each: [p(0, 0), p(1, 0)], ft: 5 };
  const b = { lv: 0, each: [p(1, 0), p(1, 1), p(1, 2)], ft: 20 };
  assert.deepEqual(joinLegs([a, b], 0, p(0, 0), p(1, 2)), { each: [p(0, 0), p(1, 0), p(1, 1), p(1, 2)], ft: 25 });
  assert.equal(joinLegs([a, b], 0, p(1, 0), p(1, 2)).ft, 20, 'only the last');
  assert.equal(joinLegs([a, b], 0, p(5, 5), p(1, 2)), null);
  assert.equal(joinLegs([a, b], 1, p(0, 0), p(1, 2)), null, 'another level');
});
test('running past an enemy leaves its reach though the move begins and ends outside it', () => {
  const goblin = at(5, 1);
  const past = straightWay(p(3, 2), p(8, 2));
  const left = leftAlong(goblin, at(3, 2), past, 5, C);
  assert.equal(left.ft, 5);
  assert.deepEqual([left.at.x, left.at.y], p(6, 2), 'where it was struck at');
  assert.equal(leftAlong(goblin, at(3, 2), past.slice(0, 4), 5, C), null, 'still beside it');
  assert.equal(leftAlong(goblin, at(3, 2), past, 5, C, { clear: () => false }), null, 'a wall between');
  assert.equal(cameAlong(goblin, at(3, 2), past, 5, C), true);
  assert.equal(cameAlong(goblin, at(4, 2), straightWay(p(4, 2), p(6, 2)), 5, C), false, 'it was in reach all along');
});

/** An open level; `walls`: wall stamps' facts are the real ones. */
const level = (cols, rows, objects = [], terrain = {}) => gridWith(groundOf({ cols, rows, bg: 'grass', terrain, objects }, FACTS), new Set(), new Set());
const rock = (list) => Object.fromEntries(list.map(([x, y]) => [x + ',' + y, 'solid']));
test('a Large creature squeezes through a gap one square wide at double cost; its open way costs the same as ever', () => {
  const wall = [];
  for (let y = 0; y < 8; y++) if (y !== 3) wall.push([4, y]);
  const grid = level(10, 8, [], rock(wall));
  const to = [8 * C, 4 * C];
  const r = findPath(grid, [2 * C, 4 * C], to, { size: 2 });
  assert.ok(r && r.squeeze, 'it gets through');
  assert.ok(r.ft > 30, `the narrow part costs double (${r.ft} ft)`);
  const open = findPath(level(10, 8), [2 * C, 4 * C], to, { size: 2 });
  assert.deepEqual([open.ft, !!open.squeeze], [30, false]);
  const shut = level(10, 8, [], rock([...wall, [4, 3]]));
  assert.equal(findPath(shut, [2 * C, 4 * C], to, { size: 2 }), null);
});
test('crawling costs a foot more for each foot, on rough ground too', () => {
  assert.equal(findPath(level(8, 3), p(0, 1), p(2, 1), { size: 1, crawl: true }).ft, 20);
  const mud = { '1,0': 'mud', '1,1': 'mud', '1,2': 'mud' };
  assert.equal(findPath(level(8, 3, [], mud), p(0, 1), p(2, 1), { size: 1, crawl: true }).ft, 25, '15 for the mud, 10 after it');
});
test('a wall stops a step and a shot, a window only the step', () => {
  const grid = level(6, 3);
  grid.ev[1 * 7 + 2] = 1; // the left edge of square 2,1
  grid.ev[1 * 7 + 4] = 2; // a window on the left edge of 4,1
  assert.equal(wallStops(grid, 1, 1, 1, 1, 0), true);
  assert.equal(wallStops(grid, 1, 1, 1, 1, 0, true), true);
  assert.equal(wallStops(grid, 1, 3, 1, 1, 0), true);
  assert.equal(wallStops(grid, 1, 3, 1, 1, 0, true), false);
  const sight = (x, y, dx, dy) => wallStops(grid, 1, x, y, dx, dy, true);
  assert.equal(clearLine(at(2, 1), at(5, 1), C, sight), true, 'through the window');
  assert.equal(clearLine(at(0, 1), at(3, 1), C, sight), false, 'the wall');
  assert.equal(clearLine(at(0, 0), at(5, 0), C, sight), true, 'past it');
});
test('the lines across the board that no wall crosses are clear both ways', () => {
  const none = () => false;
  for (const [a, b] of [[at(0, 0), at(7, 3)], [at(5, 6), at(1, 0)], [at(2, 2), at(2, 2)], [at(0, 0, { sz: 2 }), at(6, 1)]]) assert.equal(clearLine(a, b, C, none) && clearLine(b, a, C, none), true);
});
test('speeds: the farther of walking and flying, by name; nothing while held; unknown is no limit, 0 is one', () => {
  assert.deepEqual(speedIn('30 ft., climb 20 ft.'), { ft: 30, by: '' });
  assert.deepEqual(speedIn('0 ft., fly 50 ft. (hover)'), { ft: 50, by: 'flying' });
  assert.deepEqual(speedIn('10 ft., fly 60 ft.'), { ft: 60, by: 'flying' });
  assert.deepEqual(speedIn('0 ft., swim 40 ft.'), { ft: 40, by: 'swimming' }, 'one that does neither: the best it has');
  assert.equal(speedIn(''), null);
  assert.equal(heldStill({ cond: ['prone', 'grappled'] }), 'grappled');
  assert.equal(speedLeft({ cond: ['restrained'] }, 30), 0);
  assert.equal(movementLeft({ id: 'a' }, { m: {} }, null), null);
  assert.equal(movementLeft({ id: 'a', spd: 30, cond: ['grappled'] }, { m: {} }, null), 0);
  const cells = [p(0, 0), p(1, 0), p(2, 0)];
  assert.equal(splitAt(cells, [0, 5, 10], null), null);
  assert.deepEqual(splitAt(cells, [0, 5, 10], 0), { within: [p(0, 0), p(0, 0)], beyond: [p(0, 0), p(2, 0)], over: 10 });
});
test('a push keeps the whole creature on the map', () => {
  const go = (tgt, from) => pushEnd(from, tgt, 2, { cell: C, cols: 10, rows: 10, solid: () => false });
  assert.equal(go(at(0, 4, { sz: 2 }), at(2, 4)).moved, 0, 'an ogre at the edge');
  assert.equal(go(at(1, 4, { sz: 2 }), at(3, 4)).moved, 1);
  assert.equal(go(at(1, 4), at(2, 4)).moved, 1, 'a Medium one as before');
});
test('a held creature keeps its side of the holder, else trails behind, and never leaves the map or enters rock', () => {
  const board = (rocks = [], walls = () => false) => ({ cell: C, cols: 10, rows: 10, open: (a, b) => !walls(a, b), free: (t) => !rocks.includes(`${Math.floor(t.x / C)},${Math.floor(t.y / C)}`) });
  const sq = (r) => r && [Math.floor(r.x / C), Math.floor(r.y / C)];
  const move = (from, to, held, b) => sq(heldPlace(at(...to), at(...held, { id: 'g' }), at(...from), straightWay(p(...from), p(...to)), b));
  assert.deepEqual(move([3, 3], [6, 3], [2, 3], board()), [5, 3]);
  assert.deepEqual(move([1, 3], [0, 3], [0, 3], board()), [1, 3], 'the edge: it trails behind');
  assert.deepEqual(move([3, 3], [6, 3], [3, 2], board(['6,2'])), [5, 3], 'rock where it would be');
  assert.deepEqual(move([1, 3], [0, 3], [0, 3], board(['1,3'])).length, 2, 'some free square beside');
  assert.equal(move([1, 1], [0, 0], [2, 1], board(['1,0', '1,1', '0,1'])), null, 'nowhere');
  const big = heldPlace(at(5, 3, { sz: 2 }), at(4, 3, { id: 'g' }), at(5, 3, { sz: 2 }), [], board());
  assert.deepEqual(sq(big), [4, 3], 'beside a Large holder');
});
