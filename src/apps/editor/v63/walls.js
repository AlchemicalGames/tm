// Wall tool geometry, the tool state, the sample map and level names.
//
// Moved from the frozen v63 editor (the code is v63's own, reformatted; see tm1/tm0.3-notes.md "How the editor was moved").
// The map it works on is the level on the drawing board (mapScene); finished changes go through commit() in ../session.js.
import './trap-preview-2.js'; // load order: this file's code runs after the one before it, as in v63
import { ed } from './vars.js';
import { lvNames } from '../session.js';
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
export function buildSample() {
  const s = {
    cols: 32,
    rows: 18,
    bg: 'grass',
    terrain: {},
    elev: {},
    objects: [],
    grid: { show: true, style: 'lines' },
  };
  const T = (x, y, t) => {
      s.terrain[x + ',' + y] = t;
    },
    O = (type, cx, cy, rot = 0, scale = 1) =>
      s.objects.push({ type, x: cx * CELL, y: cy * CELL, rot, scale, flip: false });
  for (let x = 1; x <= 5; x++)
    for (let y = 9; y <= 14; y++) if ((x - 3) ** 2 / 5 + (y - 11.5) ** 2 / 4 < 1) T(x, y, 'water');
  for (let x = 0; x < 16; x++) {
    const y = x < 11 ? 8 + Math.round(Math.sin(x / 2.2)) : 8;
    T(x, y, 'dirt');
    T(x, y + 1, 'dirt');
  }
  for (let x = 16; x <= 26; x++) for (let y = 4; y <= 12; y++) T(x, y, 'flagstone');
  for (let x = 0; x <= 8; x++) for (let y = 0; y <= 4; y++) if (!(x > 6 && y > 3)) s.elev[x + ',' + y] = 1;
  for (let x = 0; x <= 3; x++) for (let y = 0; y <= 1; y++) s.elev[x + ',' + y] = 2;
  O('rug', 22, 8.5, 90);
  for (let x = 16; x <= 26; x++) {
    O('wall', x + 0.5, 4);
    O('wall', x + 0.5, 13);
  }
  for (let y = 4; y <= 12; y++) {
    if (y !== 8) O('wall', 16, y + 0.5, 90);
    O('wall', 27, y + 0.5, 90);
  }
  O('door', 16, 8.5, 90);
  for (const [x, y] of [
    [16, 4],
    [27, 4],
    [16, 13],
    [27, 13],
  ])
    O('pillar', x, y, 0, 0.7);
  O('table', 22, 8.5);
  for (const x of [21.5, 22.5]) {
    O('chair', x, 7.6, 0, 0.9);
    O('chair', x, 9.4, 180, 0.9);
  }
  O('bed', 25.5, 6);
  O('chest', 25.5, 7.5);
  O('bookshelf', 19, 4.45);
  O('barrel', 17.5, 12.5);
  O('barrel', 18.45, 12.45, 0, 0.9);
  O('crate', 17.5, 11.5, 8);
  O('partystart', 11.5, 13.5);
  O('brazier', 19.5, 9.5);
  O('brazier', 24.5, 9.5);
  O('stairs', 26.5, 12.5);
  O('bones', 20.5, 6.4, 30);
  for (const [x, y, r] of [
    [4, 3, 10],
    [9, 2, 70],
    [3, 16, 200],
    [13, 16, 140],
    [30, 3, 40],
    [30, 15.5, 300],
    [12.5, 5.5, 250],
  ])
    O('tree', x, y, r);
  O('pine', 6.5, 5.5, 20);
  O('pine', 29.5, 8.5, 80);
  for (const [x, y] of [
    [7, 15.5],
    [14.5, 12.5],
    [29.5, 11.5],
    [6.5, 2.5],
  ])
    O('bush', x, y, (x * 53) % 360);
  O('rock', 9.5, 11.5, 40);
  O('rock', 1.5, 6.5, 200, 0.8);
  O('rock', 14.5, 2.5, 120, 1.2);
  O('fallencolumn', 11, 16.6, -15);
  O('ruinblocks', 2.5, 16.5, 10);
  O('campfire', 9.5, 13.5);
  O('log', 9.5, 15, 10);
  O('mushrooms', 5.5, 16.5, 60);
  O('well', 13.5, 10.5);
  s.objects.forEach((o, i) => (o.v = (i * 7 + 3) % (STAMPS[o.type].nv || 3)));
  return s;
}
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
export const lvNum = (n) => (n > 0 ? '+' + n : n < 0 ? '−' + -n : '0');
export const lvDefName = (n) =>
  n === 0
    ? 'Surface'
    : n > 0
      ? ['', 'First floor', 'Second floor', 'Third floor', 'Fourth floor', 'Fifth floor'][n]
      : n === -1
        ? 'Basement'
        : 'Deep level ' + -n;
export const lvName = (n) => lvNames()[n] || lvDefName(n);
export const lvLabel = (n) => 'Level ' + lvNum(n) + ' · ' + lvName(n);
