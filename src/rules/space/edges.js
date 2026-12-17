// Which grid edges a wall, door or window lies on. Pure: used for rooms, buildings and paths alike.
import { CELL } from '../../model/constants.js';

const HALF_TURN = 180;
const SLACK = 15; // degrees off straight or diagonal that still count
const OFF_LINE = 0.3; // cells off the grid line that still count

/**
 * The edges object `o` (its stamp facts `d`) covers: ['h', x, y] the top of cell x,y; ['v', x, y] its left side;
 * ['d', x, y, 45 | 135] a wall across the cell, splitting it in two. Off the grid lines: none.
 */
export function edgesOf(o, d) {
  const out = [];
  if (!d) return out;
  const half = ((d.w || 1) * (o.len || 1) * o.scale * CELL) / 2;
  const turn = ((o.rot % HALF_TURN) + HALF_TURN) % HALF_TURN;
  const along = (kind, at, across) => {
    const line = Math.round(across / CELL);
    if (Math.abs(across / CELL - line) > OFF_LINE) return;
    const from = Math.round((at - half) / CELL);
    const to = Math.max(from + 1, Math.round((at + half) / CELL));
    for (let i = from; i < to; i++) out.push(kind === 'h' ? ['h', i, line] : ['v', line, i]);
  };
  if (turn < SLACK || turn > HALF_TURN - SLACK) along('h', o.x, o.y);
  else if (Math.abs(turn - 90) < SLACK) along('v', o.y, o.x);
  else {
    for (const diagonal of [45, 135]) {
      if (Math.abs(turn - diagonal) < SLACK) return [['d', Math.floor(o.x / CELL), Math.floor(o.y / CELL), diagonal]];
    }
  }
  return out;
}
