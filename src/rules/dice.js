// Dice (TM0.8): flat 2D dice d4–d100. The result is decided first (by the DM table, the one authority), then every
// screen animates onto it. Pure functions; `random` is any function giving numbers in [0, 1).
import { rollDie } from '../core/random.js';

export const SIDES = [4, 6, 8, 10, 12, 20, 100];
export const MAX_DICE = 40;
export const MAX_BONUS = 6;

const isSide = (n) => SIDES.includes(n);

/** A roll request, cleaned: at most MAX_DICE known dice, bonuses as {v, k}, advantage 1 / disadvantage -1 / 0. */
export function cleanRequest(q) {
  const dice = (Array.isArray(q && q.dice) ? q.dice : []).map(Number).filter(isSide).slice(0, MAX_DICE);
  const bonus = (Array.isArray(q && q.bonus) ? q.bonus : [])
    .filter((b) => b && Number.isFinite(+b.v))
    .slice(0, MAX_BONUS)
    .map((b) => ({ v: Math.max(-99, Math.min(99, Math.round(+b.v))), k: String(b.k || '').slice(0, 30), ...(Number.isInteger(b.t) && b.t > 0 && b.t < 6 ? { t: b.t } : {}) }));
  const adv = q && (q.adv === 1 || q.adv === -1) ? q.adv : 0;
  const label = String((q && q.label) || '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Roll';
  // who the roll is aimed at (a token id: the DM's apply bar picks it) and the save it answers (a save's id)
  const extra = {};
  if (q && typeof q.to === 'string' && /^[\w:-]{1,64}$/.test(q.to)) extra.to = q.to;
  if (q && typeof q.sid === 'string' && /^[a-z0-9]{1,24}$/i.test(q.sid)) extra.sid = q.sid;
  // a roll that waits for the DM's verdict (an attack or damage with a target); its animation (`fx`: m melee,
  // r ranged, t thrown, s spell, with a damage type after a colon); a roll that adds to another (`of`: Precision, Lucky)
  if (q && q.pend) extra.pend = 1;
  if (q && typeof q.fx === 'string' && /^[mrts](:[a-z]{1,12})?(@[a-z0-9.]{1,20})?$/.test(q.fx)) extra.fx = q.fx; // "@recipe", the slot's own animation
  if (q && typeof q.of === 'string' && /^[a-z0-9]{1,24}$/i.test(q.of)) extra.of = q.of;
  // dice that count against the total (Bane's d4), by their place in `dice`
  if (q && Array.isArray(q.neg)) {
    const neg = [...new Set(q.neg.filter((i) => Number.isInteger(i) && i >= 0 && i < dice.length && dice[i] !== 20))].slice(0, 4);
    if (neg.length) extra.neg = neg;
  }
  // rerolls (rollDice)
  if (q && Number.isInteger(q.rr) && q.rr >= 1 && q.rr <= 19) extra.rr = q.rr;
  if (q && Number.isInteger(q.rd) && q.rd >= 1 && q.rd <= 11) extra.rd = q.rd;
  if (q && Number.isInteger(q.mn) && q.mn >= 2 && q.mn <= 20) extra.mn = q.mn;
  // with advantage, the lower d20 is rolled again (`tri`); a damage die under `md` counts as it; `mx`: every damage die shows its most
  if (q && q.tri) extra.tri = 1;
  if (q && Number.isInteger(q.md) && q.md >= 2 && q.md <= 4) extra.md = q.md;
  if (q && q.mx) extra.mx = 1;
  // an attack's lowest critical d20 (a Champion's 19), and what the damage comes from (combat/source.js): the DM's suggestion reads them
  if (q && Number.isInteger(q.cr) && q.cr >= 2 && q.cr <= 19) extra.cr = q.cr;
  if (q && typeof q.src === 'string' && /^[smva]{1,4}$/.test(q.src)) extra.src = q.src;
  // damage: its types and which of them each die is (combat/parts.js), and how it was dealt: m melee, r ranged, t thrown, s spell
  const types = q && Array.isArray(q.types) ? q.types.filter((x) => typeof x === 'string' && /^[a-z]{0,12}$/.test(x)).slice(0, 6) : [];
  if (types.length && types.length === q.types.length) {
    extra.types = types;
    if (Array.isArray(q.dt) && q.dt.length === dice.length && q.dt.every((i) => Number.isInteger(i) && i >= 0 && i < types.length)) extra.dt = q.dt.slice();
  }
  if (q && typeof q.how === 'string' && /^[mrts]$/.test(q.how)) extra.how = q.how;
  // advantage and disadvantage need one d20 to double; or `aa` (the dice bar's Adv. / Dis. on a roll with no
  // d20): the whole set is rolled twice and the better (worse) total kept
  if (adv && !dice.includes(20) && q.aa && dice.length && dice.length <= MAX_DICE / 2) extra.aa = 1;
  if (adv && !dice.includes(20) && !extra.aa) return { dice, bonus, adv: 0, label, ...extra };
  return { dice, bonus, adv, label, ...extra };
}

/**
 * Roll it. Advantage/disadvantage: the first d20 is rolled twice; `keep` names the one that counts (the other is
 * `drop`). Returns { dice, res, keep, drop, natural, total } where `dice` has the extra d20 right after the first.
 */
export function rollDice(request, random = Math.random) {
  const q = cleanRequest(request);
  const dice = q.dice.slice();
  let drop = -1;
  let keep = -1;
  let neg = q.neg ? q.neg.slice() : null;
  const half = q.aa ? dice.length : 0; // the second set starts here
  let dt = q.dt || null;
  if (q.aa) {
    dice.push(...dice.slice());
    if (dt) dt = dt.concat(dt);
    if (neg) neg = neg.concat(neg.map((j) => j + half));
  } else if (q.adv) {
    const i = dice.indexOf(20);
    dice.splice(i + 1, 0, 20);
    keep = i;
    if (neg) neg = neg.map((j) => (j > i ? j + 1 : j));
    if (dt) dt = [...dt.slice(0, i + 1), dt[i], ...dt.slice(i + 1)];
  }
  const res = dice.map((n) => rollDie(n, random));
  // a reroll block: a d20 (`rr`) or a damage die (`rd`) showing that or less is rolled again once, the new one
  // staying (Halfling Lucky, Great Weapon Fighting); `mn`: a d20 under it counts as it (Reliable Talent)
  const rer = [];
  if (q.rr || q.rd)
    res.forEach((v, i) => {
      const le = dice[i] === 20 ? q.rr : q.rd;
      if (le && v <= le && !(neg && neg.includes(i))) (res[i] = rollDie(dice[i], random)), rer.push(i);
    });
  if (q.tri && q.adv === 1 && keep >= 0) {
    const low = res[keep + 1] < res[keep] ? keep + 1 : keep;
    res[low] = rollDie(20, random);
    if (!rer.includes(low)) rer.push(low);
  }
  if (q.mn) res.forEach((v, i) => dice[i] === 20 && v < q.mn && (res[i] = q.mn));
  if (q.md || q.mx) res.forEach((v, i) => dice[i] !== 20 && !(neg && neg.includes(i)) && (res[i] = q.mx ? dice[i] : Math.max(v, q.md)));
  let ds = null;
  if (q.aa) {
    const sum = (a, b) => res.slice(a, b).reduce((s, v, k) => s + (neg && neg.includes(a + k) ? -v : v), 0);
    const A = sum(0, half), B = sum(half, half * 2);
    const second = q.adv === 1 ? B > A : B < A;
    keep = second ? half : 0;
    ds = Array.from({ length: half }, (_, k) => k + (second ? 0 : half));
    drop = ds[0];
  } else if (q.adv) {
    const i = keep;
    const better = q.adv === 1 ? res[i + 1] > res[i] : res[i + 1] < res[i];
    keep = better ? i + 1 : i;
    drop = better ? i : i + 1;
  }
  const natural = res.reduce((sum, v, i) => (i === drop || (ds && ds.includes(i)) ? sum : neg && neg.includes(i) ? sum - v : sum + v), 0);
  const total = natural + q.bonus.reduce((sum, b) => sum + b.v, 0);
  return { ...q, ...(neg ? { neg } : {}), ...(dt ? { dt } : {}), ...(rer.length ? { rer } : {}), ...(ds ? { ds } : {}), dice, res, keep, drop, natural, total };
}

/** Is there anything in it to roll or land: dice, or (damage or a save's, which someone waits for) an amount with none ("20 radiant")? */
export const worthRolling = (req) => req.dice.length > 0 || (!!(req.pend || req.sid) && req.bonus.some((b) => b.v));

/** Is die `i` of a roll one that doesn't count (advantage's other d20, or the other set of `aa`: `ds`)? */
export const dropped = (roll, i) => i === roll.drop || (Array.isArray(roll.ds) && roll.ds.includes(i));

/** The main d20 of a roll (for nat 20 / nat 1), or null. */
export function d20Of(roll) {
  const i = roll.keep >= 0 ? roll.keep : roll.dice.indexOf(20);
  return i >= 0 ? roll.res[i] : null;
}

/** "2d6 + d20" from a list of dice. */
export function diceText(dice) {
  const n = {};
  for (const d of dice) n[d] = (n[d] || 0) + 1;
  return SIDES.filter((s) => n[s]).map((s) => (n[s] > 1 ? n[s] : '') + 'd' + s).join(' + ');
}
const sign = (v) => (v >= 0 ? '+' : '') + v;
export const bonusText = (b) => sign(b.v) + (b.k ? ' ' + b.k : '');

/** "Athletics: d20 18, +3 Athletics = 21" (the Last roll box's hover). */
export function breakdown(roll) {
  const parts = roll.dice.map((n, i) => `d${n} ${roll.res[i]}${dropped(roll, i) ? ' (dropped)' : ''}`);
  return `${roll.label}: ${parts.concat(roll.bonus.map(bonusText)).join(', ')} = ${roll.total}`;
}

/**
 * The same roll with dice faces that add up to a new total (the DM's "Modify and show"): the bonuses stay, the
 * dice that count change as little as they can, each within its sides. If no faces can make it, the nearest total.
 */
export function forceTotal(roll, total) {
  const all = Math.round(total);
  if (!roll.dice.length) return { ...roll, bonus: [{ v: all, k: ((roll.bonus || [])[0] || {}).k || '' }], total: all }; // no dice: the amount itself
  const res = roll.res.slice();
  const counts = res.map((_, i) => !dropped(roll, i));
  const bonus = (roll.bonus || []).reduce((s, b) => s + b.v, 0);
  let need = Math.round(total) - bonus - res.reduce((s, v, i) => (counts[i] ? s + v : s), 0);
  for (let pass = 0; pass < 2 && need; pass++)
    for (let i = 0; i < res.length && need; i++) {
      if (!counts[i]) continue;
      const to = Math.max(1, Math.min(roll.dice[i], res[i] + need));
      need -= to - res[i];
      res[i] = to;
    }
  // advantage: the kept d20 must stay the better (worse) one
  if (roll.drop >= 0 && roll.keep >= 0 && !roll.ds) {
    const better = (roll.dice[roll.keep] && res[roll.keep] >= res[roll.drop]) || roll.adv === -1;
    if (!better && roll.adv !== -1) res[roll.drop] = Math.min(res[roll.drop], res[roll.keep]);
    if (roll.adv === -1) res[roll.drop] = Math.max(res[roll.drop], res[roll.keep]);
  }
  const natural = res.reduce((s, v, i) => (counts[i] ? s + v : s), 0);
  return { ...roll, res, natural, total: natural + bonus };
}
