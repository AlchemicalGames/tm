// Checks a whole map for likely mistakes: doors outside walls, stairs that lead nowhere, rooms nothing reaches. Pure.
//
// `map` is a map document (src/model/map.js); `facts` is CHECK_FACTS (src/engine/room-facts.js): what buildRooms needs,
// plus { doors, links, isWall, lights, groundLights, air, trapsSeen }.
import { CELL } from '../../model/constants.js';
import { hasLinkTo, levelNumbers } from '../../model/edit.js';
import { linkedLevels } from '../../model/objects.js';
import { edgesOf } from './edges.js';
import { roomAt } from './room-at.js';
import { buildRooms, groups } from './rooms.js';

const TOUCH = 0.4 * CELL; // how close a door's end has to be to a wall to count as held by it
const SAME_SPOT = 0.35 * CELL;
const MIN_ROOM = 4; // squares: smaller closed-off corners are not rooms
const LIGHT_REACH = 8 * CELL; // how far from the Party start a light still lights it
const ENOUGH_TRAPS = 3; // with fewer, all hidden or all visible says nothing
const ORDER = { mistake: 0, look: 1 };

const nameOf = (facts, type) => (facts.stamps[type] && facts.stamps[type].name) || type;

/** The two ends of a wall or door. */
function endsOf(o, d) {
  const a = (o.rot * Math.PI) / 180;
  const half = ((d.w || 1) * (o.len || 1) * o.scale * CELL) / 2;
  const dx = Math.cos(a) * half;
  const dy = Math.sin(a) * half;
  return [[o.x - dx, o.y - dy], [o.x + dx, o.y + dy]];
}

function distanceToLine([px, py], [[ax, ay], [bx, by]]) {
  const dx = bx - ax;
  const dy = by - ay;
  const long = dx * dx + dy * dy;
  const t = long ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / long)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

/** A level in the shape buildRooms reads: its ground by "x,y". */
function openLevel(map, level) {
  const { cols, rows } = map.meta;
  const terrain = {};
  level.terrain.forEach((ground, i) => {
    if (ground) terrain[(i % cols) + ',' + Math.floor(i / cols)] = level.palette[ground];
  });
  return { cols, rows, bg: level.bg, terrain, objects: level.objects };
}

const groundAt = (level, x, y) => level.terrain[Math.floor(x / CELL) + ',' + Math.floor(y / CELL)] || level.bg;
const inside = (level, o) => o.x >= 0 && o.y >= 0 && o.x <= level.cols * CELL && o.y <= level.rows * CELL;
/** Is any of the stamp on the map? Trees and rocks may hang over the edge. */
function reachesMap(level, o, d) {
  const long = (d.w || 1) * (o.len || 1) * o.scale * CELL;
  const reach = Math.hypot(long, (d.h || 1) * o.scale * CELL) / 2;
  return Math.hypot(Math.max(0, -o.x, o.x - level.cols * CELL), Math.max(0, -o.y, o.y - level.rows * CELL)) < reach;
}
const isRock = (level, facts, x, y) => {
  const cx = Math.floor(x / CELL);
  const cy = Math.floor(y / CELL);
  return cx >= 0 && cy >= 0 && cx < level.cols && cy < level.rows && groundAt(level, x, y) === facts.solid;
};
/** Is there rock beside this point (a door's end)? */
const rockBy = (level, facts, [x, y]) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].some(([dx, dy]) => isRock(level, facts, x + dx * TOUCH, y + dy * TOUCH));

function checkDoors(level, facts, rooms, add) {
  const solidThings = level.objects.filter((o) => facts.isWall(o.type) || facts.opens.has(o.type))
    .map((o) => ({ o, ends: endsOf(o, facts.stamps[o.type]), sees: !facts.opens.has(o.type) && !facts.blocksSight(o.type) }));
  const doors = solidThings.filter(({ o }) => facts.opens.has(o.type));
  doors.forEach(({ o, ends }, n) => {
    const name = nameOf(facts, o.type);
    const twin = doors.findIndex((q) => Math.hypot(q.o.x - o.x, q.o.y - o.y) < SAME_SPOT);
    if (twin < n) add('look', 'twin', o, `Two doors or windows on the same spot (${name})`);
    const holding = solidThings.filter((w) => w.o !== o && ends.some((end) => distanceToLine(end, w.ends) < TOUCH));
    if (!holding.length && !ends.some((end) => rockBy(level, facts, end))) {
      add('mistake', 'loose', o, `${name} is not in a wall`);
      return;
    }
    // a gate in a fence has the same ground on both sides, as it should
    if (!facts.doors.has(o.type) || !holding.some((w) => !w.sees)) return;
    const edges = edgesOf(o, facts.stamps[o.type]);
    const sameBothSides = edges.length > 0 && edges.every((edge) => {
      const [a, b] = sidesOf(rooms, edge);
      return a >= 0 && a === b;
    });
    if (sameBothSides) add('look', 'gap', o, `${name} has the same room on both sides: look for a gap in the wall nearby`);
  });
}

/** The rooms on the two sides of an edge from edgesOf, or -1. */
function sidesOf(rooms, [kind, x, y, angle]) {
  const at = (cx, cy) => roomAt(rooms, cx * CELL, cy * CELL);
  if (kind === 'h') return [at(x + 0.5, y - 0.25), at(x + 0.5, y + 0.25)];
  if (kind === 'v') return [at(x - 0.25, y + 0.5), at(x + 0.25, y + 0.5)];
  return angle === 45 ? [at(x + 0.75, y + 0.25), at(x + 0.25, y + 0.75)] : [at(x + 0.25, y + 0.25), at(x + 0.75, y + 0.75)];
}

const levelWord = (n) => 'level ' + (n > 0 ? '+' + n : n < 0 ? '−' + -n : '0');

function checkStairs(map, lv, level, facts, rooms, add) {
  const manyLevels = map.levels.size > 1;
  for (const o of level.objects) {
    const way = facts.links[o.type];
    if (way === undefined) continue;
    const name = nameOf(facts, o.type);
    const targets = linkedLevels(o);
    // steps that can go either way are often only steps between two heights of one floor
    if (!targets.length && manyLevels && way !== 0) {
      // outdoors they may only be steps up a slope
      const steps = o.type !== 'trapdoor' && rooms.outside.has(roomAt(rooms, o.x, o.y));
      add(steps ? 'look' : 'mistake', 'nolink', o, `${name} leads nowhere: ${steps ? 'fine for steps on a slope, otherwise ' : ''}pick a level for it`);
    }
    for (const to of targets) {
      if (!map.levels.has(to)) add('mistake', 'nolevel', o, `${name} leads to ${levelWord(to)}, which doesn’t exist`);
      else if (!map.levels.get(to).objects.some((q) => facts.links[q.type] !== undefined && hasLinkTo(q, lv))) {
        add('mistake', 'noback', o, `${name} leads to ${levelWord(to)}, but nothing there leads back`);
      }
    }
    if (isRock(level, facts, o.x, o.y)) add('look', 'rock', o, `${name} is in solid rock`);
  }
}

/** Rooms that no way in reaches: not from outdoors, the Party start, stairs, or a door from a room that is reached. */
function checkRooms(map, lv, level, facts, rooms, add) {
  const joined = groups(rooms.nR);
  for (const [i, touched] of rooms.doors) {
    if (!facts.windows.has(level.objects[i].type)) for (const r of touched) joined.join(touched[0], r);
  }
  const reached = new Set([...rooms.outside].map(joined.find));
  const arrive = (x, y) => {
    // stairs may stand at a wall: any room they touch counts
    for (const [dx, dy] of [[0, 0], [-0.6, 0], [0.6, 0], [0, -0.6], [0, 0.6]]) {
      const r = roomAt(rooms, x + dx * CELL, y + dy * CELL);
      if (r >= 0) reached.add(joined.find(r));
    }
  };
  for (const o of level.objects) if (o.type === 'partystart' || facts.links[o.type] !== undefined) arrive(o.x, o.y);
  for (const [from, other] of map.levels) {
    if (from !== lv) for (const o of other.objects) if (facts.links[o.type] !== undefined && hasLinkTo(o, lv)) arrive(o.x, o.y);
  }
  const closed = new Map(); // a group of rooms nothing reaches -> its squares
  for (let y = 0; y < level.rows; y++) {
    for (let x = 0; x < level.cols; x++) {
      const r = rooms.reg[y * level.cols + x];
      if (r < 0 || reached.has(joined.find(r)) || (level.terrain[x + ',' + y] || level.bg) === facts.air) continue;
      const group = joined.find(r);
      if (!closed.has(group)) closed.set(group, []);
      closed.get(group).push([x, y]);
    }
  }
  for (const cells of closed.values()) {
    if (cells.length < MIN_ROOM) continue;
    // the square nearest the middle, so the ring is drawn on the room and not on a wall beside it
    const mx = cells.reduce((sum, c) => sum + c[0], 0) / cells.length;
    const my = cells.reduce((sum, c) => sum + c[1], 0) / cells.length;
    const [x, y] = cells.reduce((best, c) => (Math.hypot(c[0] - mx, c[1] - my) < Math.hypot(best[0] - mx, best[1] - my) ? c : best));
    add('look', 'closed', { id: cells[0].join(','), x: (x + 0.5) * CELL, y: (y + 0.5) * CELL }, `No door or stairs reach this room (${cells.length} squares)`);
  }
}

function checkStart(map, opened, facts, add) {
  const found = [];
  for (const [lv, { level }] of opened) for (const o of level.objects) if (o.type === 'partystart') found.push([lv, o]);
  if (!found.length) {
    add('mistake', 'nostart', null, null, 'There is no Party start');
    return;
  }
  const [lv, start] = found[0];
  const { level, rooms } = opened.get(lv);
  if (!inside(level, start)) {
    add('mistake', 'startoff', lv, start, 'The Party start is outside the map');
    return;
  }
  if (isRock(level, facts, start.x, start.y)) {
    add('mistake', 'startrock', lv, start, 'The Party start is in solid rock');
    return;
  }
  if (!facts.under[groundAt(level, start.x, start.y)] || !facts.under[level.bg]) return;
  const room = roomAt(rooms, start.x, start.y);
  const near = (x, y) => Math.hypot(x - start.x, y - start.y) < LIGHT_REACH;
  const lit = level.objects.some((o) => facts.lights(o.type) && near(o.x, o.y) && [room, -1].includes(roomAt(rooms, o.x, o.y)))
    || Object.keys(level.terrain).some((key) => {
      const [x, y] = key.split(',').map((n) => (+n + 0.5) * CELL);
      return facts.groundLights(level.terrain[key]) && near(x, y) && roomAt(rooms, x, y) === room;
    });
  if (!lit) add('look', 'dark', lv, start, 'The party starts underground with no light nearby');
}

function checkTraps(map, facts, add) {
  let hidden = 0;
  let seen = 0;
  for (const level of map.levels.values()) {
    for (const o of level.objects) {
      if (o.type === 'trap') hidden++;
      else if (facts.trapsSeen.has(o.type)) o.hid ? hidden++ : seen++;
    }
  }
  if (hidden >= ENOUGH_TRAPS && !seen) add('look', 'traps', null, null, `All ${hidden} traps are hidden: the players get no hint that there are any`);
  if (seen >= ENOUGH_TRAPS && !hidden) add('look', 'traps', null, null, `All ${seen} traps are in plain sight`);
}

/**
 * Everything worth a look on the map, mistakes first, then by level from the top.
 * Each is { id, weight: 'mistake' | 'look', kind, lv, x, y, text }; `lv`, `x` and `y` are null when it is about the whole map.
 * `id` stays the same while the thing it is about stays, so an ignored one can be remembered in the map (map.meta.checkIgnored).
 */
export function checkMap(map, facts) {
  const issues = [];
  const push = (weight, kind, lv, at, text) => issues.push({ id: [kind, lv ?? '', at ? at.id : ''].join(':'), weight, kind, lv, x: at ? at.x : null, y: at ? at.y : null, text });
  const opened = new Map();
  for (const lv of levelNumbers(map)) {
    const level = openLevel(map, map.levels.get(lv));
    opened.set(lv, { level, rooms: buildRooms(level, facts) });
  }
  checkStart(map, opened, facts, push);
  checkTraps(map, facts, push);
  for (const [lv, { level, rooms }] of opened) {
    const add = (weight, kind, at, text) => push(weight, kind, lv, at, text);
    for (const o of level.objects) if (o.type !== 'partystart' && !reachesMap(level, o, facts.stamps[o.type])) add('mistake', 'off', o, `${nameOf(facts, o.type)} is outside the map`);
    checkDoors(level, facts, rooms, add);
    checkStairs(map, lv, level, facts, rooms, add);
    checkRooms(map, lv, level, facts, rooms, add);
  }
  return issues.sort((a, b) => ORDER[a.weight] - ORDER[b.weight]);
}
