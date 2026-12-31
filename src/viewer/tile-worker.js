// TM0.7.2: the tile worker. The ground picture of a map tile (ground, blending, raised ground, grid and the scenery
// stamps: everything in src/engine/tile-base.js baseSteps) is drawn here, off the page's thread, with the very same
// drawing code; the page then adds doors, roofs, light and darkness (its frame and dark layers). The page tells it the
// level on the board ('scene': mapScene's fields and the few table settings the drawing reads) and asks for tiles
// ('tile'); it answers each with the pictures as ImageBitmaps. Its own caches (blend masks, sprites, textures) are
// made here, the first time a scene needs them.
import { elevLevels, mapScene, maskKey, sceneVars, terrainMasks } from '../engine/scene/index.js';
import { baseSteps, paintTerrainG } from '../engine/tile-base.js';
import { newCanvas } from '../core/canvas.js';
import { CELL } from '../stamps/art/index.js';

let version = -1;
const CACHES = { tglow: () => ({ key: null, d: null }), maskCache: () => ({ key: null, masks: [] }), carveCache: () => ({ key: null, d: null }), elevCache: () => ({ key: null, levels: [] }), fogC: () => ({ ver: -1, c: null }) };

function setScene(m) {
  version = m.ver;
  for (const key of Object.keys(mapScene)) delete mapScene[key];
  Object.assign(mapScene, m.scene);
  Object.assign(sceneVars, m.vars, { SWAYK: new Set(m.vars.SWAYK || []), terrVer: 1e9 + m.ver, layerC: null, TILE_DL: Infinity });
  for (const [name, make] of Object.entries(CACHES)) sceneVars[name] = make();
}

// The level's ground once, very small, thrown away: every ground texture it uses is made now, behind the loading bar. Made
// on the first tile that needs one, each stopped every page of the browser for 50 to 150 ms in the middle of a pan. Once
// for each ground: the scene comes again whenever the wind changes which trees sway, and that can be in mid-play.
let warmed = '';
function warmUp() {
  const key = mapScene.cur + '|' + maskKey();
  if (key === warmed) return;
  warmed = key;
  const k = 512 / (Math.max(mapScene.cols, mapScene.rows) * CELL);
  const steps = paintTerrainG(newCanvas(512, 512).getContext('2d'), k, 0, 0);
  while (!steps.next().done);
}

// The graphics card is shared: a whole tile handed to it in one go (up to 100 ms of drawing) held up every page of the
// browser, so a pan stopped dead. A tile is drawn SLICE ms at a time, each slice sent off, with a rest after it.
const SLICE = 5;
const REST = 5;
const rest = () => new Promise((done) => setTimeout(done, REST));
const drain = new OffscreenCanvas(1, 1).getContext('2d');
/** Send what was drawn on canvas c so far to the graphics card (a canvas keeps its drawing until it is read). */
const sendOff = (c) => c?.getContext && drain.drawImage(c, 0, 0, 1, 1);

async function drawTile(m) {
  const t = { ...m.tile, stage: 0, base: null, objs: null };
  // the trees swaying at this tile's zoom (indexes into the level's objects) are left out of it
  const set = new Set((m.tile.sway || []).map((i) => mapScene.objects[i]).filter(Boolean));
  sceneVars.swaySetFor = () => set;
  const steps = baseSteps(t, m.dpr);
  for (;;) {
    const end = performance.now() + SLICE;
    sceneVars.TILE_DL = end;
    let done = false;
    while (!done && performance.now() < end) done = steps.next().done;
    if (done) break;
    sendOff(t.objs || t.base);
    await rest();
    if (m.ver !== version) return stale(m); // another level came meanwhile
  }
  sceneVars.TILE_DL = Infinity;
  const base = t.base.transferToImageBitmap();
  const objs = t.objs ? t.objs.transferToImageBitmap() : null;
  self.postMessage({ t: 'tile', id: m.id, ver: m.ver, base, objs }, objs ? [base, objs] : [base]);
}
const stale = (m) => self.postMessage({ t: 'tile', id: m.id, ver: m.ver, stale: true });
const failed = (id, error) => self.postMessage({ t: 'error', id, message: String((error && error.stack) || error) });

// one tile at a time, in the order asked for
const queue = [];
let working = false;
async function work() {
  if (working) return;
  working = true;
  while (queue.length) {
    const m = queue.shift();
    try {
      if (m.ver !== version) stale(m);
      else await drawTile(m);
    } catch (error) {
      failed(m.id, error);
    }
    if (queue.length) await rest();
  }
  working = false;
}

self.onmessage = (event) => {
  const m = event.data;
  try {
    if (m.t === 'scene') {
      setScene(m);
      // make the blend masks and raised-ground outlines now, so they are ready when the first tile is asked for
      if (mapScene.smooth) terrainMasks();
      if (Object.keys(mapScene.elev || {}).length) elevLevels();
      try {
        warmUp();
      } finally {
        self.postMessage({ t: 'warm', ver: m.ver });
      }
    }
    else if (m.t === 'tile') {
      queue.push(m);
      work();
    }
  } catch (error) {
    failed(m.id, error);
  }
};
self.postMessage({ t: 'ready' });
