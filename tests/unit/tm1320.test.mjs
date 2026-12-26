// Rooms, sight and paths as pure modules (src/rules/space/): small made-up levels, and the incremental answers against
// the same thing worked out from nothing.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { seededRandom } from '../../src/core/random.js';
import { edgesOf } from '../../src/rules/space/edges.js';
import { findPath, gridWith, groundOf } from '../../src/rules/space/path.js';
import { roomAt, roomsAround } from '../../src/rules/space/room-at.js';
import { roofPieces } from '../../src/rules/space/roof-shape.js';
import { buildRooms } from '../../src/rules/space/rooms.js';
import { seenRooms } from '../../src/rules/space/sight.js';
import { changedAreas, shownNow, touches } from '../../src/viewer/what-changed.js';

const stamps = {
  wall: { w: 1, h: 0.3, wall: true }, fence: { w: 1, h: 0.2, wall: true }, door: { w: 1, h: 0.3 }, windowwall: { w: 1, h: 0.3, wall: true },
  table: { w: 1, h: 1 }, tree: { w: 3, h: 3 }, rubble: { w: 1, h: 1 }, knownarea: { w: 1, h: 1 }, partystart: { w: 1, h: 1 }, caveentry: { w: 1, h: 0.3 },
};
const facts = {
  stamps, opens: new Set(['door', 'windowwall', 'caveentry']), windows: new Set(['windowwall']), secretDoors: new Set(['door']),
  blocksSight: (t) => !!(stamps[t] && stamps[t].wall && t !== 'fence'), solid: 'solid', under: { cave: 1, solid: 1 }, hash: () => 0.5,
};
const on = (type, x, y, more = {}) => ({ type, x: x * 60, y: y * 60, rot: 0, scale: 1, ...more });
const level = (cols, rows, objects, more = {}) => ({ cols, rows, bg: 'grass', terrain: {}, objects, ...more });
/** A wall (or `type`) along the top of cells x0..x1 at line y, or down the left of cells y0..y1 at line x. */
const across = (y, x0, x1, skip = []) => Array.from({ length: x1 - x0 + 1 }, (_, i) => x0 + i).filter((x) => !skip.includes(x)).map((x) => on('wall', x + 0.5, y));
const down = (x, y0, y1, skip = []) => Array.from({ length: y1 - y0 + 1 }, (_, i) => y0 + i).filter((y) => !skip.includes(y)).map((y) => on('wall', x, y + 0.5, { rot: 90 }));
// a house of two rooms (2..4 and 5..7 across, 2..4 down), a door between them and one to the outside
const house = () => level(10, 8, [
  on('door', 5, 3.5, { rot: 90 }), on('door', 2, 3.5, { rot: 90 }),
  ...across(2, 2, 7), ...across(5, 2, 7), ...down(2, 2, 4, [3]), ...down(5, 2, 4, [3]), ...down(8, 2, 4),
]);
const at = (rooms, x, y) => roomAt(rooms, (x + 0.5) * 60, (y + 0.5) * 60);

test('edges: straight, long, diagonal and off the grid lines', () => {
  assert.deepEqual(edgesOf(on('wall', 2.5, 3), stamps.wall), [['h', 2, 3]]);
  assert.deepEqual(edgesOf(on('wall', 4, 3, { rot: 90, len: 4 }), stamps.wall), [['v', 4, 1], ['v', 4, 2], ['v', 4, 3], ['v', 4, 4]]);
  assert.deepEqual(edgesOf(on('wall', 2.5, 3.5, { rot: -45 }), stamps.wall), [['d', 2, 3, 135]]);
  assert.deepEqual(edgesOf(on('wall', 2.5, 3.5), stamps.wall), []);
  assert.deepEqual(edgesOf(on('gone', 2.5, 3), undefined), []);
});

test('rooms: a two-room house, what its doors join, and its one roof', () => {
  const rooms = buildRooms(house(), facts);
  const [out, left, right] = [at(rooms, 0, 0), at(rooms, 3, 3), at(rooms, 6, 3)];
  assert.equal(rooms.nR, 3);
  assert.deepEqual([...rooms.outside], [out]);
  assert.deepEqual([...rooms.doors.get(0)].sort(), [left, right].sort());
  assert.deepEqual([...rooms.doors.get(1)].sort(), [out, left].sort());
  assert.equal(rooms.buildings.length, 1);
  assert.deepEqual(rooms.buildings[0].rects, [{ x: 2, y: 2, w: 6, h: 3 }]);
  assert.deepEqual([...roomsAround(rooms, rooms.buildings[0].cells)], [out]);
  assert.equal(roomAt(rooms, -5, 10), -1);
});

test('rooms: an open gap means no roof; a fence makes no room; rock is in no room', () => {
  const gap = house();
  gap.objects.splice(1, 1);
  assert.equal(buildRooms(gap, facts).buildings.length, 0);
  assert.equal(buildRooms(level(4, 4, Array.from({ length: 4 }, (_, x) => on('fence', x + 0.5, 2))), facts).nR, 1);
  assert.equal(at(buildRooms(level(4, 4, [], { terrain: { '1,1': 'solid' } }), facts), 1, 1), -1);
});

test('rooms: a diagonal wall splits its cell in two', () => {
  const rooms = buildRooms(level(1, 1, [on('wall', 0.5, 0.5, { rot: 45 })]), facts);
  assert.equal(rooms.nR, 2);
  assert.notEqual(roomAt(rooms, 50, 10), roomAt(rooms, 10, 50));
});

test('rooms: a cave that runs off the map is not outdoors', () => {
  const terrain = {};
  for (let y = 0; y < 4; y++) for (let x = 4; x < 8; x++) terrain[x + ',' + y] = 'cave';
  const rooms = buildRooms(level(8, 4, [on('caveentry', 4, 1.5, { rot: 90 }), ...down(4, 0, 3, [1])], { terrain }), facts);
  assert.deepEqual([...rooms.outside], [at(rooms, 0, 0)]);
});

/** Every seen room, worked out from nothing. */
function fromNothing(rooms, lit, open) {
  const vis = new Uint8Array(rooms.nR);
  const queue = [];
  const add = (r) => { if (r >= 0 && r < rooms.nR && !vis[r]) { vis[r] = 1; queue.push(r); } };
  lit.forEach(add);
  while (queue.length) for (const [i, r] of rooms.links[queue.pop()]) if (open.has(i)) add(r);
  return vis;
}

test('sight: after any run of changes it is what working it out from nothing gives', () => {
  // a 6 × 6 grid of one-cell rooms with a door in every wall: plenty of loops
  const doors = [];
  for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) {
    if (x) doors.push(on('door', x, y + 0.5, { rot: 90 }));
    if (y) doors.push(on('door', x + 0.5, y));
  }
  const rooms = buildRooms(level(6, 6, doors), facts);
  assert.equal(rooms.nR, 36);
  const random = seededRandom(5);
  const lit = new Set([0]);
  const open = new Set();
  const flip = (set, v) => (set.has(v) ? set.delete(v) : set.add(v));
  for (let k = 0; k < 3000; k++) {
    if (random() < 0.2) flip(lit, Math.floor(random() * 37)); // 36: a room this level doesn't have
    else for (let n = 1 + Math.floor(random() * 3); n; n--) flip(open, Math.floor(random() * (doors.length + 1)));
    assert.deepEqual(seenRooms(rooms, [lit], open), fromNothing(rooms, lit, open), 'change ' + k);
  }
});

test('sight: nothing new seen gives the same list back, a change gives a new one', () => {
  const rooms = buildRooms(house(), facts);
  const first = seenRooms(rooms, [rooms.outside], new Set());
  assert.equal(seenRooms(rooms, [rooms.outside], new Set([0])), first); // the inner door, in the dark
  const second = seenRooms(rooms, [rooms.outside], new Set([0, 1]));
  assert.notEqual(second, first);
  assert.deepEqual([...first].filter(Boolean).length, 1);
  assert.deepEqual([...second], [1, 1, 1]);
});

const walk = (lv, from, to, { open = [], found = [], ...how } = {}) =>
  findPath(gridWith(groundOf(lv, facts), new Set(open), new Set(found)), from.map((v) => (v + 0.5) * 60), to.map((v) => (v + 0.5) * 60), { size: 1, ...how });

test('paths: through open doors only, and round the rest', () => {
  assert.equal(walk(house(), [0, 3], [6, 3]), null);
  assert.equal(walk(house(), [0, 3], [6, 3], { open: [1] }), null);
  const through = walk(house(), [0, 3], [6, 3], { open: [0, 1] });
  assert.equal(through.ft, 30);
  assert.equal(through.pts.length, 2);
  assert.equal(walk(level(5, 5, [on('table', 2.5, 2.5)]), [0, 2], [4, 2]).ft, 20);
  assert.ok(walk(level(5, 5, [on('table', 2.5, 2.5)]), [0, 2], [4, 2]).pts.length > 2);
});

test('paths: difficult ground, diagonals, enemies, spells and big creatures', () => {
  const open = level(6, 6, []);
  assert.equal(walk(open, [0, 0], [4, 4]).ft, 20);
  assert.equal(walk(open, [0, 0], [4, 4], { alt: true }).ft, 30);
  const water = walk(level(3, 1, [], { terrain: { '1,0': 'water' } }), [0, 0], [2, 0]);
  assert.deepEqual([water.ft, water.dt, water.cft], [15, true, [0, 10, 15]]);
  assert.equal(walk(level(3, 1, []), [0, 0], [2, 0], { enemies: new Set([1]) }), null);
  assert.equal(walk(level(3, 1, []), [0, 0], [2, 0], { cost: new Map([[1, Infinity]]) }), null);
  assert.equal(walk(level(3, 1, []), [0, 0], [2, 0], { cost: new Map([[1, 2]]) }).ft, 15);
  // a gap one square wide: a Large creature squeezes through, at double cost there
  const wall = level(8, 6, down(4, 0, 5, [2]));
  assert.ok(walk(wall, [1, 2], [6, 2]));
  const large = findPath(gridWith(groundOf(wall, facts), new Set(), new Set()), [120, 180], [360, 180], { size: 2 });
  assert.deepEqual([large.ft, large.squeeze], [30, true]);
});

test('paths: hidden things never give themselves away; a secret door is a wall', () => {
  const row = (o) => level(3, 1, [{ ...o, hid: true }]);
  assert.ok(walk(row(on('table', 1.5, 0.5)), [0, 0], [2, 0]));
  assert.equal(walk(row(on('table', 1.5, 0.5)), [0, 0], [2, 0], { found: [0] }), null);
  assert.equal(walk(row(on('door', 1, 0.5, { rot: 90 })), [0, 0], [2, 0]), null);
  assert.ok(walk(row(on('door', 1, 0.5, { rot: 90 })), [0, 0], [2, 0], { found: [0], open: [0] }));
});

test('roofs: an L of two wings meets in a valley, and nothing of a covered wing is drawn', () => {
  assert.equal(roofPieces([[0, 0, 6, 4]], 0.01).length, 4);
  assert.ok(roofPieces([[0, 0, 8, 4], [0, 0, 4, 8]], 0.01).some((p) => p.lines.length));
  assert.equal(roofPieces([[0, 0, 8, 8], [3, 3, 5, 5]], 0.01).filter((p) => p.i === 1).length, 0);
});

test('what changed: the inner door changes the far room, not the map; a trap changes everything', () => {
  const lv = house();
  lv.cols = 40;
  const rooms = buildRooms(lv, facts);
  const V = { dark: true, roofs: undefined, found: new Set(), sprung: new Set(), open: new Set([1]), vis: null };
  const now = () => {
    V.vis = seenRooms(rooms, [rooms.outside], V.open);
    return shownNow({ V, rooms, objects: lv.objects, fogVer: 1, roofStamps: [], roofOn: () => false, stampOn: () => false });
  };
  const was = now();
  assert.deepEqual(changedAreas(was, now()), []);
  V.open.add(0);
  const areas = changedAreas(was, now());
  assert.ok(touches(areas, { x: 6 * 60, y: 3 * 60, w: 60, h: 60 }));
  assert.ok(!touches(areas, { x: 20 * 60, y: 0, w: 600, h: 480 }));
  V.sprung.add(3);
  assert.equal(changedAreas(was, now()), null);
});
