// @ts-check
// Animated stamps: flames, steam, water, mist, portals, windmills and the rest, each from its own small picture.
//
// The code is v63's own. What the table lends it comes through ../table-api.js; what v63 ran as the page loaded runs in
// load(), when the plug-in starts (src/plugins/host.js).
import { drawMood, drawObj, fogMask, mapScene, sceneVars } from '../../engine/scene/index.js';
import { ANIM_STILL, CELL, MOODS, STAMPS, WIND, hash2 } from '../../stamps/art/index.js';
import { board, camera } from '../table-api.js';
import { pv } from './vars.js';
import { cutKey, tilesUnder } from './cut-key.js';

export function animShown(o) {
  const x = Math.floor(o.x / CELL),
    y = Math.floor(o.y / CELL);
  if (mapScene.fogOn && !sceneVars.fogRev.has(x + ',' + y)) return false;
  if (STAMPS[o.type].roofy && board.rooms) {
    const bi = board.bldAt(o);
    if (bi >= 0 && !board.roofOn(bi)) return false;
  }
  if (STAMPS[o.type].top) return true;
  if (board.V.dark && board.rooms) {
    const r = board.regionAt(o.x, o.y);
    if (r >= 0 && board.V.vis && !board.V.vis[r] && !(board.V.dim && board.V.dim[r])) return false;
  }
  return true;
}
export function animDelay() {
  return Math.round(Math.max(camera.frameBeat(), Math.min(160, camera.drawTime * 1.15))); // 33 ms, or 17 with Smoother motion
}
export function animObjs() {
  const k = mapScene.objects;
  if (pv.ANO.k !== k || pv.ANO.n !== k.length)
    pv.ANO = { k, n: k.length, l: k.filter((o) => STAMPS[o.type] && STAMPS[o.type].anim) };
  return pv.ANO.l;
}
/* ---------- 3. animated stamps: never drawn from scratch every frame ----------
   Fire and glow stamps (candles, torches, campfires, braziers, magic flames, glow, bubbles) play a pre-recorded 12-frame
   loop shared by every identical stamp (each starts at its own point in the loop); the loop is re-recorded when the zoom
   or the wind changes. Everything else (water, steam, fog, windmills, flags…) is redrawn into its own little picture only
   8–12 times a second. Water that sits under other stamps has the stamps cut out of its little picture (per view), so
   no full-screen compositing is needed. */
export const ANIM_VSLOW = new Set(['groundfog', 'rivermist', 'glowworms']);
export const ANIM_SLOW = new Set(['horse', 'anthill', 'river', 'tide', 'ripples', 'waterfall', 'wfspray']);
export const ANIM_MID = new Set(['steam', 'portalfx']);
export const ANIM_LOOP = new Set([
  'flames',
  'torchfx',
  'candlefx',
  'campfirefx',
  'brazierfx',
  'magicfx',
  'flicker',
  'glowmush',
  'glowworms',
  'bubbles',
]);
export const ANIM_WIDE = new Set(['banner', 'windsock', 'flag', 'washline', 'flaptent', 'steam']);
export const LOOP_F = 12;
export const LOOP_MS = 100;
export function animIv(type) {
  return ANIM_VSLOW.has(type) ? 250 : ANIM_SLOW.has(type) ? 125 : ANIM_MID.has(type) ? 100 : 83;
}
// how far round an animated stamp its drawing can reach (cloth on poles reaches well past the stamp's box)
export function animR(o) {
  const d = STAMPS[o.type];
  return (
    ((Math.max(d.w * (o.len || 1), d.h) / 2) * 1.45 + 0.6) * o.scale * CELL * (ANIM_WIDE.has(o.type) ? 1.6 : 1.25) +
    CELL * 0.5 * o.scale
  );
}
export const AFC = new WeakMap();
export const ALB = new Map();
export function animMk(n) {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  return c;
}
export function animRender(c, o, s, ri, fx, fy, T) {
  const g = c.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, c.width, c.height);
  g.setTransform(s, 0, 0, s, ri + fx - o.x * s, ri + fy - o.y * s);
  sceneVars.ANIM_T = T;
  drawObj(g, o, 1, s * CELL);
  g.setTransform(1, 0, 0, 1, 0, 0);
  return g;
}
export function animDraw(G, o, s, ox, oy, now, still, mask) {
  const R = animR(o),
    rp = R * s;
  if (rp > 900) {
    G.setTransform(s, 0, 0, s, ox, oy);
    sceneVars.ANIM_T = still ? ANIM_STILL : now;
    drawObj(G, o, 1, s * CELL);
    G.setTransform(1, 0, 0, 1, 0, 0);
    return;
  }
  const px = o.x * s + ox,
    py = o.y * s + oy,
    ri = Math.ceil(rp) + 1,
    sz = 2 * ri,
    ph = hash2(Math.round(o.x), Math.round(o.y));
  G.setTransform(1, 0, 0, 1, 0, 0);
  // a shared loop (small fire/glow stamps, not under others)
  if (!still && !mask && ANIM_LOOP.has(o.type) && sz <= 320) {
    const wb = Math.round(WIND.s * 4) + ':' + Math.round(WIND.a / (Math.PI / 4)) + ':' + (WIND.at ? WIND.at(o) : 1);
    const key = [o.type, o.v || 0, o.rot, o.scale, o.flip ? 1 : 0, o.len || 1, s, mapScene.season || '', wb].join('|');
    const k0 = [o.type, o.v || 0, o.rot, o.scale, o.flip ? 1 : 0, o.len || 1, mapScene.season || '', wb].join('|');
    let L = ALB.get(key);
    if (!L) {
      L = { f: new Array(LOOP_F), ri, sz, used: 0, s };
      ALB.set(key, L);
      if (ALB.size > 60) ALB.delete(ALB.keys().next().value);
    }
    const i = Math.floor(now / LOOP_MS + ph * LOOP_F) % LOOP_F;
    let f = L.f[i];
    if (!f) {
      if (performance.now() > AB.dl) {
        AB.late = true;
        f = L.f.find(Boolean);
        if (!f) {
          // not made at this zoom yet: the same loop at the last zoom it was made at, scaled (v63 left it out)
          const P = ALS.get(k0);
          const g = P && (P.f[i] || P.f.find(Boolean));
          if (!g) return;
          const r = s / P.s;
          G.drawImage(g, px - P.ri * r, py - P.ri * r, g.width * r, g.height * r);
          return;
        }
      } else {
        f = L.f[i] = animMk(sz);
        animRender(f, o, s, ri, 0, 0, 1e6 + i * LOOP_MS);
        ALS.set(k0, L);
      }
    }
    G.drawImage(f, Math.round(px) - ri, Math.round(py) - ri);
    return;
  }
  // pictures are drawn on whole pixels (rounded) and keyed without the screen position, so a pan doesn't make every
  // animated stamp draw itself again each frame (v63 keyed them on the sub-pixel offset, and water under other stamps on
  // the whole view): during a pan most of them ran out of the frame's budget and stood still
  const fx = 0,
    fy = 0,
    iv = still ? 0 : rp < 16 ? 250 : animIv(o.type),
    b = iv ? Math.floor((now + ph * iv) / iv) : -1;
  const key =
    s +
    '|' +
    fx.toFixed(2) +
    '|' +
    fy.toFixed(2) +
    '|' +
    (o.v || 0) +
    '|' +
    o.rot +
    '|' +
    o.scale +
    '|' +
    (o.flip ? 1 : 0) +
    '|' +
    (o.len || 1) +
    '|' +
    (still ? 1 : 0) +
    '|' +
    (mapScene.season || '') +
    '|' +
    (mask ? cutSig(o, R) : '');
  let e = AFC.get(o);
  if (!e) {
    e = { c: animMk(sz), k: '', b: -2 };
    AFC.set(o, e);
  }
  // past this frame's budget a stamp keeps its last picture (scaled if the zoom changed) and is redrawn next frame
  if ((e.k !== key || e.b !== b) && performance.now() > AB.dl) {
    AB.late = true;
    if (e.k) {
      const f = s / e.s;
      G.drawImage(e.c, px - (e.ri + e.fx) * f, py - (e.ri + e.fy) * f, e.c.width * f, e.c.height * f);
    }
    return;
  }
  if (e.k !== key || e.b !== b) {
    if (e.c.width !== sz) e.c.width = e.c.height = sz;
    e.s = s;
    e.ri = ri;
    e.fx = fx;
    e.fy = fy;
    const g = animRender(e.c, o, s, ri, fx, fy, still ? ANIM_STILL : now);
    // water under the stamps: cut out where stamps sit, straight from the tiles' stamp layers (in world space,
    // at the stamp's own pixel position, so a pan never makes it again; v56 cut it from a screen-sized mask per view)
    if (mask) cutUnder(g, o, s, ri, R);
    e.k = key;
    e.b = b;
  }
  G.drawImage(e.c, Math.round(px) - ri, Math.round(py) - ri);
}
// the tiles on the page under an animated stamp (overview first, then old-zoom tiles, then tiles, as laid on screen)
function pageTiles() {
  const out = [board.VC.ov];
  if (camera.useTiles()) {
    if (board.VC.prev) out.push(...board.VC.prev.values());
    out.push(...board.VC.tiles.values());
  }
  return out;
}
const cutSig = (o, R) => cutKey(o, R, pageTiles());
// the stamps over the water, from each tile's stamp layer (t.objs; a tile without one has none), onto the stamp's picture
function cutUnder(g, o, s, ri, R) {
  const sz = 2 * ri,
    M = growScratch(sz),
    mg = M.getContext('2d');
  mg.setTransform(1, 0, 0, 1, 0, 0);
  mg.globalCompositeOperation = 'source-over';
  mg.clearRect(0, 0, sz, sz);
  mg.imageSmoothingEnabled = true;
  for (const t of tilesUnder(o, R, pageTiles())) {
    board.tileObjs(mg, t, s, ri - o.x * s, ri - o.y * s, { x: o.x - ri / s, y: o.y - ri / s, w: sz / s, h: sz / s });
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'destination-out';
  g.drawImage(M, 0, 0, sz, sz, 0, 0, sz, sz);
  g.globalCompositeOperation = 'source-over';
}
// a scratch canvas that only grows (one resized to each stamp's size made a new bitmap every time); its top-left is used
const UMC = { c: null };
function growScratch(n) {
  const c = UMC.c || (UMC.c = document.createElement('canvas'));
  if (c.width < n || c.height < n) c.width = c.height = Math.max(c.width, n);
  return c;
}
// the last loop of each animated stamp kind made at any zoom (a stand-in while the loop is made at a new zoom)
export const ALS = new Map();
export const AB = { dl: 0, late: false, s: 0, zoomed: -1e9 }; // s, zoomed: the zoom drawn last and when it changed
const UND = [],
  OVR = [];
export function animPass(vg, s, dpr, shx, shy, v, now, TSIG) {
  // the lists are kept between frames (less garbage while the camera moves)
  const und = UND,
    ovr = OVR;
  und.length = ovr.length = 0;
  for (const o of animObjs()) if (o !== board.V.peekM && board.inRect(o, v) && animShown(o)) (STAMPS[o.type].under ? und : ovr).push(o);
  if (!und.length && !ovr.length) return;
  // in the middle of a zoom every picture is out of date at every step: mostly the last ones, scaled, until it settles
  if (s !== AB.s) (AB.s = s), (AB.zoomed = performance.now());
  AB.dl = performance.now() + (performance.now() - AB.zoomed < 120 ? 2 : 5); // the rest next frame
  AB.late = false;
  const still = !sceneVars.ANIM_ON || camera.dmStill(),
    ox = camera.panX * dpr + shx,
    oy = camera.panY * dpr + shy;
  if (!litPass(vg, und, ovr, s, dpr, shx, shy, v, ox, oy, now, still)) {
    for (const o of und) animDraw(vg, o, s, ox, oy, now, still, true);
    for (const o of ovr) animDraw(vg, o, s, ox, oy, now, still, null);
  }
  sceneVars.ANIM_T = ANIM_STILL;
  vg.setTransform(1, 0, 0, 1, 0, 0);
  // the stamps only change 8–12 times a second, so they don't ask for faster redraws than that
  if (AB.late) {
    sceneVars.layerAgain = 1; // the table draws its slow layer again next frame
    camera.wantFrame(16);
  }
  else if (!still) camera.wantFrame(Math.max(80, animDelay()));
}

/* animated stamps (flapping tents, flags, windmills, water, steam…) sit on the slow layer, over the
   still picture's mood light, darkness and fog of war, so at night a tent flapping in the wind was drawn in daylight and a
   stamp reaching past its cell poked out of the fog. With a mood, dark rooms or fog on, they are drawn into a scratch
   picture first: the mood light goes on everything but light sources (flames, glows), then the darkness and the fog of the
   cells under them (the same pictures as the ground's), so a stamp is cut along the cell edges like the ground under it. */
const BK = 128; // scratch sizes on 128-pixel steps, so the picture isn't made again for every small change
function litPass(vg, und, ovr, s, dpr, shx, shy, v, ox, oy, now, still) {
  const M = MOODS[(mapScene.mood && mapScene.mood.type) || 'none'],
    mood = !!M && M !== MOODS.none && mapScene.mood.strength > 0,
    dark = board.V.dark && !!board.rooms,
    fog = !!mapScene.fogOn;
  if (!mood && !dark && !fog) return false;
  // the screen box the stamps cover
  let x0 = 1e9,
    y0 = 1e9,
    x1 = -1e9,
    y1 = -1e9;
  for (const list of [und, ovr]) for (const o of list) {
    const r = animR(o) * s + 2,
      px = o.x * s + ox,
      py = o.y * s + oy;
    x0 = Math.min(x0, px - r);
    y0 = Math.min(y0, py - r);
    x1 = Math.max(x1, px + r);
    y1 = Math.max(y1, py + r);
  }
  x0 = Math.max(0, Math.floor(x0));
  y0 = Math.max(0, Math.floor(y0));
  x1 = Math.min(camera.view.width, Math.ceil(x1));
  y1 = Math.min(camera.view.height, Math.ceil(y1));
  if (x1 <= x0 || y1 <= y0) return true;
  const w = Math.ceil((x1 - x0) / BK) * BK,
    h = Math.ceil((y1 - y0) / BK) * BK,
    bx = ox - x0,
    by = oy - y0;
  const prep = (name) => {
    const c = camera.vScratch(name, w, h),
      g = c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, w, h);
    return g;
  };
  const lightOf = (o) => !!STAMPS[o.type].light;
  const S = prep('anLit');
  let any = false;
  // 1. everything but light sources, then the mood on just their pixels
  for (const o of und) if (!lightOf(o)) (animDraw(S, o, s, bx, by, now, still, true), (any = true));
  for (const o of ovr) if (!lightOf(o)) (animDraw(S, o, s, bx, by, now, still, null), (any = true));
  S.setTransform(1, 0, 0, 1, 0, 0);
  if (any && mood) {
    const A = prep('anShape');
    A.drawImage(S.canvas, 0, 0);
    const mc = sceneVars.MOOD_CACHE;
    sceneVars.MOOD_CACHE = 1; // the table's mood layers kept by world area (the crowns' pictures use them the same way)
    try {
      drawMood(S, s, bx, by);
    } finally {
      sceneVars.MOOD_CACHE = mc;
    }
    S.setTransform(1, 0, 0, 1, 0, 0);
    S.globalAlpha = 1;
    S.globalCompositeOperation = 'destination-in';
    S.drawImage(A.canvas, 0, 0);
    S.globalCompositeOperation = 'source-over';
  }
  // 2. light sources over them, as they are
  for (const o of und) if (lightOf(o)) animDraw(S, o, s, bx, by, now, still, true);
  for (const o of ovr) if (lightOf(o)) animDraw(S, o, s, bx, by, now, still, null);
  // 3. the darkness and the fog of the cells under them, only where they drew
  S.setTransform(1, 0, 0, 1, 0, 0);
  S.globalCompositeOperation = 'source-atop';
  if (dark) {
    const put = (t) => t && board.tilePut(S, t, 2, s, dpr, v, shx - x0, shy - y0, 0);
    if (camera.useTiles()) {
      if (board.VC.prev) for (const t of board.VC.prev.values()) put(t);
      for (const t of board.VC.tiles.values()) put(t);
    } else put(board.VC.ov);
  }
  if (fog) {
    S.setTransform(s, 0, 0, s, bx, by);
    S.imageSmoothingEnabled = true;
    S.drawImage(fogMask(), 0, 0, mapScene.cols * CELL, mapScene.rows * CELL);
  }
  S.setTransform(1, 0, 0, 1, 0, 0);
  S.globalCompositeOperation = 'source-over';
  vg.setTransform(1, 0, 0, 1, 0, 0);
  vg.drawImage(S.canvas, x0, y0);
  return true;
}

/** v63's load-time code for this part, in its order: run once when the plug-in starts. */
export function load() {
  pv.ANO = { k: null, n: -1, l: [] };
}
