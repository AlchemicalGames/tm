// The cached screen picture (overview and tiles), frames and darkness, scheduling and drawing a frame.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import { ask } from '../../../plugins/host.js';
import './rooms-2.js'; // load order: this file's code runs after the one before it, as in v63
import { vs } from './vars.js';
import { CAM, camHold, camMoving, camReset } from '../camera.js';
import { $, CHESTS, CLICK, OPENABLE, WINDOWS, maskType, runSliced, view } from './basics.js';
import { computeVisible, doorLit, doorShown, drawBuildingRoof, roofPath, shelterObj } from './rooms-2.js';
import { V, bldAt, isTree, roofOn, stampRoofShown } from './rooms.js';
import { draw } from './screen-2.js';
import { saveSession, secretHid } from './session.js';
import { dObj } from './speed-2.js';
import { elevStepsG, paintTerrainG, vDpr } from './speed.js';
import { tvView } from './tv.js';

import {
  drawGrid,
  drawMood,
  drawObj,
  drawPaper,
  drawWallNet,
  floorClip,
  fogMask,
  isSolidCell,
  isTrap,
  mapScene,
  maskKey,
  maskSteps,
  sceneVars,
  sprite,
  trapFX,
  wallLayer,
} from '../../../engine/scene/index.js';
import { CELL, JOINW, STAMPS } from '../../../stamps/art/index.js';

/* ---------- Cached rendering (v17: tiles) ----------
   The map is drawn into tiles of TS device pixels: base (scenery) → frame (doors, roofs, paper, light, grid, fog) → dark.
   Only tiles on or near the screen are built, nearest the middle first, a few per animation frame, so the page never
   freezes. A small overview of the whole map is built first and shows under tiles that aren't ready yet; after a zoom,
   the old tiles keep showing (scaled) until the sharp ones arrive. Panning and zooming just scale finished images. */
export const TS = 512;
export const TB = 2;
export const TILE_MAX = 72;
export const OV_CAP = 4e6;
export const KMAX = 4;
export const VC = { k: 0, tiles: new Map(), prev: null, ov: null, fade: null, job: 0, gen: 0 };
export const mk = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};
export function wantK() {
  const dpr = vDpr();
  return Math.min(KMAX, Math.max(0.02, vs.zoom * dpr));
}
export function viewRect() {
  const W = view.clientWidth,
    H = view.clientHeight;
  return { x: -vs.panX / vs.zoom, y: -vs.panY / vs.zoom, w: W / vs.zoom, h: H / vs.zoom };
}
export const objR = (o) => {
  const d = STAMPS[o.type];
  return ((Math.max(d.w * (o.len || 1), d.h) / 2) * 1.45 + (d.light ? 1.8 : 0.6)) * o.scale * CELL;
};
export const inRect = (o, r, pad) => {
  const R = objR(o) + (pad || 0);
  return o.x + R >= r.x && o.x - R <= r.x + r.w && o.y + R >= r.y && o.y - R <= r.y + r.h;
};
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
export const tXf = (t) => ({ s: t.k, ox: -t.x * t.k + TB, oy: -t.y * t.k + TB });
export const tRect = (t) => {
  const p = TB / t.k;
  return { x: t.x - p, y: t.y - p, w: t.w + 2 * p, h: t.h + 2 * p };
};
export const tCan = (t, n) => {
  let c = t[n];
  if (!c || c.width !== t.cw || c.height !== t.ch) {
    c = t[n] = mk(t.cw, t.ch);
  }
  return c;
};
// in steps: the ground, then the stamps ~60 at a time (pump() and rebuildAll() run the steps a few ms at a time)
export function* baseSteps(t) {
  const g = tCan(t, 'base').getContext('2d'),
    { s, ox, oy } = tXf(t),
    R = tRect(t),
    W = mapScene.cols * CELL,
    H = mapScene.rows * CELL,
    ppc = s * CELL;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, t.cw, t.ch);
  g.fillStyle = '#000';
  g.fillRect(0, 0, t.cw, t.ch);
  g.setTransform(s, 0, 0, s, ox, oy);
  g.save();
  g.beginPath();
  g.rect(0, 0, W, H);
  g.clip();
  yield* paintTerrainG(g, s, ox, oy);
  g.setTransform(s, 0, 0, s, ox, oy);
  g.restore();
  yield;
  const objs = mapScene.objects.filter(
    (o) =>
      !o.hid &&
      !OPENABLE.has(o.type) &&
      !CHESTS.has(o.type) &&
      !STAMPS[o.type].top &&
      !STAMPS[o.type].roof &&
      !STAMPS[o.type].shelter &&
      !STAMPS[o.type].dm &&
      !STAMPS[o.type].anim,
  );
  let G = g;
  const step = () => {
    G.setTransform(s, 0, 0, s, ox, oy);
    G.save();
    G.beginPath();
    G.rect(0, 0, W, H);
    G.clip();
  };
  let n = 0;
  step();
  for (const o of objs)
    if (STAMPS[o.type].decal && inRect(o, R)) {
      drawObj(G, o, 1, ppc);
      if (++n % 60 === 0 || performance.now() > vs.TILE_DL) {
        G.restore();
        yield;
        step();
      }
    }
  // v27: with water anims on the map, grid + stamps go on their own layer so ripples can sit under them
  if (mapScene.objects.some((o) => STAMPS[o.type].under)) {
    G.restore();
    G = tCan(t, 'objs').getContext('2d');
    G.setTransform(1, 0, 0, 1, 0, 0);
    G.clearRect(0, 0, t.cw, t.ch);
    step();
  } else t.objs = null;
  if (mapScene.grid.show) drawGrid(G, s, vDpr()); // grid on the ground, under every stamp
  const jws = objs.filter((o) => JOINW.has(o.type) && inRect(o, R, CELL * 2));
  let jDone = false;
  for (const o of objs) {
    const d = STAMPS[o.type];
    if (d.decal) continue;
    if (JOINW.has(o.type)) {
      if (!jDone) {
        drawWallNet(G, jws, ppc);
        jDone = true;
      }
      continue;
    }
    if (inRect(o, R)) {
      drawObj(G, o, 1, ppc);
      if (++n % 60 === 0 || performance.now() > vs.TILE_DL) {
        G.restore();
        yield;
        step();
      }
    }
  }
  G.restore();
  if (G !== g) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(t.objs, 0, 0);
  }
  t.stage = 1;
}
export function buildBase(t) {
  const it = baseSteps(t);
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
  return { ...o, type: 'windowwall~open', rot: o.rot + (vs.RG.winFlip.get(i) ? 180 : 0), len: 1 };
}
// a point just inside the building a window belongs to
export function winInside(o, i) {
  const a = (o.rot * Math.PI) / 180,
    sg = vs.RG.winFlip.get(i) ? 1 : -1;
  return { x: o.x - Math.sin(a) * CELL * 0.5 * sg, y: o.y + Math.cos(a) * CELL * 0.5 * sg };
}
export function buildFrame(t) {
  t.v = (t.v || 0) + 1;
  const { s, ox, oy } = tXf(t),
    R = tRect(t),
    W = mapScene.cols * CELL,
    H = mapScene.rows * CELL,
    ppc = s * CELL,
    g = tCan(t, 'frame').getContext('2d');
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
  mapScene.objects.forEach((o, i) => {
    if (!CHESTS.has(o.type) || (o.hid && !V.found.has(i)) || !inRect(o, R)) return;
    drawObj(g, chestObj(o, i), 1, ppc);
  }); // v47: chests, open or shut
  mapScene.objects.forEach((o, i) => {
    if (o.hid && V.found.has(i) && !OPENABLE.has(o.type) && !CHESTS.has(o.type) && !STAMPS[o.type].top && inRect(o, R))
      drawObj(g, o, 1, ppc);
  });
  // roofs: stamps outside buildings, then each building still closed up (its own roof stamps, or a drawn roof)
  for (const o of mapScene.objects)
    if (STAMPS[o.type].roof && bldAt(o) < 0 && stampRoofShown(o) && inRect(o, R)) drawObj(g, o, 1, ppc);
  vs.RG.buildings.forEach((b, bi) => {
    if (!roofOn(bi)) return;
    if (b.manual.length)
      b.manual.forEach((i) => {
        if (inRect(mapScene.objects[i], R)) drawObj(g, mapScene.objects[i], 1, ppc);
      });
    else if (
      b.rects.some(
        (r) =>
          (r.x + r.w + 1) * CELL >= R.x &&
          (r.x - 1) * CELL <= R.x + R.w &&
          (r.y + r.h + 1) * CELL >= R.y &&
          (r.y - 1) * CELL <= R.y + R.h,
      )
    )
      drawBuildingRoof(g, b, bi);
  });
  // v33: tents and huts: roof (closed), dark inside (closed, hovered) or walls with the curtain tied back (open)
  mapScene.objects.forEach((o, i) => {
    if (STAMPS[o.type].shelter && inRect(o, R)) drawObj(g, shelterObj(o, i), 1, ppc);
  });
  // trees stand over roofs: redraw them clipped to the roofs
  g.save();
  if (roofPath(g, 1)) {
    g.clip();
    for (const o of mapScene.objects)
      if (isTree(o.type) && !(sceneVars.SWAY_ON && sceneVars.SWAYK.has(o.type)) && inRect(o, R)) drawObj(g, o, 1, ppc);
  }
  g.restore();
  // doors, then windows on roof edges, then open windows
  mapScene.objects.forEach((o, i) => {
    if (!OPENABLE.has(o.type) || !inRect(o, R)) return;
    if (secretHid(i)) {
      const D = vs.RG.disg && vs.RG.disg.get(i);
      if (D) {
        if (JOINW.has(D.o.type)) drawWallNet(g, [D.o, ...D.nb], ppc);
        else drawObj(g, D.o, 1, ppc);
      }
      return;
    }
    if (doorShown(i)) drawObj(g, doorObj(o, i), 1, ppc);
  });
  mapScene.objects.forEach((o, i) => {
    if (!WINDOWS.has(o.type) || !doorShown(i) || !inRect(o, R)) return;
    const bi = vs.RG.winFlip.has(i) ? bldAt(winInside(o, i)) : -1;
    if (bi >= 0 && roofOn(bi)) wallLayer(g, o, 'c', ppc);
    if (V.open.has(i)) drawObj(g, winOpenObj(o, i), 1, ppc);
  });
  // v44: windmills over everything (roofs included); the one under the DM's mouse is left out
  mapScene.objects.forEach((o, i) => {
    const d = STAMPS[o.type];
    if (d.top && !d.anim && !d.dm && o !== V.peekM && (!o.hid || V.found.has(i)) && inRect(o, R)) drawObj(g, o, 1, ppc);
  });
  // sprung traps: their aftermath (spikes up, open pit, rubble, net...) under the paper and lighting like the scenery
  g.save();
  floorClip(g);
  for (const i of V.sprung) {
    const o = mapScene.objects[i];
    if (o && isTrap(o) && inRect(o, R, CELL * 6)) trapFX(g, o, 1, V.seed.get(i) || 0);
  }
  g.restore();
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
    d = STAMPS[t],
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
  if (!V.dark || !vs.RG) return;
  g.setTransform(s, 0, 0, s, ox, oy);
  const PA = [new Path2D(), new Path2D()],
    e = 0.8 / s,
    cols = vs.RG.cols,
    any = { v: false };
  const lv = (r) => (V.vis[r] ? -1 : V.dim && V.dim[r] ? 1 : 0);
  const r0x = Math.max(0, Math.floor(R.x / CELL) - 1),
    r0y = Math.max(0, Math.floor(R.y / CELL) - 1),
    r1x = Math.min(cols, Math.ceil((R.x + R.w) / CELL) + 1),
    r1y = Math.min(vs.RG.rows, Math.ceil((R.y + R.h) / CELL) + 1);
  const cellLv = (X, Y) => {
    const h = vs.RG.half.get(X + ',' + Y);
    return h === undefined ? lv(vs.RG.reg[Y * cols + X]) : Math.min(lv(vs.RG.reg[h]), lv(vs.RG.reg[h + 1]));
  };
  // v31: neighbouring floor cells of a rock cell, with their darkness level
  const nbrs = (x, y) => {
    const a = [];
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx,
          Y = y + dy;
        if ((!dx && !dy) || X < 0 || Y < 0 || X >= cols || Y >= vs.RG.rows || isSolidCell(X, Y)) continue;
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
              let c = -1;
              if (i < SN) {
                const u = (i + 0.5) / SN;
                let bd = 1e9;
                for (const n of nb) {
                  const d = dCell(u, v, n[0], n[1]);
                  if (d < bd - 1e-9) {
                    bd = d;
                    c = n[2];
                  } else if (d < bd + 1e-9 && c < 0) c = n[2];
                }
              }
              if (c !== rl) {
                if (rl >= 0) {
                  const x0 = X + run * q - (run ? 0 : eL),
                    x1 = X + i * q + (i < SN ? 0 : eR);
                  spP[rl].rect(x0, y0, x1 - x0, y1 - y0);
                  spAny = true;
                }
                run = i;
                rl = c;
              }
            }
          }
        }
        continue;
      }
      const key = x + ',' + y,
        h = vs.RG.half.get(key),
        X = x * CELL,
        Y = y * CELL;
      if (h === undefined) {
        const l = lv(vs.RG.reg[y * cols + x]);
        if (l >= 0) {
          PA[l].rect(X - e, Y - e, CELL + 2 * e, CELL + 2 * e);
          any.v = true;
        }
        continue;
      }
      const d = vs.RG.diag.get(key);
      for (const k of [0, 1]) {
        const l = lv(vs.RG.reg[h + k]);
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
  if (spAny) {
    const bl = Math.max(0.5, ppc * 0.03),
      hasF = 'filter' in g;
    if (hasF) g.filter = 'blur(' + bl.toFixed(1) + 'px)';
    g.fillStyle = '#000';
    g.fill(spP[0]);
    g.fillStyle = 'rgba(0,0,0,.6)';
    g.fill(spP[1]);
    if (hasF) g.filter = 'none';
  }
  // cut out the walls and doors the players can see, and the roofs still on
  g.globalCompositeOperation = 'destination-out';
  for (const [i, rs] of vs.RG.walls) {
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
  // v44.1: windmills sit on the roof, so they show over dark rooms too
  mapScene.objects.forEach((o, i) => {
    const d = STAMPS[o.type];
    if (d.top && !d.anim && o !== V.peekM && (!o.hid || V.found.has(i)) && inRect(o, R)) maskObj(g, o, ppc);
  });
  g.globalCompositeOperation = 'source-over';
}
export function stepTile(t) {
  if (t.stage === 0) {
    if (!t.it) t.it = baseSteps(t);
    if (t.it.next().done) t.it = null;
  } else if (t.stage === 1) buildFrame(t);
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
  }
  return t;
}
export const useTiles = () => !!VC.ov && VC.k > VC.ov.k * 1.15;
// at (about) the overview's scale, the overview is all we need
// do tile work for ~12 ms, then let the page breathe; repeats until every needed tile is finished
export const screenMissing = () =>
  useTiles() && neededTiles(VC.k).some((n) => n.inV && ((VC.tiles.get(n.key) || {}).stage || 0) < 3);
export function pump() {
  VC.job = 0;
  if (!V.loaded || !VC.ov) return;
  const t0 = performance.now();
  vs.TILE_DL = t0 + 12;
  let more = false;
  if (screenMissing()) busy(true);
  if (useTiles()) {
    const need = neededTiles(VC.k);
    for (const n of need) {
      const t = tileFor(n);
      while (t.stage < 3 && performance.now() - t0 < 12) stepTile(t);
      if (t.stage < 3) {
        more = true;
        break;
      }
    }
    if (!more) {
      if (VC.prev) {
        VC.prev = null;
      }
      // drop tiles far from the view when there are too many
      if (VC.tiles.size > TILE_MAX) {
        const keep = new Set(need.map((n) => n.key));
        for (const k of VC.tiles.keys()) {
          if (VC.tiles.size <= TILE_MAX) break;
          if (!keep.has(k)) VC.tiles.delete(k);
        }
      }
    }
  }
  busy(more && screenMissing());
  draw();
  if (more) VC.job = setTimeout(pump, 0);
}
export function schedule() {
  if (!VC.job) VC.job = setTimeout(pump, 0);
}
/* ---------- Scheduling ---------- */
vs.busyT = 0;
// shown at once (so it's on screen before the next heavy step starts); hidden a moment after the work ends so it doesn't flicker
export function busy(on) {
  clearTimeout(vs.busyT);
  const b = $('busy');
  if (on) {
    b.classList.toggle('first', !VC.ov);
    $('busyTxt').textContent = VC.ov ? 'Rendering…' : 'Loading map…';
    b.hidden = false;
  } else
    vs.busyT = setTimeout(() => {
      b.hidden = true;
    }, 150);
}
// full rebuild (map loaded, grid look changed): overview first (one quick pass over the whole map), then tiles
export async function rebuildAll() {
  if (!V.loaded) return;
  sceneVars.SWAY_ON = !!ask('swayOn'); // TM0.6: the wind plug-in
  const swb = sceneVars.SWAY_ON;
  busy(true);
  clearTimeout(VC.job);
  VC.job = 0;
  camReset(); // TM0.7: no camera hold over a picture of another map or level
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
  if (!(await runSliced(baseSteps(ov), alive))) return;
  buildFrame(ov);
  buildDark(ov);
  VC.ov = ov;
  VC.sway = swb;
  VC.ovLv = mapScene.cur;
  VC.tiles = new Map();
  VC.prev = null;
  VC.fade = null;
  VC.k = wantK();
  console.log('viewer: overview', Math.round(performance.now() - t0) + 'ms', ov.cw + '×' + ov.ch);
  busy(false);
  draw();
  schedule();
}
// doors, windows, rooms, traps changed: frames and darkness again (on-screen tiles now, the rest as they're needed)
export function refreshState(fade) {
  if (!V.loaded) return;
  computeVisible();
  if (VC.ov) refreshFrames(fade);
  saveSession();
  draw();
}
export function refreshFrames(fade) {
  fade = fade && V.dark && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  VC.prev = null; // old-zoom tiles would show the old state
  const all = [VC.ov, ...VC.tiles.values()],
    need = new Set(
      useTiles()
        ? neededTiles(VC.k)
            .filter((n) => n.inV)
            .map((n) => n.key)
        : [],
    );
  for (const t of all) {
    if (t.stage < 1) continue;
    if (t === VC.ov || need.has(t.key)) {
      buildFrame(t);
      buildDark(t, fade);
      if (!fade) t.old = null;
    } else {
      t.old = null;
      t.stage = 1;
    }
  }
  VC.fade = fade ? { t0: performance.now(), dur: 650 } : null;
  schedule();
}
vs.zoomT = 0;
// TM0.4.1 (speed): while the view is only being panned (same zoom), the still screen picture and the swaying crowns are slid
// instead of redrawn every frame; PAN_REST ms after the last move everything is drawn exactly again.
export const PAN_REST = 160;
export const panning = () => performance.now() - (vs.panT || 0) < PAN_REST;
export function viewChanged() {
  // TM0.7: a zoom, or a pan straight after one, shows the last picture moved and scaled until the camera rests (../camera.js)
  if ((vs.panZ === undefined ? CAM.lz : vs.panZ) !== vs.zoom || camMoving()) camHold(view, VC.ov, vDpr(), draw);
  if (vs.panZ === vs.zoom) {
    vs.panT = performance.now();
    clearTimeout(vs.panRestT);
    vs.panRestT = setTimeout(draw, PAN_REST + 20);
  } else vs.panT = 0;
  vs.panZ = vs.zoom;
  tvView();
  draw();
  clearTimeout(vs.zoomT);
  if (VC.ov) {
    const k = wantK();
    if (screenMissing() || (k > VC.ov.k * 1.15 && (VC.k < k * 0.87 || (VC.k > k * 1.7 && VC.k > 0.3)))) busy(true);
  }
  vs.zoomT = setTimeout(() => {
    if (!V.loaded || !VC.ov) return;
    const k = wantK();
    if (VC.k < k * 0.87 || (VC.k > k * 1.7 && VC.k > 0.3)) {
      if (useTiles() && !VC.prev) VC.prev = VC.tiles;
      VC.tiles = new Map();
      VC.k = k;
    }
    if (!screenMissing()) busy(false);
    schedule();
  }, 220);
  if (useTiles()) schedule();
}
/* ---------- Screen ---------- */
vs.hoverDoor = -1;
vs.hoverLink = -1;
vs.hoverLinkT = undefined;
vs.hoverChest = -1;
export const rafD = 0;
export const vAnimTO = 0;
export const vScr = {};
export function vScratch(n, w, h) {
  let c = vScr[n];
  if (!c) {
    c = vScr[n] = document.createElement('canvas');
  }
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  return c;
}
