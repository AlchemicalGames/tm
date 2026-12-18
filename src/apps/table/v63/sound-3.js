// Traps, reveal sparkles, sounds and ambience, the Sound panel, hidden objects.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import './sound-2.js'; // load order: this file's code runs after the one before it, as in v63
import { vs } from './vars.js';
import { prefs } from '../prefs.js';
import { lvHas } from '../session.js';
import { $, trapSfx } from './basics.js';
import { OPENABLE } from '../../../viewer/board.js';
import { view } from '../../../viewer/view.js';
import { regionAt, V } from '../../../viewer/board.js';
import { draw } from '../../../viewer/frame.js';
import { refreshFrames, refreshState } from '../../../viewer/tiles.js';
import { saveOpts, saveSession, toggleDoor } from './session.js';
import { secretHid } from '../../../viewer/board.js';
import { ambRefresh, sndSync } from './sound-2.js';
import { sndApply, sparkleAt } from './sound.js';
import './tokens.js'; // load order, as v63 ran
import './tv.js'; // load order, as v63 ran
import { drawHidMarker, drawObj, hidOK, isLink, isTrap, mapScene, trapKind } from '../../../engine/scene/index.js';
import { CELL, STAMPS } from '../../../stamps/art/index.js';
import { tvSend } from '../screen/tv-link.js';
import { toast } from '../screen/toast.js';
import { dmOn } from '../screen/state.js';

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
/* v37: Mirror (one screen) without T: hidden objects, secret doors and secret stairs can still be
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
        ? Math.max(d.w * o.scale * CELL, CELL * 0.55) / 2 + 6 / vs.zoom
        : (d.w * o.scale * CELL * (o.len || 1)) / 2 + 8 / vs.zoom,
      hh = lk ? Math.max(d.h * o.scale * CELL, CELL * 0.55) / 2 + 6 / vs.zoom : Math.max(CELL * 0.38, 14 / vs.zoom);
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
    toggleDoor(i);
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
    drawHidMarker(g, o, s, i === vs.hoverHid, f);
  });
}
export function hidBadge(g, x, y, k, label) {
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
  g.fillStyle = 'rgba(12,38,22,.95)';
  g.strokeStyle = '#5fe08a';
  g.lineWidth = 1.2;
  g.beginPath();
  g.roundRect(bx, by, W, H, 8);
  g.fill();
  g.stroke();
  g.fillStyle = '#dcffe6';
  g.textBaseline = 'middle';
  g.fillText(label, bx + 12, by + H / 2 + 0.5);
  g.restore();
}
export function trapBadge(g, x, y, k, label) {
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
  g.fillStyle = 'rgba(40,14,12,.94)';
  g.strokeStyle = '#ff5a48';
  g.lineWidth = 1.2;
  g.beginPath();
  g.roundRect(bx, by, W, H, 8);
  g.fill();
  g.stroke();
  g.fillStyle = '#ffe2d8';
  g.textBaseline = 'middle';
  g.fillText(label, bx + 12, by + H / 2 + 0.5);
  g.restore();
}
// a trigger is live where the players can see (any room while dark rooms are off or trap markers are shown)
export function trapLive(o) {
  if (!V.dark || dmOn()) return true;
  const r = regionAt(o.x, o.y);
  return r >= 0 && !!(V.vis && V.vis[r]);
}
export function trapAt(p) {
  let best = -1,
    bd = 1e9;
  mapScene.objects.forEach((o, i) => {
    if (!isTrap(o) || !trapLive(o)) return;
    const a = (-o.rot * Math.PI) / 180,
      dx = p.x - o.x,
      dy = p.y - o.y,
      lx = dx * Math.cos(a) - dy * Math.sin(a),
      ly = dx * Math.sin(a) + dy * Math.cos(a),
      h = o.scale * CELL * 0.5 + 6 / vs.zoom;
    if (Math.abs(lx) <= h && Math.abs(ly) <= h) {
      const d = Math.hypot(lx, ly);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
  });
  return best;
}
export function springTrap(i) {
  const o = mapScene.objects[i];
  if (!o) return;
  if (V.sprung.has(i) && !V.anims.some((a) => a.i === i)) {
    V.sprung.delete(i);
    V.seed.delete(i);
    refreshFrames(false);
    saveSession();
    draw();
    toast(trapKind(o).name + ' re-armed.');
    return;
  }
  if (V.anims.some((a) => a.i === i)) return;
  const seed = (Math.random() * 1e6) | 0;
  V.seed.set(i, seed);
  V.anims.push({ i, t0: performance.now(), seed, done: false });
  trapSfx(trapKind(o).k);
  tvSend({ t: 'trap', i, seed });
  draw();
}
export function finishTraps() {
  if (!V.anims.some((a) => a.done)) return;
  refreshFrames(false);
  V.anims = V.anims.filter((a) => !a.done);
  saveSession();
  draw();
}
export function toggleMarkers() {
  if (V.screens === 'two' || V.screens === 'own') {
    toast(
      V.screens === 'own' ? 'One screen (your screen): traps, secrets and hidden tokens always show here; players see only their own screens. (Switch to Shared screen under the Screen button if everyone looks at this one.)'
        : 'Two screens: traps, secrets and hidden tokens always show on this screen and never on the TV. (Switch to Shared screen under the Screen button for one screen everyone sees.)',
    );
    return;
  }
  setMarkers(!V.markers, true);
  draw();
  toast(V.markers ? 'Traps, secrets and hidden tokens shown on this screen only. Press T to hide.' : 'DM-only things hidden on this screen.');
}
/** TM1.0.5: traps, secrets, hidden objects and tokens show on the DM's own screen from the start (T toggles, and the
 * choice is remembered on this screen). They never reach the TV or the players' screens: those draw without them. */
export function setMarkers(on, remember) {
  V.markers = !!on;
  syncMarkers();
  if (remember)
    try {
      prefs.setItem('dmMarks', V.markers ? '1' : '0');
    } catch (e) {}
}
export function syncMarkers() {
  $('trapBtn').classList.toggle('on', V.markers);
  $('trapBtn').setAttribute('aria-pressed', V.markers);
}
export const markersDefault = () => {
  try {
    return prefs.getItem('dmMarks') !== '0';
  } catch (e) {
    return true;
  }
};
export function setSound(on) {
  vs.SFX_ON = on;
  sndSync();
  sndApply();
  saveOpts();
  ambRefresh();
}
