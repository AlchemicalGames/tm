// Wall tool geometry, the tool state, the sample map and level names.
//
// Moved from the frozen v63 editor (the code is v63's own, reformatted; see tm1/tm0.3-notes.md "How the editor was moved").
// The map it works on is the level on the drawing board (mapScene); finished changes go through commit() in ../session.js.
import './trap-preview-2.js'; // load order: this file's code runs after the one before it, as in v63
import { ed } from './vars.js';
import { lvNames } from '../session.js';
import { lvDefName, lvNum } from '../../shared/links.js';
import { $ } from './basics.js';
import { mapScene } from '../../../engine/scene/index.js';
import { CELL, STAMPS } from '../../../stamps/art/index.js';

/* ---------- Map resize with anchor ---------- */
ed.anchor = [0.5, 0.5];
/* ---------- Wall tool ---------- */
ed.curWall = 'wall';
export const gridPt = (p) => ({
  x: Math.max(0, Math.min(mapScene.cols, Math.round(p.x / CELL))),
  y: Math.max(0, Math.min(mapScene.rows, Math.round(p.y / CELL))),
});
export const curVar = {};
export const wallV = () =>
  $('randWallChk').checked ? (Math.random() * STAMPS[ed.curWall].nv) | 0 : curVar[ed.curWall] || 0;
export const DIRS = [
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
];
export function wallSegs(a, b) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    segs = [];
  if (!dx && !dy) return segs;
  const [ux, uy] = DIRS[((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8],
    diag = ux && uy,
    n = Math.round((dx * ux + dy * uy) / (ux * ux + uy * uy));
  const rot = diag ? (ux * uy > 0 ? 45 : 135) : ux ? 0 : 90;
  for (let i = 0; i < n; i++) {
    const cx = a.x + ux * (i + 0.5),
      cy = a.y + uy * (i + 0.5);
    if (cx < 0 || cy < 0 || cx > mapScene.cols || cy > mapScene.rows) break;
    segs.push({ x: cx * CELL, y: cy * CELL, rot, len: diag ? Math.SQRT2 : 1 });
  }
  return segs;
}
export function findWall(sg) {
  return mapScene.objects.find(
    (o) =>
      STAMPS[o.type].wall &&
      Math.abs(o.x - sg.x) < 1 &&
      Math.abs(o.y - sg.y) < 1 &&
      ((Math.round(o.rot) % 180) + 180) % 180 === sg.rot,
  );
}
export function applyWalls(a, b, erase) {
  let n = 0;
  for (const sg of wallSegs(a, b)) {
    const w = findWall(sg);
    if (erase) {
      if (w) {
        mapScene.objects.splice(mapScene.objects.indexOf(w), 1);
        n++;
      }
    } else if (w) {
      if (w.type !== ed.curWall) {
        w.type = ed.curWall;
        w.v = wallV();
        n++;
      }
    } else {
      const o = { type: ed.curWall, x: sg.x, y: sg.y, rot: sg.rot, scale: 1, flip: false, v: wallV() };
      if (sg.len !== 1) o.len = sg.len;
      mapScene.objects.push(o);
      n++;
    }
  }
  return n;
}
ed.tool = 'select';
ed.curStamp = 'tree';
ed.curTerrain = 'flagstone';
ed.ghostRot = 0;
ed.sel = null;
ed.snapOn = true;
ed.zoom = 1;
ed.panX = 0;
ed.panY = 0;
ed.hover = null;
ed.spaceDown = false;
ed.drag = null;
// default direction
export const UPOF = {
  stairs: 'stairsup',
  stairsup: 'stairsup',
  trapdoor: 'ladder',
  ladder: 'ladder',
  spiralstairs: 'spiralstairs',
  mausoleum: 'stairsup',
};
export const DOWNOF = {
  stairsup: 'stairs',
  stairs: 'stairs',
  ladder: 'trapdoor',
  trapdoor: 'trapdoor',
  spiralstairs: 'spiralstairs',
  mausoleum: 'stairs',
};
// top first
export { lvDefName, lvNum };
export const lvName = (n) => lvNames()[n] || lvDefName(n);
export const lvLabel = (n) => 'Level ' + lvNum(n) + ' · ' + lvName(n);
