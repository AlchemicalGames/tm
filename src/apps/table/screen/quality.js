// Picture quality (Settings → Speed), the DM screen standing still while a TV shows the map, pings, and the table's
// own parts of what is drawn over the map (the TV box, live drags and spell areas).
import { emit } from '../../../plugins/host.js';
import './keys.js'; // load order: as v63 ran
import { quality, rqF, $ } from '../../../viewer/view.js';
import { draw } from '../../../viewer/frame.js';
import { prefs } from '../prefs.js';
import { V } from '../../../viewer/board.js';
import { rebuildAll } from '../../../viewer/tiles.js';
import './map-session.js'; // load order: as v63 ran
import { pingSfx } from '../sound/effects.js';
import { drawTokens, tvPlain } from '../tokens/draw.js';
import './tv-window.js'; // load order: as v63 ran
import { themeHex } from '../../../ui/play-look.js';
import { mapScene } from '../../../engine/scene/index.js';
import { tvSend } from './tv-link.js';
import { addPing, drawMeasure } from './marks.js';
import { toast } from './toast.js';
import { drawTpl, tokById, tokPlayers } from './spell-areas.js';
import { myMeasureCol, themedScreen } from './over.js';
import { TV, dmStill, scr } from './state.js';
/* ======================================================================
   v56 — performance round 2 (2026-11-30, after the measured review):
   1 picture quality (fewer pixels on 4K screens) · 2 one still screen picture · 3 animated stamps redrawn 8–12×/s
   into their own little pictures, water cut-out mask cached · 4 the DM screen doesn't animate when a TV is linked ·
   5 night lighting layers cached · 6 cheaper fog (in v56-sky) · 7 shorter freezes while tiles build (stepTile budget)
   ====================================================================== */

/* ---------- picture quality: the DM's choice (Settings → Speed), kept on this screen ---------- */
try {
  quality.rq = prefs.getItem('rq') || 'auto';
} catch {
  // storage or the file may be unavailable: carry on without it
}
export function rqSet(v) {
  quality.rq = v;
  try {
    prefs.setItem('rq', v);
  } catch {
    // storage or the file may be unavailable: carry on without it
  }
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
} catch {
  // storage or the file may be unavailable: carry on without it
}
scr.DMS_WAS = false;
// the DM window still runs the wind, weather and wildlife for the TV, without drawing them

setInterval(() => {
  const st = dmStill();
  if (st !== scr.DMS_WAS) {
    scr.DMS_WAS = st;
    emit('stillChanged'); // the plug-ins drop their particles
    draw();
  }
  if (!st || !V.loaded) return;
  const now = performance.now();
  emit('stillStep', now); // wind, weather and wildlife go on for the TV
}, 60);
scr.lastPing = null;
export function doPing(p) {
  // a ping is drawn in the colour of whoever pinged (the DM's own theme colour here)
  const c = themeHex(document.documentElement.dataset.theme);
  addPing(p.x, p.y, c);
  pingSfx();
  tvSend({ t: 'ping', x: p.x, y: p.y, ...(c ? { c } : {}) });
  // a ping never moves the camera (two quick pings used to centre the view there)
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
  live: () => (scr.ROLE === 'tv' ? scr.LIVE || {} : { ruler: scr.RULER, drag: scr.DRAG, tpl: scr.TPLP, fxd: scr.FXD }),
  quietTpl(g, s, T) {
    if (scr.ROLE !== 'tv' && T.id === scr.HOVT) drawTpl(g, s, T, false, false, true);
  },
  tokens(g, s, L, live, tpls) {
    if (scr.ROLE === 'dm' && scr.vTool === 'tpl' && !scr.TPLP && !scr.FXD && scr.TPLHOV && scr.TPLC.sh !== 'emanation')
      drawTpl(g, s, { ...scr.TPLC, lv: mapScene.cur, x: scr.TPLHOV[0], y: scr.TPLHOV[1] }, false, true);
    drawTokens(g, s, L.drag, live ? tpls.concat([live]) : tpls);
    if (L.drag && !tvPlain()) {
      // no token paths on the in-person TV
      const t = tokById(L.drag.id),
        P = L.drag.path;
      if (t && (scr.ROLE === 'dm' || tokPlayers(t, L.drag.to[0], L.drag.to[1]))) {
        const over = P && Array.isArray(P.over) && P.over.length > 1 ? P.over : null; // beyond its speed, in red
        const txt = P && typeof P.txt === 'string' ? P.txt.slice(0, 70) : null;
        // a player's token's path in their theme colour
        drawMeasure(g, s, P && Array.isArray(P.pts) && P.pts.length > 1 ? P.pts : [L.drag.from, L.drag.to], L.drag.mine ? myMeasureCol() : themedScreen() && t.k === 'p' ? themeHex(t.lk && t.lk.th) || '#ffd66e' : myMeasureCol(),
          false, txt, over ? { label: false, endAt: 'start' } : null);
        if (over) drawMeasure(g, s, over, '#ff6a50', false, txt, { endAt: 'end' });
      }
    }
  },
  after(g, s) {
    if (scr.ROLE === 'dm' && V.lockTv && TV.linked) drawTvRect(g, s);
  },
};
