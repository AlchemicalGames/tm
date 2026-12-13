// Picture quality, the still screen picture, animated stamps, night lighting, ping and the overlays.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import { emit } from '../../../plugins/host.js';
import './tokens-5.js'; // load order: this file's code runs after the one before it, as in v63
import { vs } from './vars.js';
import { frameBeat } from '../frame.js';
import { CAM, camDraw, camPicture } from '../camera.js';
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
  cellVisible,
  drawMeasure,
  drawTokens,
  drawTpl,
  peekDark,
  rulerPts,
  tokById,
  tokPlayers,
  tplVisible,
  tvPlain,
} from './tokens.js';
import { tvSend } from './tv.js';
import { themeHex } from '../../../ui/play-look.js';

import { moodCache } from '../../../engine/mood-cache.js';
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
// TM1.0.3: may the players not see a tree here? (its crown then stands at rest in the tiles; screen.js frameSteps)
sceneVars.swayHidden = (x, y) => !cellVisible(x, y);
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
    G.imageSmoothingQuality = 'medium'; // TM1.0.3: 'high' when drawn smaller could make the graphics card build mipmaps each time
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
// TM0.4.1: the still screen picture with a margin of a quarter screen on every side, for sliding during a pan.
// TM1.0.3: just tiles and darkness now (the still tree crowns are in the tiles), so a margin rebuild is cheap tile blits.
// TM1.0.3: when the last margin picture is still right (same zoom and darkness, nothing in it changed, a whole number of
// pixels away) it is shifted into the other of two canvases and only the strips the pan uncovered are drawn from the tiles
export function scrBuildMargin(kb, W, H, ox, oy, s, dpr, v) {
  const M = Math.round(Math.max(W, H) * 0.25),
    CW = W + 2 * M,
    CH = H + 2 * M,
    mv = { x: v.x - M / s, y: v.y - M / s, w: v.w + (2 * M) / s, h: v.h + (2 * M) / s },
    old = SCR.cm,
    dx = ox - SCR.ox,
    dy = oy - SCR.oy,
    shift =
      old && SCR.kb === kb && SCR.m === M && old.width === CW && old.height === CH && Math.abs(dx) < CW && Math.abs(dy) < CH &&
      dx === Math.round(dx) && dy === Math.round(dy) && tileSig(SCR.mrect) === SCR.msig;
  const C = vScratch(old && old === vScratch('scrm', CW, CH) ? 'scrm2' : 'scrm', CW, CH),
    g = C.getContext('2d');
  SCR.cm = C;
  (g.setTransform(1, 0, 0, 1, 0, 0), (g.globalAlpha = 1), (g.globalCompositeOperation = 'source-over'));
  g.fillStyle = '#000';
  g.fillRect(0, 0, CW, CH);
  g.imageSmoothingEnabled = true;
  // ...and the first one of a pan starts from the exact still picture on screen, when it is for this view
  const X = SCR.cx,
    fromExact = !shift && SCR.c && X && X.kb === kb && X.ox === ox && X.oy === oy && X.sig === tileSig(v);
  const strips = [];
  if (shift) {
    g.drawImage(old, dx, dy);
    if (dx > 0) strips.push([0, 0, dx, CH]);
    if (dx < 0) strips.push([CW + dx, 0, -dx, CH]);
    if (dy > 0) strips.push([0, 0, CW, dy]);
    if (dy < 0) strips.push([0, CH + dy, CW, -dy]);
    SCR.shifted = (SCR.shifted || 0) + 1;
  } else if (fromExact) {
    g.drawImage(SCR.c, M, M);
    strips.push([0, 0, CW, M], [0, M + H, CW, M], [0, M, M, H], [M + W, M, M, H]);
  } else stillOnto(g, s, dpr, mv, M);
  {
    // the uncovered strips (device pixels of C), each drawn from the tiles reaching it, clipped to it
    for (const [x, y, w, h] of strips) {
      g.save();
      g.beginPath();
      g.rect(x, y, w, h);
      g.clip();
      stillOnto(g, s, dpr, { x: mv.x + x / s, y: mv.y + y / s, w: w / s, h: h / s }, M);
      g.restore();
    }
  }
  Object.assign(SCR, { kb, m: M, ox, oy, k: '', mrect: mv, msig: tileSig(mv) }); // k: drawn exactly once the pan stops
}
// tiles (picture and darkness) onto g, the overview under them
function stillOnto(g, s, dpr, v, sh) {
  const P = (t) => tilePut(g, t, undefined, s, dpr, v, sh, sh, 0);
  P(VC.ov);
  if (useTiles()) {
    if (VC.prev) for (const t of VC.prev.values()) P(t);
    for (const t of VC.tiles.values()) P(t);
  }
}
export function scrDraw(vg, s, dpr, v, SW, TSIG) {
  const W = view.width,
    H = view.height,
    ox = vs.panX * dpr,
    oy = vs.panY * dpr,
    kb = [W, H, s, V.dark ? 1 : 0, V.roofs, peekDark() ? 1 : 0, VC.ovN || 0].join('|'); // TM1.21.0: VC.ovN, a new map or level
  // TM0.4.1 (speed): during a pan, slide a picture built with a margin round the screen instead of redrawing it each frame
  if (panning()) {
    if (!(SCR.cm && SCR.kb === kb && Math.abs(ox - SCR.ox) <= SCR.m && Math.abs(oy - SCR.oy) <= SCR.m)) {
      scrBuildMargin(kb, W, H, ox, oy, s, dpr, v);
      SCR.mv = (SCR.mv || 0) + 1;
    }
    camPicture(SCR.cm, s, SCR.ox + SCR.m, SCR.oy + SCR.m, VC.ov, vs.zoom); // TM0.7.1: what a camera hold slides
    // TM0.7.2: vg is the still picture's own canvas: copied onto it only when it changed (swaying crowns: drawFrame)
    if (scrBlit('m|' + SCR.mv + '|' + (ox - SCR.ox) + '|' + (oy - SCR.oy))) {
      (vg.setTransform(1, 0, 0, 1, 0, 0), (vg.globalAlpha = 1));
      vg.drawImage(SCR.cm, ox - SCR.ox - SCR.m, oy - SCR.oy - SCR.m);
    }
    return;
  }
  const k = [W, H, ox, oy, s, TSIG, V.dark ? 1 : 0, V.roofs, peekDark() ? 1 : 0].join('|');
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
    // TM1.0.3: a pan just stopped and the slid picture is already exact (same zoom, nothing in it changed, a whole number of
    // pixels across): copy it instead of drawing the tiles again
    const dx = ox - SCR.ox,
      dy = oy - SCR.oy;
    if (SCR.cm && SCR.kb === kb && SCR.k === '' && Math.abs(dx) <= SCR.m && Math.abs(dy) <= SCR.m &&
      Math.abs(dx - Math.round(dx)) < 1e-3 && Math.abs(dy - Math.round(dy)) < 1e-3 && tileSig(SCR.mrect) === SCR.msig) {
      g.drawImage(SCR.cm, Math.round(dx) - SCR.m, Math.round(dy) - SCR.m);
      SCR.reused = (SCR.reused || 0) + 1;
    } else {
      g.fillStyle = '#000';
      g.fillRect(0, 0, W, H);
      g.imageSmoothingEnabled = true;
      stillOnto(g, s, dpr, v, 0);
      SCR.full = (SCR.full || 0) + 1; // TM1.19.0: the whole still picture drawn from its tiles (the speed test counts them)
    }
    SCR.k = k;
    SCR.cv = (SCR.cv || 0) + 1;
    SCR.cx = { kb, ox, oy, sig: TSIG }; // what the exact picture is of (scrBuildMargin starts from it)
  }
  camPicture(C, s, ox, oy, VC.ov, vs.zoom); // TM0.7.1: what a camera hold slides
  if (!scrBlit('c|' + SCR.cv)) return; // TM0.7.2: unchanged since it was last copied
  vg.setTransform(1, 0, 0, 1, 0, 0);
  vg.globalAlpha = 1;
  vg.drawImage(C, 0, 0);
}
// TM0.7.2: is this picture (key) different from what the still picture's canvas holds? ('' after it was cleared or resized)
export function scrBlit(key) {
  if (SCR.blit === key) return false;
  SCR.blit = key;
  return true;
}
// TM0.7.1: while the camera moves (../camera.js): the finished tiles (for edges a zoom out uncovers), then the last still
// picture slid and scaled, then the swaying crowns live
export function scrHeld(vg, s, dpr, v, TSIG) {
  if (!scrBlit(['h', s, vs.panX, vs.panY, TSIG, CAM.pic && CAM.pic.c.width].join('|'))) return;
  vg.setTransform(1, 0, 0, 1, 0, 0);
  vg.fillStyle = '#000';
  vg.fillRect(0, 0, view.width, view.height);
  vg.imageSmoothingEnabled = true;
  tilePut(vg, VC.ov, undefined, s, dpr, v, 0, 0, 0);
  if (useTiles()) for (const t of VC.tiles.values()) tilePut(vg, t, undefined, s, dpr, v, 0, 0, 0);
  camDraw(vg, s, vs.panX * dpr, vs.panY * dpr);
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
/* ---------- 5. night lighting: the mood layers are kept instead of being redrawn every frame ----------
   TM1.0.3: kept by world area (v56 kept them per exact view, so a pan never reused them): each entry covers a box of
   "world pixels" (world × s) on whole 256-pixel steps round the screen, and a request anywhere inside it (a crown's picture,
   swayCrownPic) takes its part of it. Three entries. */
sceneVars.MOOD_CACHE = 0;
export const MOODC = new Map();
sceneVars.moodLayers = (...a) => moodLayers(...a);
sceneVars.quickShadow = true;
// the box of world pixels the screen shows now (device pixels at scale s, the world origin at -x, -y)
export const moodLayers = moodCache(() => ({ x: -vs.panX * vDpr(), y: -vs.panY * vDpr(), w: view.width, h: view.height }), MOODC);
/* ---------- 7. tiles build in small steps: terrain painting yields between terrain layers, stamps every ~12 ms ---------- */
export { paintTerrainG } from '../../../engine/tile-base.js'; // TM0.7.2: moved there (tile worker)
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
export function addPing(x, y, c = '') {
  PINGS.push({ x, y, t0: performance.now(), c: /^#[0-9a-f]{6}$/i.test(c) ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)).join(',') : '' });
  draw();
}
vs.lastPing = null;
export function doPing(p) {
  // TM1.25.2 (F19): a ping is drawn in the colour of whoever pinged (the DM's own theme colour here)
  const c = themeHex(document.documentElement.dataset.theme);
  addPing(p.x, p.y, c);
  pingSfx();
  tvSend({ t: 'ping', x: p.x, y: p.y, ...(c ? { c } : {}) });
  // TM1.25.1: a ping never moves the camera (two quick pings used to centre the view there)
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
      g.strokeStyle = 'rgba(' + (P.c || '255,214,110') + ',' + ((1 - u) * 0.95).toFixed(3) + ')';
      g.lineWidth = (5 * (1 - u) + 1.5) / s;
      g.beginPath();
      g.arc(P.x, P.y, CELL * (0.25 + u * 1.5), 0, TAU);
      g.stroke();
    }
    g.fillStyle = 'rgba(' + (P.c || '255,214,110') + ',' + (1 - t).toFixed(3) + ')';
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
/** This screen's own measure colour: its theme colour, or the old yellow for gold and on the TV. */
const myMeasureCol = () => (vs.ROLE === 'tv' ? '' : themeHex(document.documentElement.dataset.theme)) || '#ffd66e';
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
  if (L.drag && !tvPlain()) {
    // TM0.8: no token paths on the in-person TV
    const t = tokById(L.drag.id),
      P = L.drag.path;
    if (t && (vs.ROLE === 'dm' || tokPlayers(t, L.drag.to[0], L.drag.to[1]))) {
      const over = P && Array.isArray(P.over) && P.over.length > 1 ? P.over : null; // TM0.9.1: beyond its speed, in red
      const txt = P && typeof P.txt === 'string' ? P.txt.slice(0, 70) : null;
      drawMeasure(g, s, P && Array.isArray(P.pts) && P.pts.length > 1 ? P.pts : [L.drag.from, L.drag.to], vs.ROLE !== 'tv' && t.k === 'p' ? themeHex(t.lk && t.lk.th) || '#ffd66e' : myMeasureCol(), // TM1.25.3 (Hugh): a player's token's path in their theme colour
      false, txt, over ? { label: false, endAt: 'start' } : null);
      if (over) drawMeasure(g, s, over, '#ff6a50', false, txt, { endAt: 'end' });
    }
  }
  // TM1.25.3 (Hugh): a measure line is in the theme colour of whoever measures (yellow for gold, and on the TV)
  if (L.ruler) drawMeasure(g, s, rulerPts(L.ruler), myMeasureCol());
  for (const R of PRUL.values()) if (R.lv === mapScene.cur && R.pts) drawMeasure(g, s, R.pts, /^#[0-9a-f]{6}$/i.test(R.c || '') ? R.c : '#9fd27a'); // v61: players' rulers
  if (L.fxd) {
    const T = V.tpls.find((q) => q.id === L.fxd.id);
    if (T && T.lv === mapScene.cur && tplVisible(T)) drawMeasure(g, s, [L.fxd.from, L.fxd.to], fxCol(T), true);
  }
  drawPings(g, s);
  if (vs.ROLE === 'dm' && V.lockTv && TV.linked) drawTvRect(g, s);
}
