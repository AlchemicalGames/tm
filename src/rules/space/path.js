// The shortest legal way across a level, in 5 ft squares: around walls, closed doors, windows, big furniture, rocks, tree
// trunks and enemies; difficult ground costs double. Pure.
//
// groundOf is worked out once per level; gridWith lays the things that can change on it (doors, and hidden objects once
// found); findPath walks the result. See rooms.js for `level` and `facts`; here facts also has secretDoors.
import { CELL } from '../../model/constants.js';
import { edgesOf } from './edges.js';

// objects nothing walks through
const BLOCKS = new Set([
  'table', 'chair', 'bed', 'barrel', 'crate', 'bookshelf', 'roundtable', 'bench', 'desk', 'wardrobe', 'throne', 'fireplace',
  'cauldron', 'weaponrack', 'anvil', 'bunkbed', 'stove', 'pantryshelf', 'alchemytable', 'trunk', 'kegrack', 'pews', 'shrine',
  'bathtub', 'globe', 'telescope', 'chest', 'storeclutter', 'pillar', 'well', 'coffin', 'sarcophagus', 'cage', 'altar',
  'statue', 'fountain', 'brazier', 'gallows', 'stocks', 'rack', 'cart', 'wagon', 'minecart', 'wheelbarrow', 'wreckedwagon',
  'rock', 'boulders', 'boulder', 'rockcluster', 'jaggedrock', 'standingstone', 'stalagmite', 'basaltrock', 'mossyboulder',
  'rockridge', 'brokencolumn', 'ruinblocks', 'crystals', 'redcrystals', 'cavein', 'forge', 'grindstone', 'marketstall',
  'woodpile', 'haystack', 'tower', 'coop', 'rainbarrel', 'trough', 'handcart', 'farmcart', 'horse', 'ram', 'catapult',
  'barricade', 'cannon', 'shipanchor', 'stump', 'bigstump', 'flatrock', 'smallrocks', 'lavapool', 'washtub', 'lumber',
  'mimic', 'rockislet', 'statuehead', 'windmill', 'waterwheel', 'waterwheelanim', 'mausoleum', 'roundhut',
]);
// trees: only the square the trunk stands on
const TRUNKS = new Set([
  'tree', 'pine', 'bigtree', 'darktree', 'deadtree', 'palm', 'willow', 'roottree', 'weepingwillow', 'canopytree', 'firtree',
  'birch', 'hollowtree', 'leaningtree', 'deadsnag',
]);
// objects that make difficult ground
const ROUGH = new Set([
  'rubble', 'bramble', 'berrybush', 'bush', 'shrubs', 'reeds', 'reedbed', 'cattails', 'logs', 'fallentree', 'branch',
  'caltrops', 'snowdrift', 'bigweb', 'wreckage', 'mudflat', 'fallencolumn', 'log', 'sunkenlog', 'spikepen', 'pebblespread',
]);
// difficult ground
const ROUGH_GROUND = new Set([
  'water', 'deepwater', 'abyss', 'sunken', 'shallows', 'pool', 'sludge', 'mud', 'scree', 'snow', 'ice',
]);
// ground nobody can stand on
const NO_GROUND = new Set([
  'void', 'open', 'lava',
]);
const MOST_SQUARES = 150000; // give up after looking at this many

/** Does this object stand on grid edges and stop movement across them? An open door does not. */
function edgeBlocks(o, open, facts) {
  if (facts.windows.has(o.type)) return true;
  if (facts.opens.has(o.type)) return o.type !== 'caveentry' && !open;
  return o.type === 'portcullis' || (o.type !== 'kerb' && (!!facts.stamps[o.type].wall || facts.blocksSight(o.type)));
}

/** Can you see (and shoot) through it: a window, a fence, a portcullis? */
const seenThrough = (o, facts) => facts.windows.has(o.type) || o.type === 'portcullis' || (!facts.opens.has(o.type) && !facts.blocksSight(o.type));

/** Lay one object on the grid: the squares and edges it blocks, or makes difficult. */
function lay(grid, o, open, facts) {
  const { cols: C, rows: R, blk, dif, eh, ev } = grid;
  const d = facts.stamps[o.type];
  if (!d) return;
  if (edgeBlocks(o, open, facts)) {
    const as = seenThrough(o, facts) ? 2 : 1; // 2: stops a step, not a look
    for (const [kind, x, y] of edgesOf(o, d)) {
      if (x < 0 || y < 0) continue;
      if (kind === 'h' && x < C && y <= R) eh[y * C + x] = eh[y * C + x] === 1 ? 1 : as;
      else if (kind === 'v' && x <= C && y < R) ev[y * (C + 1) + x] = ev[y * (C + 1) + x] === 1 ? 1 : as;
      else if (kind === 'd' && x < C && y < R) {
        blk[y * C + x] = 1;
        grid.slant[y * C + x] = grid.slant[y * C + x] === 1 ? 1 : as;
      }
    }
    return;
  }
  if (BLOCKS.has(o.type)) for (const i of squaresUnder(o, d, CELL * 0.12, C, R)) blk[i] = 1;
  else if (TRUNKS.has(o.type)) for (const i of squareAt(o, C, R)) blk[i] = 1;
  else if (ROUGH.has(o.type)) for (const i of squaresUnder(o, d, CELL * 0.1, C, R)) dif[i] = 2;
}

function squareAt(o, C, R) {
  const x = Math.floor(o.x / CELL);
  const y = Math.floor(o.y / CELL);
  return x >= 0 && y >= 0 && x < C && y < R ? [y * C + x] : [];
}

/** The squares whose middle lies under the object (give or take `slack` pixels); for a small one, the square it is in. */
function squaresUnder(o, d, slack, C, R) {
  const a = (o.rot * Math.PI) / 180;
  const ca = Math.cos(a), sa = Math.sin(a);
  const hw = (d.w * o.scale * CELL * (o.len || 1)) / 2;
  const hh = (d.h * o.scale * CELL) / 2;
  const ex = hw * Math.abs(ca) + hh * Math.abs(sa);
  const ey = hw * Math.abs(sa) + hh * Math.abs(ca);
  const x0 = Math.max(0, Math.floor((o.x - ex) / CELL)), x1 = Math.min(C - 1, Math.floor((o.x + ex) / CELL));
  const y0 = Math.max(0, Math.floor((o.y - ey) / CELL)), y1 = Math.min(R - 1, Math.floor((o.y + ey) / CELL));
  const out = [];
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = (x + 0.5) * CELL - o.x;
      const dy = (y + 0.5) * CELL - o.y;
      if (Math.abs(dx * ca + dy * sa) <= hw + slack && Math.abs(-dx * sa + dy * ca) <= hh + slack) out.push(y * C + x);
    }
  }
  return out.length ? out : squareAt(o, C, R);
}

/**
 * Everything about a level that never changes in play: blk (blocked squares), rock (no standing there at all), slant (a
 * diagonal wall runs through it), dif (what a square costs), eh and ev (walls on the top and left edges: 1, or 2 for one you
 * can see through); `loose` lists the objects that can change.
 */
export function groundOf(level, facts) {
  const { cols, rows, bg, terrain, objects } = level;
  const grid = {
    cols, rows, facts, objects, loose: [],
    blk: new Uint8Array(cols * rows), rock: new Uint8Array(cols * rows), solid: new Uint8Array(cols * rows), slant: new Uint8Array(cols * rows), dif: new Uint8Array(cols * rows).fill(1),
    eh: new Uint8Array((rows + 1) * cols), ev: new Uint8Array(rows * (cols + 1)),
  };
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const ground = terrain[x + ',' + y] || bg;
      const i = y * cols + x;
      if (ground === facts.solid) grid.solid[i] = 1;
      if (ground === facts.solid || NO_GROUND.has(ground)) grid.blk[i] = grid.rock[i] = 1;
      else if (ROUGH_GROUND.has(ground)) grid.dif[i] = 2;
    }
  }
  objects.forEach((o, i) => {
    if (o.hid || facts.opens.has(o.type)) grid.loose.push(i);
    else lay(grid, o, false, facts);
  });
  return grid;
}

/** The ground with the doors as they stand now, and the hidden things found so far (`open`, `found`: object indexes). */
export function gridWith(ground, open, found) {
  const { facts, objects } = ground;
  const grid = { ...ground, blk: ground.blk.slice(), slant: ground.slant.slice(), dif: ground.dif.slice(), eh: ground.eh.slice(), ev: ground.ev.slice() };
  for (const i of ground.loose) {
    const o = objects[i];
    // hidden things never block until found, or the path would give them away; an unfound secret door is a wall
    if (!o.hid || found.has(i) || facts.secretDoors.has(o.type)) lay(grid, o, open.has(i), facts);
  }
  return grid;
}

/** Is there a wall in the way of a step (dx, dy) out of square x, y? A diagonal one may not slip past the end of a wall at its corner. */
function wallAt({ cols: C, eh, ev }, x, y, dx, dy, sight = false) {
  const stops = (v) => v === 1 || (v === 2 && !sight);
  const side = (cx, cy) => stops(ev[cy * (C + 1) + cx + (dx > 0 ? 1 : 0)]);
  const end = (cx, cy) => stops(eh[(dy > 0 ? cy + 1 : cy) * C + cx]);
  if (!dx) return end(x, y);
  if (!dy) return side(x, y);
  return side(x, y) || end(x, y) || end(x + dx, y) || side(x, y + dy);
}
/**
 * Does a wall, window or closed door stop a creature `size` squares wide, its top left square at x, y, from being pushed
 * one square (dx, dy)? Furniture and creatures don't: only what stands on the squares' edges, and diagonal walls. With
 * `sight`: does one stop a look (or a shot), which passes a window, a fence and a portcullis, but not solid rock?
 */
export function wallStops(grid, size, x, y, dx, dy, sight = false) {
  const { cols: C, rows: R, slant } = grid;
  const n = Math.max(1, Math.round(size || 1));
  for (let j = y; j < y + n; j++) {
    for (let i = x; i < x + n; i++) {
      if (i < 0 || j < 0 || i >= C || j >= R || i + dx < 0 || j + dy < 0 || i + dx >= C || j + dy >= R) continue; // the map's edge is the caller's
      if (wallAt(grid, i, j, dx, dy, sight)) return true;
      const own = i + dx >= x && i + dx < x + n && j + dy >= y && j + dy < y + n;
      const to = (j + dy) * C + i + dx;
      if (!own && (sight ? slant[to] === 1 || grid.solid[to] : slant[to])) return true;
    }
  }
  return false;
}

/** A queue that gives back the lowest cost first (a binary heap of [cost, id]). */
function lowestFirst() {
  const heap = [];
  const swap = (a, b) => {
    const was = heap[a];
    heap[a] = heap[b];
    heap[b] = was;
  };
  return {
    size: () => heap.length,
    push(cost, id) {
      heap.push([cost, id]);
      let k = heap.length - 1;
      while (k) {
        const up = (k - 1) >> 1;
        if (heap[up][0] <= heap[k][0]) break;
        swap(up, k);
        k = up;
      }
    },
    pop() {
      const top = heap[0];
      const last = heap.pop();
      if (!heap.length) return top[1];
      heap[0] = last;
      let k = 0;
      for (;;) {
        let low = k;
        const kid = 2 * k + 1;
        if (kid < heap.length && heap[kid][0] < heap[low][0]) low = kid;
        if (kid + 1 < heap.length && heap[kid + 1][0] < heap[low][0]) low = kid + 1;
        if (low === k) return top[1];
        swap(low, k);
        k = low;
      }
    },
  };
}

const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/**
 * The cheapest way from one point to another (map pixels) for a creature `size` squares wide, or null when there is none.
 * Where a creature of two squares or more has no way through at its full size, it squeezes: it goes where one a square
 * smaller fits, and each foot it squeezes costs a foot more.
 * @param {object} how { size, alt (every second diagonal costs 10 ft), enemies (Set of squares, y * cols + x), cost (Map of
 *   squares to what a spell makes them cost; Infinity: no way through), crawl (each foot costs a foot more) }
 * @returns {{ pts: number[][], ft: number, dt: boolean, squeeze?: boolean, each?: number[][], cft?: number[] } | null} pts: the
 *   corners, for drawing; dt: does it cross difficult ground; each: every square's middle; cft: feet spent on reaching each
 */
export function findPath(grid, from, to, how) {
  return cheapest(grid, from, to, how, false) || (Math.round(how.size || 1) > 1 ? cheapest(grid, from, to, how, true) : null);
}
function cheapest(grid, from, to, { size, alt = false, enemies = new Set(), cost = new Map(), crawl = false }, squeeze) {
  const { cols: C, rows: R, blk, rock, dif } = grid;
  const n = Math.max(1, Math.round(size || 1));
  const corner = (p) => [Math.round(p[0] / CELL - n / 2), Math.round(p[1] / CELL - n / 2)]; // its top left square
  const [sx, sy] = corner(from);
  const [gx, gy] = corner(to);
  const fits = (x, y) => x >= 0 && y >= 0 && x + n <= C && y + n <= R;
  if (sx === gx && sy === gy) return { pts: [from, to], ft: 0, dt: false };
  if (!fits(sx, sy) || !fits(gx, gy)) return null;

  const W = C * R;
  const taken = (i) => blk[i] || enemies.has(i) || cost.get(i) === Infinity;
  const everySquare = (x, y, test, m = n) => {
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) if (!test((y + j) * C + x + i, x + i, y + j)) return false;
    return true;
  };
  // where it is dropped only has to be ground it can stand on
  const canStand = (x, y, ox = 0, oy = 0, m = n) => fits(x, y) && everySquare(x + ox, y + oy, x === gx && y === gy ? (i) => !rock[i] : (i) => !taken(i), m);
  const costOf = (x, y) => {
    let most = 1;
    everySquare(x, y, (i) => {
      const spell = cost.get(i);
      most = Math.max(most, dif[i], spell && spell !== Infinity ? spell : 1);
      return true;
    });
    return most;
  };
  const canStep = (x, y, dx, dy, m = n) => {
    if (!everySquare(x, y, (i, cx, cy) => !wallAt(grid, cx, cy, dx, dy), m)) return false;
    if (!dx || !dy || m > 1) return true;
    const a = y * C + x + dx;
    const b = (y + dy) * C + x;
    return !rock[a] && !rock[b] && !(taken(a) && taken(b));
  };
  // squeezed: the part of its space, a square smaller, that gets through
  const narrow = (x, y, dx, dy) => [[0, 0], [1, 0], [0, 1], [1, 1]].some(([ox, oy]) => ((x === sx && y === sy) || canStand(x, y, ox, oy, n - 1)) && canStand(x + dx, y + dy, ox, oy, n - 1) && canStep(x + ox, y + oy, dx, dy, n - 1));

  // with alternating diagonals a square is two nodes: reached after an even or an odd number of them
  const nodes = alt ? 2 * W : W;
  const best = new Float64Array(nodes).fill(Infinity);
  const feet = new Int32Array(nodes);
  const came = new Int32Array(nodes).fill(-1);
  const rough = new Uint8Array(nodes);
  const tight = new Uint8Array(nodes);
  const done = new Uint8Array(nodes);
  // among equal ways, the one nearest the straight line
  const lx = gx - sx, ly = gy - sy;
  const line = Math.hypot(lx, ly) || 1;
  const off = (x, y) => Math.min(10, Math.abs((x - sx) * ly - (y - sy) * lx) / line);
  const atLeast = (x, y) => Math.max(Math.abs(x - gx), Math.abs(y - gy)) * 5;
  const queue = lowestFirst();
  best[sy * C + sx] = 0;
  queue.push(atLeast(sx, sy), sy * C + sx);
  let goal = -1;
  let looked = 0;
  while (queue.size()) {
    const id = queue.pop();
    if (done[id]) continue;
    done[id] = 1;
    const odd = id >= W ? 1 : 0;
    const square = id - odd * W;
    const x = square % C;
    const y = (square / C) | 0;
    if (x === gx && y === gy) {
      goal = id;
      break;
    }
    if (++looked > MOST_SQUARES) break;
    for (const [dx, dy] of STEPS) {
      const nx = x + dx, ny = y + dy;
      const whole = canStand(nx, ny) && canStep(x, y, dx, dy);
      if (!whole && !(squeeze && narrow(x, y, dx, dy))) continue;
      const turn = alt && dx && dy;
      const next = (turn ? 1 - odd : odd) * W + ny * C + nx;
      if (done[next]) continue;
      const times = costOf(nx, ny);
      const ft = (turn && odd ? 10 : 5) * (times + (crawl ? 1 : 0) + (whole ? 0 : 1));
      const total = best[id] + ft + (dx && dy ? 1.414e-4 : 1e-4) + off(nx, ny) * 1e-5;
      if (total >= best[next]) continue;
      best[next] = total;
      feet[next] = feet[id] + ft;
      rough[next] = rough[id] || times > 1 ? 1 : 0;
      tight[next] = tight[id] || !whole ? 1 : 0;
      came[next] = id;
      queue.push(total + atLeast(nx, ny), next);
    }
  }
  if (goal < 0) return null;

  const squares = [];
  const cft = [];
  for (let id = goal; id >= 0; id = came[id]) {
    squares.push([(id % W) % C, ((id % W) / C) | 0]);
    cft.push(feet[id]);
  }
  squares.reverse();
  cft.reverse();
  const middle = ([x, y]) => [(x + n / 2) * CELL, (y + n / 2) * CELL];
  const turns = (k) => {
    const a = squares[k - 1], b = squares[k], c = squares[k + 1];
    return b[0] - a[0] !== c[0] - b[0] || b[1] - a[1] !== c[1] - b[1];
  };
  // the ends are the token's own snapped spots
  const pts = [from, ...squares.filter((_, k) => k > 0 && k < squares.length - 1 && turns(k)).map(middle), to];
  const each = squares.map(middle);
  each[0] = from;
  each[each.length - 1] = to;
  return { pts, ft: feet[goal], dt: !!rough[goal], ...(tight[goal] ? { squeeze: true } : {}), each, cft };
}
