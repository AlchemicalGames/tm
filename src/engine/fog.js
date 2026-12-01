// Fog of war shared by the editor and the DM table.
//
// floodReveal is moved from the frozen v63 app (its own code, reformatted): the editor's fog brush (Shift+click)
// and the table's fog click both use it.
import { touchFog } from './level-scene.js';
import { STAMPS, CELL } from '../stamps/art/index.js';
import { isSolidCell, mapScene, sceneVars } from './scene/index.js';

/* Shift-click: reveal the connected area, stopping at solid rock and walls (doors and open floor let it through). */
export function floodReveal(p) {
  const sx = Math.floor(p.x / CELL),
    sy = Math.floor(p.y / CELL);
  if (sx < 0 || sy < 0 || sx >= mapScene.cols || sy >= mapScene.rows) return 0;
  const block = new Set();
  for (const o of mapScene.objects) {
    if (!STAMPS[o.type].wall) continue;
    const r = ((Math.round(o.rot) % 180) + 180) % 180;
    if (r === 0) block.add('h' + Math.floor(o.x / CELL) + ',' + Math.round(o.y / CELL));
    else if (r === 90) block.add('v' + Math.round(o.x / CELL) + ',' + Math.floor(o.y / CELL));
    else block.add('d' + Math.floor(o.x / CELL) + ',' + Math.floor(o.y / CELL));
  }
  const start = sx + ',' + sy;
  if (isSolidCell(sx, sy)) {
    sceneVars.fogRev.add(start);
    touchFog();
    return 1;
  }
  const seen = new Set([start]),
    q = [[sx, sy]],
    out = [];
  while (q.length && out.length < 6000) {
    const [x, y] = q.shift();
    out.push([x, y]);
    if (block.has('d' + x + ',' + y)) continue;
    for (const [dx, dy, bk] of [
      [1, 0, 'v' + (x + 1) + ',' + y],
      [-1, 0, 'v' + x + ',' + y],
      [0, 1, 'h' + x + ',' + (y + 1)],
      [0, -1, 'h' + x + ',' + y],
    ]) {
      const nx = x + dx,
        ny = y + dy,
        k = nx + ',' + ny;
      if (nx < 0 || ny < 0 || nx >= mapScene.cols || ny >= mapScene.rows || seen.has(k) || block.has(bk)) continue;
      seen.add(k);
      if (isSolidCell(nx, ny)) {
        out.push([nx, ny]);
        continue;
      }
      q.push([nx, ny]);
    }
  }
  let n = 0;
  for (const [x, y] of out) {
    const k = x + ',' + y;
    if (!sceneVars.fogRev.has(k)) {
      sceneVars.fogRev.add(k);
      n++;
    }
  }
  for (const [x, y] of out)
    if (!isSolidCell(x, y))
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++)
          if (isSolidCell(x + dx, y + dy) && !sceneVars.fogRev.has(x + dx + ',' + (y + dy))) {
            sceneVars.fogRev.add(x + dx + ',' + (y + dy));
            n++;
          }
  if (n) touchFog();
  return n;
}
