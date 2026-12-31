// @ts-check
// Wildlife: fish, insects and tints, drawing a frame, what other screens are sent, and the Wildlife controls.
//
// The code is v63's own. What the table lends it comes through ../table-api.js; what v63 ran as the page loaded runs in
// load(), when the plug-in starts (src/plugins/host.js).
import { animalsShown } from '../../core/animals.js';
import { isSolidCell, mapScene, sceneVars } from '../../engine/scene/index.js';
import { CELL, TAU, mulberry } from '../../stamps/art/index.js';
import { animDelay } from '../animated/index.js';
import { board, camera, net, ui } from '../table-api.js';
import { pv } from './vars.js';
import { wlMasks, wlReset } from './populations.js';
import { wlSim } from './movement.js';
import {
  WL_INK,
  wlBirdArt,
  wlCat,
  wlChicken,
  wlCrab,
  wlDeer,
  wlDog,
  wlDuck,
  wlE,
  wlF,
  wlFox,
  wlFrogArt,
  wlRabbit,
  wlRat,
  wlSnake,
  wlSquirrel,
} from './animal-art.js';
import { wlLayer } from './shelter.js';
import { WL, WLC, WL_BIRDS, WL_KI, WL_KINDS, wlActiveTest, wlAng, wlSave, wlSig } from './wildlife.js';

export function wlFish(g, c, t) {
  const big = c.k === 'bigfish',
    k = (big ? 0.28 : 0.06) * (c.sc || 1),
    B = big ? ['#4e4630', '#3e4c34', '#d8782e'][c.vr % 3] : ['#2a3a3e', '#3a4a38', '#4a4438', '#d8d4cc'][c.vr % 4];
  g.scale(k, k);
  pv.WLW = 0;
  const sw = Math.sin(c.ph * TAU) * (c.act ? 0.25 : 0.08),
    al = big ? (c.vr === 2 ? 0.85 : 0.55) : c.vr === 3 ? 0.7 : 0.6;
  g.globalAlpha *= al;
  g.fillStyle = B;
  g.beginPath();
  g.moveTo(1, 0);
  g.bezierCurveTo(0.8, -0.3, 0.2, -0.3, -0.3, -0.1 + sw * 0.2);
  g.lineTo(-0.6, sw * 0.5);
  g.lineTo(-0.3, 0.1 + sw * 0.2);
  g.bezierCurveTo(0.2, 0.3, 0.8, 0.3, 1, 0);
  g.fill();
  g.beginPath();
  g.moveTo(-0.55, sw * 0.5);
  g.lineTo(-1, -0.32 + sw);
  g.lineTo(-0.9, sw);
  g.lineTo(-1, 0.32 + sw);
  g.closePath();
  g.fill();
  if (big) {
    g.beginPath();
    for (const sd of [-1, 1]) {
      g.moveTo(0.42, sd * 0.18);
      g.quadraticCurveTo(0.36, sd * 0.34, 0.26, sd * 0.32);
      g.lineTo(0.3, sd * 0.17);
    }
    g.fill();
    g.fillStyle = 'rgba(255,255,255,.12)';
    wlE(g, 0.3, 0, 0.45, 0.07);
    g.fill();
    if (c.vr === 2) {
      g.fillStyle = 'rgba(255,255,255,.7)';
      wlE(g, 0.1, 0.08, 0.2, 0.1);
      g.fill();
      wlE(g, -0.2, -0.06, 0.12, 0.08);
      g.fill();
    }
  }
}
export function wlButterfly(g, c, t) {
  const C = ['#f0d040', '#f4f4ec', '#e07a30', '#5a8ad8', '#c050a0'][c.vr % 5],
    f = Math.abs(Math.cos(c.ph * TAU)),
    k = 0.045 * (1 + c.z * 0.25);
  g.scale(k, k);
  pv.WLW = 0.012 / k;
  for (const sd of [-1, 1]) {
    g.save();
    g.scale(1, f * 0.85 + 0.15);
    wlE(g, 0.2, sd * 0.55, 0.42, 0.5, sd * 0.3);
    wlF(g, C);
    wlE(g, -0.3, sd * 0.45, 0.32, 0.35, -sd * 0.3);
    wlF(g, C);
    g.fillStyle = 'rgba(30,20,20,.55)';
    wlE(g, 0.35, sd * 0.75, 0.1, 0.1);
    g.fill();
    g.restore();
  }
  wlE(g, 0, 0, 0.5, 0.08);
  g.fillStyle = WL_INK;
  g.fill();
}
export function wlDragonfly(g, c, t) {
  const k = 0.07;
  g.scale(k, k);
  pv.WLW = 0.01 / k;
  g.fillStyle = 'rgba(230,240,250,.55)';
  const f = Math.sin(c.ph * TAU) * 0.15;
  for (const sd of [-1, 1]) {
    wlE(g, 0.25, sd * 0.5, 0.12, 0.5, sd * (0.15 + f));
    g.fill();
    wlE(g, 0.05, sd * 0.48, 0.1, 0.45, -sd * (0.1 + f));
    g.fill();
  }
  g.lineCap = 'round';
  g.strokeStyle = c.vr ? '#3a9a5a' : '#2e6ab0';
  g.lineWidth = 0.12;
  g.beginPath();
  g.moveTo(0.45, 0);
  g.lineTo(-0.9, 0);
  g.stroke();
  wlE(g, 0.45, 0, 0.12, 0.13);
  g.fillStyle = c.vr ? '#3a9a5a' : '#2e6ab0';
  g.fill();
}
export function wlSpider(g, c) {
  const k = 0.05 * (c.up ? Math.max(0.2, c.drop / 0.3) : 1);
  g.strokeStyle = 'rgba(230,230,230,.5)';
  g.lineWidth = 0.004;
  g.beginPath();
  g.moveTo(0, -c.drop);
  g.lineTo(0, 0);
  g.stroke();
  g.scale(k, k);
  pv.WLW = 0.012 / k;
  g.strokeStyle = WL_INK;
  g.lineWidth = 0.08;
  for (const sd of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const a = (i - 1.5) * 0.5;
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(sd * 0.5, a * 0.6 - 0.2, sd * 0.9, a * 0.9 + 0.2);
      g.stroke();
    }
  wlE(g, 0, 0.15, 0.25, 0.3);
  g.fillStyle = '#1e1a1a';
  g.fill();
  wlE(g, 0, -0.2, 0.16, 0.16);
  g.fill();
}
export function wlLeaf(g, c) {
  const C = ['#c8602a', '#d89a30', '#a83a20', '#b8a040'][c.vr % 4];
  g.rotate(c.ph * 3);
  g.scale(0.035 * (1 + c.z * 0.4), 0.035 * (1 + c.z * 0.4));
  pv.WLW = 0.4;
  g.globalAlpha *= c.al == null ? 1 : c.al;
  wlE(g, 0, 0, 1, 0.5);
  wlF(g, C);
  g.strokeStyle = 'rgba(60,30,10,.5)';
  g.lineWidth = 0.12;
  g.beginPath();
  g.moveTo(-1, 0);
  g.lineTo(1, 0);
  g.stroke();
}
export let WL_ART; // set in load()
export function wlCloudSpr() {
  if (pv.WL_CLOUD) return pv.WL_CLOUD;
  pv.WL_CLOUD = [];
  for (let v = 0; v < 3; v++) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d'),
      R = mulberry(77 + v * 13);
    for (let i = 0; i < 9; i++) {
      const x = 128 + (R() - 0.5) * 120,
        y = 128 + (R() - 0.5) * 70,
        r = 40 + R() * 45,
        gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(18,26,40,.2)');
      gr.addColorStop(1, 'rgba(18,26,40,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
    }
    pv.WL_CLOUD.push(c);
  }
  return pv.WL_CLOUD;
}
export function wlArt(g, c, t) {
  g.save();
  g.translate(c.x, c.y);
  if (c.k === 'spider') {
    g.scale(CELL, CELL);
    wlSpider(g, c);
    g.restore();
    return;
  }
  g.rotate(c.a);
  g.scale(CELL, CELL);
  pv.WLW = 0.012;
  try {
    if (c.k === 'bird') wlBirdArt(g, c, WL_BIRDS[c.sp] || WL_BIRDS.sparrow);
    else if (c.k === 'owl') wlBirdArt(g, c, WL_BIRDS.owl);
    else if (c.k === 'bat') wlBirdArt(g, c, WL_BIRDS.bat);
    else if (c.k === 'snake') wlSnake(g, c, t);
    else {
      const f = WL_ART[c.k];
      if (f) f(g, c, t);
    }
  } catch (e) {}
  g.restore();
}
export function wlShadow(g, c) {
  if (!(c.z > 0.05) || c.k === 'leaf' || c.k === 'firefly' || c.k === 'spider') return;
  const off = Math.min(3, c.z) * CELL * 0.35,
    sz =
      c.k === 'bird'
        ? (WL_BIRDS[c.sp] || WL_BIRDS.sparrow).k * CELL * (c.L === 'h' ? 1.6 : 1) * (c.act === 3 ? 2.2 : 1)
        : c.k === 'owl'
          ? CELL * 0.4
          : CELL * 0.05;
  const x = c.x + off * 0.7,
    y = c.y + off;
  if (!board.cellVisible(x, y)) return;
  g.globalAlpha = Math.max(0.05, 0.24 - c.z * 0.04);
  g.fillStyle = '#10141c';
  g.beginPath();
  g.ellipse(x, y, sz * 0.5, sz * 0.32, c.a, 0, TAU);
  g.fill();
  g.globalAlpha = 1;
}
export function wlFirefly(g, c, t) {
  const p = 0.5 + 0.5 * Math.sin(t / (700 + (c.id % 7) * 90) + c.id * 2.1),
    on = Math.max(0, p * p * 1.4 - 0.25);
  if (on <= 0) return;
  const r = CELL * 0.26,
    gr = g.createRadialGradient(c.x, c.y, 0, c.x, c.y, r);
  gr.addColorStop(0, 'rgba(250,255,170,' + (0.95 * on).toFixed(3) + ')');
  gr.addColorStop(0.12, 'rgba(220,255,110,' + (0.6 * on).toFixed(3) + ')');
  gr.addColorStop(0.4, 'rgba(190,250,80,' + (0.18 * on).toFixed(3) + ')');
  gr.addColorStop(1, 'rgba(160,240,60,0)');
  g.fillStyle = gr;
  g.beginPath();
  g.arc(c.x, c.y, r, 0, TAU);
  g.fill();
}
export function wlRippleArt(g, c) {
  const u = c.ph,
    r = CELL * c.sz * (0.2 + u);
  g.strokeStyle = 'rgba(235,248,255,' + (0.6 * (1 - u)).toFixed(3) + ')';
  g.lineWidth = CELL * 0.02 * (1 - u) + 0.5;
  g.beginPath();
  g.ellipse(c.x, c.y, r, r * 0.85, 0, 0, TAU);
  g.stroke();
  if (u < 0.6) {
    g.beginPath();
    g.ellipse(c.x, c.y, r * 0.55, r * 0.45, 0, 0, TAU);
    g.stroke();
  }
}
export const WL_TINT = {
  night: 'rgba(14,20,52,A)',
  moon: 'rgba(24,34,74,A)',
  underground: 'rgba(16,12,8,A)',
  torchlit: 'rgba(30,16,4,A)',
  infernal: 'rgba(60,10,0,A)',
  overcast: 'rgba(60,66,74,A)',
  mist: 'rgba(210,214,220,A)',
  golden: 'rgba(255,170,60,A)',
  warm: 'rgba(255,190,110,A)',
  arcane: 'rgba(60,30,90,A)',
  winter: 'rgba(200,220,240,A)',
};
export const WL_TA = {
  night: 0.5,
  moon: 0.38,
  underground: 0.25,
  torchlit: 0.2,
  infernal: 0.2,
  overcast: 0.12,
  mist: 0.18,
  golden: 0.1,
  warm: 0.06,
  arcane: 0.2,
  winter: 0.08,
};
export const WL_BIG = new Set(['deer', 'fox', 'dog', 'swan', 'bigfish', 'snake', 'cat']);
// with mood lighting v63 drew every creature on a full-screen scratch layer, laid the mood's tint over
// it (source-atop) and copied the layer onto the screen, every frame: most of the frame time on big maps such as
// Redcliff. tintCtx(g, tint) gives the same picture without the layer: a stand-in for the canvas context `g` that mixes
// the tint into every colour the creature art sets (fills, strokes, gradient stops, shadows) before it is drawn.
export const TINTED = new WeakMap();
export let tintProbe = null;
export function tintCtx(ctx, tint) {
  const had = TINTED.get(ctx);
  if (had && had.tint === tint) return had.proxy;
  const m = /rgba\(([\d.]+),([\d.]+),([\d.]+),([\d.]+)\)/.exec(tint) || [0, 0, 0, 0, 0],
    tr = +m[1],
    tg = +m[2],
    tb = +m[3],
    ta = +m[4],
    memo = new Map(),
    bound = new Map();
  const mix = (c) => {
    if (typeof c !== 'string') return c && c.tinted ? c.tinted : c;
    let out = memo.get(c);
    if (out !== undefined) return out;
    if (!tintProbe) tintProbe = document.createElement('canvas').getContext('2d');
    tintProbe.fillStyle = '#000';
    tintProbe.fillStyle = c;
    const n = String(tintProbe.fillStyle);
    let r, gg, b, a;
    if (n[0] === '#') {
      r = parseInt(n.slice(1, 3), 16);
      gg = parseInt(n.slice(3, 5), 16);
      b = parseInt(n.slice(5, 7), 16);
      a = 1;
    } else {
      const q = n.match(/[\d.]+/g).map(Number);
      [r, gg, b] = q;
      a = q.length > 3 ? q[3] : 1;
    }
    out = `rgba(${Math.round(r + (tr - r) * ta)},${Math.round(gg + (tg - gg) * ta)},${Math.round(b + (tb - b) * ta)},${a})`;
    if (memo.size < 2000) memo.set(c, out);
    return out;
  };
  const gradient = (made) => ({ tinted: made, addColorStop: (at, c) => made.addColorStop(at, mix(c)) });
  const proxy = new Proxy(ctx, {
    get(target, key) {
      if (key === 'createLinearGradient' || key === 'createRadialGradient' || key === 'createConicGradient')
        return (...args) => gradient(target[key](...args));
      const value = target[key];
      if (typeof value !== 'function') return value;
      let f = bound.get(key);
      if (!f) bound.set(key, (f = value.bind(target)));
      return f;
    },
    set(target, key, value) {
      target[key] = key === 'fillStyle' || key === 'strokeStyle' || key === 'shadowColor' ? mix(value) : value;
      return true;
    },
  });
  TINTED.set(ctx, { tint, proxy });
  return proxy;
}
/**
 * Can the party see this animal? Every screen draws only these, the DM's too, and only these are sent: none in fog or
 * in a dark room (board.cellVisible). Birds on a roof or flying over one are above the rooms under it, so those may be
 * dark: they need only the roof's cell uncovered by fog. Cloud shadows aren't animals and always show.
 */
const fogClear = (c) => !mapScene.fogOn || sceneVars.fogRev.has(Math.floor(c.x / CELL) + ',' + Math.floor(c.y / CELL));
const aloft = (c) => c.L === 'h' || (c.k === 'bird' && (c.z || 0) >= 0.25);
// a bird in the air over a building the party can see from outside, or over a tent whose ground they can see
function overRoof(c) {
  const bi = board.bldAt(c);
  if (bi >= 0) return board.bldSeen(bi);
  const { V } = board,
    r = board.regionAt(c.x, c.y);
  return !V.dark || !V.vis || r < 0 || !!V.vis[r];
}
export function wlSeen(c) {
  if (c.L === 'c') return true;
  if (c.st === 'roof') return fogClear(c);
  if (aloft(c) ? !fogClear(c) || !overRoof(c) : !board.cellVisible(c.x, c.y)) return false;
  return c.L === 'h' || !isSolidCell(Math.floor(c.x / CELL), Math.floor(c.y / CELL));
}
export function wlDraw(vg, s, dpr, shx, shy, list, now) {
  const v = camera.viewRect(),
    pad = CELL * 2,
    inV = (c) => c.x > v.x - pad && c.y > v.y - pad && c.x < v.x + v.w + pad && c.y < v.y + v.h + pad;
  const mood = (mapScene.mood && mapScene.mood.type) || 'none',
    ta = WL_TA[mood],
    tint = ta
      ? WL_TINT[mood].replace(
          'A',
          (ta * Math.min(1, mapScene.mood.strength == null ? 1 : +mapScene.mood.strength)).toFixed(3),
        )
      : null;
  const show = (c) => inV(c) && wlSeen(c),
    px = s * CELL;
  const by = { w: [], s: [], g: [], a: [], f: [], h: [], c: [], r: [], p: [] };
  let n = 0;
  for (const c of list) {
    if (!show(c)) continue;
    if (!(c.rest && c.st === 'shelter')) n++;
    if (c.k === 'ripple') {
      by.r.push(c);
      continue;
    }
    let L = c.L || (WLC[c.k] && WLC[c.k].L) || 'a';
    if (c.k === 'bird' && (c.z || 0) < 0.25 && c.st !== 'pass') L = 'g';
    if (c.k === 'fish' && px < 14) continue;
    if (px < 6 && L !== 'c' && L !== 'h' && !WL_BIG.has(c.k)) continue;
    c.fade = 1;
    if ((L === 'g' || L === 's') && (c.st === 'perch' || c.st === 'roof')) L = 'p'; // v61: cut out by crowns/roofs below instead of hidden by their middle
    (by[L] || by.a).push(c);
  }
  const grd = by.s.concat(by.g).sort((a, b) => a.y - b.y),
    air = by.a.concat(by.h).sort((a, b) => (a.z || 0) - (b.z || 0));
  // one layer for every creature: drawn straight onto the screen, or (with mood lighting) on a scratch canvas that takes the mood's tint
  const body = by.w.length + by.r.length + grd.length + air.length + by.p.length;
  if (body) {
    // creatures are drawn straight onto the screen with the tint mixed into their colours (see tintCtx)
    const g = tint ? tintCtx(vg, tint) : vg;
    pv.WLTINT = tint;
    g.setTransform(s, 0, 0, s, camera.panX * dpr + shx, camera.panY * dpr + shy);
    wlLayer(g, 'wlw', by.w, ['cover', 'canopy'], false, s, dpr, shx, shy, now, by.r);
    wlLayer(g, 'wlg', grd, ['canopy'], true, s, dpr, shx, shy, now, null);
    for (const c of by.p.sort((a, b) => a.y - b.y)) wlArt(g, c, now);
    for (const c of air) wlShadow(g, c);
    for (const c of air) wlArt(g, c, now);
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
  if (by.f.length) {
    vg.setTransform(s, 0, 0, s, camera.panX * dpr + shx, camera.panY * dpr + shy);
    vg.globalCompositeOperation = 'lighter';
    sceneVars.additive = 1; // a glow (see drawFrame)
    for (const c of by.f) wlFirefly(vg, c, now);
    vg.globalCompositeOperation = 'source-over';
    vg.setTransform(1, 0, 0, 1, 0, 0);
  }
  if (by.c.length) {
    const spr = wlCloudSpr();
    vg.setTransform(s, 0, 0, s, camera.panX * dpr + shx, camera.panY * dpr + shy);
    for (const c of by.c) {
      const sp = spr[c.vr % 3];
      vg.save();
      vg.translate(c.x, c.y);
      vg.rotate(c.a);
      vg.drawImage(sp, -c.sz, -c.sz * 0.6, c.sz * 2, c.sz * 1.2);
      vg.restore();
    }
    vg.setTransform(1, 0, 0, 1, 0, 0);
  }
  return n;
}
/* ---------- the frame hook ---------- */
export function wlFrame(vg, s, dpr, shx, shy, now) {
  // The TV draws the animals the DM's window sends. A player's page runs its own, so they never depend on the DM's window
  // (minimised, on another level, zoomed out); theirs are in other places than the DM's.
  if (net.role === 'tv' && !net.RP) {
    const sg = wlSig();
    if (WL.sig !== sg) {
      WL.sig = sg;
      WL.masks = null;
      WL.rx.clear();
      if (board.V.loaded)
        setTimeout(() => {
          if (WL.sig === sg) wlMasks({ C: mapScene.cols, R: mapScene.rows }, sg);
        }, 60);
    }
    const L = wlTvList(now);
    if (L.length) {
      wlTick(wlDraw(vg, s, dpr, shx, shy, L, now) ? camera.frameBeat() : 120); // 33 ms, or 17 with Smoother motion
    }
    return;
  }
  if (camera.dmStill()) return; // v56: the DM window runs the animals on a timer for the TV (wlStepOnly) and doesn't draw them
  // off: the DM's Wildlife switch; for a player also their own (Settings → Animals), whatever the DM's animation setting
  if (!WL.on || !(net.RP ? animalsShown() : sceneVars.ANIM_ON) || !board.V.loaded) {
    if (WL.list.length || WL.sig) {
      WL.list = [];
      WL.groups = [];
      WL.sig = '';
      wlSendTv(now, true);
    }
    return;
  }
  if (WL.sig !== wlSig()) wlReset();
  if (!WL.H) return;
  wlSim(now);
  const n = wlDraw(vg, s, dpr, shx, shy, WL.list.filter(wlActiveTest()), now); // only the animals that move
  wlSendTv(now);
  wlTick(n || net.TV.linked ? camera.frameBeat() : 150);
}
export function wlTick(ms) {
  if (!WL.TO)
    WL.TO = setTimeout(
      () => {
        WL.TO = 0;
        camera.draw();
      },
      Math.max(ms || 33, animDelay()),
    );
}
/* ---------- TV: draw what the DM window sends ---------- */
export function wlPack(c) {
  return [
    c.id,
    WL_KI[c.k],
    Math.round(c.x),
    Math.round(c.y),
    Math.round(c.a * 100) / 100,
    Math.round((c.z || 0) * 100) / 100,
    c.act || 0,
    Math.round((c.ph || 0) * 1000) / 1000,
    c.vr || 0,
    c.sc || 1,
    c.st,
    c.L || '',
    c.sp || '',
    Math.round(c.sz || 0),
    Math.round(c.v || 0),
    c.drop || 0,
    c.al == null ? 1 : Math.round(c.al * 100) / 100,
    c.look || 0,
    c.up || 0,
  ];
}
export function wlSendTv(now, force) {
  if (net.role !== 'dm' || !net.TV.linked) return;
  if (!force && now - WL.tvAt < 90) return;
  WL.tvAt = now;
  const v = camera.viewRect(),
    pad = CELL * 4;
  const active = wlActiveTest(); // the TV gets only the animals that move, and no screen gets any the party can't see
  const L = WL.list.filter(
    (c) =>
      active(c) &&
      wlSeen(c) &&
      (c.L === 'c' || c.L === 'h' || (c.x > v.x - pad && c.y > v.y - pad && c.x < v.x + v.w + pad && c.y < v.y + v.h + pad)),
  );
  net.tvSend({ t: 'wl', lv: mapScene.cur, c: L.map(wlPack) });
}
export function wlRecv(m) {
  const now = performance.now(),
    seen = new Set();
  if (m.lv !== mapScene.cur) {
    WL.rx.clear();
    return;
  }
  for (const p of m.c) {
    const [id, ki, x, y, a, z, act, ph, vr, sc, st, L, sp, sz, v, drop, al, look, up] = p;
    let c = WL.rx.get(id);
    seen.add(id);
    if (!c) {
      c = { id, x, y, a, ph, px: x, py: y, pa: a, pph: ph };
      WL.rx.set(id, c);
    } else {
      c.px = c.dx != null ? c.dx : c.x;
      c.py = c.dy != null ? c.dy : c.y;
      c.pa = c.da != null ? c.da : c.a;
      c.pph = c.dph != null ? c.dph : c.ph;
    }
    Object.assign(c, {
      k: WL_KINDS[ki],
      tx: x,
      ty: y,
      ta: a,
      tph: ph,
      z,
      act,
      vr,
      sc,
      st,
      L,
      sp,
      sz,
      v,
      drop,
      al,
      look,
      up,
      t0: now,
    });
  }
  for (const id of [...WL.rx.keys()]) if (!seen.has(id)) WL.rx.delete(id);
  WL.rxAt = now;
  camera.draw();
}
// the animals as shown, one for each received one and the same from frame to frame: their pictures are kept by object
// (shelter.js), and new objects each frame meant thousands of pictures made and thrown away in a minute
const SHOWN = new WeakMap();
export function wlTvList(now) {
  if (!WL.rx.size) return [];
  if (now - WL.rxAt > 2000) {
    WL.rx.clear();
    return [];
  }
  const out = [];
  for (const c of WL.rx.values()) {
    const u = Math.min(1, (now - c.t0) / 95);
    c.dx = c.px + (c.tx - c.px) * u;
    c.dy = c.py + (c.ty - c.py) * u;
    c.da = c.pa + wlAng(c.pa, c.ta) * u;
    let dp = c.tph - c.pph;
    if (dp < -0.5) dp += 1;
    c.dph = c.pph + dp * u;
    const o = Object.assign(SHOWN.get(c) || {}, c, { x: c.dx, y: c.dy, a: c.da, ph: c.dph });
    SHOWN.set(c, o);
    if (c.k === 'snake') {
      const T = c.trail || (c.trail = []);
      if (!T.length || Math.hypot(T[0].x - o.x, T[0].y - o.y) > CELL * 0.035) {
        T.unshift({ x: o.x, y: o.y });
        if (T.length > 16) T.pop();
      }
      o.trail = T;
    }
    out.push(o);
  }
  return out;
}
/* ---------- controls ---------- */
export function wlSyncUI() {
  const c = ui.$('wlChk'),
    a = ui.$('wlAmt');
  if (c) c.checked = WL.on;
  if (a) a.value = String(WL.amt);
}
export function wlToggle() {
  WL.on = !WL.on;
  wlSave();
  wlSyncUI();
  WL.sig = '';
  if (!WL.on) {
    WL.list = [];
    WL.groups = [];
    wlSendTv(performance.now(), true);
  }
  net.tvPush(); // players' pages follow the switch
  camera.draw();
  ui.toast(
    WL.on
      ? sceneVars.ANIM_ON
        ? 'Wildlife on.'
        : 'Wildlife on (it needs animations: tick Animated steam and smoke in Options).'
      : 'Wildlife off.',
  );
}

/** v63's load-time code for this part, in its order: run once when the plug-in starts. */
export function load() {
  WL_ART = {
    deer: wlDeer,
    fox: wlFox,
    rabbit: wlRabbit,
    squirrel: wlSquirrel,
    cat: wlCat,
    dog: wlDog,
    chicken: wlChicken,
    crab: wlCrab,
    frog: wlFrogArt,
    rat: wlRat,
    duck: wlDuck,
    swan: wlDuck,
    fish: wlFish,
    bigfish: wlFish,
    butterfly: wlButterfly,
    dragonfly: wlDragonfly,
    leaf: wlLeaf,
  };
  // cloud shadow sprites, made once
  pv.WL_CLOUD = null;
  try {
    wlSyncUI();
    if (ui.$('wlChk'))
      ui.$('wlChk').onchange = (e) => {
        if (e.target.checked !== WL.on) wlToggle();
      };
    if (ui.$('wlAmt'))
      ui.$('wlAmt').onchange = (e) => {
        WL.amt = +e.target.value || 1;
        wlSave();
        WL.sig = '';
        net.tvPush();
        camera.draw();
      };
    camera.view.addEventListener('pointerleave', () => {
      WL.mouse = null;
    });
  } catch (e) {}
}
