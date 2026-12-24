// @ts-check
// Free squares near a creature (the DM table): where something that appears beside it goes.
import { board } from '../table-api.js';
import { CELL } from '../../stamps/art/index.js';
import { squaresOf } from '../../rules/effects.js';

/** Up to `n` free places round it, nearest first: [[x, y]…] in map pixels. */
export function spotsBy(t, n) {
  const taken = new Set(board.V.tokens.filter((o) => o.lv === t.lv).flatMap((o) => squaresOf(o, CELL)));
  const out = [];
  for (let r = 1; r < 6 && out.length < n; r++)
    for (let dy = -r; dy <= r && out.length < n; dy++)
      for (let dx = -r; dx <= r && out.length < n; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = t.x + dx * CELL;
        const y = t.y + dy * CELL;
        const k = Math.floor(x / CELL) + ',' + Math.floor(y / CELL);
        if (!taken.has(k)) {
          taken.add(k);
          out.push([x, y]);
        }
      }
  return out;
}
