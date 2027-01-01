// The cached screen picture. The map is drawn into tiles of TS device pixels: base (scenery) → frame (doors, roofs,
// paper, light, grid, fog) → dark. Only tiles on or near the screen are built, nearest the middle first, a few per
// animation frame, so the page never freezes. A small overview of the whole map is built first and shows under tiles
// that aren't ready yet; after a zoom, the old tiles keep showing (scaled) until the sharp ones arrive. Panning and
// zooming just scale finished images.
import { ask, emit } from '../plugins/host.js';
import { TB, baseSteps, inRect, objR, releaseTile, swayedSteps, tCan, tRect, tXf } from '../engine/tile-base.js';
import { drawMood, drawObj, drawPaper, drawWallNet, floorClip, fogMask, isSolidCell, isTrap, LVPIC, mapScene, maskKey, maskSteps, sceneVars, sprite, trapFX, wallLayer, blur1, marching, MK, vnoise, worldPolys } from '../engine/scene/index.js';
import { CELL, JOINW, STAMPS } from '../stamps/art/index.js';
import { CHESTS, CLICK, OPENABLE, V, WINDOWS, bldAt, board, isTree, maskType, roofOn, secretHid, stampRoofShown } from './board.js';
import { CAM, camHold, camMoving, camReset } from './camera.js';
import { gridStretched } from './crisp-grid.js';
import { softFill } from './fog-soft.js';
import { requestRender as draw } from './frame.js';
import { fpWork } from './frame-parts.js';
import { PREP, prepHook } from './prep-hook.js';
import { drawBuildingRoof } from './roof-draw.js';
import { computeVisible, doorLit, doorShown, inStamp, roofPath, shelterObj, shown } from './roofs.js';
export { farmWarming } from './tile-farm.js';
import { farmFull, farmTile, farmWarm } from './tile-farm.js';
import { $, PAN_REST, cam, devPx, runSliced, vDpr, view, viewRect, wantK } from './view.js';
import { changedAreas, touches } from './what-changed.js';

/** What the app hears from the board (the viewer imports no app): saved() the board changed (a door, a room lit), keep the session · viewMoved() the camera moved (the TV follows). */
const ON = {};
/** The app hands in what it does when the board changes (any it leaves out do nothing). */
export function onBoard(parts) {
  Object.assign(ON, parts);
}

export const TS = 512;
export const TILE_MAX = 72;
export const OV_CAP = 4e6;
export const VC = { k: 0, tiles: new Map(), prev: null, ov: null, fade: null, job: 0, gen: 0, making: 0, opening: 0 }; // opening: until when a map or level just opened stays covered (coverUp)
export { TB, baseSteps, inRect, objR, tCan, tRect, tXf };
// a tile: world origin x,y and size w,h; canvases cw×ch with a TB-pixel bleed all round (so scaled tiles meet without seams)
export function newTile(k, x, y, w, h) {
  return {
    k,
    x,
    y,
    w,
    h,
    cw: Math.ceil(w * k) + 2 * TB,
    ch: Math.ceil(h * k) + 2 * TB,
    stage: 0,
    base: null,
    frame: null,
    dark: null,
    old: null,
  };
}
export function buildBase(t) {
  const it = baseSteps(t, vDpr());
  while (!it.next().done);
}
export function doorObj(o, i) {
  return { ...o, type: o.type + (V.open.has(i) ? '~open' : '~shut') };
}
// v47: a chest drawn open or shut (the 'gold showing' chest variant starts open; a click shuts it)
export const chestNat = (o) => o.type === 'chest' && (o.v || 0) === 2;
export const chestOpenNow = (i) => {
  const o = mapScene.objects[i];
  return !!o && V.open.has(i) !== chestNat(o);
};
export function chestObj(o, i) {
  const op = chestOpenNow(i);
  if (op) return chestNat(o) ? o : { ...o, type: o.type + '~open' };
  return chestNat(o) ? { ...o, v: 0 } : o;
}
export function winOpenObj(o, i) {
  return { ...o, type: 'windowwall~open', rot: o.rot + (board.rooms.winFlip.get(i) ? 180 : 0), len: 1 };
}
// a point just inside the building a window belongs to
export function winInside(o, i) {
  const a = (o.rot * Math.PI) / 180,
    sg = board.rooms.winFlip.get(i) ? 1 : -1;
  return { x: o.x - Math.sin(a) * CELL * 0.5 * sg, y: o.y + Math.cos(a) * CELL * 0.5 * sg };
}
// the trees that sway at a tile zoom k come from the wind plug-in (none without it); see tile-base.js swayedSteps
sceneVars.swaySetFor = (k) => ask('swaySet', k);
// the frame layer in steps, like the ground (pump runs it a few ms at a time); buildFrame all at once
export const frameSteps = (t) => swayedSteps(t, frameStepsRaw(t));
function* frameStepsRaw(t) {
  t.v = (t.v || 0) + 1;
  const { s, ox, oy } = tXf(t),
    R = tRect(t),
    W = mapScene.cols * CELL,
    H = mapScene.rows * CELL,
    ppc = s * CELL,
    g = tCan(t, 'frame').getContext('2d'),
    objs = mapScene.objects;
  let n = 0;
  const late = () => ++n % 40 === 0 || performance.now() > sceneVars.TILE_DL;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, t.cw, t.ch);
  g.drawImage(t.base, 0, 0);
  g.setTransform(s, 0, 0, s, ox, oy);
  g.save();
  g.beginPath();
  g.rect(0, 0, W, H);
  g.clip();
  // swaying trees the players can't see (dark rooms, fog) stand at rest in the tile, under its darkness; the live
  // layer draws only the ones they can see. The frame is redone when that changes (refreshFrames).
  const SS = sceneVars.SWAYSET;
  if (SS)
    for (const o of SS) {
      if (!inRect(o, R) || !sceneVars.swayHidden(o.x, o.y)) continue;
      sceneVars.SWAY_LIVE = true;
      try {
        drawObj(g, o, 1, ppc);
      } finally {
        sceneVars.SWAY_LIVE = false;
      }
      if (late()) yield;
    }
  for (let i = 0; i < objs.length; i++) {
    const o = objs[i];
    if (!CHESTS.has(o.type) || (o.hid && !V.found.has(i)) || !inRect(o, R)) continue;
    drawObj(g, chestObj(o, i), 1, ppc);
    if (late()) yield;
  } // v47: chests, open or shut
  for (let i = 0; i < objs.length; i++) {
    const o = objs[i];
    if (o.hid && V.found.has(i) && !OPENABLE.has(o.type) && !CHESTS.has(o.type) && !STAMPS[o.type].top && inRect(o, R)) {
      drawObj(g, o, 1, ppc);
      if (late()) yield;
    }
  }
  // roofs: stamps outside buildings, then each building still closed up (its own roof stamps, or a drawn roof)
  for (const o of objs)
    if (STAMPS[o.type].roof && bldAt(o) < 0 && stampRoofShown(o) && inRect(o, R)) {
      drawObj(g, o, 1, ppc);
      if (late()) yield;
    }
  for (let bi = 0; bi < board.rooms.buildings.length; bi++) {
    const b = board.rooms.buildings[bi];
    if (!roofOn(bi)) continue;
    if (b.manual.length) {
      for (const i of b.manual) if (inRect(objs[i], R)) drawObj(g, objs[i], 1, ppc);
    } else if (
      b.rects.some(
        (r) =>
          (r.x + r.w + 1) * CELL >= R.x &&
          (r.x - 1) * CELL <= R.x + R.w &&
          (r.y + r.h + 1) * CELL >= R.y &&
          (r.y - 1) * CELL <= R.y + R.h,
      )
    )
      drawBuildingRoof(g, b, bi);
    if (late()) yield;
  }
  // v33: tents and huts: roof (closed), dark inside (closed, hovered) or walls with the curtain tied back (open)
  for (let i = 0; i < objs.length; i++) {
    const o = objs[i];
    if (STAMPS[o.type].shelter && inRect(o, R)) {
      drawObj(g, shelterObj(o, i), 1, ppc);
      if (late()) yield;
    }
  }
  // trees stand over roofs: redraw them clipped to the roofs
  g.save();
  if (roofPath(g, 1)) {
    g.clip();
    for (const o of objs)
      if (isTree(o.type) && inRect(o, R)) {
        // by object: set trees are drawn live, or at rest (crown only) where the players can't see them
        const set = sceneVars.SWAY_ON && sceneVars.SWAYSET && sceneVars.SWAYSET.has(o);
        if (!set) drawObj(g, o, 1, ppc);
        else if (sceneVars.swayHidden(o.x, o.y)) {
          sceneVars.SWAY_LIVE = true;
          drawObj(g, o, 1, ppc);
          sceneVars.SWAY_LIVE = false;
        }
        if (late()) yield;
      }
  }
  g.restore();
  yield;
  // doors, then windows on roof edges, then open windows
  for (let i = 0; i < objs.length; i++) {
    const o = objs[i];
    if (!OPENABLE.has(o.type) || !inRect(o, R)) continue;
    if (secretHid(i)) {
      const D = board.rooms.disg && board.rooms.disg.get(i);
      if (D) {
        if (JOINW.has(D.o.type)) drawWallNet(g, [D.o, ...D.nb], ppc);
        else drawObj(g, D.o, 1, ppc);
      }
      continue;
    }
    if (doorShown(i)) drawObj(g, doorObj(o, i), 1, ppc);
    if (late()) yield;
  }
  for (let i = 0; i < objs.length; i++) {
    const o = objs[i];
    if (!WINDOWS.has(o.type) || !doorShown(i) || !inRect(o, R)) continue;
    const bi = board.rooms.winFlip.has(i) ? bldAt(winInside(o, i)) : -1;
    if (bi >= 0 && roofOn(bi)) wallLayer(g, o, 'c', ppc);
    if (V.open.has(i)) drawObj(g, winOpenObj(o, i), 1, ppc);
    if (late()) yield;
  }
  // v44: windmills over everything (roofs included); the one under the DM's mouse is left out
  for (let i = 0; i < objs.length; i++) {
    const o = objs[i],
      d = STAMPS[o.type];
    if (d.top && !d.anim && !d.dm && o !== V.peekM && (!o.hid || V.found.has(i)) && inRect(o, R)) drawObj(g, o, 1, ppc);
  }
  // sprung traps: their aftermath (spikes up, open pit, rubble, net...) under the paper and lighting like the scenery
  g.save();
  floorClip(g);
  for (const i of V.sprung) {
    const o = objs[i];
    if (o && isTrap(o) && inRect(o, R, CELL * 6)) trapFX(g, o, 1, V.seed.get(i) || 0);
  }
  g.restore();
  yield;
  drawPaper(g);
  drawMood(g, s, ox, oy);
  g.setTransform(s, 0, 0, s, ox, oy);
  if (mapScene.fogOn) {
    g.imageSmoothingEnabled = true;
    g.drawImage(fogMask(), 0, 0, W, H);
  }
  g.restore();
  t.stage = 2;
}
export function maskObj(g, o, ppc) {
  const t = maskType(o.type),
    len = o.len || 1;
  g.save();
  g.translate(o.x, o.y);
  g.rotate((o.rot * Math.PI) / 180);
  const k = o.scale * CELL;
  g.scale(k * len * (o.flip ? -1 : 1), k);
  const need = ppc * o.scale * Math.max(1, len),
    res = Math.max(16, Math.min(512, 2 ** Math.ceil(Math.log2(need)))),
    sp = sprite(t, res, o.v || 0, '', 0);
  g.drawImage(sp.c, -sp.w / 2, -sp.h / 2, sp.w, sp.h);
  g.restore();
}
// darkness for one tile; keeps the previous darkness canvas in t.old for the fade when a door opens
export function buildDark(t, keepOld) {
  t.v = (t.v || 0) + 1;
  if (keepOld && t.dark) {
    const o = t.old;
    t.old = t.dark;
    t.dark = o && o.width === t.cw && o.height === t.ch ? o : null;
  }
  const { s, ox, oy } = tXf(t),
    R = tRect(t),
    ppc = s * CELL,
    c = tCan(t, 'dark'),
    g = c.getContext('2d');
  t.stage = 3;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, t.cw, t.ch);
  t.empty = true;
  if (!V.dark || !board.rooms) return;
  g.setTransform(s, 0, 0, s, ox, oy);
  const PA = [new Path2D(), new Path2D()],
    e = 0.8 / s,
    cols = board.rooms.cols,
    any = { v: false };
  const lv = (r) => (V.vis[r] ? -1 : V.dim && V.dim[r] ? 1 : 0);
  const r0x = Math.max(0, Math.floor(R.x / CELL) - 1),
    r0y = Math.max(0, Math.floor(R.y / CELL) - 1),
    r1x = Math.min(cols, Math.ceil((R.x + R.w) / CELL) + 1),
    r1y = Math.min(board.rooms.rows, Math.ceil((R.y + R.h) / CELL) + 1);
  const cellLv = (X, Y) => {
    const h = board.rooms.half.get(X + ',' + Y);
    return h === undefined ? lv(board.rooms.reg[Y * cols + X]) : Math.min(lv(board.rooms.reg[h]), lv(board.rooms.reg[h + 1]));
  };
  // v31: neighbouring floor cells of a rock cell, with their darkness level
  const nbrs = (x, y) => {
    const a = [];
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx,
          Y = y + dy;
        if ((!dx && !dy) || X < 0 || Y < 0 || X >= cols || Y >= board.rooms.rows || isSolidCell(X, Y)) continue;
        a.push([dx, dy, cellLv(X, Y)]);
      }
    return a;
  };
  const nearLv = (a) => {
    let b = 0;
    for (const n of a) {
      if (n[2] < 0) return -1;
      if (n[2] > 0) b = 1;
    }
    return b;
  };
  // distance (in cells) from point u,v inside the rock cell to the neighbour cell at offset dx,dy
  const dCell = (u, v, dx, dy) => {
    const ax = u < dx ? dx - u : u > dx + 1 ? u - dx - 1 : 0,
      ay = v < dy ? dy - v : v > dy + 1 ? v - dy - 1 : 0;
    return ax * ax + ay * ay;
  };
  const SN = 16;
  let spAny = false;
  const spP = [new Path2D(), new Path2D()];
  for (let y = r0y; y < r1y; y++)
    for (let x = r0x; x < r1x; x++) {
      if (isSolidCell(x, y)) {
        const nb = nbrs(x, y),
          l = nearLv(nb);
        if (l >= 0) {
          PA[l].rect(x * CELL - e, y * CELL - e, CELL + 2 * e, CELL + 2 * e);
          any.v = true;
        } else if (nb.some((n) => n[2] >= 0)) {
          // v31: lit AND unlit floor next to this rock — each bit of rock follows its nearest floor cell
          const X = x * CELL,
            Y = y * CELL,
            q = CELL / SN,
            lit = (dx, dy) => nb.some((n) => n[0] === dx && n[1] === dy && n[2] < 0),
            xt = CELL * 0.08,
            eL = lit(-1, 0) ? 0 : xt,
            eR = lit(1, 0) ? 0 : xt,
            eT = lit(0, -1) ? 0 : xt,
            eB = lit(0, 1) ? 0 : xt; // overlap dark neighbours so the soft edge leaves no seam
          for (let j = 0; j < SN; j++) {
            const y0 = Y + j * q - (j ? e : eT),
              y1 = Y + (j + 1) * q + (j < SN - 1 ? e : eB);
            const v = (j + 0.5) / SN;
            let run = -1,
              rl = -2;
            for (let i = 0; i <= SN; i++) {
              let cl = -1;
              if (i < SN) {
                const u = (i + 0.5) / SN;
                let bd = 1e9;
                for (const n of nb) {
                  const d = dCell(u, v, n[0], n[1]);
                  if (d < bd - 1e-9) {
                    bd = d;
                    cl = n[2];
                  } else if (d < bd + 1e-9 && cl < 0) cl = n[2];
                }
              }
              if (cl !== rl) {
                if (rl >= 0) {
                  const x0 = X + run * q - (run ? 0 : eL),
                    x1 = X + i * q + (i < SN ? 0 : eR);
                  spP[rl].rect(x0, y0, x1 - x0, y1 - y0);
                  spAny = true;
                }
                run = i;
                rl = cl;
              }
            }
          }
        }
        continue;
      }
      const key = x + ',' + y,
        h = board.rooms.half.get(key),
        X = x * CELL,
        Y = y * CELL;
      if (h === undefined) {
        const l = lv(board.rooms.reg[y * cols + x]);
        if (l >= 0) {
          PA[l].rect(X - e, Y - e, CELL + 2 * e, CELL + 2 * e);
          any.v = true;
        }
        continue;
      }
      const d = board.rooms.diag.get(key);
      for (const k of [0, 1]) {
        const l = lv(board.rooms.reg[h + k]);
        if (l < 0) continue;
        any.v = true;
        const pp = PA[l];
        // 45: A = upper-right triangle; 135: A = upper-left triangle
        const P =
          d === 45
            ? k
              ? [
                  [0, 0],
                  [0, 1],
                  [1, 1],
                ]
              : [
                  [0, 0],
                  [1, 0],
                  [1, 1],
                ]
            : k
              ? [
                  [1, 0],
                  [1, 1],
                  [0, 1],
                ]
              : [
                  [0, 0],
                  [1, 0],
                  [0, 1],
                ];
        P.forEach(([u, v], j) => {
          const px = X + u * CELL + (u ? e : -e),
            py = Y + v * CELL + (v ? e : -e);
          j ? pp.lineTo(px, py) : pp.moveTo(px, py);
        });
        pp.closePath();
      }
    }
  if (!any.v && !spAny) return;
  g.fillStyle = '#000';
  g.fill(PA[0]);
  g.fillStyle = 'rgba(0,0,0,.6)';
  g.fill(PA[1]);
  t.empty = false;
  if (spAny) softFill(g, spP, ['#000', 'rgba(0,0,0,.6)'], Math.max(0.5, ppc * 0.03), { s, ox, oy, cw: t.cw, ch: t.ch }); // no blur filter: slow mid-pan
  // cut out the walls and doors the players can see, and the roofs still on
  g.globalCompositeOperation = 'destination-out';
  for (const [i, rs] of board.rooms.walls) {
    if (!rs.some((r) => V.vis[r])) continue;
    const o = mapScene.objects[i];
    if (inRect(o, R)) maskObj(g, o, ppc);
  }
  mapScene.objects.forEach((o, i) => {
    if (OPENABLE.has(o.type) && !doorLit(i) && doorShown(i) && inRect(o, R)) {
      g.globalAlpha = 0.4;
      maskObj(g, dObj(o, i), ppc);
      g.globalAlpha = 1;
    }
  });
  mapScene.objects.forEach((o, i) => {
    if (!CLICK.has(o.type) || !doorLit(i) || !inRect(o, R)) return;
    if (OPENABLE.has(o.type)) maskObj(g, dObj(o, i), ppc);
    else {
      maskObj(g, o, ppc);
      if (V.open.has(i)) maskObj(g, winOpenObj(o, i), ppc);
    }
  });
  if (roofPath(g)) {
    g.fillStyle = '#000';
    g.fill();
  }
  // windmills sit on the roof, so they show over dark rooms too
  mapScene.objects.forEach((o, i) => {
    const d = STAMPS[o.type];
    if (d.top && !d.anim && o !== V.peekM && (!o.hid || V.found.has(i)) && inRect(o, R)) maskObj(g, o, ppc);
  });
  g.globalCompositeOperation = 'source-over';
}
export function stepTile(t) {
  if (t.stage === 0) {
    if (!t.it) t.it = baseSteps(t, vDpr());
    if (t.it.next().done) t.it = null;
  } else if (t.stage === 1) {
    if (!t.fit) t.fit = frameSteps(t);
    if (t.fit.next().done) t.fit = null;
  }
  else if (t.stage === 2) buildDark(t);
}
/* which tiles the screen needs at scale k: the view plus one tile of margin, nearest the middle first */
export function neededTiles(k) {
  const MW = mapScene.cols * CELL,
    MH = mapScene.rows * CELL,
    tw = TS / k,
    v = viewRect(),
    out = [];
  const x0 = Math.max(0, Math.floor(v.x / tw) - 1),
    y0 = Math.max(0, Math.floor(v.y / tw) - 1),
    x1 = Math.min(Math.ceil(MW / tw), Math.ceil((v.x + v.w) / tw) + 1),
    y1 = Math.min(Math.ceil(MH / tw), Math.ceil((v.y + v.h) / tw) + 1);
  const cx = v.x + v.w / 2,
    cy = v.y + v.h / 2;
  for (let ty = y0; ty < y1; ty++)
    for (let tx = x0; tx < x1; tx++) {
      const x = tx * tw,
        y = ty * tw,
        inV = x + tw > v.x && x < v.x + v.w && y + tw > v.y && y < v.y + v.h;
      out.push({ key: tx + ',' + ty, tx, ty, inV, d: Math.hypot(x + tw / 2 - cx, y + tw / 2 - cy) + (inV ? 0 : 1e7) });
    }
  return out.sort((a, b) => a.d - b.d);
}
export function tileFor(n) {
  let t = VC.tiles.get(n.key);
  if (!t) {
    const MW = mapScene.cols * CELL,
      MH = mapScene.rows * CELL,
      tw = TS / VC.k,
      x = n.tx * tw,
      y = n.ty * tw;
    t = newTile(VC.k, x, y, Math.min(tw, MW - x), Math.min(tw, MH - y));
    t.key = n.key;
    VC.tiles.set(n.key, t);
    VC.made = (VC.made || 0) + 1; // tiles started (the speed test counts them)
  }
  return t;
}
export const useTiles = () => !!VC.ov && VC.k > VC.ov.k * 1.15;
// at (about) the overview's scale, the overview is all we need
// do tile work for ~6 ms, then let the page breathe; repeats until every needed tile is finished
export const screenMissing = () =>
  useTiles() && neededTiles(VC.k).some((n) => n.inV && ((VC.tiles.get(n.key) || {}).stage || 0) < 3);
// A map or level that opens stays black under "Loading map…" until the tiles on screen are sharp: the overview stretched over a
// big screen is a blur. Not for ever: a slow device shows what it has.
const COVER_MS = 15000;
function coverUp() {
  VC.opening = performance.now() + COVER_MS;
  setTimeout(draw, COVER_MS + 50);
}
/** Is the map still covered (draw-frame.js asks each frame)? */
export function covered() {
  if (VC.opening && ((!VC.making && !screenMissing()) || performance.now() > VC.opening)) VC.opening = 0;
  return !!VC.opening;
}
export function pump() {
  VC.job = 0;
  if (!V.loaded || !VC.ov) return;
  const worked = fpWork('map tiles');
  const t0 = performance.now();
  // while the camera moves: about 4 ms of tile work, once a frame (the old tile shows meanwhile); when still, 6 ms at a
  // time, one after the other: a frame that comes due waits no longer than that
  const moving = camMoving(),
    budget = moving ? 4 : 6;
  sceneVars.TILE_DL = t0 + budget;
  let more = redoSome(t0);
  if (screenMissing()) busy(true);
  if (useTiles()) {
    const need = neededTiles(VC.k);
    let pend = false;
    for (const n of need) {
      const t = tileFor(n);
      // the ground picture from the tile worker when it can (its answer schedules the next pump)
      if (t.stage === 0 && (farmIt(t) || farmWaits(t))) {
        pend = true;
        continue;
      }
      while (t.stage < 3 && performance.now() - t0 < budget) stepTile(t);
      if (t.stage < 3) {
        more = true;
        break;
      }
    }
    if (pend && !more) busy(screenMissing());
    if (!more && !pend) {
      if (VC.prev) {
        VC.prev = null;
      }
      // drop tiles far from the view when there are too many (by memory when the map is prepared ahead)
      if (PREP.trim) PREP.trim(need);
      else if (VC.tiles.size > TILE_MAX) {
        const keep = new Set(need.map((n) => n.key));
        for (const k of VC.tiles.keys()) {
          if (VC.tiles.size <= TILE_MAX) break;
          if (!keep.has(k)) (releaseTile(VC.tiles.get(k)), VC.tiles.delete(k)); // its canvases are reused
        }
      }
    }
  }
  if (!more) twinSoon(TWIN_WAIT);
  busy(more && screenMissing());
  draw();
  if (more) VC.job = setTimeout(pump, moving ? 12 : 0);
  worked();
}
// The overview once more without its grid, made when there is nothing else to do: stretched far under tiles still to come, it
// gets crisp grid lines of its own (crisp-grid.js), and there must be no soft ones under them. In small slices with rests
// between, and one drawing at the end, so whatever loads or plays meanwhile isn't slowed.
const TWIN_WAIT = 1500;
const TWIN_REST = 40;
let twinT = 0;
function twinSoon(ms) {
  clearTimeout(twinT);
  if (VC.ov.twin?.stage !== 2 && mapScene.grid.show && mapScene.grid.style !== 'dots') twinT = setTimeout(twinStep, ms);
}
function twinStep() {
  const { ov } = VC;
  if (!V.loaded || !ov) return;
  if (VC.job || camMoving()) return twinSoon(TWIN_WAIT); // tiles first
  ov.twin ||= Object.assign(newTile(ov.k, ov.x, ov.y, ov.w, ov.h), { noGrid: true });
  const t = ov.twin;
  sceneVars.TILE_DL = performance.now() + 6;
  while (t.stage < 2 && performance.now() < sceneVars.TILE_DL) stepTile(t);
  if (t.stage < 2) return twinSoon(TWIN_REST);
  // the still picture is drawn again with it, if the stretched overview is in sight now
  if (!gridStretched(ov.k, cam.zoom * vDpr()) || (useTiles() && !screenMissing())) return;
  ov.v = (ov.v || 0) + 1;
  draw();
}
export function schedule() {
  if (!VC.job) VC.job = setTimeout(pump, 0);
}
/* ---------- Scheduling ---------- */
let busyT = 0;
// shown at once (so it's on screen before the next heavy step starts); hidden a moment after the work ends so it doesn't flicker
export function busy(on) {
  clearTimeout(busyT);
  const b = $('busy');
  if (on) {
    const first = !VC.ov || !!VC.opening;
    b.classList.toggle('first', first);
    $('busyTxt').textContent = !first ? 'Rendering…' : 'Loading map…';
    b.hidden = false;
  } else
    busyT = setTimeout(() => {
      b.hidden = true;
    }, 150);
}
// full rebuild (map loaded, grid look changed): overview first (one quick pass over the whole map), then tiles
export async function rebuildAll() {
  if (!V.loaded) return;
  sceneVars.SWAY_ON = !!ask('swayOn'); // the wind plug-in
  const swb = sceneVars.SWAY_ON;
  const sameTrees = !VC.sway || (swb && VC.swv === ask('swayVer')); // the old tiles leave out no tree that isn't drawn live
  VC.swv = swb ? ask('swayVer') : 0; // the sway sets these tiles are drawn with
  if (!VC.ov) coverUp();
  VC.making = 1; // its tiles are about to go: not the moment to uncover
  emit('levelLight');
  busy(true);
  prepHook(!VC.ov);
  clearTimeout(VC.job);
  VC.job = 0;
  camReset(); // no camera hold over a picture of another map or level
  const gen = ++VC.gen,
    alive = () => gen === VC.gen && V.loaded,
    t0 = performance.now();
  // terrain masks and the overview are built a few ms at a time, so the page stays responsive on big maps
  if (mapScene.smooth && sceneVars.maskCache.key !== maskKey() && !(await runSliced(maskSteps(maskKey()), alive)))
    return;
  if (Object.keys(mapScene.elev || {}).length && !(await runSliced(elevStepsG(), alive))) return; // v56
  const MW = mapScene.cols * CELL,
    MH = mapScene.rows * CELL,
    dpr = vDpr(),
    fitK = Math.min((view.clientWidth * dpr) / MW, (view.clientHeight * dpr) / MH),
    k = Math.min(fitK, Math.sqrt(OV_CAP / (MW * MH)));
  const ov = newTile(k, 0, 0, MW, MH);
  if (!(await runSliced(baseSteps(ov, dpr), alive))) return;
  buildFrame(ov);
  buildDark(ov);
  const old = VC.ov && sameTrees && VC.tiles.size ? VC.tiles : null;
  VC.ov = ov;
  VC.making = 0;
  VC.ovN = (VC.ovN || 0) + 1; // the pan picture (still.js SCR.cm) is of the last overview: never slide it over this one
  farmStart(); // the tile worker gets the level now
  VC.sway = swb;
  VC.ovLv = mapScene.cur;
  VC.tiles = new Map();
  VC.prev = old; // sharp until the new ones are there (pump lets go of them)
  VC.fade = null;
  VC.k = wantK();
  console.log('viewer: overview', Math.round(performance.now() - t0) + 'ms', ov.cw + '×' + ov.ch);
  busy(false);
  draw();
  schedule();
  prepHook(false, alive);
}
// doors, windows, rooms, traps changed: frames and darkness again (on-screen tiles now, the rest as they're needed).
// `was` (shown() from before the change): only doors, lit rooms or roofs changed, so only the tiles they touch are redone
export function refreshState(fade, was) {
  if (!V.loaded) return;
  computeVisible();
  if (VC.ov) refreshFrames(fade, was);
  ON.saved?.();
  draw();
}
export function refreshFrames(fade, was, budget = fade ? NOTHING_NOW : REDO_MS) {
  fade = fade && V.dark && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  VC.prev = null; // old-zoom tiles would show the old state
  const order = useTiles() ? neededTiles(VC.k).filter((n) => n.inV).map((n) => n.key) : [],
    need = new Set(order),
    all = [...order.map((k) => VC.tiles.get(k)).filter(Boolean), VC.ov, ...VC.tiles.values()],
    t0 = performance.now(),
    worked = fpWork('doors, light or roofs changed');
  // the tiles on screen are redone nearest the middle first for up to REDO_MS (the overview last when tiles
  // cover the screen); the rest keep showing until their new pictures are made in the background (pump), then swap in,
  // joining the fade. v63 redid every one at once, a long pause on big screens.
  const areas = was ? changedAreas(was, shown()) : null,
    touched = areas && ((t) => touches(areas, tRect(t))),
    waiting = VC.redo || new Set(); // tiles still showing what was there before an earlier change
  VC.redo = new Set();
  if (VC.ov.twin?.stage === 2) Object.assign(VC.ov.twin, { stage: 1, fit: null }); // it shows the old state: made again last (twinStep)
  else if (VC.ov.twin) VC.ov.twin.fit = null;
  for (const t of new Set(all)) {
    if (t.stage < 1) continue;
    if (touched && t.stage === 3 && !waiting.has(t) && !touched(t)) {
      t.old = null;
      continue;
    }
    t.re = null;
    if (t === VC.ov || need.has(t.key)) {
      if (performance.now() - t0 > budget && t.stage === 3 && (t !== VC.ov || !screenMissing())) {
        t.old = null; // an earlier fade ends here
        VC.redo.add(t);
        continue;
      }
      buildFrame(t);
      buildDark(t, fade);
      if (!fade) t.old = null;
    } else {
      t.old = null;
      t.stage = 1;
    }
  }
  VC.fade = fade ? { t0: performance.now(), dur: 650, wait: VC.redo.size ? performance.now() + 400 : 0 } : null;
  if (PREP.stale) PREP.stale(touched);
  schedule();
  worked();
}
export function viewChanged() {
  cam.panX = devPx(cam.panX);
  cam.panY = devPx(cam.panY);
  // a zoom, or a pan straight after one, shows the last picture moved and scaled until the camera rests (camera.js)
  if ((cam.panZ === undefined ? CAM.lz : cam.panZ) !== cam.zoom || camMoving()) camHold(VC.ov, draw);
  if (cam.panZ === cam.zoom) {
    cam.panT = performance.now();
    clearTimeout(cam.panRestT);
    cam.panRestT = setTimeout(draw, PAN_REST + 20);
  } else cam.panT = 0;
  cam.panZ = cam.zoom;
  ON.viewMoved?.();
  draw();
  clearTimeout(cam.zoomT);
  if (VC.ov) {
    const k = wantK();
    if (screenMissing() || (k > VC.ov.k * 1.15 && (VC.k < k * 0.87 || (VC.k > k * 1.7 && VC.k > 0.3)))) busy(true);
  }
  cam.zoomT = setTimeout(() => {
    if (!V.loaded || !VC.ov) return;
    const k = wantK();
    if (VC.k < k * 0.87 || (VC.k > k * 1.7 && VC.k > 0.3)) {
      if (!(PREP.zoom && PREP.zoom(k))) {
        if (useTiles() && !VC.prev) VC.prev = VC.tiles;
        VC.tiles = new Map();
        VC.k = k;
      }
    }
    if (!screenMissing()) busy(false);
    schedule();
  }, 220);
  if (useTiles()) schedule();
}
export function buildFrame(t) {
  t.fit = null;
  t.re = null;
  const it = frameSteps(t);
  while (!it.next().done);
}
/* ---------- tiles redone in the background after a door opens (refreshFrames) ---------- */
export const REDO_MS = 25;
// a change that fades in (a door, a light), or a roof or mill lifting under the pointer, is drawn wholly in the background: a whole tile at once was a 25 ms hitch, and
// the fade starts when the first tile is ready (VC.fade.wait: until then, or that time at the latest)
const NOTHING_NOW = -1;
// a copy of the tile (sharing its ground picture) gets the new frame and darkness in steps; then they swap in
export function redoStep(t) {
  if (!t.re) t.re = { ...t, frame: null, dark: null, old: null, fit: null, re: null, stage: 1 };
  stepTile(t.re);
  if (t.re.stage < 3) return false;
  if (VC.fade?.wait) Object.assign(VC.fade, { t0: performance.now(), wait: 0 });
  releaseTile({ frame: t.frame, dark: VC.fade ? t.old : t.dark }); // for the next tile
  t.old = VC.fade ? t.dark : null;
  t.frame = t.re.frame;
  t.dark = t.re.dark;
  t.empty = t.re.empty;
  t.v = (t.v || 0) + t.re.v + 1;
  t.re = null;
  return true;
}
export function redoSome() {
  if (!VC.redo || !VC.redo.size) return false;
  for (const t of VC.redo) {
    if (t !== VC.ov && VC.tiles.get(t.key) !== t) {
      VC.redo.delete(t);
      continue;
    }
    let done = false;
    while (!done && performance.now() < sceneVars.TILE_DL) done = redoStep(t); // the pump's budget (smaller while the camera moves)
    if (!done) return true; // also when the time ran out before this tile was begun: it still shows the old picture
    VC.redo.delete(t);
    draw();
  }
  return VC.redo.size > 0;
}
// a tile's ground picture from the tile worker (tile-farm.js) when it can; the page draws it otherwise.
// Not for upper levels (their ground shows the level below, a picture the worker doesn't have).
// `mine`: is the tile still wanted when the picture comes (prepare.js keeps tiles of other zooms in its own store)?
export function farmIt(t, mine = () => VC.tiles.get(t.key) === t) {
  if (t.pend) return true;
  if (!farmTakes(t)) return false;
  const set = sceneVars.SWAY_ON && sceneVars.swaySetFor(t.k); // the trees this tile leaves out
  t.sway = set ? set.idx : null;
  const ok = farmTile(
    t,
    vDpr(),
    VC.ov,
    farmScene,
    (base, objs) => {
      const freed = !t.pend; // dropped while the worker drew it
      t.pend = 0;
      if (freed || !mine() || t.stage !== 0) {
        base.close?.();
        objs?.close?.();
        return;
      }
      t.base = base;
      t.objs = objs;
      t.stage = 1;
      schedule();
    },
    () => {
      t.pend = 0;
      schedule();
    },
  );
  if (ok) t.pend = 1;
  return ok;
}
const farmTakes = (t) => t.stage === 0 && !t.it && !LVPIC.has(mapScene.cur);
/** The worker draws tiles like this one but has all it can take: the page waits instead of drawing it in one long go. */
export const farmWaits = (t) => farmTakes(t) && farmFull();
function farmScene() {
  const S = sceneVars;
  return {
    scene: { ...mapScene },
    vars: { ANIM_ON: S.ANIM_ON, ANIM_T: S.ANIM_T, gridLook: S.gridLook, quickShadow: S.quickShadow, SWAY_ON: S.SWAY_ON, SWAYK: [...(S.SWAYK || [])] },
  };
}
// rebuildAll made a new overview (map or level opened): the tile worker starts on it straight away
export function farmStart() {
  if (!LVPIC.has(mapScene.cur)) farmWarm(VC.ov, farmScene);
}
export function dObj(o, i) {
  if (secretHid(i)) {
    const D = board.rooms && board.rooms.disg && board.rooms.disg.get(i);
    return D ? D.o : o;
  }
  return doorObj(o, i);
}
/* v44: hovering a windmill hides it until the mouse leaves it, so the building under it can be seen */
export function millPeek(p) {
  let m = null;
  if (p)
    for (let i = mapScene.objects.length - 1; i >= 0; i--) {
      const o = mapScene.objects[i];
      if (STAMPS[o.type].top && (!o.hid || V.found.has(i)) && inStamp(o, p)) {
        m = o;
        break;
      }
    }
  if (m === (V.peekM || null)) return;
  V.peekM = m;
  if (V.loaded && VC.ov) refreshFrames(false, null, NOTHING_NOW);
  draw();
}
export function setPeek(r) {
  const b = r && r.b !== undefined ? r.b : -1,
    o = (r && r.o) || null,
    si = r && r.s !== undefined ? r.s : -1;
  if (b === V.peekB && o === V.peekO && si === (V.peekS === undefined ? -1 : V.peekS)) return;
  const was = shown();
  V.peekB = b;
  V.peekO = o;
  V.peekS = si;
  if (V.loaded && VC.ov) refreshFrames(false, was, NOTHING_NOW);
  draw();
}
// raised ground outlines worked out a few ms at a time while a map opens (was one long freeze on maps with raised ground)
export function* elevStepsG() {
  const key = JSON.stringify([mapScene.cols, mapScene.rows, sceneVars.terrVer]);
  if (sceneVars.elevCache.key === key) return true;
  const cols = mapScene.cols,
    rows = mapScene.rows,
    W = cols * MK,
    H = rows * MK,
    vals = Object.values(mapScene.elev),
    max = vals.length ? Math.max(...vals) : 0,
    levels = [];
  const a = new Float32Array(W * H),
    b = new Float32Array(W * H);
  for (let L = 1; L <= max; L++) {
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++)
        a[y * W + x] = (mapScene.elev[((x / MK) | 0) + ',' + ((y / MK) | 0)] || 0) >= L ? 1 : 0;
      if (y % 64 === 63) yield;
    }
    const r = Math.round(MK * 0.45);
    blur1(a, b, W, H, r, true);
    yield;
    blur1(b, a, W, H, r, false);
    yield;
    blur1(a, b, W, H, r, true);
    yield;
    blur1(b, a, W, H, r, false);
    yield;
    const F = new Float32Array(W * H),
      m = document.createElement('canvas');
    m.width = W;
    m.height = H;
    const id = m.getContext('2d').createImageData(W, H);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const p = y * W + x,
          cx = (x + 0.5) / MK,
          cy = (y + 0.5) / MK,
          v =
            a[p] -
            0.5 +
            (vnoise(cx * 1.1 + L * 9, cy * 1.1) - 0.5) * 0.3 +
            (vnoise(cx * 4 + L * 3, cy * 4 + 11) - 0.5) * 0.12;
        F[p] = v;
        const al = Math.max(0, Math.min(1, (v + 0.05) / 0.1));
        id.data[p * 4] = id.data[p * 4 + 1] = id.data[p * 4 + 2] = 255;
        id.data[p * 4 + 3] = al * 255;
      }
      if (y % 32 === 31) yield;
    }
    m.getContext('2d').putImageData(id, 0, 0);
    yield;
    levels.push({ L, mask: m, polys: worldPolys(marching(F, W, H), F, W, H) });
    yield;
  }
  sceneVars.elevCache = { key, levels };
  return true;
}
