// @ts-check
// How far a creature can move now, and how much of it is left this turn: the one sum behind the Action bar's movement, the
// drag's preview and the red part of a path. Its sheet, shape or stat block (walking or flying, whichever is farther), its
// armour, conditions, lasting effects, whoever it drags along, an enemy's Spirit Guardians.
import { game, board, net, library } from '../table-api.js';
import { acNow } from '../../rules/gear.js';
import { withScores } from '../../rules/scores.js';
import { dragHalves, squaresOf } from '../../rules/effects.js';
import { fxFly, fxSpeed } from '../../rules/blocks/fx.js';
import { heldStill, speedIn, speedLeft } from '../../rules/speed.js';
import { sheetState } from '../../rules/character.js';
import { CELL } from '../../stamps/art/index.js';
import { B, DM } from './bar-state.js';

/** The fight as this screen knows it: the DM table's own order, or on a player's page what the table published (CB.rx). */
export function combat() {
  const { CB } = game;
  if (!CB) return { on: false, cur: '', round: 0 };
  if (B.role === 'player') {
    const P = CB.rx;
    return P && P.st && P.q && P.q[0] ? { on: true, cur: P.q[0].id, round: P.r } : { on: false, cur: '', round: 0 };
  }
  return CB.on && CB.started && CB.ord[CB.pos] ? { on: true, cur: CB.ord[CB.pos].id, round: CB.round } : { on: false, cur: '', round: 0 };
}
const has = (/** @type {any} */ t, /** @type {string} */ c) => (t.cond || []).includes(c);
/** Is this creature inside an enemy's Spirit Guardians? */
function inGuardians(/** @type {any} */ t) {
  for (const T of board.V.tpls || []) {
    if (!/^spirit guardians$/i.test(T.nm || '') || T.lv !== t.lv || T.tok === t.id) continue;
    const caster = game.tokById(T.tok || T.own);
    if (caster && (caster.k === 'p') === (t.k === 'p')) continue;
    const sq = new Set(squaresOf(t, CELL)); // a Large creature is in it when any of its squares is
    if (board.tplCells(T).some((/** @type {number[]} */ [x, y]) => sq.has(x + ',' + y))) return true;
  }
  return false;
}
/**
 * Its speed now: { ft, how }. `how` says what isn't plain about it ("flying", "speed 0: grappled").
 * `c`: its character (null for a monster), `slow`: in armour too heavy for it.
 * @param {any} t @param {any} c @param {boolean} slow
 */
export function speedNow(t, c, slow = false) {
  const m = !c && t.mon && library.srd ? library.srd.m[t.mon] : null;
  const own = t.shp ? { ft: t.shp.spd, by: t.shp.by || '' } : c ? { ft: c.speed || t.spd || 30, by: '' } : t.spd > 0 ? { ft: t.spd, by: '' } : speedIn(m && m.sp) || { ft: 30, by: '' };
  let ft = Math.max(0, own.ft - (slow ? 10 : 0));
  let by = own.by;
  const fly = fxFly(t, ft); // a spell's wings
  if (fly > ft) [ft, by] = [fly, 'flying'];
  if (has(t, 'hasted')) ft *= 2;
  const drags = board.V.tokens.some((/** @type {any} */ o) => o.gb === t.id && has(o, 'grappled') && dragHalves(t, o, library.srd)); // not when two sizes smaller
  if (has(t, 'slowed') || drags) ft = Math.floor(ft / 2);
  ft = fxSpeed(t, speedLeft(t, ft));
  if (inGuardians(t)) ft = Math.floor(ft / 2); // an enemy's Spirit Guardians halve the speed
  const still = heldStill(t);
  return { ft, how: still ? `speed 0: ${(game.CONDMAP[still] || [0, still])[1]}` : by };
}
/** Its character and turn state, as far as this screen knows them. @param {any} t */
const sheetOf = (t) => {
  if (B.role === 'dm') return { c: DM.charOf ? DM.charOf(t) : null, sh: t.sh };
  const S = B.sheetOf && B.sheetOf();
  return net.RPS && net.RPS.tok === t.id && S ? { c: S.c, sh: S.st && S.st.sh } : { c: null, sh: t.sh };
};
/** Feet it can still go this turn (off its turn, or out of a fight: its whole speed). Undefined when this screen doesn't know its numbers. @param {any} t @returns {number | undefined} */
export function moveLeft(t) {
  const { c: sheet, sh: kept } = sheetOf(t);
  if (!sheet && (t.k === 'p' || t.npc || (B.role !== 'dm'))) return undefined;
  if (!sheet && !t.spd && !(library.srd && t.mon && library.srd.m[t.mon])) return undefined;
  const sh = sheet ? sheetState(kept) : B.mon.get(t.id) || {};
  const c = sheet ? withScores(sheet, t, kept) : null;
  const { ft } = speedNow(t, c, !!(c && !t.shp && acNow(c, sh, has(t, 'marmor')).slow));
  const F = combat();
  return F.on && F.cur === t.id ? Math.max(0, ft * (1 + (sh.dsh || 0)) - (sh.ft || 0)) : ft;
}
