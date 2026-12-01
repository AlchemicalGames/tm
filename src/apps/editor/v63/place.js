// Tile view, the frame, snapping, hit tests, ground painting, wall-hugging, natural offset and the scatter brush.
//
// Moved from the frozen v63 editor (the code is v63's own, reformatted; see tm1/tm0.3-notes.md "How the editor was moved").
// The map it works on is the level on the drawing board (mapScene); finished changes go through commit() in ../session.js.
import './scene.js'; // load order: this file's code runs after the one before it, as in v63
import { ed } from './vars.js';
import { groundBusy, requestRender } from '../frame.js';
import { touchTerr } from '../session.js';
import { drawAreaUI, drawMultiUI } from './area.js';
import { $ } from './basics.js';
import { roomSegs } from './flyout.js';
import { edBusy } from './raise.js';
import { drawScene, fogBrushRect, renderPlayer, vg, view } from './scene.js';
import { toast } from './settings.js';
import { floorClip, trapFX } from './trap-preview.js';
import { curVar, gridPt, wallSegs } from './walls.js';
import { notePendingCell } from '../../../engine/ground-tiles.js';
import { pixelRatio } from '../../../engine/quality.js';
import { mapScene, sceneVars, trapKind } from '../../../engine/scene/index.js';
import { CELL, STAMPS, WET } from '../../../stamps/art/index.js';

/* v21: Tile view (editor only, starts off, not saved in the map). Every painted cell is drawn as a plain square of its
   texture with an ink line wherever two different terrains meet, so you can see exactly which cell is which (no
   blending, transitions or rough cave edges). Player view, the player window, exports and the viewer stay natural. */
ed.tileView = false;
export function setTileView(on) {
  ed.tileView = on;
  const b = $('tileBtn');
  if (b) {
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on);
  }
  render();
  toast(
    on
      ? 'Tile view on: each cell shows its own terrain, no blending. Only in the editor; the viewer and exports stay natural. (T)'
      : 'Tile view off.',
  );
}
ed.edAnims = [];
/* v20: hovering a roof stamp hides it (dashed outline instead) so you can see and work on what's under it.
   The selected roof stays visible; the player window and Player view always show roofs. */
ed.peek = null;
export function roofUnder(p) {
  if (ed.playerMode || !p) return null;
  for (let i = mapScene.objects.length - 1; i >= 0; i--) {
    const o = mapScene.objects[i];
    if (STAMPS[o.type].top && inObj(o, p.x, p.y)) return o === ed.sel ? null : o;
  } // v44: windmills hide while hovered
  if (!mapScene.roofs) return null;
  for (let i = mapScene.objects.length - 1; i >= 0; i--) {
    const o = mapScene.objects[i];
    if ((STAMPS[o.type].roof || STAMPS[o.type].shelter) && inObj(o, p.x, p.y)) return o === ed.sel ? null : o;
  }
  return null;
}
export function roofDash(g, o, s) {
  const d = STAMPS[o.type],
    w = d.w * o.scale * CELL * (o.len || 1),
    h = d.h * o.scale * CELL;
  g.save();
  g.translate(o.x, o.y);
  g.rotate((o.rot * Math.PI) / 180);
  g.setLineDash([7 / s, 5 / s]);
  g.strokeStyle = 'rgba(26,20,8,.75)';
  g.lineWidth = 3 / s;
  g.strokeRect(-w / 2, -h / 2, w, h);
  g.strokeStyle = '#f3dcab';
  g.lineWidth = 1.3 / s;
  g.strokeRect(-w / 2, -h / 2, w, h);
  g.restore();
}
// steam/smoke on screen: redraw ~30 times a second (only the cheap top layer changes; the scene comes from the cache)
export function animTick() {
  requestRender(33);
}
export function render() {
  requestRender();
}
export function renderFrame() {
  {
    sceneVars.spriteDeadline = performance.now() + 40;
    sceneVars.spriteDeferred = false;
    sceneVars.spriteFloor = 6;
    try {
      const dpr = pixelRatio('full'),
        cw = view.clientWidth,
        ch = view.clientHeight;
      if (view.width !== Math.round(cw * dpr) || view.height !== Math.round(ch * dpr)) {
        view.width = Math.round(cw * dpr);
        view.height = Math.round(ch * dpr);
      }
      vg.setTransform(1, 0, 0, 1, 0, 0);
      vg.fillStyle = ed.playerMode ? '#000' : '#0d0e11';
      vg.fillRect(0, 0, view.width, view.height);
      let ghost = null,
        brush = null;
      if (ed.hover && !ed.drag && ed.tool === 'stamp') {
        ghost = {
          type: ed.curStamp,
          x: ed.hover.x,
          y: ed.hover.y,
          rot: ed.ghostRot,
          scale: ed.picked && ed.picked.type === ed.curStamp ? ed.picked.scale : 1,
          flip: !!(ed.picked && ed.picked.type === ed.curStamp && ed.picked.flip),
          v: ed.picked && ed.picked.type === ed.curStamp ? ed.picked.v : curVar[ed.curStamp] || 0,
        };
        snapObj(ghost, ed.hover.alt);
        if (!ed.hover.alt) hugWall(ghost);
      }
      if (ed.hover && (ed.tool === 'paint' || ed.tool === 'erase' || ed.tool === 'cliff' || ed.tool === 'lower')) {
        brush = brushRect(ed.hover);
      }
      if (ed.hover && ed.tool === 'fog') brush = fogBrushRect(ed.hover);
      if (ed.hover && ed.tool === 'scatter') brush = scatRect(ed.hover);
      let walls = null,
        dot = null;
      if (ed.tool === 'wall') {
        if (ed.drag && ed.drag.mode === 'wall')
          walls = {
            segs: ed.drag.room ? roomSegs(ed.drag.a, ed.drag.b) : wallSegs(ed.drag.a, ed.drag.b),
            erase: ed.drag.erase,
          };
        if (ed.hover) dot = gridPt(ed.hover);
      }
      if (ed.playerMode)
        drawScene(vg, {
          s: ed.zoom * dpr,
          ox: ed.panX * dpr,
          oy: ed.panY * dpr,
          grid: true,
          px: dpr,
          cached: true,
          fog: 1,
          live: true,
        });
      else {
        const all = mapScene.objects,
          pk = ed.peek && all.includes(ed.peek) && ed.peek !== ed.sel ? ed.peek : null;
        if (pk)
          mapScene.objects = STAMPS[pk.type].shelter
            ? all.map((o) => (o === pk ? { ...o, type: o.type + '~open' } : o))
            : all.filter((o) => o !== pk);
        const sel0 = ed.sel;
        if (ed.multi.size > 1) ed.sel = null;
        try {
          drawScene(vg, {
            s: ed.zoom * dpr,
            ox: ed.panX * dpr,
            oy: ed.panY * dpr,
            grid: true,
            px: dpr,
            ui: { ghost, brush, walls, dot },
            cached: true,
            fog: 0.62,
            dm: true,
            live: true,
          });
        } finally {
          mapScene.objects = all;
          ed.sel = sel0;
        }
        if (pk && !STAMPS[pk.type].shelter) {
          const s = ed.zoom * dpr;
          vg.setTransform(s, 0, 0, s, ed.panX * dpr, ed.panY * dpr);
          roofDash(vg, pk, s);
          vg.setTransform(1, 0, 0, 1, 0, 0);
        }
        if (typeof drawMultiUI === 'function') drawMultiUI(vg);
        if (typeof drawAreaUI === 'function') drawAreaUI(vg);
        if (ed.edAnims.length) {
          const now = performance.now();
          vg.setTransform(ed.zoom * dpr, 0, 0, ed.zoom * dpr, ed.panX * dpr, ed.panY * dpr);
          vg.save();
          floorClip(vg);
          ed.edAnims = ed.edAnims.filter((a) => {
            const t = (now - a.t0) / trapKind(a.o).dur;
            if (t > 1.7) return false;
            trapFX(vg, a.o, t, a.seed);
            return true;
          });
          vg.restore();
          vg.setTransform(1, 0, 0, 1, 0, 0);
          if (ed.edAnims.length) render();
        }
      }
      renderPlayer();
      $('zoomLbl').textContent = Math.round(ed.zoom * 100) + '%';
    } finally {
      sceneVars.spriteDeadline = Infinity;
      const working = sceneVars.spriteDeferred || groundBusy();
      edBusy(working);
      if (!working) ed.edFirst = false;
      if (sceneVars.spriteDeferred) {
        sceneVars.spriteDeferred = false;
        render();
      }
    }
  }
}
/* ---------- Geometry helpers ---------- */
export function snapObj(o, alt) {
  if (!ed.snapOn || alt) return;
  const d = STAMPS[o.type];
  if (d.snap === 'edge') {
    const n = Math.max(1, Math.round((((o.v || 0) % 5) + 1) * o.scale)),
      vert = ((Math.round(o.rot / 90) % 2) + 2) % 2,
      al = (v) => (n % 2 ? (Math.floor(v / CELL) + 0.5) * CELL : Math.round(v / CELL) * CELL),
      ln = (v) => Math.round(v / CELL) * CELL;
    if (vert) {
      o.x = ln(o.x);
      o.y = al(o.y);
    } else {
      o.x = al(o.x);
      o.y = ln(o.y);
    }
    return;
  }
  if (d.snap === 'half') {
    const h = CELL / 2;
    o.x = Math.round(o.x / h) * h;
    o.y = Math.round(o.y / h) * h;
    return;
  }
  let w = d.w * o.scale,
    h = d.h * o.scale;
  if (((Math.round(o.rot / 90) % 2) + 2) % 2) [w, h] = [h, w];
  const ax = (v, dim) => {
    const n = Math.max(1, Math.round(dim));
    return n % 2 ? (Math.floor(v / CELL) + 0.5) * CELL : Math.round(v / CELL) * CELL;
  };
  o.x = ax(o.x, w);
  o.y = ax(o.y, h);
}
export function toWorld(e) {
  const r = view.getBoundingClientRect();
  const sx = e.clientX - r.left,
    sy = e.clientY - r.top;
  return { sx, sy, x: (sx - ed.panX) / ed.zoom, y: (sy - ed.panY) / ed.zoom, alt: e.altKey };
}
export function inObj(o, x, y) {
  const d = STAMPS[o.type],
    a = (-o.rot * Math.PI) / 180,
    dx = x - o.x,
    dy = y - o.y;
  const lx = (dx * Math.cos(a) - dy * Math.sin(a)) / (o.scale * CELL * (o.len || 1)),
    ly = (dx * Math.sin(a) + dy * Math.cos(a)) / (o.scale * CELL);
  return Math.abs(lx) <= Math.max(d.w, 0.4) / 2 && Math.abs(ly) <= Math.max(d.h, 0.4) / 2;
}
export function hitObj(p) {
  for (const dec of [false, true])
    for (let i = mapScene.objects.length - 1; i >= 0; i--) {
      const o = mapScene.objects[i],
        d = STAMPS[o.type];
      if (((d.roof || d.shelter) && !mapScene.roofs) || o === ed.peek) continue;
      if (!!d.decal !== dec) continue;
      if (inObj(o, p.x, p.y)) return o;
    }
  return null;
}
export function handlePos(o) {
  const d = STAMPS[o.type],
    h = d.h * o.scale * CELL,
    dist = h / 2 + 26 / ed.zoom,
    a = (o.rot * Math.PI) / 180;
  return { x: o.x + Math.sin(a) * dist, y: o.y - Math.cos(a) * dist };
}
export function brushRect(p) {
  const n = +$('brushSize').value,
    cx = Math.floor(p.x / CELL),
    cy = Math.floor(p.y / CELL),
    o = Math.floor((n - 1) / 2);
  return { x: cx - o, y: cy - o, n };
}
export function paintAt(p, erase) {
  const b = brushRect(p);
  let ch = false;
  for (let x = b.x; x < b.x + b.n; x++)
    for (let y = b.y; y < b.y + b.n; y++) {
      if (x < 0 || y < 0 || x >= mapScene.cols || y >= mapScene.rows) continue;
      const k = x + ',' + y;
      if (erase) {
        if (mapScene.terrain[k]) {
          delete mapScene.terrain[k];
          ch = true;
          notePendingCell(k, mapScene.bg);
        }
      } else if (mapScene.terrain[k] !== ed.curTerrain) {
        if (ed.curTerrain === mapScene.bg) {
          if (mapScene.terrain[k]) {
            delete mapScene.terrain[k];
            ch = true;
            notePendingCell(k, mapScene.bg);
          }
        } else {
          mapScene.terrain[k] = ed.curTerrain;
          ch = true;
          notePendingCell(k, ed.curTerrain);
        }
      }
    }
  if (ch) touchTerr();
  return ch;
}
/* ---------- Placement helpers: wall hugging, jitter, scatter brush ---------- */
export const snapAlong = (v, dim) => {
  if (!ed.snapOn) return v;
  const n = Math.max(1, Math.round(dim));
  return n % 2 ? (Math.floor(v / CELL) + 0.5) * CELL : Math.round(v / CELL) * CELL;
};
// shelves, racks and wall items: back (local −y) flush against the nearest straight wall, facing into the room
export function hugWall(o) {
  const d = STAMPS[o.type];
  if (!d.hug || !$('hugChk').checked) return false;
  let best = null,
    bd = CELL * 1.1;
  for (const w of mapScene.objects) {
    const wd = STAMPS[w.type];
    if (!wd.wall) continue;
    const r = ((Math.round(w.rot) % 180) + 180) % 180;
    if (r !== 0 && r !== 90) continue;
    const hl = (CELL * (w.len || 1) * w.scale) / 2;
    const along = r === 0 ? o.x - w.x : o.y - w.y,
      perp = r === 0 ? o.y - w.y : o.x - w.x;
    if (Math.abs(along) > hl + CELL * 0.25) continue;
    if (Math.abs(perp) < bd) {
      bd = Math.abs(perp);
      best = { w, r, perp, th: (wd.h * w.scale * CELL) / 2 };
    }
  }
  if (!best) return false;
  const { w, r, perp, th } = best,
    side = perp >= 0 ? 1 : -1,
    off = th + (d.h * o.scale * CELL) / 2 + 1;
  if (r === 0) {
    o.rot = side > 0 ? 0 : 180;
    o.y = w.y + side * off;
    o.x = snapAlong(o.x, d.w * o.scale);
  } else {
    o.rot = side > 0 ? 270 : 90;
    o.x = w.x + side * off;
    o.y = snapAlong(o.y, d.w * o.scale);
  }
  return true;
}
export function jitter(o) {
  if (!$('jitChk').checked) return;
  const d = STAMPS[o.type];
  if (d.wall || d.snap === 'half' || d.roof || d.nojit || d.hug) return;
  const J = CELL * 0.08;
  o.x = Math.round(o.x + (Math.random() - 0.5) * 2 * J);
  o.y = Math.round(o.y + (Math.random() - 0.5) * 2 * J);
  if (!d.nat) o.rot = Math.round(((((o.rot + (Math.random() - 0.5) * 12) % 360) + 360) % 360) * 10) / 10;
}
export const SCAT_POOLS = {
  wild: [
    ['bush', 3],
    ['shrubs', 2],
    ['flowers', 1.4],
    ['fern', 2.4],
    ['tallgrass', 2.4],
    ['mushrooms', 0.6],
    ['rock', 1],
    ['pebbles', 1],
    ['stump', 0.4],
    ['log', 0.35],
    ['sapling', 1],
    ['tree', 0.45, 0.65, 0.85],
    ['pine', 0.3, 0.6, 0.8],
    ['clover', 0.8],
    ['sticks', 1],
    ['grassclump', 1],
    ['berrybush', 0.5],
    ['smallrocks', 0.6],
    ['bramble', 0.3],
    ['branch', 0.25],
    ['bigstump', 0.15],
    ['birch', 0.2, 0.6, 0.85],
    ['deadsnag', 0.08],
    ['flowerbush', 0.2],
  ],
  meadow: [
    ['flowers', 3],
    ['clover', 2],
    ['tallgrass', 2],
    ['bush', 0.4],
    ['fern', 0.4],
    ['wildgrass', 0.8],
    ['grassclump', 0.5],
    ['flowerbush', 0.3],
  ],
  water: [
    ['reeds', 3],
    ['cattails', 2.4],
    ['pebbles', 0.8],
    ['bush', 0.6],
    ['rock', 0.6],
    ['tallgrass', 1],
    ['fern', 0.5],
    ['reedbed', 0.9],
    ['grassclump', 0.5],
    ['smallrocks', 0.5],
  ],
  cave: [
    ['pebbles', 3],
    ['rubble', 2],
    ['mushrooms', 1],
    ['stalagmite', 0.5],
    ['rock', 1],
    ['glowshroom', 0.3],
    ['smallrocks', 0.8],
    ['jaggedrock', 0.25],
  ],
};
export const SUMMER = new Set([
  'bush',
  'shrubs',
  'flowers',
  'tree',
  'pine',
  'sapling',
  'fern',
  'tallgrass',
  'clover',
  'birch',
]);
export const SCAT_TYPES = new Set(
  Object.values(SCAT_POOLS)
    .flat()
    .map((e) => e[0]),
);
export const NOSCAT = new Set([
  'wood',
  'dirt',
  'water',
  'flagstone',
  'cobble',
  'marble',
  'void',
  'solid',
  'open',
  'lava',
  'pool',
  'dirtdark',
  'dirtred',
  'dirtgrey',
  'pathsand',
  'stonepath',
  'brick',
  'setts',
  'mossflag',
  'tilled',
  'cropfield',
  'wheatfield',
  'shallows',
  'deepwater',
  'abyss',
  'sunken',
  'sludge',
  'lavacracks',
  'basalt',
]);
export const KEEPCLEAR = new Set([
  'door',
  'doubledoor',
  'irondoor',
  'archway',
  'portcullis',
  'jetty',
  'deck',
  'bridge',
  'ropebridge',
  'stonebridge',
  'stairs',
  'stairsup',
  'ladder',
  'spiralstairs',
  'trapdoor',
  'trail',
  'gate',
  'farmgate',
  'steppingstones',
  'pavers',
]);
export const terrAt = (x, y) =>
  x < 0 || y < 0 || x >= mapScene.cols || y >= mapScene.rows ? null : mapScene.terrain[x + ',' + y] || mapScene.bg;
export function scatterCell(cx, cy, dens) {
  const t = terrAt(cx, cy);
  if (!t || NOSCAT.has(t)) return 0;
  const X = (cx + 0.5) * CELL,
    Y = (cy + 0.5) * CELL;
  let nearWater = false;
  for (let dx = -1; dx <= 1; dx++)
    for (let dy = -1; dy <= 1; dy++) {
      const n = terrAt(cx + dx, cy + dy);
      if (WET.has(n)) nearWater = true;
    }
  let nearBuild = false;
  for (const o of mapScene.objects) {
    const d = STAMPS[o.type],
      dist = Math.hypot(o.x - X, o.y - Y) / CELL;
    if (KEEPCLEAR.has(o.type) && dist < (Math.max(d.w, d.h) * o.scale) / 2 + (o.type === 'trail' ? 0.4 : 1.3)) return 0;
    if (d.wall && dist < 1.6) nearBuild = true;
    if (!d.nat && !d.decal && !d.wall && !SCAT_TYPES.has(o.type) && inObj(o, X, Y)) return 0;
  }
  let pool = 'wild',
    p = t === 'lush' || t === 'forest' ? 0.42 : 0.3;
  if (nearWater) {
    pool = 'water';
    p = 0.45;
  } else if (t === 'meadow') {
    pool = 'meadow';
    p = 0.12;
  } else if (['cave', 'damp', 'scree', 'gravel', 'fungus'].includes(t)) {
    pool = 'cave';
    p = 0.2;
  } else if (['sand', 'shore', 'mud'].includes(t)) {
    pool = 'water';
    p = 0.15;
  } else if (t === 'snow' || t === 'patchysnow') p = 0.12;
  else if (t === 'patchy') p = 0.16;
  else if (t === 'stonygrass' || t === 'stonydirt') {
    pool = 'cave';
    p = 0.18;
  } else if (t === 'dunegrass') {
    pool = 'water';
    p = 0.15;
  }
  if (pool === 'wild' && Math.min(cx, cy, mapScene.cols - 1 - cx, mapScene.rows - 1 - cy) < 3) p = 0.7;
  if (nearBuild) p = Math.min(p, 0.3);
  for (const [dx, dy] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    const n = terrAt(cx + dx, cy + dy);
    if (n && NOSCAT.has(n) && !WET.has(n)) {
      p *= 0.35;
      break;
    }
  } // paths and floors stay clear
  const pl = SCAT_POOLS[pool].filter((e) => STAMPS[e[0]]),
    tot = pl.reduce((a, e) => a + e[1], 0);
  let n = 0;
  for (let k = 0; k < 2; k++) {
    if (Math.random() >= p * dens) continue;
    let r = Math.random() * tot,
      e = pl[0];
    for (const q of pl) {
      r -= q[1];
      if (r <= 0) {
        e = q;
        break;
      }
    }
    const d = STAMPS[e[0]],
      sc = e[2] ? e[2] + Math.random() * (e[3] - e[2]) : 0.85 + Math.random() * 0.3,
      v = SUMMER.has(e[0]) ? (Math.random() < 0.65 ? 0 : Math.min(2, d.nv - 1)) : (Math.random() * d.nv) | 0;
    mapScene.objects.push({
      type: e[0],
      x: Math.round(X + (Math.random() - 0.5) * 0.8 * CELL),
      y: Math.round(Y + (Math.random() - 0.5) * 0.8 * CELL),
      rot: Math.round(Math.random() * 360),
      scale: +sc.toFixed(2),
      flip: Math.random() < 0.5,
      v,
    });
    n++;
  }
  return n;
}
export function scatRect(p) {
  const n = +$('scatSize').value,
    cx = Math.floor(p.x / CELL),
    cy = Math.floor(p.y / CELL),
    o = Math.floor((n - 1) / 2);
  return { x: cx - o, y: cy - o, n };
}
export function scatterAt(p, dr) {
  const b = scatRect(p);
  let ch = false;
  if (dr.erase) {
    const x0 = b.x * CELL,
      y0 = b.y * CELL,
      x1 = x0 + b.n * CELL,
      y1 = y0 + b.n * CELL,
      before = mapScene.objects.length;
    mapScene.objects = mapScene.objects.filter(
      (o) => !(SCAT_TYPES.has(o.type) && o.x >= x0 && o.x < x1 && o.y >= y0 && o.y < y1),
    );
    if (mapScene.objects.length !== before) {
      ed.sel = null;
      ch = true;
    }
    return ch;
  }
  for (let x = b.x; x < b.x + b.n; x++)
    for (let y = b.y; y < b.y + b.n; y++) {
      const k = x + ',' + y;
      if (dr.seen.has(k)) continue;
      dr.seen.add(k);
      if (scatterCell(x, y, +$('scatDens').value)) ch = true;
    }
  return ch;
}
