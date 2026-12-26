// What the party has explored on the level on the board, as a map opens or the level changes.
import { touchFog } from '../../../engine/level-scene.js';
import { mapScene, sceneVars } from '../../../engine/scene/index.js';
import { V, board, regionAt } from '../../../viewer/board.js';

// a start marker left in solid rock falls back to the stairs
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
/**
 * The rooms lit on a level nobody has been to: outdoors, and the room the party arrives in (`at`: the stairs, ladder or
 * trapdoor they come out of). With no known way in, as when a map opens, the start rooms. `look`: the DM only looks at the
 * level, nobody arrives: outdoors alone.
 */
export function firstLit(at, look = false) {
  const outside = board.rooms ? board.rooms.outside : [];
  if (look) return new Set(outside);
  const r = at ? regionAt(at.x, at.y) : -1;
  return new Set([...outside, ...(r >= 0 ? [r] : startRegions())]);
}
export function resetExplore(at, look = false) {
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
  V.manual = firstLit(at, look);
  if (mapScene.fogOn) {
    sceneVars.fogRev = new Set(V.fogStart || []);
    touchFog();
  }
}
