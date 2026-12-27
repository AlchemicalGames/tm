// The still screen picture: tiles, still tree crowns and darkness, redrawn only when something in it changes; slid
// during a pan. One redraw timer for everything that animates, and the night lighting layers kept between frames.
// may the players not see a tree here? (its crown then stands at rest in the tiles; tiles.js frameSteps)
import { TB } from '../engine/tile-base.js';
import { moodCache } from '../engine/mood-cache.js';
import { sceneVars } from '../engine/scene/index.js';
import { V, peekDark } from './board.js';
import { CAM, camDraw, camPicture } from './camera.js';
import { crispGrid, gridStretched } from './crisp-grid.js';
import { frameBeat, requestRender as draw } from './frame.js';
import { cellVisible } from './roofs.js';
import { VC, useTiles } from './tiles.js';
import { cam, panning, vDpr, vScratch, view } from './view.js';

sceneVars.swayHidden = (x, y) => !cellVisible(x, y);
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
const tilePic = (t, c) => ({ c, k: t.k, ox: TB - t.x * t.k, oy: TB - t.y * t.k, x: t.x, y: t.y, w: t.w, h: t.h });
// a tile's stamp layer (grid and stamps, see-through) onto g, with the map's corner at ox, oy; v: the part of the map wanted
export function tileObjs(g, t, s, ox, oy, v) {
  const x = t.x * s + ox,
    y = t.y * s + oy,
    w = t.w * s,
    h = t.h * s,
    crisp = gridStretched(t.k, s),
    twin = crisp && t.twin?.objs && t.twin.stage > 0 ? t.twin : null;
  g.clearRect(x, y, w, h);
  if (!t.objs) return;
  g.drawImage((twin || t).objs, TB, TB, t.cw - 2 * TB, t.ch - 2 * TB, x, y, w, h);
  if (crisp) crispGrid(g, tilePic(t, t.objs), s, ox, oy, v, !!twin, !twin);
}
// one tile onto G (m: undefined = picture+darkness, 1 = picture only, 2 = darkness only; soft: leave a stretched tile's grid soft)
export function tilePut(G, t, m, s, dpr, v, shx, shy, fa, soft) {
  if (t.stage < 3) return;
  if (t.x + t.w < v.x || t.x > v.x + v.w || t.y + t.h < v.y || t.y > v.y + v.h) return;
  const dx = (cam.panX + t.x * cam.zoom) * dpr + shx,
    dy = (cam.panY + t.y * cam.zoom) * dpr + shy,
    dw = t.w * s,
    dh = t.h * s,
    sw = t.cw - 2 * TB,
    sh = t.ch - 2 * TB;
  if (m !== 2) {
    G.imageSmoothingQuality = 'medium'; // 'high' when drawn smaller could make the graphics card build mipmaps each time
    const crisp = !soft && gridStretched(t.k, s),
      twin = crisp && t.twin && t.twin.stage === 2 ? t.twin : null; // the overview without its grid (tiles.js twinStep)
    G.drawImage((twin || t).frame, TB, TB, sw, sh, dx, dy, dw, dh);
    if (crisp) {
      crispGrid(G, tilePic(t, t.frame), s, cam.panX * dpr + shx, cam.panY * dpr + shy, v, !!twin);
    }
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
// the still screen picture with a margin of a quarter screen on every side, for sliding during a pan.
// just tiles and darkness now (the still tree crowns are in the tiles), so a margin rebuild is cheap tile blits.
// when the last margin picture is still right (same zoom and darkness, nothing in it changed, a whole number of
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
    ox = cam.panX * dpr,
    oy = cam.panY * dpr,
    kb = [W, H, s, V.dark ? 1 : 0, V.roofs, peekDark() ? 1 : 0, VC.ovN || 0].join('|'); // VC.ovN, a new map or level
  // during a pan, slide a picture built with a margin round the screen instead of redrawing it each frame
  if (panning()) {
    if (!(SCR.cm && SCR.kb === kb && Math.abs(ox - SCR.ox) <= SCR.m && Math.abs(oy - SCR.oy) <= SCR.m)) {
      scrBuildMargin(kb, W, H, ox, oy, s, dpr, v);
      SCR.mv = (SCR.mv || 0) + 1;
    }
    camPicture(SCR.cm, s, SCR.ox + SCR.m, SCR.oy + SCR.m, VC.ov, cam.zoom); // what a camera hold slides
    // vg is the still picture's own canvas: copied onto it only when it changed (swaying crowns: drawFrame)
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
    // a pan just stopped and the slid picture is already exact (same zoom, nothing in it changed, a whole number of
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
      SCR.full = (SCR.full || 0) + 1; // the whole still picture drawn from its tiles (the speed test counts them)
    }
    SCR.k = k;
    SCR.cv = (SCR.cv || 0) + 1;
    SCR.cx = { kb, ox, oy, sig: TSIG }; // what the exact picture is of (scrBuildMargin starts from it)
  }
  camPicture(C, s, ox, oy, VC.ov, cam.zoom); // what a camera hold slides
  if (!scrBlit('c|' + SCR.cv)) return; // unchanged since it was last copied
  vg.setTransform(1, 0, 0, 1, 0, 0);
  vg.globalAlpha = 1;
  vg.drawImage(C, 0, 0);
}
// is this picture (key) different from what the still picture's canvas holds? ('' after it was cleared or resized)
export function scrBlit(key) {
  if (SCR.blit === key) return false;
  SCR.blit = key;
  return true;
}
// while the camera moves (camera.js): the finished tiles (for edges a zoom out uncovers), then the last still
// picture slid and scaled, then the swaying crowns live
export function scrHeld(vg, s, dpr, v, TSIG) {
  if (!scrBlit(['h', s, cam.panX, cam.panY, TSIG, CAM.pic && CAM.pic.c.width].join('|'))) return;
  vg.setTransform(1, 0, 0, 1, 0, 0);
  vg.fillStyle = '#000';
  vg.fillRect(0, 0, view.width, view.height);
  vg.imageSmoothingEnabled = true;
  const P = CAM.pic,
    held = { c: P.c, k: P.s, ox: P.ox0, oy: P.oy0, x: -P.ox0 / P.s, y: -P.oy0 / P.s, w: P.c.width / P.s, h: P.c.height / P.s },
    covers = held.x <= v.x && held.y <= v.y && held.x + held.w >= v.x + v.w && held.y + held.h >= v.y + v.h;
  tilePut(vg, VC.ov, undefined, s, dpr, v, 0, 0, 0, covers); // no need for crisp lines under a picture that covers them
  if (useTiles()) for (const t of VC.tiles.values()) tilePut(vg, t, undefined, s, dpr, v, 0, 0, 0, covers);
  camDraw(vg, s, cam.panX * dpr, cam.panY * dpr);
  crispGrid(vg, held, s, cam.panX * dpr, cam.panY * dpr, v);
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
   kept by world area (v56 kept them per exact view, so a pan never reused them): each entry covers a box of
   "world pixels" (world × s) on whole 256-pixel steps round the screen, and a request anywhere inside it (a crown's picture,
   swayCrownPic) takes its part of it. Three entries. */
sceneVars.MOOD_CACHE = 0;
export const MOODC = new Map();
sceneVars.moodLayers = (...a) => moodLayers(...a);
sceneVars.quickShadow = true;
// the box of world pixels the screen shows now (device pixels at scale s, the world origin at -x, -y)
export const moodLayers = moodCache(() => ({ x: -cam.panX * vDpr(), y: -cam.panY * vDpr(), w: view.width, h: view.height }), MOODC);
