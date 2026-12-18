// The picture quality setting, the DM screen standing still while a TV shows the map, pings and what is drawn over the map.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import { emit } from '../../../plugins/host.js';
import './tokens-5.js'; // load order: this file's code runs after the one before it, as in v63
import { quality, rqF } from '../../../viewer/view.js';
import { vs } from './vars.js';
import { frameBeat } from '../../../viewer/frame.js';
import { CAM, camDraw, camPicture } from '../../../viewer/camera.js';
import { prefs } from '../prefs.js';
import { $, PRUL } from './basics.js';
import { view } from '../../../viewer/view.js';
import { drawGore } from './monsters-2.js';
import { V } from '../../../viewer/board.js';
import { draw } from '../../../viewer/frame.js';
import { rebuildAll, TB, useTiles, VC } from '../../../viewer/tiles.js';
import { panning, vScratch } from '../../../viewer/view.js';
import { toast } from './session.js';
import { pingSfx } from './sound.js';
import { drawScars, tplQuiet } from './tokens-2.js';
import { fxCol } from './tokens-3.js';
import { drawSpellFx } from './tokens-5.js';
import { drawMeasure, drawTokens, drawTpl, PINGS, rulerPts, tokById, tokPlayers, tplVisible, TV, tvPlain } from './tokens.js';
import { cellVisible } from '../../../viewer/roofs.js';
import { peekDark } from '../../../viewer/board.js';
import { tvSend } from './tv.js';
import { themeHex } from '../../../ui/play-look.js';

import { moodCache } from '../../../engine/mood-cache.js';
import { pixelRatio } from '../../../engine/quality.js';
import {
  MK,
  blur1,
  mapScene,
  marching,
  sceneVars,
  vnoise,
  worldPolys,
} from '../../../engine/scene/index.js';
import { CELL, TAU } from '../../../stamps/art/index.js';

/* ======================================================================
   v56 — performance round 2 (2026-11-30, after the measured review):
   1 picture quality (fewer pixels on 4K screens) · 2 one still screen picture · 3 animated stamps redrawn 8–12×/s
   into their own little pictures, water cut-out mask cached · 4 the DM screen doesn't animate when a TV is linked ·
   5 night lighting layers cached · 6 cheaper fog (in v56-sky) · 7 shorter freezes while tiles build (stepTile budget)
   ====================================================================== */

/* ---------- picture quality: the DM's choice (Settings → Speed), kept on this screen ---------- */
try {
  quality.rq = prefs.getItem('rq') || 'auto';
} catch (e) {}
export function rqSet(v) {
  quality.rq = v;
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
    quality.rq = e.newValue || 'auto';
    const sel = $('rqSel');
    if (sel) sel.value = quality.rq;
    if (V.loaded) rebuildAll();
    draw();
  }
});
try {
  const sel = $('rqSel');
  if (sel) {
    sel.value = quality.rq;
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
