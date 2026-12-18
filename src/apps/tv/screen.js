// The TV page's own parts: what the viewer calls (linkTable), opening the map the DM window sends, the page's keys and
// mouse, and the bits of the viewer that preparing the map before play reads.
import { mapScene } from '../../engine/scene/index.js';
import { board, V } from '../../viewer/board.js';
import { draw } from '../../viewer/frame.js';
import { linkTable } from '../../viewer/link.js';
import { refreshFrames, viewChanged } from '../../viewer/tiles.js';
import { cam, quality, view } from '../../viewer/view.js';
import { followWith, tvBoot, tvOnTv, tvResized } from '../table/screen/follow.js';
import { edgeMask, PINGS } from '../table/screen/marks.js';
import { openMap } from '../table/screen/open-map.js';
import { drawOver } from '../table/screen/over.js';
import { dmOn, scr, TV } from '../table/screen/state.js';
import { toast } from '../table/screen/toast.js';
import { startTvLink } from '../table/screen/tv-link.js';

const nothing = () => {};
let idleT = 0;

/** Wire the TV page, once, before the plug-ins start. */
export function startScreen(prefs) {
  scr.ROLE = 'tv';
  try {
    scr.DTAG = prefs.getItem('dtag') !== '0';
    quality.rq = prefs.getItem('rq') || 'auto'; // picture quality: the DM's choice (Settings → Speed), kept in this browser
  } catch {
    // the defaults
  }
  V.gore = { s: [], f: [] };
  linkTable({ saved: nothing, viewMoved: nothing, trapsDone, edge: edgeMask, over: drawOver });
  followWith({ open: (raw, name) => openMap(raw, name, null) });
  startTvLink({ onTv: tvOnTv });
  // the door tags follow the DM's setting (Settings → Look) as it changes
  window.addEventListener('storage', (e) => {
    if (e.key !== 'tm1:dtag') return;
    scr.DTAG = e.newValue !== '0';
    draw();
  });
  view.addEventListener('contextmenu', (e) => e.preventDefault());
  view.addEventListener('wheel', (e) => e.preventDefault(), { passive: false }); // the DM window moves this view
  window.addEventListener('resize', () => {
    if (tvResized()) return;
    if (V.loaded) viewChanged();
    else draw();
  });
  document.addEventListener('mousemove', wake, { passive: true });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'f' || e.key === 'F') toggleFull();
  });
}

/** Show the waiting card and say hello to the DM window. */
export const boot = () => tvBoot();

/** Traps finished going off: their art is drawn into the tiles now. */
function trapsDone() {
  if (!V.anims.some((a) => a.done)) return;
  refreshFrames(false);
  V.anims = V.anims.filter((a) => !a.done);
  draw();
}

/** The mouse moved: show the pointer, and hide it again after a while (the DM's "Hide the buttons when idle"). */
export function wake() {
  document.body.classList.remove('idle');
  clearTimeout(idleT);
  if (V.hideUi && V.loaded)
    idleT = setTimeout(() => {
      document.body.classList.add('idle');
      draw();
    }, 2500);
}

export function toggleFull() {
  try {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => toast('Full screen was blocked here. Press F11 instead.'));
  } catch {
    toast('Full screen was blocked here. Press F11 instead.');
  }
}

/** What preparing the map before play (viewer/prepare.js) reads from the page. The TV has no token pictures or sound. */
export function prepParts({ view: v, board: b, tiles }) {
  return {
    KMAX: v.KMAX, PICS: null, PIMG: null, picImg: () => null, TILE_MAX: tiles.TILE_MAX, TS: tiles.TS, V: b.V, VC: tiles.VC,
    farmIt: tiles.farmIt, newTile: tiles.newTile, noiseBuf: nothing, verbIR: nothing, panning: v.panning, pathGrid: nothing,
    schedule: tiles.schedule, stepTile: tiles.stepTile, tileFor: tiles.tileFor, useTiles: tiles.useTiles, vDpr: v.vDpr,
    viewRect: v.viewRect, vs: { SFX_CTX: null, get zoom() { return cam.zoom; } },
  };
}

/** The map on the board, for the browser tests (the DM table's page offers the whole scene module). */
export const sceneForTests = { mapScene };

/** For the browser tests and the console: the names the DM table's page has for the same things. */
export const forTests = () => ({
  vs: { get panX() { return cam.panX; }, get panY() { return cam.panY; }, get zoom() { return cam.zoom; }, get ROLE() { return scr.ROLE; }, get RG() { return board.rooms; } },
  tvPlain: () => true,
  dmOn,
  TV,
  tvOnTv,
  PINGS,
});
