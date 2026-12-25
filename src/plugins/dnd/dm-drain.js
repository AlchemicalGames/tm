// @ts-check
// What follows from the damage a monster's hit really did, on the DM table: healing by it (a vampire's bite) and a hit
// point maximum lowered by it (a wraith's touch). The damage roll waits for the DM's verdict, so a save that comes with it
// may be settled first: whatever asks is answered once that damage has landed.
import { game } from '../table-api.js';
import { drainable, drained } from '../../rules/mon-after.js';
import { log, sendSheet } from './dm.js';

/** @type {any} dm-play.js: healTok */
let api = null;
export const drainStart = (/** @type {any} */ a) => (api = a);

/** A damage roll → { by, tgt, n (the action), parts, res, again, total, d (its drain), landed, took (by type), wait } */
const ROLLS = new Map();
/** A monster's damage roll (bar-flow.js damage). `again`: how far on a critical hit rolled its dice again. */
export function drains(roll, by, t, again, tgt = null) {
  ROLLS.set(roll.id, { by: by.id, tgt: tgt ? tgt.id : '', n: t.n, parts: t.parts || [], res: roll.res || [], again, total: roll.total, d: t.drain || null, landed: null, wait: [] });
  if (ROLLS.size > 40) ROLLS.delete(ROLLS.keys().next().value);
}
const part = (x, type, half) => {
  if (!x.took) return drained(drainable(x.parts, x.res, type, x.again), x.total, x.landed, half);
  const n = x.took.reduce((sum, p) => sum + (!type || p.type === type ? p.n : 0), 0); // each type came to its own
  return Math.floor(Math.min(n, x.landed) / (half ? 2 : 1));
};
/** Damage landed (hooks.landed): what its roll heals, and what waited to know. */
export function onLanded(t, dmg, roll) {
  const x = roll && roll.id && ROLLS.get(roll.id);
  if (!x || x.landed !== null) return;
  x.landed = dmg;
  x.took = roll.took || null;
  if (x.d) heal(x.by, part(x, x.d.type, x.d.half));
  for (const fn of x.wait.splice(0)) fn();
}
/** Once this action's last damage on the target has landed: `fn` with how much of it was of that type ('' for all of it). */
export function whenDealt(by, t, tgt, type, fn) {
  const x = [...ROLLS.values()].reverse().find((r) => r.by === by.id && r.tgt === tgt.id && r.n === t.n);
  if (!x) return;
  const go = () => fn(part(x, type || '', false));
  if (x.landed !== null) go();
  else x.wait.push(go);
}
export function heal(id, n) {
  const by = game.tokById(id);
  if (by && n > 0) api.healTok(by, n, by);
}
/** Its maximum hit points drop. `until`: the slot's words for what gives them back. */
export function lower(t, n, until = '') {
  if (!(n > 0)) return;
  const { lost, died } = game.dispatch({ type: 'lowerMaxHp', tokenId: t.id, amount: n, lasts: !/long rest/i.test(until), death: game.deathOf(t) });
  if (!lost) return;
  log(t, [[t.nm || 'Someone', 1], [died ? ' has no maximum hit points left and dies' : `: maximum hit points down by ${lost}${until ? ` until ${until}` : ''}`]], t.k !== 'p');
  if (t.k === 'p') sendSheet(t);
  game.tokChanged();
}
