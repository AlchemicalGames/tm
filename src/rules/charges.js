// An item's charges: how many there are (each one carried has its own), when they come back, what a long rest gives back,
// and an item used with more than one charge at once. Pure functions.
import { rollDie } from '../core/random.js';

const list = (v) => (Array.isArray(v) ? v : []);
/** Every charge of the `q` that are carried. */
export const chargesOf = (s, q = 1) => (s && s.charges ? s.charges.n * Math.max(1, q || 1) : 0);
/** When they come back, in words. */
export const backSay = (ch) => (ch.per === 'never' ? 'never come back' : ch.days > 1 ? `back after ${ch.days} days` : ch.per === 'short' ? 'back on a short rest' : ch.per === 'long' ? 'back on a long rest' : 'back at dawn');
/** "1d6+4", "1d3", "3" rolled ('' is everything: Infinity). */
export function rollBack(back, die = rollDie) {
  if (back === undefined || back === null || back === '') return Infinity;
  let n = 0;
  for (const [, minus, k, d, flat] of String(back).matchAll(/([+-]?)\s*(?:(\d*)d(\d+)|(\d+))/g)) {
    const v = d ? Array.from({ length: +k || 1 }, () => die(+d)).reduce((x, y) => x + y, 0) : +flat;
    n += minus === '-' ? -v : v;
  }
  return Math.max(0, n);
}

/**
 * The counters after a long rest: { rs, dy, said: [{ id, n, back }] }. A class's own all come back; an item's by its own
 * charges (rolled for each one carried); what is used up for good stays so. `dy`: the days still to wait (a week after a
 * Divine Intervention that worked): a long rest is a day.
 */
export function afterLong(sh, { slot = () => null, carried = () => 1, die = rollDie } = {}) {
  const rs = {};
  const dy = {};
  const said = [];
  for (const [id, used] of Object.entries(sh.rs || {})) {
    const wait = (sh.dy || {})[id] || 0;
    if (wait > 1) {
      rs[id] = used;
      dy[id] = wait - 1;
      continue;
    }
    const s = /^(arm|my)\./.test(id) ? slot(id) : null;
    const ch = s && s.charges;
    if (!ch || wait === 1) continue;
    if (ch.per === 'never') {
      rs[id] = used;
      continue;
    }
    let back = 0;
    for (let i = 0; i < Math.max(1, carried(id)); i++) back += rollBack(ch.back, die);
    const left = Math.max(0, used - back);
    if (left) rs[id] = left;
    if (ch.back) said.push({ id, n: s.name, back: used - left });
  }
  return { rs, dy, said };
}
/** The state after spending `n` charges of this item. */
export function spendCharges(sh, s, n = 1) {
  sh.rs = { ...(sh.rs || {}), [s.id]: ((sh.rs || {})[s.id] || 0) + n };
  if (s.charges.days > 1 && !(sh.dy || {})[s.id]) sh.dy = { ...(sh.dy || {}), [s.id]: s.charges.days };
}

/** "8d6" and three times "1d6" → "11d6"; other dice are added behind it. */
function plusDice(dice, more, times) {
  const a = /^(\d*)d(\d+)$/.exec(String(dice || ''));
  const b = /^(\d*)d(\d+)$/.exec(String(more || ''));
  if (!b || times < 1) return dice;
  const n = (+b[1] || 1) * times;
  return a && a[2] === b[2] ? `${(+a[1] || 1) + n}d${a[2]}` : `${dice}+${n}d${b[2]}`;
}
/** The item used with `n` charges: its blocks' `more` counts once for each charge past the first. */
export function withCharges(s, n) {
  if (n < 2) return s;
  const grow = (b) => (b && b.more ? { ...b, ...(b.b === 'forcedMove' ? { ft: (b.ft || 0) + b.more * (n - 1) } : { dice: plusDice(b.dice, b.more, n - 1) }) } : b);
  return { ...s, hit: list(s.hit).map(grow), always: list(s.always).map(grow) };
}
