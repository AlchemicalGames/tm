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
    if (nx - (n / 2) * cell < -1 || ny - (n / 2) * cell < -1 || nx + (n / 2) * cell > cols * cell + 1 || ny + (n / 2) * cell > rows * cell + 1) break; // its whole space stays on the map
    if (squaresOf({ ...tgt, x: nx, y: ny }, cell).some((k) => !own.has(k) && solid(...k.split(',').map(Number)))) break;
    if (wall(Math.round(x / cell - n / 2), Math.round(y / cell - n / 2), step.dx, step.dy)) break;
    x = nx;
    y = ny;
    moved++;
  }
  return { x, y, moved };
}

/**
 * Where a held creature ends up when its holder moves: the same side of the holder as before; when it can't stand there,
 * the last place along the holder's way that it can; else any place beside the holder. { x, y }, or null: nowhere.
 * @param {any} holder where the holder is now
 * @param {any} held the held creature, still where it was
 * @param {{ x: number, y: number }} was where the holder came from
 * @param {number[][]} each the holder's way, square by square
 * @param {{ cell: number, cols: number, rows: number, free: (t: any) => boolean, open: (a: any, b: any) => boolean }} board free: may it stand
 *   there (no rock, nobody else)? open: no wall between the two?
 */
export function heldPlace(holder, held, was, each, { cell, cols, rows, free, open }) {
  const half = ((held.sz || 1) * cell) / 2;
  const apart = ((holder.sz || 1) + (held.sz || 1)) / 2;
  const good = (x, y) => {
    const at = { ...held, x, y };
    if (x - half < -1 || y - half < -1 || x + half > cols * cell + 1 || y + half > rows * cell + 1) return false;
    if (Math.max(Math.abs(x - holder.x), Math.abs(y - holder.y)) < apart * cell - 1) return false; // inside the holder
    return gapFt(at, holder, cell) <= 5 && free(at) && open(holder, at);
  };
  const same = { x: held.x + holder.x - was.x, y: held.y + holder.y - was.y };
  if (good(same.x, same.y) || (gapFt({ ...held, ...same }, holder, cell) > 5 && free({ ...held, ...same }) && open(holder, { ...held, ...same }))) return same; // (a longer reach keeps its distance)
  const nudge = (((held.sz || 1) - (holder.sz || 1)) / 2) * cell; // their middles, when one is larger
  for (let i = each.length - 2; i >= 0; i--) {
    for (const [sx, sy] of nudge % cell ? [[1, 1], [-1, 1], [1, -1], [-1, -1]] : [[0, 0]]) {
      const x = each[i][0] + sx * nudge;
      const y = each[i][1] + sy * nudge;
      if (good(x, y)) return { x, y };
    }
  }
  const beside = [];
  const n = Math.round((holder.sz || 1) + (held.sz || 1));
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) beside.push({ x: holder.x + (i - n / 2) * cell, y: holder.y + (j - n / 2) * cell });
  beside.sort((a, b) => Math.hypot(a.x - same.x, a.y - same.y) - Math.hypot(b.x - same.x, b.y - same.y));
  return beside.find((p) => good(p.x, p.y)) || null;
}
