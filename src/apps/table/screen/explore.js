// What the party has explored on the level on the board, as a map opens or the level changes.
import { touchFog } from '../../../engine/level-scene.js';
import { mapScene, sceneVars } from '../../../engine/scene/index.js';
import { V, board, regionAt } from '../../../viewer/board.js';

export function startRegions() {
  const out = new Set();
  if (!board.rooms) return out;
  const add = (t) =>
    mapScene.objects.forEach((o) => {
      if (o.type === t) {
        const r = regionAt(o.x, o.y);
        if (r >= 0) out.add(r);
      }
    });
  add('partystart');
  if (!out.size && !board.rooms.outside.size) {
    add('spiralstairs');
    add('stairs');
  }
  return out;
}
// a start marker left in solid rock falls back to the stairs
export function resetExplore() {
  V.found = new Set();
  V.sprung = new Set();
  V.seed = new Map();
  V.anims = [];
  V.open = new Set();
  V.seen = new Set();
  V.entered = new Set();
  V.peekB = -1;
  V.peekO = null;
  V.peekM = null;
  V.manual = new Set([...(board.rooms ? board.rooms.outside : []), ...startRegions()]);
  if (mapScene.fogOn) {
    sceneVars.fogRev = new Set(V.fogStart || []);
    touchFog();
  }
}
