// Wind: swaying trees, blowing leaves and snow, wind lines, waves on big water.
//
// Moved from the frozen v63 viewer (TM0.4: src/apps/table/v63/; TM0.6: into this plug-in by a script, see
// tm1/port/tm0.6-port-tool.txt). The code is v63's own; what the table lends it comes through ../table-api.js, and the
// code v63 ran as the page loaded runs in load(), when the plug-in starts (src/plugins/host.js).
import { drawMood, drawObj, isSolidCell, mapScene, sceneVars } from '../../engine/scene/index.js';
import { CELL, MOODS, STAMPS, TAU, WIND, hash2, windGust, windT } from '../../stamps/art/index.js';
import {
  SND_TREE,
  V,
  VC,
  cellVisible,
  dmStill,
  draw,
  prefs,
  roofOn,
  saveSession,
  terrKey,
  toast,
  tvSend,
  useTiles,
  vScratch,
  view,
  viewRect,
  vs,
} from '../table-api.js';
import { wxWindAdj } from '../weather/index.js';
import { WL_TA, WL_TINT, wlAng } from '../wildlife/index.js';
import { pv } from './vars.js';
import { syncWindUI } from './wind-2.js';

/* ======================================================================
   v53 — Dynamic wind. Every minute the DM window re-rolls the wind: 0 calm 25% · 1 very light 20% · 2 light 20% ·
   3 medium 20% · 4 strong 10% · 5 gale 5%. Levels above the map's Max wind (editor Map settings, or this screen's
   override) are dropped and the rest scaled up. Each change of level picks a new random direction. Underground levels
   never get wind. Only trees sway: with wind possible on the level their crowns come out of the cached tiles and are
   drawn live (their shadows stay in the tiles). Level 4–5: leaves (snowflakes in winter, petals in spring) blow across,
   ruffled streaks on big water, flocks keep scattering, birds overhead turn with the wind. Level 5: wind streaks, and
   wild animals shelter (deer under trees, small ones into cover, chickens by the coop, town cats and dogs in doorways).
   Spell clouds billow but stay where they were cast. The DM window sends {e: level, a: direction, sw: sway} to the TV.
   No wind sounds. ====================================================================== */
export const WLV = [0, 0.15, 0.3, 0.5, 0.75, 1];
export const WODDS = [25, 20, 20, 20, 10, 5];
export const WNAME = ['calm', 'very light', 'light', 'medium', 'strong', 'gale'];
export const WD = {
  on: true,
  lvl: 0,
  ta: Math.random() * TAU,
  lock: false,
  frc: false,
  next: 0,
  max: null,
  e: 0,
  swR: false,
  gid: 0,
  prevE: -1,
  last: 0,
};
export function windSaveOpt() {
  if (vs.ROLE === 'tv') return;
  try {
    prefs.setItem('wind', JSON.stringify({ on: WD.on, trees: WD.trees == null ? 30 : WD.trees }));
  } catch (e) {}
}
export const SWAY_XF = { dx: 0, dy: 0, r: 0 };
export let SWAYK; // set in load()
export const W_UNDER_MOOD = new Set(['underground', 'torchlit', 'infernal']);
export const W_ROCK = new Set(['solid', 'void', 'cave', 'damp', 'scree', 'fungus', 'volcanic', 'basalt']);
export function windUnder() {
  const m = (mapScene.mood && mapScene.mood.type) || 'none';
  if (mapScene.cur < 0 || W_UNDER_MOOD.has(m)) return true;
  const k = mapScene.cur + '|' + (V.raw ? V.raw.length : 0) + '|' + mapScene.objects.length;
  if (pv.WUC.k === k) return pv.WUC.v;
  let rock = 0,
    trees = 0;
  const N = mapScene.cols * mapScene.rows || 1;
  for (let y = 0; y < mapScene.rows; y++) for (let x = 0; x < mapScene.cols; x++) if (W_ROCK.has(terrKey(x, y))) rock++;
  for (const o of mapScene.objects) if (SWAYK.has(o.type)) trees++;
  pv.WUC = { k, v: rock / N > 0.55 && trees < 4 };
  return pv.WUC.v;
}
export const windMapMax = () => (WD.max != null ? WD.max : Number.isInteger(mapScene.windMax) ? mapScene.windMax : 5);
export function windEff() {
  if (vs.ROLE === 'tv') return WD.e;
  if (!WD.on || !sceneVars.ANIM_ON || !V.loaded || windUnder()) return 0;
  return WD.frc ? WD.lvl : wxWindAdj(Math.min(WD.lvl, windMapMax()));
}
export function swayOn() {
  if (vs.ROLE === 'tv') return WD.swR && sceneVars.ANIM_ON;
  return (
    WD.on && sceneVars.ANIM_ON && V.loaded && !dmStill() && !windUnder() && (windMapMax() > 0 || (WD.frc && WD.lvl > 0))
  );
}
export function windPick() {
  const mx = windMapMax();
  let tot = 0;
  for (let i = 0; i <= mx; i++) tot += WODDS[i];
  let r = Math.random() * tot;
  for (let i = 0; i <= mx; i++) {
    r -= WODDS[i];
    if (r < 0) return i;
  }
  return 0;
}
export function windSet(n, forced) {
  if (n !== WD.lvl) WD.ta = Math.random() * TAU;
  WD.lvl = n;
  WD.frc = !!forced;
  windChanged();
}
export function windPack() {
  return { e: windEff(), a: WD.ta, sw: swayOn() };
}
export function windPush() {
  if (vs.ROLE === 'dm') tvSend({ t: 'wind', w: windPack() });
}
export function windRecv(w) {
  if (!w) return;
  WD.e = Math.max(0, Math.min(5, w.e | 0));
  WD.ta = +w.a || 0;
  WD.swR = !!w.sw;
  draw();
}
export function windChanged() {
  WD.prevE = windEff();
  windPush();
  syncWindUI();
  saveSession();
  draw();
}
export function windTick() {
  if (vs.ROLE === 'tv' || !V.loaded) return;
  const now = Date.now();
  if (!WD.next) WD.next = now + 60000;
  if (!WD.lock && now >= WD.next) {
    WD.next = now + 60000;
    windSet(windPick(), false);
  }
  syncWindUI(true);
}
export function windOnOpen(s) {
  if (vs.ROLE === 'tv') return;
  const w = s && s.wind;
  if (w && typeof w === 'object') {
    WD.lvl = Math.max(0, Math.min(5, w.lvl | 0));
    WD.ta = isFinite(+w.ta) ? +w.ta : Math.random() * TAU;
    WD.lock = !!w.lock;
    WD.frc = !!w.frc;
    WD.max = Number.isInteger(w.max) && w.max >= 0 && w.max <= 5 ? w.max : null;
  } else {
    WD.max = null;
    WD.lock = false;
    WD.frc = false;
    WD.lvl = windPick();
    WD.ta = Math.random() * TAU;
  }
  WD.next = Date.now() + 60000;
  WIND.s = WLV[windEff()];
  WIND.a = WD.ta;
  WD.prevE = -1;
  setTimeout(syncWindUI, 0);
}
export function windForce(n) {
  if (!V.loaded) return;
  WD.lock = true;
  windSet(n, true);
  toast(
    `Wind forced to ${n} (${WNAME[n]}${windUnder() ? ', but there is no wind on this underground level' : ''}). Press K to let it change by itself again.`,
  );
}
export function windLock(on) {
  if (!V.loaded) return;
  WD.lock = on;
  if (!on) {
    WD.frc = false;
    WD.next = Date.now() + 60000;
    if (WD.lvl > windMapMax()) WD.lvl = windPick();
  }
  windChanged();
  toast(
    on
      ? `Wind locked at ${windEff()} (${WNAME[windEff()]}). Press K to unlock.`
      : 'Wind unlocked: it changes by itself every minute again.',
  );
}
export function windToggle() {
  WD.on = !WD.on;
  windSaveOpt();
  windChanged();
  toast(
    WD.on
      ? sceneVars.ANIM_ON
        ? 'Wind on.'
        : 'Wind on (it needs animations: tick Animated steam and smoke in Options).'
      : 'Wind off: no sway, no blowing leaves.',
  );
}
export function windStep(now) {
  const dt = Math.min(0.25, Math.max(0, (now - (WD.last || now)) / 1000));
  WD.last = now;
  const e = windEff();
  if (vs.ROLE !== 'tv' && e !== WD.prevE) {
    if (e === 5 && WD.prevE !== 5) WD.gid++;
    const first = WD.prevE < 0;
    WD.prevE = e;
    if (!first) windPush();
    syncWindUI();
  }
  const ts = WLV[e] || 0;
  WIND.s += (ts - WIND.s) * Math.min(1, dt / 2.2);
  if (Math.abs(ts - WIND.s) < 0.002) WIND.s = ts;
  WIND.a += wlAng(WIND.a, WD.ta) * Math.min(1, dt / 3);
  WIND.mt += dt * 1000 * (0.35 + WIND.s * 2.6);
  return Math.abs(ts - WIND.s) > 0.002 || Math.abs(wlAng(WIND.a, WD.ta)) > 0.01;
}
export function windShelter() {
  if (pv.WSH && pv.WSH.src === vs.RG && pv.WSH.cur === mapScene.cur && pv.WSH.n === mapScene.objects.length)
    return pv.WSH;
  const C = mapScene.cols,
    R = mapScene.rows,
    a = new Int16Array(C * R);
  for (let y = 0; y < R; y++) for (let x = 0; x < C; x++) if (W_ROCK.has(terrKey(x, y))) a[y * C + x] = 1;
  if (vs.RG && vs.RG.buildings)
    vs.RG.buildings.forEach((b, bi) => {
      for (const [x, y] of b.cells) if (x >= 0 && y >= 0 && x < C && y < R) a[y * C + x] = 2 + bi;
    });
  return (pv.WSH = { a, C, R, src: vs.RG, cur: mapScene.cur, n: mapScene.objects.length });
}
export function windCell(x, y) {
  const S = windShelter(),
    X = Math.floor(x / CELL),
    Y = Math.floor(y / CELL);
  return X < 0 || Y < 0 || X >= S.C || Y >= S.R ? 0 : S.a[Y * S.C + X];
}
// can something blowing about be seen here? not in caves, not inside a building whose roof is off, not in dark or fogged places
export function windSeen(x, y) {
  if (mapScene.fogOn && !sceneVars.fogRev.has(Math.floor(x / CELL) + ',' + Math.floor(y / CELL))) return false;
  const c = windCell(x, y);
  if (c === 1) return false;
  if (c >= 2) return roofOn(c - 2);
  return cellVisible(x, y) && !isSolidCell(Math.floor(x / CELL), Math.floor(y / CELL));
}
export function swayList() {
  const k = mapScene.objects;
  if (pv.SWL.k === k && pv.SWL.n === k.length && pv.SWL.c === mapScene.cur) return pv.SWL.list;
  const list = k
    .filter((o) => SWAYK.has(o.type) && !o.hid)
    .map((o) => {
      const d = STAMPS[o.type],
        sz = Math.max(d.w, d.h) * o.scale;
      return { o, sz, r: sz * CELL * 0.62 + CELL * 0.3, ph: hash2(Math.round(o.x), Math.round(o.y)) * TAU };
    });
  pv.SWL = { k, n: k.length, c: mapScene.cur, list };
  return list;
}
/* TM1.0.3 (smooth camera): which trees sway is fixed per tree and per tile zoom (the sway set, swaySetK). Every other tree is
   drawn into the ground tiles like any stamp, so moving the camera never redraws crowns (v55/v56 drew the still crowns into a
   screen-sized picture, mood light and all, every time a pan crossed a quarter screen and again when it stopped). Still
   trees no longer lean with the wind (as with the wind off); only the swaying ones move. Trees whose sway would be under a
   pixel at a tile zoom are never in its set. */
export const SWAY_FRQ = 0.4;
export function swayN() {
  return WD.trees == null ? 30 : WD.trees;
}
export function swayRank(T) {
  return T.rk != null ? T.rk : (T.rk = hash2(Math.round(T.o.y) + 7919, Math.round(T.o.x) + 104729));
}
export function swayPose(T, t, ws, ux, uy) {
  if (ws > 0.001) {
    const gs = windGust(T.o.x, T.o.y),
      fr = (0.5 + ws * 0.9) * SWAY_FRQ,
      osc = Math.sin(t * fr * Math.PI + T.ph) * 0.6 + Math.sin(t * fr * 1.7 + T.ph * 2.3) * 0.25,
      amp = CELL * Math.min(1.7, T.sz) * 0.075 * gs,
      off = amp * (0.6 + osc),
      sw = amp * 0.2 * Math.sin(t * 1.3 * SWAY_FRQ + T.ph);
    SWAY_XF.dx = ux * off - uy * sw;
    SWAY_XF.dy = uy * off + ux * sw;
    SWAY_XF.r = 0.045 * gs * Math.sin(t * fr * 1.1 + T.ph * 1.7);
  } else SWAY_XF.dx = SWAY_XF.dy = SWAY_XF.r = 0;
}
// a crown at rest: straight up (TM1.0.3: still trees no longer lean, so a crown at rest matches the tiles)
export function swayRest() {
  SWAY_XF.dx = SWAY_XF.dy = SWAY_XF.r = 0;
}
export function moodTint() {
  const mood = (mapScene.mood && mapScene.mood.type) || 'none',
    ta = WL_TA[mood];
  return ta
    ? WL_TINT[mood].replace(
        'A',
        (ta * Math.min(1, mapScene.mood.strength == null ? 1 : +mapScene.mood.strength)).toFixed(3),
      )
    : null;
}
// with mood lighting the crowns get exactly the tiles' mood: drawn on a scratch canvas, the mood laid over it, cut back to the crowns
export function swayMoodOnto(nm, dst, dx, dy, W, H, ox, oy, s, paint, noCache) {
  const A = vScratch(nm, W, H),
    g = A.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  g.clearRect(0, 0, W, H);
  g.setTransform(s, 0, 0, s, ox, oy);
  paint(g);
  g.setTransform(1, 0, 0, 1, 0, 0);
  const B = vScratch(nm + 'm', W, H),
    bg = B.getContext('2d');
  bg.setTransform(1, 0, 0, 1, 0, 0);
  bg.globalCompositeOperation = 'source-over';
  bg.globalAlpha = 1;
  bg.clearRect(0, 0, W, H);
  bg.drawImage(A, 0, 0);
  sceneVars.MOOD_CACHE = noCache ? 0 : 1; // TM0.4.1: noCache for one tree's picture (keeps the screen's mood layers cached)
  try {
    drawMood(bg, s, ox, oy);
  } finally {
    sceneVars.MOOD_CACHE = 0;
  }
  bg.setTransform(1, 0, 0, 1, 0, 0);
  bg.globalCompositeOperation = 'destination-in';
  bg.globalAlpha = 1;
  bg.drawImage(A, 0, 0);
  bg.globalCompositeOperation = 'source-over';
  dst.setTransform(1, 0, 0, 1, 0, 0);
  dst.drawImage(B, dx, dy);
}
/* ---------- blowing leaves / snow, wind streaks, ruffled water ---------- */
export const WP = [];
export const WS = [];
export const WR = [];
export const W_LEAF = {
  spring: ['#f4c6d4', '#fbe6ee', '#f0b0c4', '#7aa84a', '#f8f0f2'],
  summer: ['#5f8f3a', '#78a34a', '#4a7a30', '#8ab35a', '#6a9a40'],
  autumn: ['#c8642a', '#d8902e', '#a8402a', '#e0b040', '#8a5a2a', '#b87a30'],
  winter: null,
};
export function windArea() {
  const v = viewRect();
  return Math.max(0.35, Math.min(2.5, (v.w * v.h) / (CELL * CELL * 700)));
}
export function windEdgePt(v, ux, uy, m) {
  let x = v.x + Math.random() * v.w,
    y = v.y + Math.random() * v.h;
  for (let i = 0; i < 200; i++) {
    if (x < v.x - m || y < v.y - m || x > v.x + v.w + m || y > v.y + v.h + m) break;
    x -= ux * CELL;
    y -= uy * CELL;
  }
  return { x, y };
}

/** v63's load-time code for this part, in its order: run once when the plug-in starts. */
export function load() {
  try {
    const o = JSON.parse(prefs.getItem('wind') || '{}');
    if (typeof o.on === 'boolean') WD.on = o.on;
    if (Number.isInteger(o.trees) && o.trees > 0) WD.trees = o.trees;
  } catch (e) {}
  WIND.live = true;
  WIND.a = WD.ta;
  sceneVars.SWAY_ON = false;
  sceneVars.SWAY_LIVE = false;
  SWAYK = new Set(Object.keys(SND_TREE).filter((k) => SND_TREE[k] >= 0.3 && STAMPS[k]));
  sceneVars.SWAYK = SWAYK;
  sceneVars.SWAY_XF = SWAY_XF;
  pv.WUC = { k: '', v: false };
  setInterval(windTick, 1000);
  // sheltered cells: 1 = cave / rock, 2+bi = inside building bi
  pv.WSH = null;
  WIND.at = (o) => (windCell(o.x, o.y) ? 0 : 1);
  /* ---------- swaying trees ---------- */
  pv.SWL = { k: null };
  // v55: sway runs at 40% of the v53 speed (much slower)
  vs.SWC = { k: '', live: [], rest: null, list: null, vis: null, ver: 0 };
  pv.WPT = 0;
}
