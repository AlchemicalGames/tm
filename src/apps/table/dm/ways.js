// How each creature came to where it stands: the table notes every move as the token is put down (its way round walls and
// over rough ground, on whichever level it is), and the plug-ins ask for it when they look at what changed. Also the walls,
// the rock and the traps of a level that isn't on the DM's screen.
import { isSolidCell, isTrap, mapScene, trapKind } from '../../../engine/scene/index.js';
import { wallStops } from '../../../rules/space/path.js';
import { joinLegs, straightWay } from '../../../rules/space/way.js';
import { CELL } from '../../../stamps/art/index.js';
import { inShelter, shelterList, shelterShut } from '../../../viewer/roofs.js';
import { V, lineFeet, pathGrid, pbFind, tokCells } from '../table.js';
import { rsWith } from './host-actions.js';

const LEGS = new Map(); // token id -> its last moves, oldest first ({ lv, each, ft })
const KEPT = 6;

/** This token was just put down where it is now, from there. */
export function walked(t, from) {
  const to = [t.x, t.y];
  const leg = rsWith(t.lv, () => {
    try {
      const r = pbFind(t, from, to);
      return r && r.each ? { lv: t.lv, each: r.each, ft: r.ft } : null;
    } catch (e) {
      console.error(e);
      return null;
    }
  }) || straight(t, from, to);
  if (leg.each.length > 1) LEGS.set(t.id, [...(LEGS.get(t.id) || []), leg].slice(-KEPT));
}
function straight(t, from, to) {
  const each = straightWay(from, to);
  return { lv: t.lv, each, ft: rsWith(t.lv, () => lineFeet(t, each)) || 0 };
}
/** Its way from there ({ x, y }) to where it is: { each: every square's middle, the start first; ft }. A straight line when nobody walked it (a push). */
export function wayOf(t, was) {
  return joinLegs(LEGS.get(t.id) || [], t.lv, [was.x, was.y], [t.x, t.y]) || straight(t, [was.x, was.y], [t.x, t.y]);
}

// another level's ground, kept until its doors or finds change (V.lvs has a new object for the level then)
const GROUND = new Map();
function groundOn(lv) {
  if (lv === mapScene.cur) return pathGrid();
  const state = (V.lvs || {})[lv];
  const kept = GROUND.get(lv);
  if (kept && kept.state === state && kept.raw === V.raw) return kept.grid;
  const grid = rsWith(lv, pathGrid) || null;
  GROUND.set(lv, { state, raw: V.raw, grid });
  return grid;
}
/** Does a wall or closed door stop this creature's step from a square, on its own level? `sight`: a look or a shot, which passes a window. */
export function wallsFor(t, sight = false) {
  const grid = groundOn(t.lv);
  return grid ? (x, y, dx, dy) => wallStops(grid, t.sz, x, y, dx, dy, sight) : () => false;
}
/** Is this square solid rock, on this creature's level? */
export function solidFor(t) {
  if (t.lv === mapScene.cur) return isSolidCell;
  const grid = groundOn(t.lv);
  return (x, y) => !!grid && x >= 0 && y >= 0 && x < grid.cols && y < grid.rows && !!grid.solid[y * grid.cols + x];
}
/** The shut tent over a place, on its own level: its number, or -1. */
export const tentOver = (t) => rsWith(t.lv, () => {
  const i = shelterList().find((k) => shelterShut(k) && inShelter(mapScene.objects[k], t));
  return i === undefined ? -1 : i;
}) ?? -1;
/** The traps not yet sprung that a creature steps on along these places (the first is where it was): [{ i, name }]. */
export function trapsUnder(t, each) {
  const seen = new Set(each.length ? tokCells(t, ...each[0]).map(String) : []);
  const on = new Set(each.slice(1).flatMap(([x, y]) => tokCells(t, x, y).map(String)).filter((k) => !seen.has(k)));
  if (!on.size) return [];
  return rsWith(t.lv, () => mapScene.objects.flatMap((o, i) =>
    isTrap(o) && !V.sprung.has(i) && !V.anims.some((a) => a.i === i) && on.has(`${Math.floor(o.x / CELL)},${Math.floor(o.y / CELL)}`) ? [{ i, name: trapKind(o).name }] : [])) || [];
}
