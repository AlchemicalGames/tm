// Picture quality, the still screen picture, animated stamps, night lighting, ping and the overlays.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import { emit } from '../../../plugins/host.js';
import './tokens-5.js'; // load order: this file's code runs after the one before it, as in v63
import { vs } from './vars.js';
import { frameBeat } from '../frame.js';
import { camDraw, camPicture } from '../camera.js';
import { prefs } from '../prefs.js';
import { $, PRUL, view } from './basics.js';
import { drawGore } from './monsters-2.js';
import { V } from './rooms.js';
import { draw } from './screen-2.js';
import { TB, VC, panning, rebuildAll, screenMissing, useTiles, vScratch, viewChanged } from './screen.js';
import { saveSession, snapPan, toast } from './session.js';
import { pingSfx } from './sound.js';
import { drawScars, tplQuiet } from './tokens-2.js';
import { fxCol } from './tokens-3.js';
import { drawSpellFx } from './tokens-5.js';
import {
  PINGS,
  TV,
  drawMeasure,
  drawTokens,
  drawTpl,
  peekDark,
  rulerPts,
  tokById,
  tokPlayers,
  tplVisible,
} from './tokens.js';
import { tvSend } from './tv.js';

import { pixelRatio } from '../../../engine/quality.js';
import {
  MK,
  bankEdge,
  blur1,
  devCells,
  drawBelow,
  drawCarve,
  drawDiagHalves,
  drawElevation,
  drawFx,
  edgeRuns,
  hardTerrain,
  inkEdge,
  liquidRuns,
  mapScene,
  marching,
  maskPaint,
  pat,
  plIn,
  sceneVars,
  scratchC,
  terrainMasks,
  viewWorld,
  vnoise,
  worldPolys,
} from '../../../engine/scene/index.js';
import { CELL, NATURAL_EDGE, SHORE_WET, TAU, UNDER_BG } from '../../../stamps/art/index.js';

/* ======================================================================
   v56 — performance round 2 (2026-11-30, after the measured review):
   1 picture quality (fewer pixels on 4K screens) · 2 one still screen picture · 3 animated stamps redrawn 8–12×/s
   into their own little pictures, water cut-out mask cached · 4 the DM screen doesn't animate when a TV is linked ·
   5 night lighting layers cached · 6 cheaper fog (in v56-sky) · 7 shorter freezes while tiles build (stepTile budget)
   ====================================================================== */

/* ---------- 1. picture quality: the canvas is drawn at fewer pixels and the browser scales it up ---------- */
vs.RQ = 'auto';
try {
  vs.RQ = prefs.getItem('rq') || 'auto';
} catch (e) {}
export function rqF() {
  if (vs.RQ === 'auto') {
    const w = ((view && view.clientWidth) || 1600) * pixelRatio('full');
    return Math.max(0.6, Math.min(1, 2560 / w));
  }
  const f = +vs.RQ;
  return f > 0 && f <= 1 ? f : 1;
}
export function vDpr() {
  return pixelRatio('full') * rqF();
}
export function rqSet(v) {
  vs.RQ = v;
  try {
    prefs.setItem('rq', v);
  } catch (e) {}
  const sel = $('rqSel');
  if (sel) sel.value = v;
  if (V.loaded) rebuildAll();
  draw();
}
window.addEventListener('storage', (e) => {
  if (e.key === 'tme-rq') {
    vs.RQ = e.newValue || 'auto';
    const sel = $('rqSel');
    if (sel) sel.value = vs.RQ;
    if (V.loaded) rebuildAll();
    draw();
  }
});
try {
  const sel = $('rqSel');
  if (sel) {
    sel.value = vs.RQ;
    sel.onchange = (e) => {
      rqSet(e.target.value);
      const f = rqF();
      toast(
        `Picture quality: ${Math.round(f * 100)}% of full resolution on this screen${f < 1 ? ' (lighter on the computer)' : ''}.`,
      );
    };
  }
} catch (e) {}
/* ---------- 4. the DM screen when a TV window shows the players' view: no animation at all ---------- */
export function dmStill() {
  return vs.ROLE === 'dm' && TV.linked && V.screens === 'two';
}
vs.DMS_WAS = false;
// the DM window still runs the wind, weather and wildlife for the TV, without drawing them

setInterval(() => {
  const st = dmStill();
  if (st !== vs.DMS_WAS) {
    vs.DMS_WAS = st;
    emit('stillChanged'); // TM0.6: the plug-ins drop their particles
    draw();
  }
  if (!st || !V.loaded) return;
  const now = performance.now();
  emit('stillStep', now); // TM0.6: wind, weather and wildlife go on for the TV
}, 60);
/* ---------- 2. one still screen picture: tiles + still tree crowns + darkness, redrawn only when something in it changes ---------- */
export function tileSig(v) {
  let r = '';
  const add = (t) => {
    if (!t || t.stage < 3 || t.x + t.w < v.x || t.x > v.x + v.w || t.y + t.h < v.y || t.y > v.y + v.h) return;
    r += (t.key || 'ov') + ':' + t.k + ':' + (t.v || 0) + (t.empty ? 'e' : '') + ';';
  };
  add(VC.ov);
  if (useTiles()) {
    if (VC.prev) for (const t of VC.prev.values()) add(t);
    for (const t of VC.tiles.values()) add(t);
  }
  return r;
}
// one tile onto G (m: undefined = picture+darkness, 1 = picture only, 2 = darkness only)
export function tilePut(G, t, m, s, dpr, v, shx, shy, fa) {
  if (t.stage < 3) return;
  if (t.x + t.w < v.x || t.x > v.x + v.w || t.y + t.h < v.y || t.y > v.y + v.h) return;
  const dx = (vs.panX + t.x * vs.zoom) * dpr + shx,
    dy = (vs.panY + t.y * vs.zoom) * dpr + shy,
    dw = t.w * s,
    dh = t.h * s,
    sw = t.cw - 2 * TB,
    sh = t.ch - 2 * TB;
  if (m !== 2) {
    G.imageSmoothingQuality = s / t.k < 1 ? 'high' : 'medium';
    G.drawImage(t.frame, TB, TB, sw, sh, dx, dy, dw, dh);
  }
  if (m === 1) return;
  if (V.dark && !t.empty) {
    if (peekDark()) G.globalAlpha = 0.55;
    G.drawImage(t.dark, TB, TB, sw, sh, dx, dy, dw, dh);
    G.globalAlpha = 1;
  }
  if (fa && t.old) {
    G.globalAlpha = fa;
    G.drawImage(t.old, TB, TB, sw, sh, dx, dy, dw, dh);
    G.globalAlpha = 1;
  }
}
export const SCR = { k: '', c: null };
// TM0.4.1: the still screen picture with a margin of a quarter screen on every side, for sliding during a pan
export function scrBuildMargin(kb, W, H, ox, oy, s, dpr, v, SW, split) {
  const M = Math.round(Math.max(W, H) * 0.25),
    CW = W + 2 * M,
    CH = H + 2 * M,
    mv = { x: v.x - M / s, y: v.y - M / s, w: v.w + (2 * M) / s, h: v.h + (2 * M) / s };
  if (SW) emit('crownsPrep', s, dpr, 0, 0, !split, M);
  const C = vScratch('scrm', CW, CH),
    g = C.getContext('2d');
  SCR.cm = C;
  (g.setTransform(1, 0, 0, 1, 0, 0), (g.globalAlpha = 1), (g.globalCompositeOperation = 'source-over'));
  g.fillStyle = '#000';
  g.fillRect(0, 0, CW, CH);
  g.imageSmoothingEnabled = true;
  const P = (t, m) => tilePut(g, t, m, s, dpr, mv, M, M, 0);
  if (split) {
    P(VC.ov, 1);
    if (useTiles()) {
      if (VC.prev) for (const t of VC.prev.values()) P(t, 1);
      for (const t of VC.tiles.values()) P(t, 1);
    }
    emit('crownsStill', g);
    for (const t of useTiles() ? [...VC.tiles.values()] : [VC.ov]) P(t, 2);
  } else {
    P(VC.ov);
    if (useTiles()) {
      if (VC.prev) for (const t of VC.prev.values()) P(t);
      for (const t of VC.tiles.values()) P(t);
    }
    if (SW) emit('crownsStill', g);
  }
  Object.assign(SCR, { kb, m: M, ox, oy, k: '' }); // k: the exact picture is drawn again once the pan stops
}
export function scrDraw(vg, s, dpr, v, SW, TSIG) {
  const W = view.width,
    H = view.height,
    ox = vs.panX * dpr,
    oy = vs.panY * dpr,
    split = SW && (!useTiles() || !screenMissing());
  // TM0.4.1 (speed): during a pan, slide a picture built with a margin round the screen instead of redrawing it each frame
  if (panning()) {
    const kb = [W, H, s, V.dark ? 1 : 0, peekDark() ? 1 : 0, SW ? 1 : 0, split ? 1 : 0].join('|');
    if (!(SCR.cm && SCR.kb === kb && Math.abs(ox - SCR.ox) <= SCR.m && Math.abs(oy - SCR.oy) <= SCR.m))
      scrBuildMargin(kb, W, H, ox, oy, s, dpr, v, SW, split);
    (vg.setTransform(1, 0, 0, 1, 0, 0), (vg.globalAlpha = 1));
    vg.drawImage(SCR.cm, ox - SCR.ox - SCR.m, oy - SCR.oy - SCR.m);
    camPicture(SCR.cm, s, SCR.ox + SCR.m, SCR.oy + SCR.m, VC.ov, vs.zoom); // TM0.7.1: what a camera hold slides
    if (SW) emit('crownsLive', vg, s, dpr, 0, 0);
    return;
  }
  if (SW) emit('crownsPrep', s, dpr, 0, 0, !split);
  const k = [W, H, ox, oy, s, TSIG, V.dark ? 1 : 0, peekDark() ? 1 : 0, SW ? vs.SWC.ver : -1, split ? 1 : 0].join('|');
  const C = SCR.c || (SCR.c = document.createElement('canvas'));
  if (k !== SCR.k || C.width !== W || C.height !== H) {
    if (C.width !== W || C.height !== H) {
      C.width = W;
      C.height = H;
    }
    const g = C.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);
    g.imageSmoothingEnabled = true;
    const P = (t, m) => tilePut(g, t, m, s, dpr, v, 0, 0, 0);
    if (split) {
      P(VC.ov, 1);
      if (useTiles()) {
        if (VC.prev) for (const t of VC.prev.values()) P(t, 1);
        for (const t of VC.tiles.values()) P(t, 1);
      }
      emit('crownsStill', g);
      for (const t of useTiles() ? [...VC.tiles.values()] : [VC.ov]) P(t, 2);
    } else {
      P(VC.ov);
      if (useTiles()) {
        if (VC.prev) for (const t of VC.prev.values()) P(t);
        for (const t of VC.tiles.values()) P(t);
      }
      if (SW) emit('crownsStill', g);
    }
    SCR.k = k;
  }
  vg.setTransform(1, 0, 0, 1, 0, 0);
  vg.globalAlpha = 1;
  vg.drawImage(C, 0, 0);
  camPicture(C, s, ox, oy, VC.ov, vs.zoom); // TM0.7.1: what a camera hold slides
  if (SW) emit('crownsLive', vg, s, dpr, 0, 0);
}
// TM0.7.1: while the camera moves (../camera.js): the finished tiles (for edges a zoom out uncovers), then the last still
// picture slid and scaled, then the swaying crowns live
export function scrHeld(vg, s, dpr, v, SW) {
  vg.imageSmoothingEnabled = true;
  tilePut(vg, VC.ov, undefined, s, dpr, v, 0, 0, 0);
  if (useTiles()) for (const t of VC.tiles.values()) tilePut(vg, t, undefined, s, dpr, v, 0, 0, 0);
  camDraw(vg, s, vs.panX * dpr, vs.panY * dpr);
  if (SW) emit('crownsLive', vg, s, dpr, 0, 0);
}
/* ---------- 3. animated stamps: never drawn from scratch every frame ----------
   Fire and glow stamps (candles, torches, campfires, braziers, magic flames, glow, bubbles) play a pre-recorded 12-frame
   loop shared by every identical stamp (each starts at its own point in the loop); the loop is re-recorded when the zoom
   or the wind changes. Everything else (water, steam, fog, windmills, flags…) is redrawn into its own little picture only
   8–12 times a second. Water that sits under other stamps has the stamps cut out of its little picture (per view), so
   no full-screen compositing is needed. */

// how far round an animated stamp its drawing can reach (cloth on poles reaches well past the stamp's box)

// one redraw timer for everything that animates: the soonest request wins
export const WF = { to: 0, at: 0 };
export function wantFrame(ms) {
  if (ms <= frameBeat()) return draw();
  const at = performance.now() + ms;
  if (WF.to && WF.at <= at) return;
  clearTimeout(WF.to);
  WF.at = at;
  WF.to = setTimeout(() => {
    WF.to = 0;
    draw();
  }, ms);
}
/* ---------- 5. night lighting: the mood layers are kept per view instead of being redrawn every frame ---------- */
sceneVars.MOOD_CACHE = 0;
export const MOODC = new Map();
sceneVars.moodLayers = (...a) => moodLayers(...a);
sceneVars.quickShadow = true;
export function moodLayers(M, cw, ch, s, ox, oy, k, lights, tg) {
  const W = mapScene.cols * CELL,
    H = mapScene.rows * CELL;
  const key = [
    cw,
    ch,
    s,
    ox,
    oy,
    mapScene.mood.type,
    k,
    mapScene.cur,
    tg ? 1 : 0,
    lights.map((o) => Math.round(o.x) + ',' + Math.round(o.y) + ',' + Math.round(o.r)).join(';'),
  ].join('|');
  let L = MOODC.get(key);
  if (L) {
    MOODC.delete(key);
    MOODC.set(key, L);
    return L;
  }
  L = (M.layers || []).map((Ly) => {
    const c = document.createElement('canvas');
    c.width = cw;
    c.height = ch;
    const mg = c.getContext('2d');
    mg.setTransform(s, 0, 0, s, ox, oy);
    mg.fillStyle = Ly.c;
    mg.fillRect(0, 0, W, H);
    if (Ly.lit) {
      mg.globalCompositeOperation = 'destination-out';
      if (tg) mg.drawImage(tg.a, 0, 0, W, H);
      for (const o of lights) {
        const r = o.r,
          gr = mg.createRadialGradient(o.x, o.y, 0, o.x, o.y, r);
        gr.addColorStop(0, 'rgba(0,0,0,1)');
        gr.addColorStop(0.45, 'rgba(0,0,0,.85)');
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        mg.fillStyle = gr;
        mg.fillRect(o.x - r, o.y - r, r * 2, r * 2);
      }
      mg.globalCompositeOperation = 'source-over';
    }
    return c;
  });
  MOODC.set(key, L);
  while (MOODC.size > 4) MOODC.delete(MOODC.keys().next().value);
  return L;
}
/* ---------- 7. tiles build in small steps: terrain painting yields between terrain layers, stamps every ~12 ms ---------- */
vs.TILE_DL = 0;
export function* paintTerrainG(g, s, ox, oy) {
  const W = mapScene.cols * CELL,
    H = mapScene.rows * CELL,
    dl = () => performance.now() > vs.TILE_DL;
  g.setTransform(s, 0, 0, s, ox, oy);
  g.fillStyle = pat(g, mapScene.bg);
  g.fillRect(0, 0, W, H);
  if (!mapScene.smooth) {
    hardTerrain(g);
    drawDiagHalves(g);
    drawElevation(g, s, ox, oy);
    drawCarve(g, s, ox, oy);
    drawBelow(g, s, ox, oy);
    return;
  }
  const cw = g.canvas.width,
    ch = g.canvas.height,
    vr = viewWorld(g, s, ox, oy),
    getLg = () => {
      sceneVars.layerC = scratchC(cw, ch);
      const lg = sceneVars.layerC.getContext('2d');
      lg.imageSmoothingEnabled = true;
      lg.imageSmoothingQuality = 'high';
      return lg;
    };
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  const masks = terrainMasks(),
    anyShore = masks.some((x) => x.shore),
    PAD = CELL * 1.2;
  for (const m of masks) {
    const lg = getLg();
    g.setTransform(s, 0, 0, s, ox, oy);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    if (m.shore && mapScene.shore) {
      maskPaint(g, lg, m.shore, 'shore', s, ox, oy, vr);
      m.shore.polys.forEach((pl, i) => {
        if (plIn(pl, vr, PAD)) bankEdge(g, pl, i * 5 + 3);
      });
    }
    maskPaint(g, lg, m, m.t, s, ox, oy, vr);
    for (const c of m.comps) {
      const d = devCells(c.cx, c.cy, c.cw, c.ch, s, ox, oy, cw, ch);
      if (!d) continue;
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.beginPath();
      g.rect(d.x, d.y, d.w, d.h);
      g.clip();
      g.setTransform(s, 0, 0, s, ox, oy);
      g.drawImage(c.edge, c.x * CELL, c.y * CELL, c.w * CELL, c.h * CELL);
      g.restore();
    }
    const tuft = NATURAL_EDGE[m.t] && !(SHORE_WET.has(m.t) && anyShore && mapScene.shore) && !UNDER_BG[mapScene.bg];
    m.polys.forEach((pl, i) => {
      if (!plIn(pl, vr, PAD)) return;
      edgeRuns(pl).forEach((run, j) =>
        liquidRuns(run, true).forEach((r2, k2) => inkEdge(g, r2, tuft, i * 7 + j * 3 + k2 * 5 + m.t.length)),
      );
    });
    if (dl()) yield;
  }
  g.setTransform(s, 0, 0, s, ox, oy);
  drawFx(g, getLg(), masks.fx, s, ox, oy, vr);
  if (dl()) yield;
  g.setTransform(s, 0, 0, s, ox, oy);
  drawDiagHalves(g);
  drawElevation(g, s, ox, oy);
  if (dl()) yield;
  g.setTransform(s, 0, 0, s, ox, oy);
  drawCarve(g, s, ox, oy);
  drawBelow(g, s, ox, oy);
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
/* ---------- ping ---------- */
export function addPing(x, y) {
  PINGS.push({ x, y, t0: performance.now() });
  draw();
}
vs.lastPing = null;
export function doPing(p) {
  addPing(p.x, p.y);
  pingSfx();
  tvSend({ t: 'ping', x: p.x, y: p.y });
  const now = performance.now();
  if (vs.lastPing && now - vs.lastPing.t < 650 && Math.hypot(vs.lastPing.x - p.x, vs.lastPing.y - p.y) < CELL * 1.2) {
    vs.panX = view.clientWidth / 2 - p.x * vs.zoom;
    vs.panY = view.clientHeight / 2 - p.y * vs.zoom;
    snapPan();
    viewChanged();
    saveSession();
    if (V.lockTv) tvSend({ t: 'center', x: p.x, y: p.y });
    vs.lastPing = null;
    return;
  }
  vs.lastPing = { t: now, x: p.x, y: p.y };
}
export function drawPings(g, s) {
  const now = performance.now();
  for (let i = PINGS.length - 1; i >= 0; i--) {
    const P = PINGS[i],
      t = (now - P.t0) / 1700;
    if (t >= 1) {
      PINGS.splice(i, 1);
      continue;
    }
    for (const k of [0, 0.3]) {
      const u = (t - k) / 0.7;
      if (u < 0 || u > 1) continue;
      g.strokeStyle = 'rgba(255,214,110,' + ((1 - u) * 0.95).toFixed(3) + ')';
      g.lineWidth = (5 * (1 - u) + 1.5) / s;
      g.beginPath();
      g.arc(P.x, P.y, CELL * (0.25 + u * 1.5), 0, TAU);
      g.stroke();
    }
    g.fillStyle = 'rgba(255,214,110,' + (1 - t).toFixed(3) + ')';
    g.beginPath();
    g.arc(P.x, P.y, CELL * 0.13, 0, TAU);
    g.fill();
  }
  if (PINGS.length) draw();
}
/* ---------- everything drawn over the map (world coords at scale s) ---------- */
export function drawTvRect(g, s) {
  const r = TV.view,
    z = TV.size;
  if (!r || !z || !z.w || !z.h) return;
  const k = Math.min(z.w / r.w, z.h / r.h),
    w = z.w / k,
    h = z.h / k,
    x = r.x + r.w / 2 - w / 2,
    y = r.y + r.h / 2 - h / 2;
  g.save();
  g.strokeStyle = 'rgba(255,196,90,.9)';
  g.lineWidth = 3 / s;
  g.setLineDash([12 / s, 8 / s]);
  g.strokeRect(x, y, w, h);
  g.setLineDash([]);
  g.font = '700 ' + (13 / s).toFixed(3) + 'px "IBM Plex Sans",system-ui,sans-serif';
  g.fillStyle = 'rgba(255,196,90,.95)';
  g.textBaseline = 'top';
  g.textAlign = 'left';
  g.fillText('TV', x + 7 / s, y + 6 / s);
  g.restore();
}
export function drawTable(g, s) {
  const L = vs.ROLE === 'tv' ? vs.LIVE || {} : { ruler: vs.RULER, drag: vs.DRAG, tpl: vs.TPLP, fxd: vs.FXD };
  drawScars(g, s);
  drawGore(g, s);
  drawSpellFx(g, s);
  const tpls = V.tpls.filter((T) => T.lv === mapScene.cur && tplVisible(T));
  for (const T of tpls) {
    if (!tplQuiet(T)) drawTpl(g, s, T, false, false);
    else if (vs.ROLE !== 'tv' && T.id === vs.HOVT) drawTpl(g, s, T, false, false, true);
  }
  const live = L.tpl && L.tpl.lv === mapScene.cur && tplVisible(L.tpl) ? L.tpl : null;
  if (live) drawTpl(g, s, live, true, false);
  if (vs.ROLE === 'dm' && vs.vTool === 'tpl' && !vs.TPLP && !vs.FXD && vs.TPLHOV && vs.TPLC.sh !== 'emanation')
    drawTpl(g, s, { ...vs.TPLC, lv: mapScene.cur, x: vs.TPLHOV[0], y: vs.TPLHOV[1] }, false, true);
  drawTokens(g, s, L.drag, live ? tpls.concat([live]) : tpls);
  if (L.drag) {
    const t = tokById(L.drag.id),
      P = L.drag.path;
    if (t && (vs.ROLE === 'dm' || tokPlayers(t, L.drag.to[0], L.drag.to[1])))
      drawMeasure(
        g,
        s,
        P && Array.isArray(P.pts) && P.pts.length > 1 ? P.pts : [L.drag.from, L.drag.to],
        '#ffd66e',
        false,
        P && typeof P.txt === 'string' ? P.txt.slice(0, 60) : null,
      );
  }
  if (L.ruler) drawMeasure(g, s, rulerPts(L.ruler), '#ffd66e');
  for (const R of PRUL.values()) if (R.lv === mapScene.cur && R.pts) drawMeasure(g, s, R.pts, '#9fd27a'); // v61: players' rulers
  if (L.fxd) {
    const T = V.tpls.find((q) => q.id === L.fxd.id);
    if (T && T.lv === mapScene.cur && tplVisible(T)) drawMeasure(g, s, [L.fxd.from, L.fxd.to], fxCol(T), true);
  }
  drawPings(g, s);
  if (vs.ROLE === 'dm' && V.lockTv && TV.linked) drawTvRect(g, s);
}
