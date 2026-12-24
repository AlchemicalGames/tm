// Where a push or a pull ends: straight away from (or towards) the one who does it, square by square.
import { gapFt, pushStep, squaresOf } from './effects.js';

/**
 * { x, y, moved } for `tgt` pushed `squares` squares by `from`, in map pixels; `moved` is how many squares it went. It stops
 * at the map's edge, before solid rock (`solid(x, y)`: is that square rock?; squares it already stands in don't hold it) and
 * at a wall or closed door (`wall(x, y, dx, dy)`: does one stop a step from there, x, y being its top left square?).
 * A pull (`toward`) stops next to the puller.
 */
export function pushEnd(from, tgt, squares, { cell, cols, rows, solid, wall = /** @type {(x: number, y: number, dx: number, dy: number) => boolean} */ (() => false), toward = false }) {
  const step = pushStep(from, tgt, toward ? -1 : 1);
  const own = new Set(squaresOf(tgt, cell));
  let { x, y } = tgt;
  const n = Math.max(1, Math.round(tgt.sz || 1));
  let moved = 0;
  if (!step.dx && !step.dy) return { x, y, moved }; // one inside the other: no direction to go
  while (moved < squares) {
    if (toward && gapFt({ ...tgt, x, y }, from, cell) <= 5) break;
    const nx = x + step.dx * cell;
    const ny = y + step.dy * cell;
    if (nx < 0 || ny < 0 || nx > cols * cell || ny > rows * cell) break;
    if (squaresOf({ ...tgt, x: nx, y: ny }, cell).some((k) => !own.has(k) && solid(...k.split(',').map(Number)))) break;
    if (wall(Math.round(x / cell - n / 2), Math.round(y / cell - n / 2), step.dx, step.dy)) break;
    x = nx;
    y = ny;
    moved++;
  }
  return { x, y, moved };
}
