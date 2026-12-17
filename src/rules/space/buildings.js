// Buildings: walls, doors and windows joined end to end that close off some floor. A building's rooms (grouped by the doors
// and windows between them) share one roof. None for: underground maps, castle walls and palisades, ruined or cave walls,
// and a building with an open gap (floor boxed in by its walls but reachable from outside). Pure; see rooms.js for `facts`.
import { CELL } from '../../model/constants.js';
import { edgesOf } from './edges.js';
import { cellRoom, roomAt } from './room-at.js';

const NO_ROOF = new Set(['castlewall', 'palisade']);
const RUIN = new Set(['ruinwall', 'cavewall']);
const WOOD = new Set(['woodwall', 'brokenplank', 'saggingwall']);
const BRICK = new Set(['brickwall']);
const HEARTH = new Set(['fireplace', 'stove']);
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** @returns {{ buildings: object[], bOf: Map<number, number>, winFlip: Map<number, boolean> }} */
export function findBuildings(level, facts, rooms) {
  const buildings = [];
  const bOf = new Map();
  const winFlip = new Map();
  const { bg, objects } = level;
  if (facts.under[bg]) return { buildings, bOf, winFlip };
  for (const ids of joinedPieces(objects, facts)) {
    if (ids.length < 4 || ids.some((i) => RUIN.has(objects[i].type))) continue;
    const inside = closedFloor(ids.flatMap((i) => edgesOf(objects[i], facts.stamps[objects[i].type])), rooms);
    if (!inside) continue;
    const mat = roofMaterial(ids, objects, facts.hash);
    for (const regs of roomGroups(inside, rooms)) {
      const cells = inside.filter(([x, y]) => regs.has(cellRoom(rooms, x, y)));
      for (const r of regs) bOf.set(r, buildings.length);
      buildings.push({ regs, cells, mat, rects: roofRects(cells), manual: [], chim: [], wins: [] });
    }
  }
  // roof stamps, chimneys over hearths, windows facing out
  objects.forEach((o, i) => {
    const b = buildings[bOf.get(roomAt(rooms, o.x, o.y))];
    if (!b) return;
    if (facts.stamps[o.type].roof) b.manual.push(i);
    else if (HEARTH.has(o.type) && b.chim.length < 2) b.chim.push([o.x / CELL, o.y / CELL]);
  });
  rooms.doors.forEach((beside, i) => {
    const o = objects[i];
    if (!facts.windows.has(o.type)) return;
    const indoors = beside.filter((r) => bOf.has(r));
    if (!indoors.length || indoors.length === beside.length) return;
    // which side is indoors? the point half a cell along its own +y
    const a = (o.rot * Math.PI) / 180;
    winFlip.set(i, bOf.has(roomAt(rooms, o.x - Math.sin(a) * CELL * 0.5, o.y + Math.cos(a) * CELL * 0.5)));
    buildings[bOf.get(indoors[0])].wins.push(i);
  });
  return { buildings, bOf, winFlip };
}

/** Walls, doors and windows that share an end point, as lists of object indexes. */
function joinedPieces(objects, facts) {
  const parent = new Map();
  const find = (a) => {
    while (parent.get(a) !== a) {
      parent.set(a, parent.get(parent.get(a)));
      a = parent.get(a);
    }
    return a;
  };
  const ends = new Map();
  objects.forEach((o, i) => {
    if (!(facts.opens.has(o.type) && o.type !== 'caveentry') && !(facts.blocksSight(o.type) && !NO_ROOF.has(o.type))) return;
    parent.set(i, i);
    const reach = ((facts.stamps[o.type].w || 1) * (o.len || 1) * o.scale * CELL) / 2;
    const a = (o.rot * Math.PI) / 180;
    for (const way of [-1, 1]) {
      const key = Math.round((o.x + Math.cos(a) * reach * way) / CELL) + ',' + Math.round((o.y + Math.sin(a) * reach * way) / CELL);
      if (!ends.has(key)) ends.set(key, i);
      else if (find(i) !== find(ends.get(key))) parent.set(find(i), find(ends.get(key)));
    }
  });
  const lists = new Map();
  for (const i of parent.keys()) {
    const root = find(i);
    if (!lists.has(root)) lists.set(root, []);
    lists.get(root).push(i);
  }
  return lists.values();
}

/** The floor cells these edges close off, or null when there are too few or the walls leave a gap. */
function closedFloor(edges, rooms) {
  const lines = new Set();
  const split = new Set();
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const grow = (x, y) => {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  };
  for (const [kind, x, y] of edges) {
    if (kind === 'd') split.add(x + ',' + y);
    else lines.add(kind + x + ',' + y);
    grow(x, y);
    if (kind === 'h') grow(x, y - 1);
    if (kind === 'v') grow(x - 1, y);
  }
  if (x0 > x1) return null;
  // the line between a cell and its neighbour at dx, dy
  const walled = (x, y, dx, dy) => lines.has(dx ? 'v' + (dx > 0 ? x + 1 : x) + ',' + y : 'h' + x + ',' + (dy > 0 ? y + 1 : y));

  // flood in from just outside their bounding box; a split cell is reached but not passed
  const W = x1 - x0 + 3;
  const H = y1 - y0 + 3;
  const reached = new Uint8Array(W * H);
  const at = (x, y) => (y - y0 + 1) * W + (x - x0 + 1);
  const queue = [];
  const reach = (x, y, pass = true) => {
    if (reached[at(x, y)]) return;
    reached[at(x, y)] = 1;
    if (pass) queue.push([x, y]);
  };
  for (let x = x0 - 1; x <= x1 + 1; x++) for (const y of [y0 - 1, y1 + 1]) reach(x, y);
  for (let y = y0 - 1; y <= y1 + 1; y++) for (const x of [x0 - 1, x1 + 1]) reach(x, y);
  while (queue.length) {
    const [x, y] = queue.pop();
    for (const [dx, dy] of SIDES) {
      const nx = x + dx, ny = y + dy;
      if (nx < x0 - 1 || ny < y0 - 1 || nx > x1 + 1 || ny > y1 + 1 || walled(x, y, dx, dy)) continue;
      reach(nx, ny, !split.has(nx + ',' + ny));
    }
  }
  const inside = [];
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (reached[at(x, y)] || split.has(x + ',' + y) || x < 0 || y < 0 || x >= rooms.cols || y >= rooms.rows) continue;
      if (!rooms.solid[y * rooms.cols + x]) inside.push([x, y]);
    }
  }
  if (inside.length < 2) return null;

  // an open gap: a cell reached from outside that still has these walls on all four sides
  const wallAhead = (x, y, dx, dy) => {
    for (;;) {
      if (walled(x, y, dx, dy)) return true;
      x += dx;
      y += dy;
      if (x < x0 || y < y0 || x > x1 || y > y1) return false;
      if (split.has(x + ',' + y)) return true;
    }
  };
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (reached[at(x, y)] && !split.has(x + ',' + y) && SIDES.every(([dx, dy]) => wallAhead(x, y, dx, dy))) return null;
    }
  }
  return inside;
}

/** The rooms on this floor, grouped by the doors and windows that join them: one building each. */
function roomGroups(inside, rooms) {
  const root = new Map();
  for (const [x, y] of inside) {
    const r = cellRoom(rooms, x, y);
    if (r >= 0 && !rooms.outside.has(r)) root.set(r, r);
  }
  const find = (a) => {
    while (root.get(a) !== a) a = root.get(a);
    return a;
  };
  for (const beside of rooms.doors.values()) {
    if (beside.length < 2 || !beside.every((r) => root.has(r))) continue;
    for (const r of beside.slice(1)) if (find(beside[0]) !== find(r)) root.set(find(beside[0]), find(r));
  }
  const lists = new Map();
  for (const r of root.keys()) {
    const g = find(r);
    if (!lists.has(g)) lists.set(g, new Set());
    lists.get(g).add(r);
  }
  return lists.values();
}

function roofMaterial(ids, objects, hash) {
  const share = (types) => ids.filter((i) => types.has(objects[i].type)).length > ids.length * 0.4;
  if (share(WOOD)) return hash(ids[0], 77) < 0.25 ? 'shake' : 'thatch';
  return share(BRICK) ? 'shingle' : 'slate';
}

/**
 * The wings of a roof: up to 12 rectangles that cover `cells`, each the one that covers most of what is left (then the
 * larger). Small wings first, so the main roof is drawn last, on top where level pieces overlap.
 */
export function roofRects(cells) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of cells) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  const W = x1 - x0 + 1;
  const H = y1 - y0 + 1;
  const floor = new Uint8Array(W * H);
  for (const [x, y] of cells) floor[(y - y0) * W + x - x0] = 1;
  const bare = floor.slice();
  // running totals, so the count inside any rectangle is four look-ups
  const totals = (from) => {
    const T = new Int32Array((W + 1) * (H + 1));
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) T[(y + 1) * (W + 1) + x + 1] = from[y * W + x] + T[y * (W + 1) + x + 1] + T[(y + 1) * (W + 1) + x] - T[y * (W + 1) + x];
    }
    return T;
  };
  const count = (T, a, b, c, d) => T[(d + 1) * (W + 1) + c + 1] - T[b * (W + 1) + c + 1] - T[(d + 1) * (W + 1) + a] + T[b * (W + 1) + a];
  const floorTotals = totals(floor);
  const out = [];
  let left = cells.length;
  while (left > 0 && out.length < 12) {
    const bareTotals = totals(bare);
    let best = null;
    let bestScore = -1;
    for (let b = 0; b < H; b++) {
      for (let a = 0; a < W; a++) {
        if (!floor[b * W + a]) continue;
        for (let d = b; d < H && floor[d * W + a]; d++) {
          for (let c = a; c < W; c++) {
            const area = (c - a + 1) * (d - b + 1);
            if (count(floorTotals, a, b, c, d) !== area) break;
            const fresh = count(bareTotals, a, b, c, d);
            if (fresh && fresh * 10000 + area > bestScore) {
              bestScore = fresh * 10000 + area;
              best = [a, b, c, d];
            }
          }
        }
      }
    }
    if (!best) break;
    const [a, b, c, d] = best;
    for (let y = b; y <= d; y++) {
      for (let x = a; x <= c; x++) {
        left -= bare[y * W + x];
        bare[y * W + x] = 0;
      }
    }
    out.push({ x: x0 + a, y: y0 + b, w: c - a + 1, h: d - b + 1 });
  }
  return out.sort((p, q) => p.w * p.h - q.w * q.h);
}
