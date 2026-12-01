// Wind: swaying trees, blowing leaves and snow, wind lines.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import './wildlife-5.js'; // load order: this file's code runs after the one before it, as in v63
import { vs } from './vars.js';
import { prefs } from '../prefs.js';
import { view } from './basics.js';
import { V, roofOn } from './rooms.js';
import { draw } from './screen-2.js';
import { panning, vScratch, viewRect } from './screen.js';
import { saveSession, toast } from './session.js';
import { SND_TREE, terrKey } from './sound.js';
import { dmStill, wantFrame } from './speed.js';
import { cellVisible } from './tokens.js';
import { tvSend } from './tv.js';
import { wxWindAdj } from './weather.js';
import { WL_TA, WL_TINT } from './wildlife-5.js';
import { wlAng } from './wildlife.js';
import { syncWindUI } from './wind-2.js';
import { drawMood, drawObj, isSolidCell, mapScene, sceneVars } from '../../../engine/scene/index.js';
import { CELL, MOODS, STAMPS, TAU, WIND, hash2, windGust, windT } from '../../../stamps/art/index.js';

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
try {
  const o = JSON.parse(prefs.getItem('wind') || '{}');
  if (typeof o.on === 'boolean') WD.on = o.on;
  if (Number.isInteger(o.trees) && o.trees > 0) WD.trees = o.trees;
} catch (e) {}
export function windSaveOpt() {
  if (vs.ROLE === 'tv') return;
  try {
    prefs.setItem('wind', JSON.stringify({ on: WD.on, trees: WD.trees == null ? 30 : WD.trees }));
  } catch (e) {}
}
WIND.live = true;
WIND.a = WD.ta;
sceneVars.SWAY_ON = false;
sceneVars.SWAY_LIVE = false;
// v55: how long the last frames took; animation timers wait at least that long so a heavy map never hogs the computer
vs.VFT = 0;
export function animDelay() {
  return Math.round(Math.max(33, Math.min(160, vs.VFT * 1.15)));
}
vs.ANO = { k: null, n: -1, l: [] };
export function animObjs() {
  const k = mapScene.objects;
  if (vs.ANO.k !== k || vs.ANO.n !== k.length)
    vs.ANO = { k, n: k.length, l: k.filter((o) => STAMPS[o.type] && STAMPS[o.type].anim) };
  return vs.ANO.l;
}
export const SWAY_XF = { dx: 0, dy: 0, r: 0 };
export const SWAYK = new Set(Object.keys(SND_TREE).filter((k) => SND_TREE[k] >= 0.3 && STAMPS[k]));
sceneVars.SWAYK = SWAYK;
sceneVars.SWAY_XF = SWAY_XF;
export const W_UNDER_MOOD = new Set(['underground', 'torchlit', 'infernal']);
export const W_ROCK = new Set(['solid', 'void', 'cave', 'damp', 'scree', 'fungus', 'volcanic', 'basalt']);
vs.WUC = { k: '', v: false };
export function windUnder() {
  const m = (mapScene.mood && mapScene.mood.type) || 'none';
  if (mapScene.cur < 0 || W_UNDER_MOOD.has(m)) return true;
  const k = mapScene.cur + '|' + (V.raw ? V.raw.length : 0) + '|' + mapScene.objects.length;
  if (vs.WUC.k === k) return vs.WUC.v;
  let rock = 0,
    trees = 0;
  const N = mapScene.cols * mapScene.rows || 1;
  for (let y = 0; y < mapScene.rows; y++) for (let x = 0; x < mapScene.cols; x++) if (W_ROCK.has(terrKey(x, y))) rock++;
  for (const o of mapScene.objects) if (SWAYK.has(o.type)) trees++;
  vs.WUC = { k, v: rock / N > 0.55 && trees < 4 };
  return vs.WUC.v;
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
setInterval(windTick, 1000);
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
// sheltered cells: 1 = cave / rock, 2+bi = inside building bi
vs.WSH = null;
export function windShelter() {
  if (vs.WSH && vs.WSH.src === vs.RG && vs.WSH.cur === mapScene.cur && vs.WSH.n === mapScene.objects.length)
    return vs.WSH;
  const C = mapScene.cols,
    R = mapScene.rows,
    a = new Int16Array(C * R);
  for (let y = 0; y < R; y++) for (let x = 0; x < C; x++) if (W_ROCK.has(terrKey(x, y))) a[y * C + x] = 1;
  if (vs.RG && vs.RG.buildings)
    vs.RG.buildings.forEach((b, bi) => {
      for (const [x, y] of b.cells) if (x >= 0 && y >= 0 && x < C && y < R) a[y * C + x] = 2 + bi;
    });
  return (vs.WSH = { a, C, R, src: vs.RG, cur: mapScene.cur, n: mapScene.objects.length });
}
export function windCell(x, y) {
  const S = windShelter(),
    X = Math.floor(x / CELL),
    Y = Math.floor(y / CELL);
  return X < 0 || Y < 0 || X >= S.C || Y >= S.R ? 0 : S.a[Y * S.C + X];
}
WIND.at = (o) => (windCell(o.x, o.y) ? 0 : 1);
// can something blowing about be seen here? not in caves, not inside a building whose roof is off, not in dark or fogged places
export function windSeen(x, y) {
  if (mapScene.fogOn && !sceneVars.fogRev.has(Math.floor(x / CELL) + ',' + Math.floor(y / CELL))) return false;
  const c = windCell(x, y);
  if (c === 1) return false;
  if (c >= 2) return roofOn(c - 2);
  return cellVisible(x, y) && !isSolidCell(Math.floor(x / CELL), Math.floor(y / CELL));
}
/* ---------- swaying trees ---------- */
vs.SWL = { k: null };
export function swayList() {
  const k = mapScene.objects;
  if (vs.SWL.k === k && vs.SWL.n === k.length && vs.SWL.c === mapScene.cur) return vs.SWL.list;
  const list = k
    .filter((o) => SWAYK.has(o.type) && !o.hid)
    .map((o) => {
      const d = STAMPS[o.type],
        sz = Math.max(d.w, d.h) * o.scale;
      return { o, sz, r: sz * CELL * 0.62 + CELL * 0.3, ph: hash2(Math.round(o.x), Math.round(o.y)) * TAU };
    });
  vs.SWL = { k, n: k.length, c: mapScene.cur, list };
  return list;
}
/* v55/v56: tree crowns. The still ones are drawn once into a screen-sized picture (redrawn only when the view, fog, visibility,
   mood, season or wind band changes); only up to swayN() trees on screen sway live — a stable random pick, so the same
   trees keep swaying while the view stays put. Trees whose sway would be under a pixel on screen don't animate at all. */
export const SWAY_FRQ = 0.4;
// v55: sway runs at 40% of the v53 speed (much slower)
vs.SWC = { k: '', c: null, live: [], list: null, vis: null, ver: 0 };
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
// a still tree leans a little downwind (its average pose), so it matches the swaying ones
export function swayRest(T, wq, ux, uy) {
  const off = CELL * Math.min(1.7, T.sz) * 0.075 * wq * 0.74 * 0.6;
  SWAY_XF.dx = ux * off;
  SWAY_XF.dy = uy * off;
  SWAY_XF.r = 0;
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
// v56: split in three so the still crowns can go into the one still screen picture (scrDraw) and only the live ones are drawn each frame
export function swayPrep(s, dpr, shx, shy, chk, margin = 0) {
  // TM0.4.1: `margin` (px) builds the still crowns for a picture that reaches that far past every side of the screen
  const M = MOODS[(mapScene.mood && mapScene.mood.type) || 'none'],
    mood = M && M !== MOODS.none,
    W = view.width + 2 * margin,
    H = view.height + 2 * margin,
    ox = vs.panX * dpr + shx + margin,
    oy = vs.panY * dpr + shy + margin;
  const ws = WIND.s,
    wb = Math.round(ws * 20),
    list = swayList(),
    ux = Math.cos(WIND.a),
    uy = Math.sin(WIND.a),
    N = swayN();
  const key = [
    W,
    H,
    ox,
    oy,
    s,
    chk ? 1 : 0,
    mapScene.fogOn ? sceneVars.fogRev.size : -1,
    V.dark ? 1 : 0,
    mood ? mapScene.mood.type + ':' + mapScene.mood.strength : '',
    mapScene.season || '',
    wb,
    Math.round(WIND.a * 30),
    N,
    margin,
  ].join('|');
  if (key === vs.SWC.k && vs.SWC.list === list && vs.SWC.vis === V.vis && vs.SWC.c) return vs.SWC;
  sceneVars.SWAY_LIVE = true;
  const dl0 = sceneVars.spriteDeadline,
    df0 = sceneVars.spriteDeferred;
  sceneVars.spriteDeadline = performance.now() + 20;
  sceneVars.spriteDeferred = false;
  let late = false;
  try {
    const v0 = viewRect(),
      mw = margin / s,
      v = { x: v0.x - mw, y: v0.y - mw, w: v0.w + 2 * mw, h: v0.h + 2 * mw },
      cand = [];
    for (const T of list) {
      const o = T.o;
      if (o.x + T.r < v.x || o.x - T.r > v.x + v.w || o.y + T.r < v.y || o.y - T.r > v.y + v.h) continue;
      if (mapScene.fogOn && !sceneVars.fogRev.has(Math.floor(o.x / CELL) + ',' + Math.floor(o.y / CELL))) continue;
      if (chk && !cellVisible(o.x, o.y)) continue;
      cand.push(T);
    }
    // which trees sway: visible to the players, big enough on screen to see it move, then a stable random pick of N
    const mv = CELL * 0.075 * ws * s;
    let el =
      ws > 0.001 && !dmStill() ? cand.filter((T) => mv * Math.min(1.7, T.sz) >= 0.8 && cellVisible(T.o.x, T.o.y)) : [];
    if (el.length > N)
      el = el
        .slice()
        .sort((a, b) => swayRank(a) - swayRank(b))
        .slice(0, N);
    const ls = new Set(el),
      st = cand.filter((T) => !ls.has(T)),
      wq = wb / 20;
    const C = vs.SWC.c || (vs.SWC.c = document.createElement('canvas'));
    if (C.width !== W || C.height !== H) {
      C.width = W;
      C.height = H;
    }
    const cg = C.getContext('2d');
    cg.imageSmoothingEnabled = true;
    cg.imageSmoothingQuality = 'medium';
    cg.setTransform(1, 0, 0, 1, 0, 0);
    cg.globalCompositeOperation = 'source-over';
    cg.globalAlpha = 1;
    cg.clearRect(0, 0, W, H);
    const paint = (g) => {
      for (const T of st) {
        swayRest(T, wq, ux, uy);
        drawObj(g, T.o, 1, s * CELL);
      }
    };
    if (st.length) {
      if (mood) swayMoodOnto('sw', cg, 0, 0, W, H, ox, oy, s, paint);
      else {
        cg.setTransform(s, 0, 0, s, ox, oy);
        paint(cg);
        cg.setTransform(1, 0, 0, 1, 0, 0);
      }
    }
    vs.SWC = {
      k: key,
      c: C,
      live: cand.filter((T) => ls.has(T)),
      list,
      vis: V.vis,
      st: st.length,
      ver: (vs.SWC.ver || 0) + 1,
    };
  } finally {
    sceneVars.SWAY_LIVE = false;
    SWAY_XF.dx = SWAY_XF.dy = SWAY_XF.r = 0;
    late = sceneVars.spriteDeferred;
    sceneVars.spriteDeadline = dl0;
    sceneVars.spriteDeferred = df0;
  }
  // new tree pictures at this zoom take time: past 20 ms stand-ins are used and the still picture is redone next frame
  if (late) {
    vs.SWC.k = '';
    wantFrame(30);
  }
  return vs.SWC;
}
export function swayStillTo(g) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (vs.SWC.st) g.drawImage(vs.SWC.c, 0, 0);
}
// the swaying crowns are drawn into their own layer 15 times a second (they sway slowly) and that layer is laid on every frame;
// with mood lighting only the box round them goes through the mood pass
export const SLY = { k: '', t: 0 };
export function swayLive(vg, s, dpr, shx, shy) {
  const L = vs.SWC.live || [];
  WD.swN = L.length;
  if (!L.length) return;
  const M = MOODS[(mapScene.mood && mapScene.mood.type) || 'none'],
    mood = M && M !== MOODS.none,
    W = view.width,
    H = view.height,
    ox = vs.panX * dpr + shx,
    oy = vs.panY * dpr + shy;
  let x0 = 1e9,
    y0 = 1e9,
    x1 = -1e9,
    y1 = -1e9;
  for (const T of L) {
    const r = (T.r + CELL * 0.3) * s,
      cx = T.o.x * s + ox,
      cy = T.o.y * s + oy;
    x0 = Math.min(x0, cx - r);
    y0 = Math.min(y0, cy - r);
    x1 = Math.max(x1, cx + r);
    y1 = Math.max(y1, cy + r);
  }
  x0 = Math.max(0, Math.floor(x0));
  y0 = Math.max(0, Math.floor(y0));
  x1 = Math.min(W, Math.ceil(x1));
  y1 = Math.min(H, Math.ceil(y1));
  if (x1 <= x0 || y1 <= y0) return;
  const bw = x1 - x0,
    bh = y1 - y0,
    now = performance.now(),
    key = vs.SWC.ver + '|' + [x0, y0, bw, bh, ox, oy, s].join('|');
  // TM0.4.1 (speed): during a pan the swaying layer is slid with the view; it is still redrawn 15 times a second
  if (panning() && SLY.c && SLY.ver === vs.SWC.ver && SLY.s === s && now - SLY.t < 66) {
    vg.setTransform(1, 0, 0, 1, 0, 0);
    vg.drawImage(SLY.c, SLY.x0 + ox - SLY.ox, SLY.y0 + oy - SLY.oy);
    return;
  }
  const C = vScratch('swL', bw, bh);
  if (key !== SLY.k || now - SLY.t >= 66) {
    Object.assign(SLY, { c: C, ver: vs.SWC.ver, s, x0, y0, ox, oy });
    SLY.k = key;
    SLY.t = now;
    const ws = WIND.s,
      ux = Math.cos(WIND.a),
      uy = Math.sin(WIND.a),
      t = windT(),
      cg = C.getContext('2d');
    cg.setTransform(1, 0, 0, 1, 0, 0);
    cg.globalAlpha = 1;
    cg.globalCompositeOperation = 'source-over';
    cg.clearRect(0, 0, bw, bh);
    cg.imageSmoothingEnabled = true;
    cg.imageSmoothingQuality = 'low';
    const paint = (g) => {
      for (const T of L) {
        swayPose(T, t, ws, ux, uy);
        drawObj(g, T.o, 1, s * CELL);
      }
    };
    sceneVars.SWAY_LIVE = true;
    const dl0 = sceneVars.spriteDeadline,
      df0 = sceneVars.spriteDeferred;
    sceneVars.spriteDeadline = performance.now() + 15;
    sceneVars.spriteDeferred = false;
    try {
      if (!mood) {
        cg.setTransform(s, 0, 0, s, ox - x0, oy - y0);
        paint(cg);
      } else {
        // TM0.4.1 (speed): with mood lighting each swaying crown is a picture made once (crown + mood, at rest) and moved
        // with its sway; v63 laid the mood over the whole layer of swaying crowns 15 times a second
        for (const T of L) {
          const P = swayCrownPic(T, s);
          swayPose(T, t, ws, ux, uy);
          cg.setTransform(1, 0, 0, 1, T.o.x * s + ox - x0 + SWAY_XF.dx * s, T.o.y * s + oy - y0 + SWAY_XF.dy * s);
          cg.rotate(SWAY_XF.r);
          cg.drawImage(P, -P.width / 2, -P.height / 2);
        }
      }
    } finally {
      sceneVars.SWAY_LIVE = false;
      SWAY_XF.dx = SWAY_XF.dy = SWAY_XF.r = 0;
      cg.setTransform(1, 0, 0, 1, 0, 0);
      if (sceneVars.spriteDeferred) SLY.k = '';
      sceneVars.spriteDeadline = dl0;
      sceneVars.spriteDeferred = df0;
    }
  }
  vg.setTransform(1, 0, 0, 1, 0, 0);
  vg.drawImage(C, x0, y0);
}
// TM0.4.1: one swaying tree's crown with the mood lighting on it, at rest, kept until the zoom or the mood changes
export const SWCP = new WeakMap();
export function swayCrownPic(T, s) {
  const key = [s, mapScene.mood.type, mapScene.mood.strength, mapScene.season, mapScene.cur].join('|');
  let P = SWCP.get(T.o);
  if (P && P.key === key) return P;
  const R = Math.ceil((T.r + CELL * 0.3) * s) + 1;
  P = document.createElement('canvas');
  P.width = P.height = 2 * R;
  P.key = key;
  const was = [SWAY_XF.dx, SWAY_XF.dy, SWAY_XF.r];
  SWAY_XF.dx = SWAY_XF.dy = SWAY_XF.r = 0;
  try {
    swayMoodOnto('swc', P.getContext('2d'), 0, 0, 2 * R, 2 * R, R - T.o.x * s, R - T.o.y * s, s, (g) => drawObj(g, T.o, 1, s * CELL), true);
  } finally {
    [SWAY_XF.dx, SWAY_XF.dy, SWAY_XF.r] = was;
  }
  SWCP.set(T.o, P);
  return P;
}
// used while the darkness is fading (the still screen picture is skipped then): crowns between the tiles' picture and darkness
export function swayPass(vg, s, dpr, shx, shy, chk) {
  swayPrep(s, dpr, shx, shy, chk);
  swayStillTo(vg);
  swayLive(vg, s, dpr, shx, shy);
}
/* ---------- blowing leaves / snow, wind streaks, ruffled water ---------- */
export const WP = [];
export const WS = [];
export const WR = [];
vs.WPT = 0;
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
