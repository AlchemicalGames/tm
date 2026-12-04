// The cached "base" picture of a live screen: ground, floor details, grid and every stamp that does not
// move, kept as one screen-sized picture per canvas and redrawn only when the map, the look or the view
// changes. While the view is moving, the last picture is slid and scaled into place and sharpened when it
// rests.
//
// Moved from the frozen v63 editor (blitBase, objsFP). Two things differ: the ground comes from a tile
// layer (src/engine/ground-tiles.js) instead of v63's whole-map bitmap, and the caller says how to ask for
// another frame.
import { STAMPS } from '../stamps/art/index.js';
import { newCanvas } from '../core/canvas.js';
import { drawSceneBase, mapScene, sceneVars } from './scene/index.js';

const SETTLE_MS = 150;
const sceneCache = new WeakMap();
const typeHashes = new Map();

function typeHash(type) {
  let hash = typeHashes.get(type);
  if (hash === undefined) {
    hash = 7;
    for (const character of type) hash = (Math.imul(hash, 31) + character.charCodeAt(0)) | 0;
    typeHashes.set(type, hash);
  }
  return hash;
}

/** A cheap fingerprint of every stamp's drawn properties, in draw order (animated stamps are drawn live). */
export function objectsFingerprint(skip) {
  let hash = 7;
  const objects = mapScene.objects;
  for (let index = 0; index < objects.length; index++) {
    const object = objects[index];
    if (object === skip || STAMPS[object.type].anim) continue;
    hash = (Math.imul(hash, 31) + typeHash(object.type)) | 0;
    hash = (Math.imul(hash, 31) + Math.round(object.x * 8)) | 0;
    hash = (Math.imul(hash, 31) + Math.round(object.y * 8)) | 0;
    hash = (Math.imul(hash, 31) + Math.round((object.rot || 0) * 16)) | 0;
    hash = (Math.imul(hash, 31) + Math.round((object.scale || 1) * 1000)) | 0;
    hash = (Math.imul(hash, 31) + (object.v | 0)) | 0;
    hash = (Math.imul(hash, 31) + Math.round((object.len || 1) * 100)) | 0;
    hash = (Math.imul(hash, 31) + (object.flip ? 1 : 2)) | 0;
    hash = (Math.imul(hash, 31) + Math.round((object.lr === undefined ? 1 : object.lr) * 100)) | 0;
  }
  return hash + ':' + objects.length;
}

/**
 * Draw the base picture onto `g`'s canvas.
 *   view   { s, ox, oy, grid, px, groundLayer, redraw }: scale and offset in canvas pixels, whether to draw
 *          the grid, the pixel ratio, the canvas's ground tile layer, and a function that asks for a frame
 *   skip   one object left out (the stamp being dragged, which the caller draws on top)
 *   part   0 everything; 1 ground and floor details only; 2 the rest (water effects go between 1 and 2)
 * Returns true when the picture is not final yet (ground tiles or sprites still being made).
 */
export function drawCachedBase(g, view, skip, part = 0) {
  const { canvas } = g;
  const { groundLayer, redraw } = view;
  let layouts = sceneCache.get(canvas);
  if (!layouts) {
    layouts = {};
    sceneCache.set(canvas, layouts);
  }
  if (part) delete layouts[0]; // free the layout not in use
  else {
    delete layouts[1];
    delete layouts[2];
  }
  let cache = layouts[part];
  if (!cache) {
    cache = { picture: newCanvas(1, 1), key: '', view: null, moved: 0, lastView: '', timer: 0, working: false };
    layouts[part] = cache;
  }
  const look = sceneVars.gridLook;
  const keyNow = () => [canvas.width, canvas.height, groundLayer.stamp(), sceneVars.terrVer, mapScene.cur, objectsFingerprint(skip),
    skip ? 1 : 0, !!(view.grid && mapScene.grid.show), mapScene.grid.style, look.opacity, look.width, look.color, view.px,
    mapScene.roofs, part].join('|');
  const key = keyNow();
  const viewKey = view.s + ',' + view.ox + ',' + view.oy;
  const now = performance.now();
  if (viewKey !== cache.lastView) {
    cache.lastView = viewKey;
    cache.moved = now;
  }
  if (key === cache.key && cache.view && viewKey !== cache.view.key && now - cache.moved < SETTLE_MS) {
    // the view is moving: scale the last picture into place, sharpen when it stops
    const ratio = view.s / cache.view.s;
    clearTimeout(cache.timer);
    cache.timer = setTimeout(redraw, SETTLE_MS + 10);
    if (view.noDraw) return cache.working; // TM1.0.3: the editor's mood path lays a copy of it (cachedBaseLay)
    g.save();
    g.setTransform(ratio, 0, 0, ratio, view.ox - cache.view.ox * ratio, view.oy - cache.view.oy * ratio);
    g.imageSmoothingEnabled = true;
    g.drawImage(cache.picture, 0, 0);
    g.restore();
    return cache.working;
  }
  if (key !== cache.key || !cache.view || viewKey !== cache.view.key) {
    if (cache.picture.width !== canvas.width || cache.picture.height !== canvas.height) {
      cache.picture.width = canvas.width;
      cache.picture.height = canvas.height;
    }
    const pictureContext = cache.picture.getContext('2d');
    pictureContext.setTransform(1, 0, 0, 1, 0, 0);
    pictureContext.clearRect(0, 0, canvas.width, canvas.height);
    const wasDeferred = sceneVars.spriteDeferred;
    sceneVars.spriteDeferred = false;
    drawSceneBase(pictureContext, { s: view.s, ox: view.ox, oy: view.oy, grid: view.grid, px: view.px, ground: groundLayer.paint }, skip, part);
    const late = sceneVars.spriteDeferred;
    sceneVars.spriteDeferred = wasDeferred || late;
    cache.working = late || (part !== 2 && groundLayer.busy());
    // Sprites or ground tiles still to make: draw again next frame. While the ground waits for its blend
    // masks the picture is kept; the ground's stamp changes when they are ready, which redraws it then.
    cache.key = late || (part !== 2 && groundLayer.wantsFrame()) ? '' : keyNow();
    cache.view = { key: viewKey, s: view.s, ox: view.ox, oy: view.oy };
    cache.ver = (cache.ver || 0) + 1;
  }
  if (view.noDraw) return cache.working;
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(cache.picture, 0, 0);
  g.restore();
  return cache.working;
}
/** TM1.0.3: lay the cached base picture of g's canvas (layout `part`) where it belongs for view { s, ox, oy } (scaled while moving). */
export function cachedBaseLay(g, view, part = 0) {
  const cache = (sceneCache.get(g.canvas) || {})[part];
  if (!cache || !cache.view) return;
  const ratio = view.s / cache.view.s;
  g.save();
  g.setTransform(ratio, 0, 0, ratio, view.ox - cache.view.ox * ratio, view.oy - cache.view.oy * ratio);
  g.imageSmoothingEnabled = true;
  g.drawImage(cache.picture, 0, 0);
  g.restore();
}

/** TM1.0.3: the cached base picture of `canvas` (layout `part`): its version (up one each time it is drawn again) and the view
 * it was drawn at (while the view moves it is laid scaled), or null. The editor keeps a mood-lit copy of it (v63/scene.js). */
export function cachedBaseView(canvas, part = 0) {
  const cache = (sceneCache.get(canvas) || {})[part];
  return cache && cache.view ? { ver: cache.ver, ...cache.view } : null;
}
/** TM1.0.3: the cached base picture itself (with cachedBaseView's view), or null. */
export function cachedBasePicture(canvas, part = 0) {
  const cache = (sceneCache.get(canvas) || {})[part];
  return cache && cache.view ? cache.picture : null;
}
