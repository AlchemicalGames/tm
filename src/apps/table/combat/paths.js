// Movement paths: the way a dragged token would go, its length, and where it runs past this turn's movement.
import { mapScene } from '../../../engine/scene/index.js';
import { MONSTERS } from '../../../rules/monster-list.js';
import { FACTS, V } from '../../../viewer/board.js';
import { movementLeft, splitAt } from '../move-limit.js';
import { fxCostMap, tokPlayers } from '../screen/spell-areas.js';
import { feetOf } from '../screen/spell-cast.js';
import { scr } from '../screen/state.js';
import { tokCells } from '../tokens/place.js';
import { CB } from './turns.js';


/* movement paths. Dragging a token shows the shortest legal way to where it's dropped (5 ft squares, the
   diagonal rule from Options), around walls, closed doors, windows, fences, big furniture, carts, rocks, tree trunks and
   enemy creatures. Allies and NPCs can be moved through. Difficult terrain (water, mud, scree, snow, rubble, brambles, and
   the v48 spell effects) costs double. Party paths only avoid monsters the players can see, so a path never gives one away;
   objects that are still hidden never block. The path is worked out by whoever drags (DM window or a remote player) and
   travels with the drag to the TV and the other players. */
// rules/space/path.js, handed in by start.js where tokens are dragged: the TV shows paths it is sent, and never loads it
let PATHS = null;
export const usePaths = (module) => (PATHS = module);
// the level's ground once per level, with the doors and found things of the moment on it (again only when those change)
const GROUND = new WeakMap(); // a level's objects -> { terrain, ground, key, grid }
export function pathGrid() {
  if (!PATHS) return null;
  const { objects, terrain } = mapScene;
  let kept = GROUND.get(objects);
  if (!kept || kept.terrain !== terrain) GROUND.set(objects, (kept = { terrain, ground: PATHS.groundOf(mapScene, FACTS), key: null }));
  const key = [...V.open].sort().join() + '|' + [...V.found].sort().join();
  if (kept.key !== key) Object.assign(kept, { key, grid: PATHS.gridWith(kept.ground, V.open, V.found) });
  return kept.grid;
}
/** For a push: does a wall or closed door stop this creature's step from a square ((x, y, dx, dy) => boolean)? Only on the open level. */
export function wallsFor(t) {
  const grid = t.lv === mapScene.cur ? pathGrid() : null;
  return grid ? (x, y, dx, dy) => PATHS.wallStops(grid, t.sz, x, y, dx, dy) : () => false;
}
// creatures in the way: party \u2194 monsters are enemies; NPCs are nobody's enemy; dead creatures never block
function pbEnemies(t) {
  const out = new Set();
  if (t.k === 'n') return out;
  const C = mapScene.cols;
  for (const q of V.tokens) {
    if (q === t || q.lv !== mapScene.cur || q.k === 'n' || q.k === t.k || (q.cond || []).includes('dead')) continue;
    if (t.k === 'p' && scr.ROLE === 'dm' && !tokPlayers(q)) continue; // the players' path never shows a monster they can't see
    for (const [x, y] of tokCells(q)) if (x >= 0 && y >= 0 && x < C && y < mapScene.rows) out.add(y * C + x);
  }
  return out;
}
export function pbFind(t, from, to) {
  if (!V.loaded || !t || !PATHS) return null;
  const cost = new Map();
  for (const [k, m] of fxCostMap(mapScene.cur)) {
    const [x, y] = k.split(',').map(Number);
    if (x >= 0 && y >= 0 && x < mapScene.cols && y < mapScene.rows) cost.set(y * mapScene.cols + x, m.m);
  }
  return PATHS.findPath(pathGrid(), from, to, { size: t.sz, alt: V.diag === 'alt', enemies: pbEnemies(t), cost });
}
// the drag's path, worked out again only when the drop square changes
export function pbFor(t, from, to) {
  const k = t.id + '|' + from + '|' + to + '|' + V.diag + '|' + movementLeft(t, MONSTERS.data, CB);
  if (pbFor.k === k) return pbFor.v;
  let v = null;
  try {
    const r = pbFind(t, from, to);
    v = r
      ? { pts: r.pts, txt: r.ft + ' ft' + (r.dt ? ' \u00b7 difficult terrain' : '') }
      : { pts: [from, to], txt: feetOf([from, to]) + ' ft \u00b7 no clear path' };
    // past the creature's movement this turn, the rest of the path is red (a hint, never a stop)
    const cut = r && splitAt(r.each, r.cft, movementLeft(t, MONSTERS.data, CB));
    if (cut) {
      v.pts = cut.within;
      v.over = cut.beyond;
      v.txt += ' \u00b7 ' + cut.over + ' ft too far';
    }
  } catch (e) {
    console.error(e);
  }
  pbFor.k = k;
  pbFor.v = v;
  return v;
}
