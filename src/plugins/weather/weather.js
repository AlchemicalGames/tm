// @ts-check
// Weather: what it is doing (rolled by season, or set), where it shows, and the sky layer: wet ground, snow, gloom, fog, lightning.
//
// The code is v63's own. What the table lends it comes through ../table-api.js; what v63 ran as the page loaded runs in
// load(), when the plug-in starts (src/plugins/host.js).
import { isSolidCell, mapScene, sceneVars } from '../../engine/scene/index.js';
import { CELL, STAMPS, TAU, WIND } from '../../stamps/art/index.js';
import { board, camera, net, ui, library } from '../table-api.js';
import { WL_WATER } from '../wildlife/index.js';
import { WD, moodTint, windCell, windEdgePt, windEff, windMapMax, windUnder } from '../wind/index.js';
import { pv } from './vars.js';
import { syncWxUI, thunderSfx, wxSound } from './weather-air.js';

/* ======================================================================
   v54 — Weather. Every 5 minutes the DM window re-rolls the weather: 75% clear · 15% rain (snow in winter) ·
   10% something dramatic: thunderstorm 4 · fog 4 · hail 2 (winter: blizzard 4 · fog 4 · hail 2). Changes fade in and
   out over ~45 s (8 s when the DM forces one). Kept subtle: thin sparse particles, the map always readable.
   Only outdoors where the players can see: never underground (same test as wind), in caves or inside a building whose
   roof is off; never under fog of war or in the dark. Rain wets the ground (slightly darker, a few puddles), snow
   leaves a light dusting; both fade away slowly afterwards. Storms raise the wind to at least 3 (blizzard 4) and flash
   now and then; fog holds the wind at 2 or below. Storms, hail and blizzards send wild animals into cover; rain and snow
   send butterflies off. Hail turns to rain after two minutes. The DM window owns the weather and sends it to the TV.
   Map field weather:0 = no weather on this map (unless the DM forces it). Rain and thunder sounds: Sound panel →
   Weather, off by default.
   Particle names wx*, state WX. ====================================================================== */
export const WX_TYPES = ['clear', 'rain', 'snow', 'storm', 'hail', 'fog', 'blizzard'];
export const WX_NAME = {
  clear: 'Clear',
  rain: 'Rain',
  snow: 'Snow',
  storm: 'Thunderstorm',
  hail: 'Hail',
  fog: 'Fog',
  blizzard: 'Blizzard',
};
/** @type {Record<string, [string, number][]>} */
export const WX_ODDS = {
  warm: [
    ['clear', 75],
    ['rain', 15],
    ['storm', 4],
    ['fog', 4],
    ['hail', 2],
  ],
  winter: [
    ['clear', 75],
    ['snow', 15],
    ['blizzard', 4],
    ['fog', 4],
    ['hail', 2],
  ],
};
export const WX_ROLL = 300000;
export const WX_FADE = 45;
export const WX_FADEF = 8;
export const WX = {
  on: true,
  str: 'subtle',
  tg: 'clear',
  frc: false,
  lock: false,
  next: 0,
  since: 0,
  c: { rain: 0, snow: 0, storm: 0, hail: 0, fog: 0, blizzard: 0 },
  wet: 0,
  snow: 0,
  last: 0,
  fl: -1,
  nfl: 0,
  pw: 0,
  rtg: 'clear',
  lastPush: 0,
};
export function wxSaveOpt() {
  if (net.role === 'tv') return;
  try {
    ui.prefs.setItem('wx', JSON.stringify({ on: WX.on, str: WX.str }));
  } catch (e) {}
}
export const wxK = () => (WX.str === 'normal' ? 1.55 : 1);
export let wxUnder; // set in load()
export const wxMapOff = () => mapScene.weather === 0;
// what the weather is heading for (DM: the rolled/forced type, unless switched off; TV: what the DM sent)
export function wxTarget() {
  if (net.role === 'tv') return WX.rtg;
  if (!WX.on || !sceneVars.ANIM_ON || !board.V.loaded) return 'clear';
  if (wxMapOff() && !WX.frc) return 'clear';
  return WX.tg;
}
export function wxPick() {
  const T = WX_ODDS[mapScene.season === 'winter' ? 'winter' : 'warm'];
  let tot = 0;
  for (const [, p] of T) tot += p;
  let r = Math.random() * tot;
  for (const [k, p] of T) {
    r -= p;
    if (r < 0) return k;
  }
  return 'clear';
}
export const wxRainy = () => WX.c.rain + WX.c.storm + WX.c.hail;
// the strongest kind showing now (for wildlife and the wind), ignoring tails of a fade
export function wxNow() {
  let b = 'clear',
    bv = 0.4;
  for (const k in WX.c)
    if (WX.c[k] > bv) {
      bv = WX.c[k];
      b = k;
    }
  return b;
}
export function wxWild() {
  if (!wxUnder || wxUnder()) return 0; // not set: a player's page whose weather hasn't started (none yet), while its animals ask
  const n = wxNow();
  return n === 'storm' || n === 'hail' || n === 'blizzard' ? 5 : n === 'rain' || n === 'snow' ? 4 : 0;
}
// storms push the wind up, fog holds it down (never above the map's Max wind; a forced wind level ignores this)
export function wxWindAdj(e) {
  let t;
  try {
    t = wxTarget();
    if (t === 'clear' || WX.c[t] < 0.3) return e;
  } catch (x) {
    return e;
  }
  const mx = windMapMax();
  if (t === 'storm') return Math.max(e, Math.min(3, mx));
  if (t === 'blizzard') return Math.max(e, Math.min(4, mx));
  if (t === 'fog') return Math.min(e, 2);
  return e;
}
export function wxPack() {
  return { tg: wxTarget(), frc: WX.frc, c: Object.assign({}, WX.c), wet: WX.wet, snow: WX.snow, str: WX.str };
}
export function wxPush() {
  if (net.role === 'dm') {
    WX.lastPush = Date.now();
    net.tvSend({ t: 'wx', w: wxPack() });
  }
}
export function wxRecv(w) {
  if (!w) return;
  WX.rtg = WX_TYPES.includes(w.tg) ? w.tg : 'clear';
  WX.frc = !!w.frc;
  if (w.c) for (const k in WX.c) WX.c[k] = Math.max(0, Math.min(1, +w.c[k] || 0));
  WX.wet = Math.max(0, Math.min(1, +w.wet || 0));
  WX.snow = Math.max(0, Math.min(1, +w.snow || 0));
  if (w.str) WX.str = w.str === 'normal' ? 'normal' : 'subtle';
  camera.draw();
}
export function wxSess() {
  return {
    tg: WX.tg,
    frc: WX.frc,
    lock: WX.lock,
    left: Math.max(0, WX.next - Date.now()),
    c: WX.c,
    wet: WX.wet,
    snow: WX.snow,
  };
}
export function wxChanged() {
  wxPush();
  syncWxUI();
  library.saveSession();
  camera.draw();
}
export function wxSet(t, forced) {
  if (t !== WX.tg) WX.since = Date.now();
  WX.tg = t;
  WX.frc = !!forced;
  if (t === 'storm') WX.nfl = Date.now() + 12000 + Math.random() * 20000;
  wxChanged();
}
export function wxOnOpen(s) {
  if (net.role === 'tv') return;
  const w = s && s.wx;
  for (const k in WX.c) WX.c[k] = 0;
  WX.wet = WX.snow = 0;
  if (w && typeof w === 'object' && WX_TYPES.includes(w.tg)) {
    WX.tg = w.tg;
    WX.frc = !!w.frc;
    WX.lock = !!w.lock;
    WX.next = Date.now() + (+w.left > 0 && +w.left <= WX_ROLL ? +w.left : WX_ROLL);
    if (w.c) for (const k in WX.c) WX.c[k] = Math.max(0, Math.min(1, +w.c[k] || 0));
    WX.wet = Math.max(0, Math.min(1, +w.wet || 0));
    WX.snow = Math.max(0, Math.min(1, +w.snow || 0));
  } else {
    WX.frc = false;
    WX.lock = false;
    WX.tg = wxPick();
    WX.next = Date.now() + WX_ROLL;
    const t = wxTarget();
    if (t !== 'clear') {
      WX.c[t] = 1;
      WX.wet = wxWetT();
      WX.snow = wxSnowT();
    }
  }
  WX.since = Date.now();
  WX.nfl = Date.now() + 20000 + Math.random() * 30000;
  WX.pw = 0;
  setTimeout(() => {
    syncWxUI();
    wxPush();
  }, 0);
}
export const wxWetT = () => Math.min(1, WX.c.rain * 0.75 + WX.c.storm + WX.c.hail * 0.55);
export const wxSnowT = () => Math.min(1, WX.c.snow * 0.7 + WX.c.blizzard * 0.9);
export function wxTick() {
  if (net.role === 'tv' || !board.V.loaded) return;
  const now = Date.now();
  if (!WX.next) WX.next = now + WX_ROLL;
  if (!WX.lock && now >= WX.next) {
    WX.next = now + WX_ROLL;
    wxSet(wxPick(), false);
  } else if (WX.tg === 'hail' && !WX.frc && !WX.lock && now - WX.since > 120000) wxSet('rain', false); // hail doesn't last: it turns to rain
  if (WX.c.storm > 0.6 && wxTarget() === 'storm' && now >= WX.nfl && !wxUnder()) {
    WX.nfl = now + 35000 + Math.random() * 75000;
    wxFlash();
    net.tvSend({ t: 'wxf' });
    const d = 1200 + Math.random() * 2800;
    setTimeout(() => thunderSfx(d < 2000), d);
  }
  if (now - WX.lastPush > 10000) wxPush();
  wxSound();
  syncWxUI(true);
}
export function wxForce(t) {
  if (!board.V.loaded) return;
  WX.lock = true;
  wxSet(t, true);
  ui.toast(
    `Weather forced to ${WX_NAME[t].toLowerCase()}${wxUnder() ? ' (it only shows outdoors, not on this underground level)' : ''}. It stays until you press Random.`,
  );
}
export function wxLock(on) {
  if (!board.V.loaded) return;
  WX.lock = on;
  if (!on) {
    WX.frc = false;
    WX.next = Date.now() + WX_ROLL;
  }
  wxChanged();
  ui.toast(
    on
      ? `Weather locked: ${WX_NAME[wxTarget()].toLowerCase()} until you press Random.`
      : 'Weather unlocked: it changes by itself every 5 minutes again.',
  );
}
export function wxToggle() {
  WX.on = !WX.on;
  wxSaveOpt();
  wxChanged();
  ui.toast(
    WX.on
      ? sceneVars.ANIM_ON
        ? 'Weather on.'
        : 'Weather on (it needs animations: tick Animated steam and smoke in Options).'
      : 'Weather off.',
  );
}
// both screens ease the same way; the DM resyncs the TV every 10 s
export function wxStep(now) {
  const dt = Math.min(0.25, Math.max(0, (now - (WX.last || now)) / 1000));
  WX.last = now;
  const t = wxTarget(),
    rate = dt / (WX.frc ? WX_FADEF : WX_FADE);
  let moving = false;
  for (const k in WX.c) {
    const g = k === t ? 1 : 0,
      c = WX.c[k];
    if (c !== g) {
      WX.c[k] = g > c ? Math.min(g, c + rate) : Math.max(g, c - rate);
      moving = true;
    }
  }
  const wt = wxWetT();
  WX.wet = wt > WX.wet ? Math.min(wt, WX.wet + dt / 100) : Math.max(wt, WX.wet - dt / 300);
  const st = wxSnowT(),
    melt = wxRainy() > 0.3 ? 150 : mapScene.season === 'winter' ? 900 : 400;
  WX.snow = st > WX.snow ? Math.min(st, WX.snow + dt / 150) : Math.max(st, WX.snow - dt / melt);
  if (net.role !== 'tv') {
    const w = wxWild();
    if (w === 5 && WX.pw !== 5 && windEff() < 5) WD.gid++;
    WX.pw = w;
  }
  return moving;
}
/* ---------- where weather shows: a cell map rebuilt when visibility, roofs or the level change ---------- */
export const WXM = { sig: '', t: 0, a: null, C: 0, R: 0, all: null, land: null, nw: null };
export function wxSig() {
  let r = '';
  if (board.rooms && board.rooms.buildings) for (let i = 0; i < board.rooms.buildings.length; i++) r += board.roofOn(i) ? 1 : 0;
  return (
    mapScene.cur +
    '|' +
    mapScene.cols +
    'x' +
    mapScene.rows +
    '|' +
    mapScene.objects.length +
    '|' +
    r +
    '|' +
    (mapScene.fogOn ? sceneVars.fogRev.size : '-') +
    '|' +
    (board.V.dark ? 1 : 0) +
    '|' +
    (board.V.vis ? board.V.vis.map((x) => (x ? 1 : 0)).join('') : '')
  );
}
export function wxMask() {
  const now = performance.now();
  // rebuilt only when what it shows changed (it was also rebuilt every 1.5 s, making new canvases for the
  // browser to clean up mid-pan on every screen in a storm)
  if (WXM.a && WXM.C === mapScene.cols && WXM.R === mapScene.rows) {
    if (now - WXM.t < 250) return WXM;
    const sg = wxSig();
    WXM.t = now;
    if (sg === WXM.sig) return WXM;
    WXM.sig = sg;
  } else WXM.sig = wxSig();
  WXM.t = now;
  camera.countMask(); // counted by the Speed test
  const C = mapScene.cols,
    R = mapScene.rows,
    a = new Uint8Array(C * R);
  const mk = (n) => {
      const c = document.createElement('canvas');
      c.width = C;
      c.height = R;
      return c;
    },
    all = WXM.all && WXM.C === C && WXM.R === R ? WXM.all : mk(),
    land = WXM.land && WXM.C === C && WXM.R === R ? WXM.land : mk(),
    nw = WXM.nw && WXM.C === C && WXM.R === R ? WXM.nw : mk();
  const ia = all.getContext('2d').createImageData(C, R),
    il = land.getContext('2d').createImageData(C, R),
    iw = nw.getContext('2d').createImageData(C, R);
  for (let y = 0; y < R; y++)
    for (let x = 0; x < C; x++) {
      const wx = (x + 0.5) * CELL,
        wy = (y + 0.5) * CELL,
        tk0 = board.terrKey(x, y);
      if (!((WL_WATER[tk0] || 0) > 0 || /lava|magma/.test(tk0))) iw.data[(y * C + x) * 4 + 3] = 255;
      let ok;
      if (mapScene.fogOn && !sceneVars.fogRev.has(x + ',' + y)) ok = false;
      else {
        const c = windCell(wx, wy);
        ok = c === 1 ? false : c >= 2 ? board.roofOn(c - 2) : board.cellVisible(wx, wy) && !isSolidCell(x, y);
      }
      if (!ok) continue;
      const tk = board.terrKey(x, y),
        wet = (WL_WATER[tk] || 0) > 0 || /lava|magma/.test(tk),
        j = y * C + x;
      a[j] = wet ? 2 : 1;
      ia.data[j * 4 + 3] = 255;
      if (!wet) il.data[j * 4 + 3] = 255;
    }
  let same = !!(
    WXM.a &&
    WXM.C === C &&
    WXM.R === R &&
    WXM.cur === mapScene.cur &&
    WXM.all === all &&
    WXM.a.length === a.length
  );
  if (same)
    for (let j = 0; j < a.length; j++)
      if (WXM.a[j] !== a[j]) {
        same = false;
        break;
      }
  if (!same) {
    all.getContext('2d').putImageData(ia, 0, 0);
    land.getContext('2d').putImageData(il, 0, 0);
    nw.getContext('2d').putImageData(iw, 0, 0);
    WXM.rev = (WXM.rev || 0) + 1;
  }
  Object.assign(WXM, { a, C, R, all, land, nw, cur: mapScene.cur });
  return WXM;
}
export function wxAt(x, y) {
  const M = WXM;
  if (!M.a) return 0;
  const X = Math.floor(x / CELL),
    Y = Math.floor(y / CELL);
  return X < 0 || Y < 0 || X >= M.C || Y >= M.R ? 0 : M.a[Y * M.C + X];
}
export function wxTex() {
  if (pv.WXT) return pv.WXT;
  const S = CELL * 4,
    mk = () => {
      const c = document.createElement('canvas');
      c.width = c.height = S;
      return c;
    },
    sn = mk(),
    pd = mk(),
    r = Math.random;
  const blobs = (g, n, r0, r1, col) => {
    for (let i = 0; i < n; i++) {
      const x = r() * S,
        y = r() * S,
        rr = r0 + r() * (r1 - r0),
        a = 0.25 + r() * 0.6;
      for (const ox of [-S, 0, S])
        for (const oy of [-S, 0, S]) {
          const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rr);
          gr.addColorStop(0, col(a));
          gr.addColorStop(1, col(0));
          g.fillStyle = gr;
          g.beginPath();
          g.arc(x + ox, y + oy, rr, 0, TAU);
          g.fill();
        }
    }
  };
  let g = sn.getContext('2d');
  g.fillStyle = 'rgba(255,255,255,.32)';
  g.fillRect(0, 0, S, S);
  blobs(g, 150, CELL * 0.08, CELL * 0.42, (a) => `rgba(255,255,255,${a * 0.85})`);
  for (let i = 0; i < 500; i++) {
    g.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.5})`;
    g.fillRect(r() * S, r() * S, 1.5, 1.5);
  }
  g = pd.getContext('2d');
  blobs(g, 9, CELL * 0.25, CELL * 0.75, (a) => `rgba(14,24,36,${a * 0.7})`);
  blobs(g, 6, CELL * 0.1, CELL * 0.3, (a) => `rgba(200,215,230,${a * 0.18})`);
  return (pv.WXT = { sn, pd, S });
}
/* ---------- the sky layer: wet ground, snow, storm gloom, fog banks, lightning — at 1/3 resolution, masked ---------- */
export const WXF = [];
export function wxFlash() {
  WX.fl = performance.now();
  camera.draw();
}
export function wxFlashA(now) {
  if (WX.fl < 0) return 0;
  const t = (now - WX.fl) / 1000;
  if (t >= 0.75) {
    WX.fl = -1;
    return 0;
  }
  return t < 0.06
    ? t / 0.06
    : t < 0.2
      ? 1 - ((t - 0.06) / 0.14) * 0.85
      : t < 0.28
        ? 0.15 + ((t - 0.2) / 0.08) * 0.5
        : 0.65 * (1 - (t - 0.28) / 0.47);
}
export function wxFogStep(v, now) {
  const dt = Math.min(0.1, Math.max(0, (now - (pv.WXFT || now)) / 1000));
  pv.WXFT = now;
  const f = WX.c.fog,
    want = f > 0.01 ? Math.min(26, Math.round((v.w * v.h) / (CELL * CELL * 22)) + 4) : 0;
  const ux = Math.cos(WIND.a),
    uy = Math.sin(WIND.a),
    sp = CELL * (0.12 + WIND.s * 0.6),
    m = CELL * 6;
  while (WXF.length < want) {
    const init = WXF.length < want / 2 && !WX.fogInit;
    WXF.push({
      x: v.x - m + Math.random() * (v.w + 2 * m),
      y: v.y - m + Math.random() * (v.h + 2 * m),
      r: CELL * (2.5 + Math.random() * 3.5),
      ph: Math.random() * TAU,
      sp: 0.6 + Math.random() * 0.8,
    });
    if (init && WXF.length >= want) WX.fogInit = 1;
  }
  if (!want) {
    WXF.length = 0;
    WX.fogInit = 0;
    return;
  }
  for (const b of WXF) {
    b.x += ux * sp * b.sp * dt;
    b.y += uy * sp * b.sp * dt;
    if (b.x < v.x - m * 1.5 || b.y < v.y - m * 1.5 || b.x > v.x + v.w + m * 1.5 || b.y > v.y + v.h + m * 1.5) {
      const p = windEdgePt(v, ux, uy, m * 0.8);
      b.x = p.x;
      b.y = p.y;
    }
  }
  if (WXF.length > want) WXF.length = want;
}
// v55/v56: the sky (puddles, snow, wet darkening, gloom, white-out, fog) is drawn into one cached 1/3-resolution picture,
// redrawn only when the view, the mask or the amounts change noticeably, fog banks 5 times a second, lightning while it flashes
export const WXK = { k: '', mg: 0, was: false, restT: -1e9 };
// slide the sky while panning, and for 120 ms after (the stop frame then costs nothing extra; it is cut exactly next)
function wxPanHold(now, w0, h0) {
  const pan = camera.panning();
  if (pan) WXK.was = true;
  else if (WXK.was) {
    WXK.was = false;
    WXK.restT = now;
    setTimeout(camera.draw, 140);
  }
  return pan || (WXK.mg > 0 && WXK.mg === Math.ceil(Math.max(w0, h0) * 0.25) && now - WXK.restT < 120);
}
export function wxSky(vg, s, dpr, shx, shy, now) {
  if (!board.V.loaded || !sceneVars.ANIM_ON || wxUnder()) return;
  const C = WX.c,
    K = wxK(),
    fa = wxFlashA(now),
    v = camera.viewRect();
  wxFogStep(v, now);
  const land = WX.wet > 0.004 || WX.snow > 0.004,
    gloom = C.rain * 0.045 + C.storm * 0.12 + C.hail * 0.07 + C.snow * 0.02,
    white = C.blizzard * 0.13 + C.snow * 0.03,
    fog = C.fog;
  if (!land && gloom < 0.003 && white < 0.003 && fog < 0.003 && !fa) return;
  const M = wxMask(),
    T = wxTex(),
    night = !!moodTint(),
    dim = night ? 0.6 : 1,
    w0 = Math.ceil(camera.view.width / 3),
    h0 = Math.ceil(camera.view.height / 3),
    // during a pan the sky is built with a quarter-screen margin and slid, as the ground is; cut again when the
    // pan stops or the slide runs past the margin (v56 cut it again for every view while panning)
    pan = wxPanHold(now, w0, h0),
    mg = pan ? Math.ceil(Math.max(w0, h0) * 0.25) : 0,
    w = w0 + 2 * mg,
    h = h0 + 2 * mg,
    L = camera.vScratch('wx', w, h),
    g = L.getContext('2d');
  const ox1 = (camera.panX * dpr + shx) / 3,
    oy1 = (camera.panY * dpr + shy) / 3,
    slide = pan && WXK.mg === mg && Math.abs(ox1 - WXK.ox) <= mg && Math.abs(oy1 - WXK.oy) <= mg,
    ox = (slide ? WXK.ox : ox1) + mg,
    oy = (slide ? WXK.oy : oy1) + mg,
    k = s / 3,
    dk = WX.wet * 0.12 + gloom,
    col = night ? '120,132,156' : '226,230,236';
  // paint into the scratch, cut to the mask, then lay onto dst (a cached picture)
  const pass = (dst, mask, fill, soft) => {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.clearRect(0, 0, w, h);
    g.setTransform(k, 0, 0, k, ox, oy);
    fill();
    g.globalCompositeOperation = 'destination-in';
    g.globalAlpha = 1;
    g.imageSmoothingEnabled = false;
    g.drawImage(mask, 0, 0, M.C * CELL, M.R * CELL);
    g.imageSmoothingEnabled = true;
    if (soft) g.drawImage(soft, 0, 0, M.C * CELL, M.R * CELL);
    g.globalCompositeOperation = 'source-over';
    g.setTransform(1, 0, 0, 1, 0, 0);
    const dg = dst.getContext('2d');
    dg.setTransform(1, 0, 0, 1, 0, 0);
    dg.globalAlpha = 1;
    dg.globalCompositeOperation = 'source-over';
    dg.drawImage(L, 0, 0);
  };
  const pat = (c) => g.createPattern(c, 'repeat'),
    q = (x) => Math.round(x * 150);
  const vk = [w, h, ox, oy, k, M.rev || 0, mapScene.cur, dim].join('|'),
    vw = { x: v.x - (mg * 3) / s, y: v.y - (mg * 3) / s, w: v.w + (mg * 6) / s, h: v.h + (mg * 6) / s };
  // v56: fog banks and lightning go into the same cached picture (fog redrawn 5 times a second, lightning every frame while it
  // flashes), so each frame is one upscale. The DM screen with a TV linked keeps it still.
  const quiet = camera.dmStill(),
    moving = !quiet && (fog > 0.003 || fa);
  const sk =
    vk +
    '|' +
    [q(WX.wet * K), q(WX.snow * K), q(dk * K), q(white * K), q(fog * K)].join('|') +
    (moving ? '|' + (fa ? 'f' + fa.toFixed(3) : Math.floor(now / 200)) : '');
  const S = camera.vScratch('wxs', w, h);
  if (sk !== WXK.k) {
    WXK.k = sk;
    WXK.ox = ox - mg;
    WXK.oy = oy - mg;
    WXK.mg = mg;
    const sg = S.getContext('2d');
    sg.setTransform(1, 0, 0, 1, 0, 0);
    sg.clearRect(0, 0, w, h);
    // ground: puddles and snow (not on water)
    if (land)
      pass(
        S,
        M.all,
        () => {
          if (WX.wet > 0.004) {
            g.globalAlpha = Math.min(1, 0.55 * WX.wet * K);
            g.fillStyle = pat(T.pd);
            g.fillRect(vw.x, vw.y, vw.w, vw.h);
          }
          if (WX.snow > 0.004) {
            g.globalAlpha = Math.min(0.85, 0.66 * WX.snow * K) * dim;
            g.fillStyle = pat(T.sn);
            g.fillRect(vw.x, vw.y, vw.w, vw.h);
          }
        },
        M.nw,
      );
    // open to the sky: wet darkening, gloom, white-out, fog haze
    if (dk > 0.003 || white > 0.003 || fog > 0.003)
      pass(S, M.all, () => {
        if (dk > 0.003) {
          g.globalAlpha = Math.min(0.4, dk * K);
          g.fillStyle = 'rgb(14,22,34)';
          g.fillRect(vw.x, vw.y, vw.w, vw.h);
        }
        if (white > 0.003) {
          g.globalAlpha = Math.min(0.35, white * K) * dim;
          g.fillStyle = 'rgb(235,240,246)';
          g.fillRect(vw.x, vw.y, vw.w, vw.h);
        }
        if (fog > 0.003) {
          g.globalAlpha = Math.min(0.3, 0.07 * fog * K);
          g.fillStyle = `rgb(${col})`;
          g.fillRect(vw.x, vw.y, vw.w, vw.h);
        }
      });
    if (moving)
      pass(S, M.all, () => {
        if (fog > 0.003) {
          g.globalAlpha = 1;
          const t = now / 1000;
          for (const b of WXF) {
            const r = b.r * (1 + 0.08 * Math.sin(t * 0.3 + b.ph)),
              a = Math.min(0.6, 0.32 * fog * K),
              gr = g.createRadialGradient(b.x, b.y, 0, b.x, b.y, r);
            gr.addColorStop(0, `rgba(${col},${a})`);
            gr.addColorStop(0.55, `rgba(${col},${a * 0.55})`);
            gr.addColorStop(1, `rgba(${col},0)`);
            g.fillStyle = gr;
            g.beginPath();
            g.arc(b.x, b.y, r, 0, TAU);
            g.fill();
          }
        }
        if (fa) {
          g.globalAlpha = Math.min(0.32, 0.17 * fa * K);
          g.fillStyle = 'rgb(235,240,255)';
          g.fillRect(vw.x, vw.y, vw.w, vw.h);
        }
      });
  }
  vg.setTransform(1, 0, 0, 1, 0, 0);
  vg.globalAlpha = 1;
  vg.imageSmoothingEnabled = true;
  const iq = vg.imageSmoothingQuality;
  vg.imageSmoothingQuality = 'low';
  // the slid sky moves WITH the map. It was built for the camera at WXK.ox (in 1/3 pixels); the camera is
  // now at ox1, so the picture goes (ox1 - WXK.ox) across. TM1.0.3 had the sign the wrong way round: while panning the
  // sky (gloom, wet darkening, fog haze) slid against the map, so it seemed fixed to the screen and left lighter patches.
  vg.drawImage(S, (ox1 - WXK.ox - mg) * 3, (oy1 - WXK.oy - mg) * 3, w * 3, h * 3);
  vg.imageSmoothingQuality = iq;
  vg.globalAlpha = 1;
}
/* ---------- falling things: rain streaks and splashes, snowflakes, hail, steam off fires ---------- */
export const WXP = [];
export const WXI = [];
export const WXS = [];
export const WXH = [];
export const WXSt = [];
export const WX_FIRE = new Set(['campfire', 'campfirefx', 'brazier', 'brazierfx', 'fire'].filter((k) => STAMPS[k]));
export function wxFires() {
  const k = mapScene.objects;
  if (pv.WXSF && pv.WXSF.k === k && pv.WXSF.n === k.length && pv.WXSF.c === mapScene.cur) return pv.WXSF.l;
  pv.WXSF = { k, n: k.length, c: mapScene.cur, l: k.filter((o) => WX_FIRE.has(o.type) && !o.hid) };
  return pv.WXSF.l;
}

/** v63's load-time code for this part, in its order: run once when the plug-in starts. */
export function load() {
  try {
    const o = JSON.parse(ui.prefs.getItem('wx') || '{}');
    if (typeof o.on === 'boolean') WX.on = o.on;
    if (o.str === 'normal' || o.str === 'subtle') WX.str = o.str;
  } catch (e) {}
  wxUnder = () => {
    try {
      return windUnder();
    } catch (e) {
      return false;
    }
  };
  setInterval(wxTick, 1000);
  /* ---------- textures: patchy snow, puddles ---------- */
  pv.WXT = null;
  pv.WXFT = 0;
  pv.WXPT = 0;
  pv.WXSF = null;
}
