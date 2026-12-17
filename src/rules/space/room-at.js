// Which room is where, on rooms already worked out (rooms.js). Pure.
import { CELL } from '../../model/constants.js';

/** The room of a whole cell; -1 for rock, a split cell or off the map. */
export const cellRoom = (rooms, x, y) => (x < 0 || y < 0 || x >= rooms.cols || y >= rooms.rows ? -1 : rooms.reg[y * rooms.cols + x]);

/** The room under a point in map pixels, or -1. Called for many points every frame: no strings unless the cell is split. */
export function roomAt(rooms, px, py) {
  const x = Math.floor(px / CELL);
  const y = Math.floor(py / CELL);
  const r = cellRoom(rooms, x, y);
  if (r >= 0 || !rooms.half.size || x < 0 || y < 0 || x >= rooms.cols || y >= rooms.rows || rooms.solid[y * rooms.cols + x]) return r;
  const key = x + ',' + y;
  const u = px / CELL - x;
  const v = py / CELL - y;
  const first = rooms.diag.get(key) === 45 ? u > v : u + v < 1;
  return rooms.reg[rooms.half.get(key) + (first ? 0 : 1)];
}

/** The rooms on the floor around these cells ([x, y]), corners included. */
export function roomsAround(rooms, cells) {
  const inside = new Set(cells.map(([x, y]) => x + ',' + y));
  const out = new Set();
  for (const [x, y] of cells) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (inside.has(x + dx + ',' + (y + dy))) continue;
        const r = roomAt(rooms, (x + dx + 0.5) * CELL, (y + dy + 0.5) * CELL);
        if (r >= 0) out.add(r);
      }
    }
  }
  return out;
}
