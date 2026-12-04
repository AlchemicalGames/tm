// TM0.7.2: the tile worker. The ground picture of a map tile (ground, blending, raised ground, grid and the scenery
// stamps: everything in src/engine/tile-base.js baseSteps) is drawn here, off the page's thread, with the very same
// drawing code; the page then adds doors, roofs, light and darkness (its frame and dark layers). The page tells it the
// level on the board ('scene': mapScene's fields and the few table settings the drawing reads) and asks for tiles
// ('tile'); it answers each with the pictures as ImageBitmaps. Its own caches (blend masks, sprites, textures) are
// made here, the first time a scene needs them.
import { elevLevels, mapScene, sceneVars, terrainMasks } from '../../engine/scene/index.js';
import { baseSteps } from '../../engine/tile-base.js';

let version = -1;
const CACHES = { tglow: () => ({ key: null, d: null }), maskCache: () => ({ key: null, masks: [] }), carveCache: () => ({ key: null, d: null }), elevCache: () => ({ key: null, levels: [] }), fogC: () => ({ ver: -1, c: null }) };

function setScene(m) {
  version = m.ver;
  for (const key of Object.keys(mapScene)) delete mapScene[key];
  Object.assign(mapScene, m.scene);
  Object.assign(sceneVars, m.vars, { SWAYK: new Set(m.vars.SWAYK || []), terrVer: 1e9 + m.ver, layerC: null, TILE_DL: Infinity });
  for (const [name, make] of Object.entries(CACHES)) sceneVars[name] = make();
}

function drawTile(m) {
  const t = { ...m.tile, stage: 0, base: null, objs: null };
  // TM1.0.3: the trees swaying at this tile's zoom (indexes into the level's objects) are left out of it
  const set = new Set((m.tile.sway || []).map((i) => mapScene.objects[i]).filter(Boolean));
  sceneVars.swaySetFor = () => set;
  const steps = baseSteps(t, m.dpr);
  while (!steps.next().done);
  const base = t.base.transferToImageBitmap();
  const objs = t.objs ? t.objs.transferToImageBitmap() : null;
  self.postMessage({ t: 'tile', id: m.id, ver: m.ver, base, objs }, objs ? [base, objs] : [base]);
}

self.onmessage = (event) => {
  const m = event.data;
  try {
    if (m.t === 'scene') {
      setScene(m);
      // make the blend masks and raised-ground outlines now, so they are ready when the first tile is asked for
      if (mapScene.smooth) terrainMasks();
      if (Object.keys(mapScene.elev || {}).length) elevLevels();
    }
    else if (m.t === 'tile') {
      if (m.ver !== version) self.postMessage({ t: 'tile', id: m.id, ver: m.ver, stale: true });
      else drawTile(m);
    }
  } catch (error) {
    self.postMessage({ t: 'error', id: m.id, message: String((error && error.stack) || error) });
  }
};
self.postMessage({ t: 'ready' });
