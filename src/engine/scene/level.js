// The level being drawn (`scene`), level links, and the dimmed picture of the level below.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import './mood.js'; // load order: this file's code runs after the one before it, as in v63
import { sceneVars } from './scene-vars.js';
import { CELL } from '../../terrain/art/texture-kit.js';
import { STAMPS } from '../../stamps/art/core-set.js';
import { LINKS } from '../../stamps/kit/tables.js';

/* ---------- State ---------- */
/* Grid look is a display setting, not map data: the editor always uses GRID_LOOK; the viewer lets the DM change it per screen. */
export const GRID_LOOK = { color: '#22180a', opacity: 0.5, width: 1.5 };
sceneVars.gridLook = { ...GRID_LOOK };
export const mapScene = {
  cols: 32,
  rows: 18,
  bg: 'grass',
  season: 'summer',
  windMax: 5,
  weather: 1,
  smooth: true,
  shore: true,
  roofs: true,
  fogOn: false,
  paper: true,
  grain: true,
  coffee: false,
  elev: {},
  mood: { type: 'none', strength: 1 },
  terrain: {},
  objects: [],
  grid: { show: true, style: 'lines' },
};
sceneVars.fogRev = new Set();
sceneVars.fogVer = 0;
export const playerMode = false;
export const visibleObjects = () =>
  mapScene.roofs
    ? mapScene.objects
    : mapScene.objects
        .filter((o) => !STAMPS[o.type].roof)
        .map((o) => (STAMPS[o.type].shelter ? { ...o, type: o.type + '~open' } : o));
/* Terrain change tracking: caches key on terrVer instead of re-serialising the terrain every frame */
sceneVars.terrVer = 0;
sceneVars.terrFP = undefined;
// partner on the level above
export const isLink = (o) => !!(o && LINKS[o.type] !== undefined);
/* the level below, seen from an upper level: one picture per upper level, rebuilt when the level below changes */
export const LVPIC = new Map();
export function drawBelow(g, s, ox, oy) {
  if (mapScene.cur <= 0) return;
  const W = mapScene.cols * CELL,
    H = mapScene.rows * CELL,
    T = mapScene.terrain,
    bg = mapScene.bg,
    C = mapScene.cols,
    R = mapScene.rows,
    op = (x, y) => (T[x + ',' + y] || bg) === 'open';
  const path = new Path2D();
  let any = false;
  for (let y = 0; y < R; y++) {
    let x0 = -1;
    for (let x = 0; x <= C; x++) {
      const o = x < C && op(x, y);
      if (o && x0 < 0) x0 = x;
      else if (!o && x0 >= 0) {
        path.rect(x0 * CELL, y * CELL, (x - x0) * CELL, CELL);
        x0 = -1;
        any = true;
      }
    }
  }
  if (!any) return;
  const p = LVPIC.get(mapScene.cur);
  g.save();
  g.setTransform(s, 0, 0, s, ox, oy);
  g.clip(path);
  if (p) {
    g.globalAlpha = 0.7;
    g.imageSmoothingEnabled = true;
    g.drawImage(p.c, 0, 0, W, H);
    g.globalAlpha = 1;
  }
  g.fillStyle = 'rgba(16,20,30,.46)';
  g.fillRect(0, 0, W, H);
  g.restore();
  // the floor's edge where it meets open air
  g.save();
  g.setTransform(s, 0, 0, s, ox, oy);
  g.beginPath();
  for (let y = 0; y < R; y++)
    for (let x = 0; x < C; x++) {
      if (op(x, y)) continue;
      if (x + 1 < C && op(x + 1, y)) {
        g.moveTo((x + 1) * CELL, y * CELL);
        g.lineTo((x + 1) * CELL, (y + 1) * CELL);
      }
      if (x > 0 && op(x - 1, y)) {
        g.moveTo(x * CELL, y * CELL);
        g.lineTo(x * CELL, (y + 1) * CELL);
      }
      if (y + 1 < R && op(x, y + 1)) {
        g.moveTo(x * CELL, (y + 1) * CELL);
        g.lineTo((x + 1) * CELL, (y + 1) * CELL);
      }
      if (y > 0 && op(x, y - 1)) {
        g.moveTo(x * CELL, y * CELL);
        g.lineTo((x + 1) * CELL, y * CELL);
      }
    }
  g.strokeStyle = 'rgba(30,19,10,.92)';
  g.lineWidth = CELL * 0.07;
  g.lineCap = 'round';
  g.stroke();
  g.restore();
}
