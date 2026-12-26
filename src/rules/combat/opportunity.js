// @ts-check
// Who gets an opportunity attack, and with what: whose side a creature is on, whether it can see the one leaving, whether
// a wall stands between them, and which of its attacks reach. The DM table offers by these, a player's page lists its
// weapons by them, and the warning while dragging draws them. Pure functions.
import { gapFt, squaresOf } from '../effects.js';
import { rangeOf } from '../actions.js';
import { unequippedWeapons } from '../gear.js';

/**
 * @typedef {any} Token a creature on the board
 * @typedef {any} Slot an attack as the bar shows it
 * @typedef {(x: number, y: number, dx: number, dy: number) => boolean} Stops a wall stops this step between two squares
 */

/** @param {Token} t @param {string} c */
const has = (t, c) => ((t && t.cond) || []).includes(c);
/** Against the party: a monster, or an NPC the DM marked as an enemy. @param {Token} t */
export const isHostile = (t) => !!t && (t.k === 'm' || (t.k === 'n' && !!t.foe));
/** Whether these two are enemies: one of the party (or a friend of theirs) and one against it. @param {Token} a @param {Token} b */
export const enemies = (a, b) => isHostile(a) !== isHostile(b);

/** How far (ft) an attack slot reaches as a melee attack: 0 when it isn't one. A thrown weapon reaches like any other in the hand. @param {Slot} t @returns {number} */
export function meleeReach(t) {
  if (!t || t.k !== 'atk' || t.ranged || t.hit === null || t.hit === undefined) return 0;
  const words = `${t.m || ''} ${t.props || ''}`;
  const said = /reach\s*(\d+)/i.exec(words);
  if (said) return +said[1];
  if (t.lng) return /\breach\b/i.test(words) ? 10 : 5;
  return t.rng || 5;
}
/** @param {string} n */
const bare = (n) => String(n || '').replace(/^off-hand\s+/i, '');
/** Whether an attack's weapon is in hand: not one put away on the Items tab (`off`: gear.js unequippedWeapons). @param {Slot} t @param {Set<string> | null} off */
export const inHand = (t, off) => !(off && off.has(bare(t.n)));
/**
 * The melee attacks that reach a creature this far away (ft), from a creature's Action tab. An unarmed strike is among
 * them for one that fights so (a monk), else only when there is nothing else.
 * @param {Slot[]} slots @param {number} ft @param {Set<string> | null} off @returns {Slot[]}
 */
export function attacksReaching(slots, ft, off = null) {
  const L = (slots || []).filter((t) => t && !t.multi && !t.offhand && !t.cost && meleeReach(t) >= ft && inHand(t, off));
  const fist = (/** @type {Slot} */ t) => (t.unarmedStrike || /^unarmed strike/i.test(t.n || '')) && !(t.dice || []).length && !/\dd\d/.test(t.dmg || '');
  const armed = L.filter((t) => !fist(t));
  return armed.length ? armed : L;
}
/** A character's reach: the longest melee weapon in hand (a glaive, a whip: 10 ft), else 5 ft. @param {any} c @param {any} sh @returns {number} */
export function reachOfCharacter(c, sh = null) {
  const off = c && sh ? unequippedWeapons(c, sh) : null;
  return Math.max(5, ...((c && c.atk) || []).filter((/** @type {any} */ w) => w.hit !== null && inHand(w, off)).map((/** @type {any} */ w) => {
    const r = rangeOf(`${w.notes || ''} ${w.n || ''}`);
    return meleeReach({ k: 'atk', hit: 0, ranged: r.ranged && !/thrown/i.test(w.notes || ''), rng: r.rng, lng: r.lng, m: w.notes || '' });
  }));
}

const SENSES = /(?:blindsight|truesight|tremorsense)\D{0,12}(\d+)/gi;
/** Whether `a` can see `b`, `ft` away: blinded or looking for something invisible, only with a sense that reaches (`senses`: its sheet's or stat block's words). @param {Token} a @param {Token} b */
export function canSee(a, b, ft = 5, senses = '') {
  if (!has(a, 'blinded') && !has(b, 'invisible') && !has(b, 'hidden')) return true;
  return [...String(senses || '').matchAll(SENSES)].some((m) => +m[1] >= ft);
}

/** One 5-ft step between two squares: past a corner counts when either way round it is open. @param {Stops} stops @param {number} x @param {number} y @param {number} dx @param {number} dy */
const open = (stops, x, y, dx, dy) => !stops(x, y, dx, dy) || (!!dx && !!dy && ((!stops(x, y, dx, 0) && !stops(x + dx, y, 0, dy)) || (!stops(x, y, 0, dy) && !stops(x, y + dy, dx, 0))));
/** Whether an attack can pass from one creature to the other: no wall or closed door between their nearest squares. `stops(x, y, dx, dy)`: a wall stops that step. @param {Token} a @param {Token} b @param {number} cell @param {Stops} stops */
export function openBetween(a, b, cell, stops) {
  const at = (/** @type {Token} */ t) => squaresOf(t, cell).map((/** @type {string} */ s) => s.split(',').map(Number));
  const B = at(b);
  const pairs = at(a).flatMap((p) => B.map((q) => ({ p, q, d: Math.max(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1])) })));
  const near = Math.min(...pairs.map((x) => x.d));
  return pairs.filter((x) => x.d === near).some(({ p, q }) => {
    let [x, y] = p;
    while (x !== q[0] || y !== q[1]) {
      const dx = Math.sign(q[0] - x);
      const dy = Math.sign(q[1] - y);
      if (!open(stops, x, y, dx, dy)) return false;
      x += dx;
      y += dy;
    }
    return true;
  });
}
/**
 * The straight line between two creatures, for a shot: no wall across it, from one of the first one's squares to one of the
 * other's. `stops`: a wall stops a look over that step.
 * @param {Token} a @param {Token} b @param {number} cell @param {Stops} stops
 */
export function clearLine(a, b, cell, stops) {
  const at = (/** @type {Token} */ t) => squaresOf(t, cell).map((/** @type {string} */ s) => s.split(',').map(Number));
  return at(a).some((p) => at(b).some((q) => {
    let [x, y] = p;
    const w = Math.abs(q[0] - x), h = Math.abs(q[1] - y);
    const sx = Math.sign(q[0] - x), sy = Math.sign(q[1] - y);
    let off = w - h;
    while (x !== q[0] || y !== q[1]) {
      const dx = 2 * off > -h ? sx : 0;
      const dy = 2 * off < w ? sy : 0;
      if (!open(stops, x, y, dx, dy)) return false;
      off += (dx ? -h : 0) + (dy ? w : 0);
      x += dx;
      y += dy;
    }
    return true;
  }));
}
/**
 * Where a way (each square's middle) leaves the reach (ft) of `q`: { ft: how far off it was then, at: the mover there }, or
 * null. Ways that only pass through count too. `clear(at)`: can q strike at it there (no wall between)?
 * @param {Token} q @param {Token} mover @param {number[][]} each @param {number} reach @param {number} cell
 * @param {{ alt?: boolean, clear?: (at: Token) => boolean }} [how] @returns {{ ft: number, at: Token } | null}
 */
export function leftAlong(q, mover, each, reach, cell, { alt = false, clear = () => true } = {}) {
  /** @type {{ ft: number, at: Token } | null} */
  let inside = null;
  for (const [x, y] of each) {
    const at = { ...mover, x, y };
    const ft = gapFt(at, q, cell, alt);
    if (ft <= reach) inside = { ft, at };
    else if (inside && clear(inside.at)) return inside;
    else inside = null;
  }
  return null;
}
/**
 * Does a way come into the reach (ft) of `q` from outside it, with nothing between them there? Where it began doesn't count.
 * @param {Token} q @param {Token} mover @param {number[][]} each @param {number} reach @param {number} cell
 * @param {{ alt?: boolean, clear?: (at: Token) => boolean }} [how] @returns {boolean}
 */
export function cameAlong(q, mover, each, reach, cell, { alt = false, clear = () => true } = {}) {
  const near = (/** @type {number[]} */ p) => gapFt({ ...mover, x: p[0], y: p[1] }, q, cell, alt) <= reach;
  return each.some((p, i) => i > 0 && near(p) && !near(each[i - 1]) && clear({ ...mover, x: p[0], y: p[1] }));
}
