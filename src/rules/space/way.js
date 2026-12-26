// @ts-check
// Distances on the grid, and the way a creature walked: the squares it went through one by one. Opportunity attacks, the
// feet a move costs and what it steps on all go by those squares, not by where the move began and ended. Pure.
import { CELL } from '../../model/constants.js';

/**
 * @typedef {number[]} Point a place in map pixels: [x, y]
 * @typedef {{ x: number, y: number, sz?: number }} Placed something standing on the grid
 * @typedef {{ lv: number, each: Point[], ft: number }} Leg one move: every square's middle, the start first, and the feet it cost
 */

/** Feet between two tokens on the grid (their sizes count): 5 when they touch. `alt`: every second diagonal is 10 ft. @param {Placed} a @param {Placed} b @param {number} cell */
export function feetApart(a, b, cell, alt = false) {
  const half = ((a.sz || 1) + (b.sz || 1)) / 2;
  const across = Math.max(0, Math.round(Math.abs(a.x - b.x) / cell - half) + 1);
  const down = Math.max(0, Math.round(Math.abs(a.y - b.y) / cell - half) + 1);
  const straight = Math.max(1, across, down);
  return (straight + (alt ? Math.floor(Math.min(across, down) / 2) : 0)) * 5;
}

/** The squares of a straight move, the start first: for one nobody worked out a path for. @param {Point} from @param {Point} to @returns {Point[]} */
export function straightWay(from, to) {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const n = Math.round(Math.max(Math.abs(dx), Math.abs(dy)) / CELL - 0.01); // (half a square, when a token's size changes, is no step)
  const out = [from];
  for (let i = 1; i < n; i++) out.push([from[0] + Math.round((dx * i) / n / CELL) * CELL, from[1] + Math.round((dy * i) / n / CELL) * CELL]);
  if (n) out.push(to);
  return out;
}

/** Feet along squares. `rough`: how many times the feet a place costs (2: difficult ground). @param {Point[]} each */
export function feetAlong(each, { alt = false, crawl = false, rough = /** @type {(p: Point) => number} */ (() => 1) } = {}) {
  let ft = 0;
  let odd = false;
  for (let i = 1; i < each.length; i++) {
    const slant = Math.abs(each[i][0] - each[i - 1][0]) > 1 && Math.abs(each[i][1] - each[i - 1][1]) > 1;
    ft += (alt && slant && odd ? 10 : 5) * (rough(each[i]) + (crawl ? 1 : 0));
    if (slant) odd = !odd;
  }
  return ft;
}

/** Are these the same place, give or take a pixel? @param {Point} a @param {Point} b */
const same = (a, b) => Math.abs(a[0] - b[0]) < 2 && Math.abs(a[1] - b[1]) < 2;
/**
 * The last moves joined up into the way from one place to another (several drops can come between two looks), or null when
 * they don't lead from there to here.
 * @param {Leg[]} legs oldest first @param {number} lv @param {Point} from @param {Point} to @returns {{ each: Point[], ft: number } | null}
 */
export function joinLegs(legs, lv, from, to) {
  /** @type {Point[]} */
  let each = [];
  let ft = 0;
  let end = to;
  for (let i = legs.length - 1; i >= 0; i--) {
    const L = legs[i];
    if (L.lv !== lv || !same(L.each[L.each.length - 1], end)) return null;
    each = each.length ? [...L.each, ...each.slice(1)] : L.each.slice();
    ft += L.ft;
    end = L.each[0];
    if (same(end, from)) return { each, ft };
  }
  return null;
}
