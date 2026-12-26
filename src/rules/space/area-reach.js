// @ts-check
// Which squares of a spell's area its effect gets to: in a straight line from where it starts, or (a fireball, a gas) round
// corners through the open squares of the area. Walls, closed doors and solid rock stop it. And what a way through an area
// touches of it. Pure.
import { clearLine } from '../combat/opportunity.js';

/** @typedef {(x: number, y: number, dx: number, dy: number) => boolean} Stops a wall stops this step */

/** The squares a point touches: one, or two or four when it is on their edges. @param {{ x: number, y: number }} p @param {number} cell @returns {number[][]} */
export function touching(p, cell) {
  const near = (/** @type {number} */ v) => {
    const k = Math.round(v / cell);
    return Math.abs(v - k * cell) < 2 ? [k - 1, k] : [Math.floor(v / cell)];
  };
  return near(p.x).flatMap((x) => near(p.y).map((y) => [x, y]));
}
const mid = (/** @type {number[]} */ [x, y], /** @type {number} */ cell) => /** @type {any} */ ({ x: (x + 0.5) * cell, y: (y + 0.5) * cell, sz: 1 });

/**
 * The squares ('x,y') of `cells` the effect gets to from the squares `from`.
 * @param {number[][]} from @param {Set<string>} cells @param {number} cell @param {Stops} stops @param {boolean} [round] it spreads round corners
 * @returns {Set<string>}
 */
export function reached(from, cells, cell, stops, round = false) {
  /** @type {Set<string>} */
  const out = new Set();
  if (!round) {
    for (const k of cells) {
      const to = mid(k.split(',').map(Number), cell);
      if (from.some((p) => clearLine(mid(p, cell), to, cell, stops))) out.add(k);
    }
    return out;
  }
  const queue = from.slice();
  const been = new Set(from.map(String));
  for (let p = queue.pop(); p; p = queue.pop()) {
    const [x, y] = p;
    if (cells.has(x + ',' + y)) out.add(x + ',' + y);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = x + dx + ',' + (y + dy);
      if (been.has(k) || !cells.has(k) || stops(x, y, dx, dy)) continue;
      been.add(k);
      queue.push([x + dx, y + dy]);
    }
  }
  return out;
}

/** Did a way (each square's middle, the start first) go into it: a step inside after one that wasn't? @param {number[][]} each @param {(p: number[]) => boolean} inside */
export function wentIn(each, inside) {
  let was = each.length > 0 && inside(each[0]);
  for (const p of each.slice(1)) {
    const now = inside(p);
    if (now && !was) return true;
    was = now;
  }
  return false;
}
/** How many of its steps ended inside. @param {number[][]} each @param {(p: number[]) => boolean} inside */
export const stepsIn = (each, inside) => each.slice(1).filter(inside).length;
