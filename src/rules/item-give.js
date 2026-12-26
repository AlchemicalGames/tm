// An item handed over or taken away: what is carried (`gx`), a count set by hand (`qn`), what is in hand (`eq`, by place in the
// list) and the attack a weapon brings onto the bar (`ax`, `axw`) all change together. Works on a character's sheet state and on
// a monster's token (which has no counts and nothing "in hand"). Pure functions: each returns only the parts that changed.
import { weaponAttack } from './add-menus.js';
import { itemsOf, startSet } from './gear.js';
import { marks, words } from './item-name.js';

const low = (n) => String(n || '').toLowerCase();
const plain = (n) => words(n).join(' ') + marks(n).join();
const keysOf = (name, slot) => new Set(['n:' + low(name), slot && slot.id, slot && slot.ref].filter(Boolean));
const perOf = (key, slot) => (key.startsWith('n:') ? 1 : (slot && slot.per) || 1);
/** Does the sheet have this weapon's attack of its own? */
const hasAttack = (c, weapon) => !!(c && Array.isArray(c.atk) && c.atk.some((w) => plain(w.n) === plain(weapon.name)));

/** `n` more of an item. `slot`: its item slot; `weapon`: its weapon slot (either may be null). */
export function given(o, c, name, n = 1, { slot = null, weapon = null } = {}) {
  /** @type {any} */
  const out = { gx: [...(o.gx || []), ...Array(n).fill(name)] };
  // a weapon is in hand from the start, as the sheet's own are; armour waits to be put on
  if (Array.isArray(o.eq)) out.eq = [...o.eq, ...itemsOf(c, out).slice(-n).filter((g) => g.kind === 'weapon').map((g) => g.i)];
  if (o.qn) {
    out.qn = { ...o.qn };
    for (const k of keysOf(name, slot)) if (k in out.qn) out.qn[k] += n * perOf(k, slot);
  }
  if (weapon) Object.assign(out, weaponAttack(o, weapon.id, true, hasAttack(c, weapon)));
  return out;
}

/** One of what was given gone again (`all`: every one of them, the sheet's own too). */
export function taken(o, c, name, { slot = null, weapon = null, all = false } = {}) {
  const base = c && Array.isArray(c.gear) ? c.gear.length : 0;
  const had = itemsOf(c, o);
  let gx = [...(o.gx || [])];
  let eq = Array.isArray(o.eq) ? [...o.eq] : null;
  const mine = (n) => low(n) === low(name);
  let gone = 0;
  for (let i = gx.length - 1; i >= 0 && (all || !gone); i--) {
    if (!mine(gx[i])) continue;
    gx = gx.filter((_, j) => j !== i);
    if (eq) eq = eq.filter((x) => x !== base + i).map((x) => (x > base + i ? x - 1 : x)); // the ones after it move up
    gone++;
  }
  /** @type {any} */
  const out = { gx };
  const own = had.filter((g) => g.i < base && mine(g.n));
  if (all && own.length) eq = (eq || startSet(c, itemsOf(c, { ...o, gx }))).filter((i) => !own.some((g) => g.i === i));
  if (eq) out.eq = eq;
  const left = own.length + gx.filter(mine).length;
  if (o.qn || (all && own.length)) {
    out.qn = { ...(o.qn || {}) };
    for (const k of keysOf(name, slot)) {
      if (!left) delete out.qn[k];
      else if (all) out.qn[k] = 0;
      else if (k in out.qn) out.qn[k] = Math.max(0, out.qn[k] - gone * perOf(k, slot));
    }
  }
  if (weapon && (all || !left)) Object.assign(out, weaponAttack(o, weapon.id, false));
  return out;
}
