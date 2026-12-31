// TM0.7.2: the page's side of the tile worker (tile-worker.js). The table's pump() hands it tiles whose ground picture
// is still to be drawn; it sends the level on the board to the worker whenever the table's overview is rebuilt (a map or
// level opened, the grid look or the swaying trees changed), keeps a few tiles in flight, and puts the pictures that come
// back into their tiles. If the worker can't start, fails or goes quiet, the table draws the tiles itself, as before.
// Plain functions: the table passes in what they need.
const MAX_IN_FLIGHT = 3;
const QUIET_MS = 15000;
const F = { worker: null, dead: false, ready: false, warm: 0, ver: 0, ov: null, next: 1, waiting: new Map(), url: null };

/** Is the tile worker in use? (No on the single-file backup, or when it failed.) */
export const farmOn = () => !F.dead && !!workerUrl();
/** For tests and the frame meter: tiles in flight, and whether it has failed. */
export const farmStats = () => ({ on: farmOn(), ready: F.ready, inFlight: F.waiting.size, dead: F.dead });

function workerUrl() {
  if (F.url === null) {
    const meta = typeof document !== 'undefined' && document.querySelector('meta[name="tm-tile-worker"]');
    F.url = (meta && meta.content) || '';
    // "tm1:tileWorker" = "0" or "1" in the browser's storage switches it off or on (for testing); otherwise it is used
    // with 4 or more processor cores (with fewer it would take more time from the page than it saves)
    let set = null;
    try {
      set = globalThis.localStorage.getItem('tm1:tileWorker');
    } catch {
      // no storage
    }
    const off = set === '0' || (set !== '1' && (navigator.hardwareConcurrency || 2) < 4);
    if (off || !F.url || typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') F.url = '';
  }
  return F.url;
}

function fail(why) {
  if (F.dead) return;
  F.dead = true;
  console.warn('Tile worker off, the page draws the tiles itself:', why);
  try {
    F.worker && F.worker.terminate();
  } catch {
    // already gone
  }
  for (const w of F.waiting.values()) w.giveUp();
  F.waiting.clear();
}

function start() {
  try {
    F.worker = new Worker(new URL(workerUrl(), document.baseURI), { type: 'module' });
  } catch (error) {
    fail(error);
    return;
  }
  F.worker.onerror = (event) => fail(event.message || 'error');
  F.worker.onmessage = (event) => {
    const m = event.data;
    if (m.t === 'ready') F.ready = true;
    else if (m.t === 'warm') F.warm = m.ver;
    else if (m.t === 'error') fail(m.message);
    else if (m.t === 'tile') {
      const w = F.waiting.get(m.id);
      F.waiting.delete(m.id);
      if (!w) return;
      clearTimeout(w.timer);
      if (m.stale || m.ver !== F.ver) w.giveUp();
      else w.done(m.base, m.objs);
    }
  };
}

function sendScene(ov, scene) {
  if (ov === F.ov) return;
  F.ov = ov;
  F.ver++;
  const S = scene();
  F.worker.postMessage({ t: 'scene', ver: F.ver, scene: S.scene, vars: S.vars });
}

/** Is the worker still getting the level ready (its ground textures)? The loading bar waits for it. */
export const farmWarming = () => !!F.worker && !F.dead && F.warm !== F.ver;

/** Is the worker running with all it can take for now? Then a tile waits for it (its next answer starts the pump again). */
export const farmFull = () => farmOn() && F.waiting.size >= MAX_IN_FLIGHT;

/** A map or level was opened (a new overview): start the worker on it now, so it is ready when tiles are wanted. */
export function farmWarm(ov, scene) {
  if (!farmOn()) return;
  if (!F.worker) start();
  if (!F.dead) sendScene(ov, scene);
}

/**
 * Ask for tile t's ground picture. `scene()` gives { scene, vars } for the level on the board when it changed (`ov`, the
 * table's overview, is new); `done(base, objs)` gets the pictures; `giveUp()` hands the tile back to the page.
 * Returns false (and does nothing) when the worker is off or busy: the page draws that tile itself or tries later.
 */
export function farmTile(t, dpr, ov, scene, done, giveUp) {
  if (!farmOn()) return false;
  if (!F.worker) start();
  if (F.dead || F.waiting.size >= MAX_IN_FLIGHT) return false;
  sendScene(ov, scene);
  const id = F.next++;
  const timer = setTimeout(() => fail('no answer for ' + QUIET_MS + ' ms'), QUIET_MS);
  F.waiting.set(id, { done, giveUp, timer });
  F.worker.postMessage({ t: 'tile', id, ver: F.ver, dpr, tile: { k: t.k, x: t.x, y: t.y, w: t.w, h: t.h, cw: t.cw, ch: t.ch, sway: t.sway || null } });
  return true;
}
