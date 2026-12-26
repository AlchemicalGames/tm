// @ts-check
// Swallowed whole (a behir, a purple worm), on the DM table: the creature moves with whoever swallowed it and has total cover
// from everyone outside; enough damage from inside in one turn makes the swallower save or spit out all it holds, prone
// beside it; its death frees them. Engulfed (a gelatinous cube, a shambling mound) is the same without the save: an escape check
// gets it out, and nothing is spat out prone. What it suffers in there (blinded, restrained, acid) are the slot's own blocks.
import { game, board } from '../table-api.js';
import { CELL } from '../../stamps/art/index.js';
import { gapFt } from '../../rules/effects.js';
import { isSolidCell, mapScene } from '../../engine/scene/index.js';
import { log } from './dm.js';

/** @type {any} dm-play.js: setCond, startSave */
let api = null;
export const swallowStart = (/** @type {any} */ a) => (api = a);
const IN = ['blinded', 'restrained']; // what being inside does; it ends with it
const has = (t, c) => (t.cond || []).includes(c);
/** The marker that says it is inside something ('swallowed', 'engulfed'), or ''. */
export const inMark = (/** @type {any} */ t) => ['swallowed', 'engulfed'].find((c) => has(t, c)) || '';
/** Whoever has this creature inside it, out of everyone's reach, or null. */
export const inside = (t) => (t && t.swb && !t.swb.open && inMark(t) ? game.tokById(t.swb.by) || null : null);
const heldIn = (by) => board.V.tokens.filter((x) => x.swb && x.swb.by === by.id && inMark(x));

/** `b`: the slot's block ({ how, n, dc, ft, open }). True when it is inside now. */
export function swallow(by, tgt, b) {
  const how = b.how === 'engulfed' ? 'engulfed' : 'swallowed';
  if (inMark(tgt)) return false;
  if (how === 'swallowed' && has(tgt, 'grappled')) api.setCond(tgt, 'grappled', 0, null);
  if (!api.setCond(tgt, how, 1, by)) return false;
  tgt.swb = { by: by.id, ...(b.open ? { open: 1 } : {}), ...(b.n ? { n: b.n, dc: b.dc || 10 } : {}), ft: b.ft || 5 };
  follow(by);
  return true;
}
function follow(by) {
  for (const x of heldIn(by)) Object.assign(x, { x: by.x, y: by.y, lv: by.lv, forced: 1 });
  game.tokChanged();
}
/** A token moved, or is on another level: what it swallowed goes along. */
export function onMoved(t) {
  if (t && heldIn(t).length) follow(t);
}
/** Its marker went (setCond): it is out, beside whoever held it. */
export function freed(t) {
  const w = t.swb;
  delete t.swb;
  for (const c of IN) if (has(t, c)) api.setCond(t, c, 0, null);
  const by = w && game.tokById(w.by);
  if (by) beside(by, t, w.ft);
}
/** The nearest free square round it, within `ft`. */
function beside(by, t, ft) {
  const others = board.V.tokens.filter((o) => o !== t && o.lv === by.lv && !has(o, 'dead'));
  const r = Math.ceil((by.sz || 1) / 2) + Math.max(1, Math.round(ft / 5));
  const off = (((by.sz || 1) - (t.sz || 1)) % 2) * (CELL / 2); // an odd-sized one beside an even-sized one
  let best = null;
  for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
    const p = { ...t, lv: by.lv, x: by.x + i * CELL + off, y: by.y + j * CELL + off };
    if (p.x < 0 || p.y < 0 || p.x > mapScene.cols * CELL || p.y > mapScene.rows * CELL) continue;
    if (by.lv === mapScene.cur && isSolidCell(Math.floor(p.x / CELL), Math.floor(p.y / CELL))) continue;
    const reach = (((by.sz || 1) + (t.sz || 1)) / 2) * CELL;
    if (Math.abs(p.x - by.x) < reach - 1 && Math.abs(p.y - by.y) < reach - 1) continue; // still on top of it
    if (gapFt(by, p, CELL) > Math.max(5, ft) || others.some((o) => Math.hypot(o.x - p.x, o.y - p.y) < CELL * 0.7)) continue;
    const d = Math.hypot(p.x - by.x, p.y - by.y);
    if (!best || d < best.d) best = { d, x: p.x, y: p.y };
  }
  Object.assign(t, best ? { x: best.x, y: best.y } : {}, { lv: by.lv, forced: 1 });
  game.tokChanged();
}
function spit(by, why) {
  const L = heldIn(by);
  const prone = L.filter((x) => has(x, 'swallowed'));
  for (const x of L) api.setCond(x, inMark(x), 0, null);
  for (const x of prone) api.setCond(x, 'prone', 1, null);
  if (L.length) log(by, [[by.nm || 'It', 1], [` ${why}: ${L.map((x) => x.nm || 'someone').join(', ')} ${L.length > 1 ? 'are' : 'is'} out${prone.length ? ', prone' : ''}`]]);
}
/** @type {Map<string, { k: string, n: number }>} a swallower → the damage from inside it this turn */
const HURT = new Map();
const turnKey = () => (game.CB && game.CB.on && game.CB.started ? `${game.CB.round}:${game.CB.pos}` : `t${Math.floor(Date.now() / 60000)}`);
/** Damage landed (hooks.landed). */
export function onLanded(t, dmg, roll) {
  if (!t || !heldIn(t).length) return;
  if (has(t, 'dead')) return spit(t, 'is dead');
  const from = roll && roll.who && game.tokById(roll.who.id);
  if (!from || inside(from) !== t || !(dmg > 0) || !from.swb.n) return;
  const k = turnKey();
  const was = HURT.get(t.id);
  const x = was && was.k === k ? was : { k, n: 0 };
  const asked = x.n >= from.swb.n;
  x.n += dmg;
  HURT.set(t.id, x);
  if (asked || x.n < from.swb.n) return;
  api.startSave({ targets: [t.id], a: 'con', dc: from.swb.dc, why: `${t.nm || 'It'}: struck from inside (${x.n})`, from: from.id, onFail: () => spit(t, 'spits out what it swallowed') });
}
