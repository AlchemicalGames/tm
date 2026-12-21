// The editor's frames. Nothing draws unless something asked: every change calls render(), which asks the one
// frame scheduler for a frame, and the frame draws the map once.
//
// Each canvas the editor draws on (the main view, and the players' window when it is open) has its own
// ground tile layer; the cached base picture on top of it is the engine's.
import { createGroundLayer } from '../../engine/ground-tiles.js';
import { drawCachedBase } from '../../engine/scene-cache.js';
import { createScheduler } from '../../engine/scheduler.js';
import { ed, renderFrame } from './tools/index.js';

const scheduler = createScheduler();
const groundLayers = new Map(); // canvas -> ground tile layer (the main view, and the players' window while it is open)
let working = false; // something drawn this frame is not final yet
let showsOldGround = false; // the ground on screen is out of date (not merely being sharpened after a zoom)
let frames = 0;

/** Ask for a frame, now or after `delay` milliseconds. */
export function requestRender(delay = 0) {
  scheduler.requestFrame('editor', delay);
}

/** Run `task` once, at the end of the next frame. */
export function nextFrame(task) {
  const stop = scheduler.onFrame(() => {
    stop();
    task();
  });
  scheduler.requestFrame('once');
}

const isMainView = (canvas) => canvas.id === 'view' && canvas.ownerDocument === document;

function groundLayerFor(canvas) {
  let layer = groundLayers.get(canvas);
  if (!layer) {
    layer = createGroundLayer({ requestFrame: () => requestRender(), clearsPending: isMainView(canvas) });
    groundLayers.set(canvas, layer);
  }
  return layer;
}

/**
 * Draw the cached base (ground, floor details, grid, stamps) of the board onto `g`'s canvas.
 * `view` is v63's { s, ox, oy, grid, px }; the name is the one the moved editor code calls.
 */
export function blitBase(g, view, skip, part, noDraw) {
  const layer = groundLayerFor(g.canvas);
  layer.setTileLook(isMainView(g.canvas) && ed.tileView && !ed.playerMode); // Tile view is for editing only
  layer.hold(!!ed.drag && (ed.drag.mode === 'paint' || ed.drag.mode === 'elev'));
  const notFinal = drawCachedBase(g, { s: view.s, ox: view.ox, oy: view.oy, grid: view.grid, px: view.px, groundLayer: layer,
    redraw: () => requestRender(), noDraw }, skip, part);
  working ||= notFinal;
  showsOldGround ||= layer.outOfDate();
}

/** Another level or another map went on the board: drop the ground pictures of the old one. */
export function resetGround() {
  for (const [canvas, layer] of groundLayers) {
    if (isMainView(canvas) || (ed.pwin && !ed.pwin.closed && canvas === ed.pcv)) layer.reset();
    else groundLayers.delete(canvas); // a players' window that has been closed
  }
}

/** Should the "Rendering…" sign show: is the ground on screen out of date (tiles or blend masks not ready)? */
export const groundBusy = () => showsOldGround;

/** Start drawing frames. Call once, when the page and the map are ready. */
let meter = null;
/** TM0.7.1: the frame-rate meter (ui/fps-meter.js) told each frame's drawing time. */
export const setFrameMeter = (m) => {
  meter = m;
};
export function startFrames() {
  scheduler.onFrame(() => {
    working = false;
    showsOldGround = false;
    frames++;
    const started = performance.now();
    renderFrame();
    if (meter) meter.sample(performance.now() - started);
  });
  document.addEventListener('visibilitychange', () => scheduler.resume());
  requestRender();
}

/** For tests and the performance notes: how many frames were drawn, and whether the last one was final. */

export function frameStats() {
  const mainLayer = groundLayers.get(document.getElementById('view'));
  return { frames, working, showsOldGround, ground: mainLayer ? mainLayer.stats() : null, scheduler: scheduler.stats() };
}
