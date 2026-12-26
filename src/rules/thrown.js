// A weapon thrown in a fight is out of the hand until somebody picks it up: the sheet's `th` counts how many of each are
// lying about (by the attack's name). All of them are back when the fight ends. Pure functions.
import { itemsOf, unequippedWeapons } from './gear.js';
import { marks, words } from './item-name.js';

const list = (v) => (Array.isArray(v) ? v : []);
/** The attack's weapon by name, as `th` keeps it. */
export const thrownKey = (n) => String(n || '').toLowerCase().replace(/^off-hand /, '').slice(0, 80);
const plain = (n) => words(n).join(' ') + marks(n).join();
/** How many of this weapon are carried (one when no item says so): the count set by hand, else the sheet's. */
export function heldOf(c, sh, n) {
  const mine = plain(thrownKey(n));
  const by = new Map();
  for (const g of itemsOf(c, sh)) if (g.kind === 'weapon' && plain(g.n) === mine) by.set('n:' + g.n.toLowerCase(), (by.get('n:' + g.n.toLowerCase()) || 0) + (g.q || 1));
  let sum = 0;
  for (const [k, q] of by) sum += sh && sh.qn && sh.qn[k] !== undefined ? sh.qn[k] : q;
  return Math.max(1, sum, list(c && c.atk).filter((w) => plain(thrownKey(w.n)) === mine).length); // (a sheet may list each one's attack)
}
/** Is the last of this weapon thrown? */
export const allThrown = (c, sh, n) => !!(sh && sh.th && sh.th[thrownKey(n)]) && sh.th[thrownKey(n)] >= heldOf(c, sh, n);
/** Weapons that aren't in hand: put away, or thrown. */
export function notInHand(c, sh) {
  const off = unequippedWeapons(c, sh);
  const names = [...list(c && c.atk).map((w) => w.n), ...itemsOf(c, sh).filter((g) => g.kind === 'weapon').map((g) => g.n)];
  if (sh && sh.th) for (const n of names) if (allThrown(c, sh, n)) off.add(n);
  return off;
}
/** One that comes back to the hand by itself, or is made anew each time. */
const RETURNS = /\breturning\b|\bpsychic blades?\b|\bshadow blade\b/i;
/** Does throwing this attack leave the hand empty? (a character's weapon: no flask, spell or monster's action) */
export const staysThrown = (t) => !!t && t.k === 'atk' && !t.item && !t.spellAtk && !t.returns && !t.ammo && !RETURNS.test(`${t.n || ''} ${t.m || ''}`);
