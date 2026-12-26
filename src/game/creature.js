// @ts-check
// One creature's hit points and conditions: what each change does to it. Pure: every function takes the creature as it
// is and gives back only the fields to set (undefined = take the field away); nothing here writes to a token.
//
// Two rules at 0 HP: a `character` falls unconscious (and prone) and makes death saves; any other `creature` dies. A dead
// character stays dead: its hit points don't move until `dead` is taken off (a reviving spell, or the DM).
import { exhaustedMax, exhaustionOf } from '../rules/condition-rules.js';
import { applyHp, heal } from '../rules/hit-points.js';
import { sheetState } from '../rules/sheet-state.js';

/**
 * @typedef {{ id: string, k?: string, ch?: string, mon?: string | null, hp?: number, hpMax?: number, thp?: number, cond?: string[], sh?: any,
 *   cdu?: Record<string, number>, cte?: Record<string, import('../rules/turn-ends.js').TurnEnd>, cc?: Record<string, string>, dk?: string, dkc?: string, dn?: number, dmgT?: number, dmgL?: number, [field: string]: any }} Creature
 * @typedef {'character' | 'creature'} Rule
 *   cdu: when a condition ends on the clock, cte: with whose turn (rules/turn-ends.js); exh: exhaustion's level; exHp: the maximum hit points it took off (rules/condition-rules.js);
 *   aid: what Aid added to the maximum (tf.aid: to its own, while it has another shape); mxd: the maximum hit points drained away, mxk: how many of them a long rest doesn't give back.
 * @typedef {{ dk?: string, dkc?: string }} Death how it would die and the colour it burns away in (apps/table/tokens/death.js), for every screen
 * @typedef {{ fields: Partial<Creature>, info: Record<string, any> }} Outcome
 */

/** @param {Creature} t @param {string} c */
const has = (t, c) => (t.cond || []).includes(c);
/** @param {Creature} t @param {string[]} gone */
const without = (t, ...gone) => (t.cond || []).filter((c) => !gone.includes(c));

/** A record without one key. @template V @param {Record<string, V>} record @param {string} key @returns {Record<string, V>} */
const less = (record, key) => Object.fromEntries(Object.entries(record).filter(([k]) => k !== key));
/** Conditions with these added, each once. @param {string[]} cond @param {string[]} more */
const plus = (cond, ...more) => [...cond, ...more.filter((c) => !cond.includes(c))];

/** Which rule a token follows when the caller doesn't say: a party token with a character sheet is a character. @param {Creature} t @returns {Rule} */
export const ruleOf = (t) => (t.k === 'p' && t.ch ? 'character' : 'creature');

/**
 * Hit points set to a number (and temporary HP, for a character). `lost` is what was asked for, before 0 HP stops it: the
 * blood on the map goes by it.
 * @param {Creature} t @param {{ hp: number, thp?: number, rule?: Rule, death?: Death }} to @returns {Outcome}
 */
export function setHp(t, { hp, thp, rule = ruleOf(t), death = {} }) {
  const was = t.hp;
  if (rule === 'character') {
    if (has(t, 'dead')) return { fields: {}, info: { rule, was, dead: true } };
    const now = Math.max(0, Math.min(t.hpMax || hp, Math.round(hp)));
    const up = now > 0 && was !== undefined && was <= 0;
    const awake = up ? without(t, 'unconscious') : t.cond || [];
    // falling drops it prone; one already down that the DM set upright stays as it is
    const cond = now > 0 || has(t, 'unconscious') ? awake : plus(awake, 'unconscious', 'prone');
    return {
      fields: {
        hp: now, cond, dn: now <= 0 ? 1 : 0, // dn: knocked down, for every screen (players get no HP)
        ...(thp !== undefined ? { thp: Math.max(0, Math.round(thp)) } : {}),
        ...(up ? { sh: { ...sheetState(t.sh), ds: [0, 0] } } : {}),
      },
      info: { rule, was },
    };
  }
  if (!(Number(t.hpMax) > 0)) return { fields: {}, info: { rule, was, lost: 0, died: false } };
  const now = Math.max(0, Math.min(Number(t.hpMax), Math.round(hp)));
  /** @type {Partial<Creature>} */
  const fields = { hp: now };
  if (now <= 0 && !has(t, 'dead')) Object.assign(fields, { cond: [...(t.cond || []), 'dead'] }, death);
  else if (now > 0 && has(t, 'dead') && !(Number(was) > 0)) fields.cond = without(t, 'dead');
  const known = Number.isFinite(was);
  return { fields, info: { rule, was, lost: known ? Number(was) - Math.round(hp) : 0, died: now <= 0 && !(Number(was) <= 0) } };
}

/**
 * The most hit points it can have, typed by the DM: one at full health (or new to HP) stays full. Nothing or 0 stops
 * tracking its HP.
 * @param {Creature} t @param {{ hpMax: number, death?: Death }} to @returns {Outcome}
 */
export function setMaxHp(t, { hpMax, death }) {
  const typed = { ...(t.exHp ? { exHp: undefined } : {}), ...(t.aid ? { aid: undefined } : {}), ...(t.mxd ? { mxd: undefined, mxk: undefined, cond: without(t, 'lifedrain') } : {}) }; // the number typed is the one it has now, exhausted or not
  if (!(hpMax > 0)) return { fields: { ...typed, hp: undefined, hpMax: undefined, cond: without(t, 'dead', 'lifedrain') }, info: {} };
  const full = !(Number(t.hpMax) > 0) || Number(t.hp) >= Number(t.hpMax);
  const sized = { ...t, ...typed, hpMax, hp: full ? hpMax : Math.min(Number(t.hp), hpMax) };
  const out = setHp(sized, { hp: sized.hp, rule: 'creature', death });
  return { fields: { hpMax, ...typed, ...out.fields }, info: out.info };
}

/**
 * Damage. Temporary HP goes first. A character's damage while down is a failed death save (two on a critical), and a
 * stable one starts its death saves again;
 * `past` is what was left after 0 HP (massive damage is the DM's call). The training dummy never falls: its damage adds up.
 * Death Ward: the first time it would drop to 0 it stays at 1, and the ward is gone (`warded`).
 * @param {Creature} t @param {{ amount: number, critical?: boolean, death?: Death }} hit @returns {Outcome}
 */
export function applyDamage(t, { amount, critical = false, death }) {
  if (t.aw > 0 && amount > 0) { // Arcane Ward is hurt first
    const soak = Math.min(t.aw, amount);
    const out = amount > soak ? applyDamage({ ...t, aw: 0 }, { amount: amount - soak, critical, death }) : { fields: {}, info: { rule: ruleOf(t), was: Number(t.hp), lost: 0, died: false } };
    return { fields: { aw: t.aw - soak, ...out.fields }, info: { ...out.info, soak } };
  }
  const up = Number(t.hp);
  if (has(t, 'dward') && up > 0 && Number(t.hpMax) > 0 && amount >= up + (t.thp || 0)) {
    const ward = removeCondition(t, { cond: 'dward' }).fields;
    return { fields: { ...ward, hp: 1, ...(t.thp ? { thp: 0 } : {}) }, info: { rule: ruleOf(t), was: up, lost: up - 1, died: false, warded: true } };
  }
  if (t.mon === 'dummy' && !(Number(t.hpMax) > 0)) {
    const counting = has(t, 'dmgtaken');
    const total = (counting ? t.dmgT || 0 : 0) + amount;
    return { fields: { dmgT: total, dmgL: amount, ...(counting ? {} : { cond: [...(t.cond || []), 'dmgtaken'] }) }, info: { rule: 'dummy', total } };
  }
  const rule = ruleOf(t);
  if (rule === 'creature') {
    const soaked = Number(t.hpMax) > 0 ? Math.min(t.thp || 0, amount) : 0;
    const out = setHp(t, { hp: Number(t.hp) - (amount - soaked), rule, death });
    return { fields: { ...(soaked ? { thp: (t.thp || 0) - soaked } : {}), ...out.fields }, info: out.info };
  }
  if (has(t, 'dead')) return setHp(t, { hp: 0, rule });
  const was = Number(t.hp);
  const thp = t.thp || 0;
  const left = applyHp({ hp: was, hpMax: Number(t.hpMax), thp }, -amount);
  const past = Math.max(0, amount - thp - Math.max(0, was || 0));
  const failed = was <= 0 && amount > thp ? (critical ? 2 : 1) : 0;
  let sh = t.sh;
  if (failed) {
    sh = sheetState(t.sh);
    sh.ds = sh.ds[0] >= 3 ? [0, failed] : [sh.ds[0], Math.min(3, sh.ds[1] + failed)];
  }
  const out = setHp({ ...t, sh }, { hp: left.hp, thp: left.thp, rule });
  return {
    fields: { ...(failed ? { sh } : {}), ...out.fields },
    info: { ...out.info, past, failed, failures: failed ? sh.ds[1] : 0, massive: left.hp <= 0 && Number(t.hpMax) > 0 && past >= Number(t.hpMax) },
  };
}

/**
 * Healing (`kind` 'heal'), temporary HP ('temp': the higher stays) or Aid ('max': max and current HP both go up, until its
 * marker 'aided' comes off; a second Aid adds only what is more than the first).
 * `gained` is what it really did.
 * @param {Creature} t @param {{ amount: number, kind?: 'heal' | 'temp' | 'max' }} by @returns {Outcome}
 */
export function applyHealing(t, { amount, kind = 'heal' }) {
  const rule = ruleOf(t);
  if (rule === 'character' && has(t, 'dead')) return { fields: {}, info: { rule, gained: 0, dead: true } };
  if (kind === 'max') amount = Math.max(0, amount - (t.aid || 0));
  if (kind === 'max' && !amount) return { fields: {}, info: { rule, gained: 0 } };
  const r = heal({ hp: Number(t.hp), hpMax: rule === 'character' ? Number(t.hpMax) : t.hpMax || Number(t.hp) + amount, thp: t.thp || 0 }, amount, kind);
  const info = { rule, gained: r.gained };
  if (rule === 'creature' && kind === 'temp') return { fields: { thp: r.thp }, info };
  const raised = kind === 'max' && Number.isFinite(r.hpMax) ? { hpMax: r.hpMax, aid: (t.aid || 0) + amount } : {};
  const out = setHp({ ...t, ...raised }, { hp: r.hp, rule, ...(rule === 'character' ? { thp: r.thp } : {}) });
  return { fields: { ...raised, ...out.fields, ...(kind === 'max' ? { cond: plus(out.fields.cond || t.cond || [], 'aided') } : {}) }, info };
}

/**
 * Its maximum hit points drop (a wraith's touch) by `amount`; it dies when none are left. `lasts`: a long rest doesn't give them back.
 * The marker 'lifedrain' says so on the token, and taking it off gives them back.
 * @param {Creature} t @param {{ amount: number, lasts?: boolean, death?: Death }} by @returns {Outcome}
 */
export function lowerMaxHp(t, { amount, lasts = false, death = {} }) {
  if (!(Number(t.hpMax) > 0) || !(amount > 0) || has(t, 'dead')) return { fields: {}, info: { lost: 0 } };
  const full = Number(t.hpMax) + (t.exHp || 0);
  const lost = Math.min(full, Math.round(amount));
  const max = full - lost > 0 ? exhaustedMax(t, full - lost) : { hpMax: 0, exHp: 0 };
  /** @type {Partial<Creature>} */
  const fields = { hpMax: max.hpMax, ...(t.exHp || max.exHp ? { exHp: max.exHp || undefined } : {}), hp: Math.min(Number(t.hp), max.hpMax), mxd: (t.mxd || 0) + lost, ...(lasts ? { mxk: (t.mxk || 0) + lost } : {}), cond: plus(t.cond || [], 'lifedrain') };
  if (max.hpMax <= 0) {
    // it dies outright; the number stays above 0 so its hit points are still tracked
    Object.assign(fields, { hpMax: 1, hp: 0, mxd: (t.mxd || 0) + lost - 1, cond: plus(fields.cond || [], 'dead') }, ruleOf(t) === 'character' ? { dn: 1 } : death);
  }
  return { fields, info: { lost, died: max.hpMax <= 0 } };
}
/**
 * What lowered its maximum hit points is over: all of it, or with `rest` what a long rest gives back.
 * @param {Creature} t @param {{ rest?: boolean }} [by] @returns {Outcome}
 */
export function restoreMaxHp(t, { rest = false } = {}) {
  const back = (t.mxd || 0) - (rest ? t.mxk || 0 : 0);
  if (!(back > 0)) return { fields: {}, info: { back: 0 } };
  const max = exhaustedMax(t, Number(t.hpMax) + (t.exHp || 0) + back);
  const left = (t.mxd || 0) - back;
  return {
    fields: { hpMax: max.hpMax, ...(t.exHp || max.exHp ? { exHp: max.exHp || undefined } : {}), mxd: left || undefined, mxk: left || undefined, ...(left ? {} : { cond: without(t, 'lifedrain') }) },
    info: { back },
  };
}

/** Aid is over: the maximum it raised drops again (its own, when it has another shape), and hit points over it are gone. @param {Creature} t @returns {Partial<Creature>} */
function aidOver(t) {
  /** @type {Partial<Creature>} */
  const fields = {};
  if (t.aid) {
    const max = exhaustedMax(t, Math.max(1, Number(t.hpMax) + (t.exHp || 0) - t.aid));
    Object.assign(fields, { aid: undefined, hpMax: max.hpMax, ...(t.exHp || max.exHp ? { exHp: max.exHp || undefined } : {}), hp: Math.min(Number(t.hp), max.hpMax) });
  }
  if (t.tf && t.tf.aid) {
    const { aid, ...tf } = t.tf;
    fields.tf = { ...tf, hpMax: Math.max(1, tf.hpMax - aid), hp: Math.min(tf.hp, Math.max(1, tf.hpMax - aid)) };
  }
  return fields;
}

/**
 * Exhaustion set to a level (0: none). Level 4 halves the maximum hit points until it drops again, level 6 is death.
 * @param {Creature} t @param {{ level: number, death?: Death }} to @returns {Outcome}
 */
export function setExhaustion(t, { level, death = {} }) {
  const was = exhaustionOf(t);
  const now = Math.max(0, Math.min(6, Math.round(level) || 0));
  /** @type {Partial<Creature>} */
  const fields = { exh: now || undefined };
  let cond = now ? plus(t.cond || [], 'exhaustion') : without(t, 'exhaustion');
  if (Number(t.hpMax) > 0 && was >= 4 !== now >= 4) {
    const max = exhaustedMax({ cond, exh: now }, Number(t.hpMax) + (t.exHp || 0));
    Object.assign(fields, { hpMax: max.hpMax, exHp: max.exHp || undefined, hp: Math.min(Number(t.hp), max.hpMax) });
  }
  if (now === 6 && !cond.includes('dead')) {
    cond = [...cond, 'dead'];
    Object.assign(fields, ruleOf(t) === 'character' ? { dn: 1 } : death);
  } else if (was === 6 && now < 6 && Number(t.hp) > 0) { // the DM went one too far
    cond = cond.filter((c) => c !== 'dead');
    if (ruleOf(t) === 'character') fields.dn = 0;
  }
  return { fields: { ...fields, cond }, info: { had: was > 0, level: now } };
}

/**
 * A condition or marker on. `until`: the game clock's second it ends at (left out: until removed, or as long as it
 * already had); `turn`: the turn that ends it first, in a fight. Exhaustion on an exhausted creature is one more level; the unconscious fall prone.
 * @param {Creature} t @param {{ cond: string, until?: number, turn?: import('../rules/turn-ends.js').TurnEnd }} add @returns {Outcome}
 */
export function addCondition(t, { cond, until, turn }) {
  const had = has(t, cond);
  const worse = cond === 'exhaustion' ? setExhaustion(t, { level: exhaustionOf(t) + 1 }) : null;
  const on = cond === 'unconscious' ? plus(t.cond || [], cond, 'prone') : [...(t.cond || []), cond];
  return {
    fields: { ...(worse ? worse.fields : had ? {} : { cond: on }), ...(until !== undefined ? { cdu: { ...(t.cdu || {}), [cond]: until } } : {}),
      ...(turn ? { cte: { ...(t.cte || {}), [cond]: turn } } : until !== undefined && t.cte && t.cte[cond] ? { cte: less(t.cte, cond) } : {}) },
    info: worse ? worse.info : { had },
  };
}

/**
 * A condition or marker off, with the time it had left. Exhaustion goes down one level. A character the DM says isn't
 * dead after all is down at 0 HP, with its death saves to make.
 * @param {Creature} t @param {{ cond: string }} off @returns {Outcome}
 */
export function removeCondition(t, { cond }) {
  const had = has(t, cond);
  /** @type {Partial<Creature>} */
  let fields = had ? { cond: without(t, cond) } : {};
  let info = { had };
  if (had && cond === 'exhaustion') ({ fields, info } = /** @type {any} */ (setExhaustion(t, { level: exhaustionOf(t) - 1 })));
  if (had && cond === 'dead' && ruleOf(t) === 'character') {
    if (Number(t.hp) > 0) fields.dn = 0;
    else Object.assign(fields, { cond: plus(without(t, 'dead'), 'unconscious', 'prone'), dn: 1, sh: { ...sheetState(t.sh), ds: [0, 0] } });
  }
  if (had && cond === 'lifedrain') fields = { ...fields, ...restoreMaxHp(t).fields };
  if (had && cond === 'aided') Object.assign(fields, aidOver(t));
  if (t.cdu && cond in t.cdu) fields.cdu = less(t.cdu, cond);
  if (t.cte && cond in t.cte) fields.cte = less(t.cte, cond);
  return { fields, info };
}

const STATS = ['hp', 'hpMax', 'thp', 'cond', 'sh', 'exh', 'exHp', 'aid'];
/**
 * What it has, replaced as given with no rule run: a stat block linked to it, another shape taken, a character's saved
 * play state, a rest. Only the fields given change.
 * @param {Creature} _t @param {{ stats: Partial<Creature> }} to @returns {Outcome}
 */
export const setStats = (_t, { stats }) => ({ fields: Object.fromEntries(Object.entries(stats).filter(([field]) => STATS.includes(field))), info: {} });
