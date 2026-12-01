// Tile view (an editor look): every cell shows its own ground as a plain square with a thin line where two
// grounds meet, and raised ground as a light tint with a dark edge. No blending.
//
// Moved from the frozen v63 app, where these two functions were patched over hardTerrain and drawElevation
// while the editor built its tile-view picture. Here they are a look option: the ground painter calls them
// when sceneVars.tileLook is set (see paintGround in src/engine/ground-tiles.js).
import { mapScene } from './level.js';
import { pat } from './paper.js';
import { CELL } from '../../terrain/art/texture-kit.js';

export function hardTerrainTiles(g) {
  const by = {};
  for (const k in mapScene.terrain) (by[mapScene.terrain[k]] ??= []).push(k);
  for (const t in by) {
    g.beginPath();
    for (const k of by[t]) {
      const [x, y] = k.split(',').map(Number);
      if (x < mapScene.cols && y < mapScene.rows) g.rect(x * CELL, y * CELL, CELL, CELL);
    }
    g.fillStyle = pat(g, t);
    g.fill();
  }
  g.beginPath();
  for (const k in mapScene.terrain) {
    const t = mapScene.terrain[k];
    const [x, y] = k.split(',').map(Number);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = x + dx,
        ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= mapScene.cols || ny >= mapScene.rows) continue;
      const nk = nx + ',' + ny,
        nt = mapScene.terrain[nk] || mapScene.bg;
      if (nt === t || (mapScene.terrain[nk] && (dx < 0 || dy < 0))) continue;
      const ex = dx > 0 ? x + 1 : x,
        ey = dy > 0 ? y + 1 : y;
      if (dx) {
        g.moveTo(ex * CELL, y * CELL);
        g.lineTo(ex * CELL, (y + 1) * CELL);
      } else {
        g.moveTo(x * CELL, ey * CELL);
        g.lineTo((x + 1) * CELL, ey * CELL);
      }
    }
  }
  g.strokeStyle = 'rgba(74,34,22,.8)';
  g.lineWidth = CELL * 0.045;
  g.lineCap = 'round';
  g.stroke();
}
export function drawElevationTiles(g) {
  const E = mapScene.elev,
    lv = (k) => +(E[k] || 0);
  let any = false;
  for (const L of [1, 2, 3]) {
    g.beginPath();
    let n = 0;
    for (const k in E) {
      if (lv(k) !== L) continue;
      const [x, y] = k.split(',').map(Number);
      if (x < mapScene.cols && y < mapScene.rows) {
        g.rect(x * CELL, y * CELL, CELL, CELL);
        n++;
      }
    }
    if (n) {
      any = true;
      g.fillStyle = `rgba(255,244,214,${0.06 * L})`;
      g.fill();
    }
  }
  if (!any) return;
  g.beginPath();
  for (const k in E) {
    const L = lv(k);
    if (!L) continue;
    const [x, y] = k.split(',').map(Number);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = x + dx,
        ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= mapScene.cols || ny >= mapScene.rows) continue;
      if (lv(nx + ',' + ny) >= L) continue;
      const ex = dx > 0 ? x + 1 : x,
        ey = dy > 0 ? y + 1 : y;
      if (dx) {
        g.moveTo(ex * CELL, y * CELL);
        g.lineTo(ex * CELL, (y + 1) * CELL);
      } else {
        g.moveTo(x * CELL, ey * CELL);
        g.lineTo((x + 1) * CELL, ey * CELL);
      }
    }
  }
  g.strokeStyle = 'rgba(40,22,12,.9)';
  g.lineWidth = CELL * 0.09;
  g.lineCap = 'square';
  g.stroke();
}
