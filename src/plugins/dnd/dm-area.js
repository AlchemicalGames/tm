// @ts-check
// Who a spell's area really gets to, on the DM table: not those behind a wall, a closed door or the canvas of a shut tent
// (gases and explosions go round corners; a wall-shaped spell stands where it was put). The DM can still let any of them roll.
import { game, board } from '../table-api.js';
import { PL } from '../play/index.js';
import { CELL } from '../../stamps/art/index.js';
import { squaresOf } from '../../rules/effects.js';
import { clearLine } from '../../rules/combat/opportunity.js';
import { reached, touching } from '../../rules/space/area-reach.js';
import { firstTime, turnOf } from '../../rules/combat/once.js';

/** How an area goes about walls: '' in straight lines, 's' it spreads round corners, 'w' it is a wall itself. */
export const reachOf = (/** @type {any} */ area) => (!area ? '' : area.wall ? 'w' : area.spreads ? 's' : '');
/** The squares of an area. @returns {Set<string>} */
export const cellsOf = (/** @type {any} */ T) => new Set(board.tplCells(T).map((/** @type {number[]} */ [x, y]) => x + ',' + y));
export const inside = (/** @type {any} */ t, /** @type {Set<string>} */ cells) => squaresOf(t, CELL).some((k) => cells.has(k)); // any of its squares
/** Where an area starts: the creature it goes round, the space it leaves from, or a spot. */
function startOf(/** @type {any} */ T) {
  if (T.tok) return game.tokById(T.tok) || null;
  return { x: T.x, y: T.y, lv: T.lv, sz: T.o || 1, spot: !T.o };
}
/** The squares of an area its effect gets to. @returns {Set<string>} */
export function reachedBy(/** @type {any} */ T, how = T.znR || '') {
  const cells = cellsOf(T);
  const O = startOf(T);
  if (how === 'w' || !O || !cells.size) return cells;
  const at = { lv: T.lv, sz: 1, x: O.x, y: O.y };
  const stops = board.wallsFor(/** @type {any} */ (at), true);
  let from = O.spot ? touching(O, CELL) : squaresOf(O, CELL).map((k) => k.split(',').map(Number));
  if (from.length > 1 && O.spot) { // a corner of four squares: those on its caster's side of a wall
    const by = game.tokById(T.own);
    const rock = board.solidFor(/** @type {any} */ (at));
    from = from.filter(([x, y]) => !rock(x, y));
    const near = by && by.lv === T.lv ? from.filter(([x, y]) => clearLine(by, /** @type {any} */ ({ x: (x + 0.5) * CELL, y: (y + 0.5) * CELL, sz: 1 }), CELL, stops)) : [];
    if (near.length) from = near;
  }
  return reached(from, cells, CELL, stops, how === 's');
}
/** Is it in a shut tent the area did not start in? */
const covered = (/** @type {any} */ T, /** @type {any} */ t) => {
  const i = board.tentOver(t);
  const O = startOf(T);
  return i >= 0 && !!O && board.tentOver({ ...t, x: O.x, y: O.y, lv: T.lv }) !== i;
};
/** Those in an area: { hit: whom it gets to, out: id → what is in the way }. @param {any} T @param {any[]} list @param {string} [how] */
export function whoIsIn(T, list, how) {
  const cells = cellsOf(T);
  const got = reachedBy(T, how);
  const hit = [];
  /** @type {Record<string, string>} */
  const out = {};
  for (const t of list) {
    if (t.lv !== T.lv || !inside(t, cells)) continue;
    if (!inside(t, got)) out[t.id] = 'behind a wall';
    else if (how !== 'w' && covered(T, t)) out[t.id] = 'in a shut tent';
    else hit.push(t);
  }
  return { hit, out };
}

/** The same for several areas (ids) of one cast: in two of them is in it once, and one that gets to it is enough. */
export function whoAreIn(ids, list, how = '') {
  const hit = new Set();
  /** @type {Record<string, string>} */
  const out = {};
  for (const T of board.V.tpls) {
    if (!ids.includes(T.id)) continue;
    const W = whoIsIn(T, list, how);
    for (const t of W.hit) hit.add(t);
    Object.assign(out, W.out);
  }
  for (const t of hit) delete out[t.id];
  return { hit: [...hit], out };
}
/** An area that caught nobody, or whose work is done at once, goes in a moment (one that lasts on the ground stays). */
export const fades = (ids) => setTimeout(() => {
  const gone = board.V.tpls.filter((T) => ids.includes(T.id) && !T.zn && !T.dif && T.pm === undefined && !T.mk);
  if (!gone.length) return;
  board.V.tpls = board.V.tpls.filter((T) => !gone.includes(T));
  game.tokChanged();
}, 3000);

/** The first time this turn (outside a fight: in six seconds) that this happens to it? Noted when it is. `ended`: as its own turn, just over, ends. */
export function onceATurn(/** @type {any} */ t, /** @type {string} */ key, ended = false) {
  t.zst = t.zst || {};
  return firstTime(t.zst, key, turnOf(/** @type {any} */ (game.CB), ended ? t.id : ''), { clock: PL.clock ? PL.clock.s : 0, real: Date.now() });
}
