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
import { $ } from './basics.js';
import { view } from '../../../viewer/view.js';
import './monsters-2.js'; // load order, as v63 ran
import { V } from '../../../viewer/board.js';
import { draw } from '../../../viewer/frame.js';
import { rebuildAll, TB, useTiles, VC } from '../../../viewer/tiles.js';
import { panning, vScratch } from '../../../viewer/view.js';
import './session.js'; // load order, as v63 ran
import { pingSfx } from '../sound/effects.js';
import './tokens-2.js'; // load order, as v63 ran
import './tokens-3.js'; // load order, as v63 ran
import './tokens-5.js'; // load order, as v63 ran
import { drawTokens, tvPlain } from './tokens.js';
import { cellVisible } from '../../../viewer/roofs.js';
import { peekDark } from '../../../viewer/board.js';
import './tv.js'; // load order, as v63 ran
import { themeHex } from '../../../ui/play-look.js';
import { moodCache } from '../../../engine/mood-cache.js';
import { pixelRatio } from '../../../engine/quality.js';
import { MK, blur1, mapScene, marching, sceneVars, vnoise, worldPolys } from '../../../engine/scene/index.js';
import { CELL, TAU } from '../../../stamps/art/index.js';
import { tvSend } from '../screen/tv-link.js';
import { PRUL, addPing, drawMeasure, drawPings, rulerPts } from '../screen/marks.js';
import { drawGore } from '../screen/gore.js';
import { toast } from '../screen/toast.js';
import { drawScars, tplQuiet } from '../screen/scars.js';
import { drawTpl, fxCol, tokById, tokPlayers, tplVisible } from '../screen/spell-areas.js';
import { drawSpellFx } from '../screen/spell-live.js';
import { myMeasureCol } from '../screen/over.js';
import { TV, dmStill } from '../screen/state.js';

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
vs.lastPing = null;
export function doPing(p) {
  // TM1.25.2 (F19): a ping is drawn in the colour of whoever pinged (the DM's own theme colour here)
  const c = themeHex(document.documentElement.dataset.theme);
  addPing(p.x, p.y, c);
  pingSfx();
  tvSend({ t: 'ping', x: p.x, y: p.y, ...(c ? { c } : {}) });
  // TM1.25.1: a ping never moves the camera (two quick pings used to centre the view there)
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
/** The DM table's own parts of what is drawn over the map (../screen/over.js); a player's page uses them too. */
export const tableOver = {
  live: () => (vs.ROLE === 'tv' ? vs.LIVE || {} : { ruler: vs.RULER, drag: vs.DRAG, tpl: vs.TPLP, fxd: vs.FXD }),
  quietTpl(g, s, T) {
    if (vs.ROLE !== 'tv' && T.id === vs.HOVT) drawTpl(g, s, T, false, false, true);
  },
  tokens(g, s, L, live, tpls) {
    if (vs.ROLE === 'dm' && vs.vTool === 'tpl' && !vs.TPLP && !vs.FXD && vs.TPLHOV && vs.TPLC.sh !== 'emanation')
      drawTpl(g, s, { ...vs.TPLC, lv: mapScene.cur, x: vs.TPLHOV[0], y: vs.TPLHOV[1] }, false, true);
    drawTokens(g, s, L.drag, live ? tpls.concat([live]) : tpls);
    if (L.drag && !tvPlain()) {
      // no token paths on the in-person TV
      const t = tokById(L.drag.id),
        P = L.drag.path;
      if (t && (vs.ROLE === 'dm' || tokPlayers(t, L.drag.to[0], L.drag.to[1]))) {
        const over = P && Array.isArray(P.over) && P.over.length > 1 ? P.over : null; // beyond its speed, in red
        const txt = P && typeof P.txt === 'string' ? P.txt.slice(0, 70) : null;
        // a player's token's path in their theme colour
        drawMeasure(g, s, P && Array.isArray(P.pts) && P.pts.length > 1 ? P.pts : [L.drag.from, L.drag.to], vs.ROLE !== 'tv' && t.k === 'p' ? themeHex(t.lk && t.lk.th) || '#ffd66e' : myMeasureCol(),
          false, txt, over ? { label: false, endAt: 'start' } : null);
        if (over) drawMeasure(g, s, over, '#ff6a50', false, txt, { endAt: 'end' });
      }
    }
  },
  after(g, s) {
    if (vs.ROLE === 'dm' && V.lockTv && TV.linked) drawTvRect(g, s);
  },
};
