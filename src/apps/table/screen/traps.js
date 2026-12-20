// Traps: the DM clicks a trap trigger to spring it (its animation and sound, on every screen that can see it) and
// clicks again to re-arm it; and the DM's own marks (traps, secrets, hidden things and tokens), shown with T.
import { isTrap, mapScene, trapKind } from '../../../engine/scene/index.js';
import { CELL } from '../../../stamps/art/index.js';
import { regionAt, V } from '../../../viewer/board.js';
import { draw } from '../../../viewer/frame.js';
import { refreshFrames } from '../../../viewer/tiles.js';
import { $, cam } from '../../../viewer/view.js';
import { prefs } from '../prefs.js';
import { sessionLink } from '../session-link.js';
import { trapSfx } from '../sound/effects.js';
import { labelBadge } from './hidden.js';
import { dmOn } from './state.js';
import { toast } from './toast.js';
import { tvSend } from './tv-link.js';

const TRAP_LOOK = { fill: 'rgba(40,14,12,.94)', edge: '#ff5a48', text: '#ffe2d8' };
/** The red badge over a trap the DM is pointing at. */
export const trapBadge = (g, x, y, k, label) => labelBadge(g, x, y, k, label, TRAP_LOOK);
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
      h = o.scale * CELL * 0.5 + 6 / cam.zoom;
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
    sessionLink.saveSession();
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
  sessionLink.saveSession();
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
/** Traps, secrets, hidden objects and tokens show on the DM's own screen from the start (T toggles, and the
 * choice is remembered on this screen). They never reach the TV or the players' screens: those draw without them. */
export function setMarkers(on, remember) {
  V.markers = !!on;
  syncMarkers();
  if (remember)
    try {
      prefs.setItem('dmMarks', V.markers ? '1' : '0');
    } catch {
      // storage blocked: the choice lasts until the page closes
    }
}
export function syncMarkers() {
  $('trapBtn').classList.toggle('on', V.markers);
  $('trapBtn').setAttribute('aria-pressed', V.markers);
}
export const markersDefault = () => {
  try {
    return prefs.getItem('dmMarks') !== '0';
  } catch {
    return true;
  }
};
