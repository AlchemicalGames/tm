// The rooms of a level, worked out once from its walls and doors: cells are one room unless a wall you can't see past or
// a door lies between them. Also which rooms each door joins, and which rooms are outdoors. Pure.
//
// `level` is { cols, rows, bg, terrain, objects } (terrain by "x,y"). `facts` says what things are:
// { stamps, opens (types a click opens), windows, blocksSight(type), solid (the rock ground), under (underground grounds), hash(a, b) }.
//
// Room numbers are kept in saved sessions: the order they are given in must not change.
import { CELL } from '../../model/constants.js';
import { edgesOf } from './edges.js';
import { findBuildings } from './buildings.js';
import { cellRoom, roomAt } from './room-at.js';

// which half of a split cell each side belongs to: 45 (\): the first half is top and right; 135 (/): top and left
const HALF_OF = { 45: { T: 0, R: 0, L: 1, B: 1 }, 135: { T: 0, L: 0, R: 1, B: 1 } };
const OUTDOOR_GROUND = /grass|meadow|lush|forest|field|flower|sand|snow|tilled|road|path|cobble|setts|garden|farm|wood|plank/;

/** Groups that merge: find(a) gives a's group, join(a, b) makes them one. */
export function groups(size) {
  const parent = Int32Array.from({ length: size }, (_, i) => i);
  const find = (a) => {
    while (parent[a] !== a) a = parent[a] = parent[parent[a]];
    return a;
  };
  return {
    find,
    join: (a, b) => {
      const ra = find(a), rb = find(b);
      if (ra !== rb) parent[ra] = rb;
    },
  };
}

/** The cells of rock: 1 per cell, row by row. */
export function solidCells({ cols, rows, bg, terrain }, solid) {
  const out = new Uint8Array(cols * rows);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if ((terrain[x + ',' + y] || bg) === solid) out[y * cols + x] = 1;
  return out;
}

/**
 * @returns {object} rooms: reg (a cell's room, -1 for rock and split cells; then the halves of split cells), half ("x,y" of a split
 *   cell → where its halves are in reg), diag (its angle), nR (how many), outside (Set), doors and walls (object index → the
 *   rooms it touches), links (room → [door, room beyond]), known (rooms with a "known area" mark), buildings, bOf (room →
 *   building), winFlip (a window → is its +y side indoors)
 */
export function buildRooms(level, facts) {
  const { cols, rows, objects } = level;
  const N = cols * rows;
  const solid = solidCells(level, facts.solid);
  const rock = (x, y) => solid[y * cols + x] === 1;
  const walls = { h: new Set(), v: new Set() };
  const doors = { h: new Set(), v: new Set() };
  const diag = new Map();
  const doorEdges = [];
  const wallEdges = [];
  objects.forEach((o, i) => {
    const opens = facts.opens.has(o.type);
    if (!opens && !facts.blocksSight(o.type)) return;
    const edges = edgesOf(o, facts.stamps[o.type]);
    (opens ? doorEdges : wallEdges).push([i, edges]);
    for (const [kind, x, y, angle] of edges) {
      if (kind !== 'd') (opens ? doors : walls)[kind].add(x + ',' + y);
      else if (!opens) diag.set(x + ',' + y, angle);
    }
  });

  // a node is a cell (y * cols + x), or one half of the k-th split cell (N + 2k, N + 2k + 1)
  const half = new Map();
  for (const key of diag.keys()) half.set(key, N + 2 * half.size);
  const total = N + 2 * half.size;
  const nodeAt = (x, y, side) => {
    const key = x + ',' + y;
    const h = half.get(key);
    return h === undefined ? y * cols + x : h + HALF_OF[diag.get(key)][side];
  };
  const shut = (kind, key) => walls[kind].has(key) || doors[kind].has(key);
  const { find, join } = groups(total);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (rock(x, y)) continue;
      if (x + 1 < cols && !rock(x + 1, y) && !shut('v', x + 1 + ',' + y)) join(nodeAt(x, y, 'R'), nodeAt(x + 1, y, 'L'));
      if (y + 1 < rows && !rock(x, y + 1) && !shut('h', x + ',' + (y + 1))) join(nodeAt(x, y, 'B'), nodeAt(x, y + 1, 'T'));
    }
  }
  const reg = new Int32Array(total).fill(-1);
  const number = new Map();
  for (let i = 0; i < total; i++) {
    if (i < N && (solid[i] || half.has((i % cols) + ',' + ((i / cols) | 0)))) continue;
    const root = find(i);
    if (!number.has(root)) number.set(root, number.size);
    reg[i] = number.get(root);
  }
  const nR = number.size;

  // the room on each side of an edge: [above or left, below or right], -1 where there is none
  const beside = ([kind, x, y]) => {
    const at = (cx, cy, side) => (cx < 0 || cy < 0 || cx >= cols || cy >= rows || rock(cx, cy) ? -1 : reg[nodeAt(cx, cy, side)]);
    if (kind === 'h') return [at(x, y - 1, 'B'), at(x, y, 'T')];
    if (kind === 'v') return [at(x - 1, y, 'R'), at(x, y, 'L')];
    const h = half.get(x + ',' + y);
    return h === undefined ? [] : [reg[h], reg[h + 1]];
  };
  const touching = (edges) => {
    const found = new Set();
    for (const edge of edges) for (const r of beside(edge)) if (r >= 0) found.add(r);
    return [...found];
  };

  // rooms that reach the map's edge through an open side are outdoors: lit from the start
  const outside = new Set();
  const atEdge = (x, y, side, kind, key) => {
    if (rock(x, y) || shut(kind, key)) return;
    const r = reg[nodeAt(x, y, side)];
    if (r >= 0) outside.add(r);
  };
  for (let x = 0; x < cols; x++) {
    atEdge(x, 0, 'T', 'h', x + ',0');
    atEdge(x, rows - 1, 'B', 'h', x + ',' + rows);
  }
  for (let y = 0; y < rows; y++) {
    atEdge(0, y, 'L', 'v', '0,' + y);
    atEdge(cols - 1, y, 'R', 'v', cols + ',' + y);
  }

  const doorRooms = new Map();
  const links = Array.from({ length: nR }, () => []);
  for (const [i, edges] of doorEdges) {
    const found = touching(edges);
    doorRooms.set(i, found);
    for (const a of found) for (const b of found) if (a !== b) links[a].push([i, b]);
  }
  const wallRooms = new Map(wallEdges.map(([i, edges]) => [i, touching(edges)]));
  const rooms = { cols, rows, solid, half, diag, reg, nR, outside, doors: doorRooms, links, walls: wallRooms };
  for (const [i, edges] of doorEdges) {
    if (objects[i].type === 'caveentry') for (const r of caveSide(level, facts, rooms, objects[i], edges, beside)) outside.delete(r);
  }
  rooms.known = new Set(objects.filter((o) => o.type === 'knownarea').map((o) => roomAt(rooms, o.x, o.y)).filter((r) => r >= 0));
  Object.assign(rooms, findBuildings(level, facts, rooms));
  return rooms;
}

/**
 * The rooms on the cave side of a cave entrance. They are never outdoors, so a cave that runs off the map's edge still
 * starts dark until the entrance is opened. The side with the party start is always the outside; otherwise the ground
 * within four cells says which side is cave, and failing that the stamp's own +y side is.
 */
function caveSide(level, facts, rooms, o, edges, beside) {
  const { cols, rows, bg, terrain, objects } = level;
  const start = objects.find((q) => q.type === 'partystart');
  const startRoom = start ? cellRoom(rooms, Math.floor(start.x / CELL), Math.floor(start.y / CELL)) : -1;
  const caveLike = (x, y) => {
    if (x < 0 || y < 0 || x >= cols || y >= rows) return 0;
    const ground = terrain[x + ',' + y] || bg;
    if (ground === facts.solid) return 0.4;
    if (facts.under[ground]) return 1;
    return OUTDOOR_GROUND.test(ground) ? -1 : 0;
  };
  const score = [0, 0];
  const sides = [new Set(), new Set()];
  for (const edge of edges) {
    const [kind, x, y] = edge;
    if (kind === 'd') continue;
    for (let d = 0; d < 4; d++) {
      const weight = 1 - d * 0.2;
      score[0] += caveLike(kind === 'h' ? x : x - 1 - d, kind === 'h' ? y - 1 - d : y) * weight;
      score[1] += caveLike(kind === 'h' ? x : x + d, kind === 'h' ? y + d : y) * weight;
    }
    beside(edge).forEach((r, side) => r >= 0 && sides[side].add(r));
  }
  let cave;
  if (startRoom >= 0 && sides[0].has(startRoom)) cave = 1;
  else if (startRoom >= 0 && sides[1].has(startRoom)) cave = 0;
  else if (Math.abs(score[0] - score[1]) > 0.01) cave = score[0] > score[1] ? 0 : 1;
  else {
    const turn = ((Math.round(o.rot) % 360) + 360) % 360;
    cave = turn >= 45 && turn < 225 ? 0 : 1;
  }
  return [...sides[cave]].filter((r) => !sides[1 - cave].has(r));
}
