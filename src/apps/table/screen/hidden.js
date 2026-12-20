// Hidden things on the map: hidden objects (found after a Perception or Investigation check), secret doors and stairs,
// the sparkle and chime when one is found, and the glint over chests a door brings out of the dark. The DM sees unfound
// ones as a faint ghost with a magnifier; players see them only once found.
import { drawHidMarker, drawObj, hidOK, isLink, mapScene } from '../../../engine/scene/index.js';
import { CELL, STAMPS } from '../../../stamps/art/index.js';
import { CHESTS, OPENABLE, regionAt, secretHid, V } from '../../../viewer/board.js';
import { draw } from '../../../viewer/frame.js';
import { refreshState } from '../../../viewer/tiles.js';
import { cam, view } from '../../../viewer/view.js';
import { lvHas } from '../session.js';
import { sessionLink } from '../session-link.js';
import { sparkleSfx } from '../sound/effects.js';
import { SPARKS } from './marks.js';
import { dmOn, scr } from './state.js';
import { toast } from './toast.js';
import { tvSend } from './tv-link.js';

/* One small glint (no sound) over each chest that opening a door brings out of the dark: a subtle cue for the players.
   Starts as the room fades in. Counts plain chests, trunks and the mimic disguised as a chest; not ones still hidden. */
export function glintAt(o, dl) {
  const d = STAMPS[o.type],
    r = Math.max(CELL * 0.55, Math.max(d.w, d.h) * o.scale * CELL * 0.6),
    sp = { x: o.x, y: o.y, r, seed: (Math.random() * 1e6) | 0, t0: performance.now() + dl, small: 1 };
  SPARKS.push(sp);
  tvSend({ t: 'spark', x: sp.x, y: sp.y, r: sp.r, seed: sp.seed, small: 1, dl });
  draw();
}
export function chestGlints(pv) {
  if (!V.dark || !V.vis || !pv) return;
  let n = 0;
  mapScene.objects.forEach((o, j) => {
    if (!(CHESTS.has(o.type) || (o.type === 'mimic' && (o.v || 0) === 1)) || (o.hid && !V.found.has(j))) return;
    const r = regionAt(o.x, o.y);
    if (r < 0 || pv[r] || !V.vis[r]) return;
    glintAt(o, 420 + Math.min(n++, 10) * 150 + Math.random() * 90);
  });
}
export function sparkleAt(o) {
  if (!o) return;
  const d = STAMPS[o.type],
    r = Math.max(CELL * 0.55, Math.max(d.w * (o.len || 1), d.h) * o.scale * CELL * 0.6),
    // the sparkle's clock starts with the first frame that draws it (t0 null until then), so it is seen in full even
    // when revealing something keeps the computer busy for a moment
    sp = { x: o.x, y: o.y, r, seed: (Math.random() * 1e6) | 0, t0: null };
  SPARKS.push(sp);
  tvSend({ t: 'spark', x: sp.x, y: sp.y, r: sp.r, seed: sp.seed });
  sparkleSfx();
  draw();
}
/* Hidden objects. DM screen (or T): unfound ones show as a faint ghost in a green box with a magnifier; click after a
   Perception/Investigation check = found (the players see it), click again = hidden again. Reset hides them all. */
export function hidAt(p, blind) {
  if (!dmOn() && !blind) return -1;
  let best = -1,
    bd = 1e9;
  mapScene.objects.forEach((o, i) => {
    if (!o.hid || !hidOK(o)) return;
    const d = STAMPS[o.type],
      a = (-o.rot * Math.PI) / 180,
      dx = p.x - o.x,
      dy = p.y - o.y,
      lx = dx * Math.cos(a) - dy * Math.sin(a),
      ly = dx * Math.sin(a) + dy * Math.cos(a),
      hw = Math.max(d.w * (o.len || 1) * o.scale * CELL, CELL * 0.55) / 2 + 6 / cam.zoom,
      hh = Math.max(d.h * o.scale * CELL, CELL * 0.55) / 2 + 6 / cam.zoom;
    if (Math.abs(lx) <= hw && Math.abs(ly) <= hh) {
      const dd = Math.hypot(lx, ly) - (V.found.has(i) ? 0 : CELL);
      if (dd < bd) {
        bd = dd;
        best = i;
      }
    }
  });
  return best;
}
export function toggleHid(i) {
  const o = mapScene.objects[i];
  if (!o) return;
  const n = STAMPS[o.type].name;
  if (V.found.has(i)) {
    V.found.delete(i);
    toast(n + ' is hidden from the players again.');
  } else {
    V.found.add(i);
    sparkleAt(o);
    toast('Spotted: ' + n + '. The players can see it now (click it again to hide it).');
  }
  refreshState(true);
}
/* Mirror (one screen) without T: hidden objects, secret doors and secret stairs can still be
   revealed by clicking where they were placed. No hover cursor or badge, so nothing hints at them on the shared screen. */
export function blindSecretAt(p) {
  let best = -1,
    bd = 1e9;
  mapScene.objects.forEach((o, i) => {
    if (!secretHid(i)) return;
    const lk = isLink(o);
    if (!lk && !OPENABLE.has(o.type)) return;
    if (lk && (o.to === undefined || !lvHas(o.to) || o.to === mapScene.cur)) return;
    const d = STAMPS[o.type],
      a = (-o.rot * Math.PI) / 180,
      dx = p.x - o.x,
      dy = p.y - o.y,
      lx = dx * Math.cos(a) - dy * Math.sin(a),
      ly = dx * Math.sin(a) + dy * Math.cos(a),
      hw = lk
        ? Math.max(d.w * o.scale * CELL, CELL * 0.55) / 2 + 6 / cam.zoom
        : (d.w * o.scale * CELL * (o.len || 1)) / 2 + 8 / cam.zoom,
      hh = lk ? Math.max(d.h * o.scale * CELL, CELL * 0.55) / 2 + 6 / cam.zoom : Math.max(CELL * 0.38, 14 / cam.zoom);
    if (Math.abs(lx) <= hw && Math.abs(ly) <= hh) {
      const dd = Math.hypot(lx, ly);
      if (dd < bd) {
        bd = dd;
        best = i;
      }
    }
  });
  return best;
}
export function revealSecret(i) {
  const o = mapScene.objects[i];
  if (!o) return;
  if (OPENABLE.has(o.type)) {
    sessionLink.toggleDoor(i);
    return;
  }
  V.found.add(i);
  sparkleAt(o);
  refreshState(true);
  toast('Secret ' + STAMPS[o.type].name.toLowerCase() + ' found. Players can see it now.');
}
export function vHidMarks(g, s) {
  mapScene.objects.forEach((o, i) => {
    if (!o.hid || !hidOK(o)) return;
    const f = V.found.has(i);
    if (!f) drawObj(g, o, 0.45, s * CELL);
    drawHidMarker(g, o, s, i === scr.hoverHid, f);
  });
}
/** A label in a rounded box above (or below) a screen point, for the DM's hover on a hidden thing or a trap. */
export function labelBadge(g, x, y, k, label, look) {
  g.save();
  g.setTransform(k, 0, 0, k, 0, 0);
  x /= k;
  y /= k;
  g.font = '600 13px "IBM Plex Sans",system-ui,sans-serif';
  const W = g.measureText(label).width + 24,
    H = 30;
  let bx = x - W / 2,
    by = y - H - 30;
  if (by < 6) by = y + 30;
  bx = Math.max(6, Math.min(view.clientWidth - W - 6, bx));
  g.fillStyle = look.fill;
  g.strokeStyle = look.edge;
  g.lineWidth = 1.2;
  g.beginPath();
  g.roundRect(bx, by, W, H, 8);
  g.fill();
  g.stroke();
  g.fillStyle = look.text;
  g.textBaseline = 'middle';
  g.fillText(label, bx + 12, by + H / 2 + 0.5);
  g.restore();
}
const HID_LOOK = { fill: 'rgba(12,38,22,.95)', edge: '#5fe08a', text: '#dcffe6' };
/** The green badge over a hidden thing the DM is pointing at. */
export const hidBadge = (g, x, y, k, label) => labelBadge(g, x, y, k, label, HID_LOOK);
