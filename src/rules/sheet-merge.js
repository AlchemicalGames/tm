// Two screens changing one sheet at once (the player's page and the DM's table): what goes to the table is what changed,
// never the whole sheet, so each side's change is kept. Counters go as "one more" or "one less", lists as what was put on
// or taken off, the coins as how many came or went. Pure.
import { COINS, sheetState } from './sheet-state.js';

const FLAGS = ['a', 'b', 'r', 'sg']; // used or not: the value itself
const COUNTS = ['x', 'ft', 'ps', 'hd', 'dsh'];
const MAPS = ['sl', 'rs', 'hk', 'iu', 'as', 'qn', 'dy', 'th'];
const LISTS = ['gx', 'eq', 'ax', 'axw'];
const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);

/** What is in `a` and not in `b`, counting repeats (two potions, one left: one). */
function less(a, b) {
  const rest = [...b];
  return a.filter((v) => {
    const i = rest.indexOf(v);
    if (i >= 0) rest.splice(i, 1);
    return i < 0;
  });
}
/**
 * What changed between two states of a sheet: { set, add, list, coins }, each only when it has something.
 * `given`: the counters put to their new value whatever they were (Action Surge gives the action back even when this
 * page hadn't heard yet that it was spent). `purse`: the coins the sheet came with, while none are in its state.
 */
export function sheetChange(was, now, { given = [], purse = null } = {}) {
  const a = sheetState(was);
  const b = sheetState(now);
  const set = {};
  const add = {};
  const list = {};
  for (const k of FLAGS) if ((a[k] || 0) !== (b[k] || 0) || given.includes(k)) set[k] = b[k] || 0;
  if ((a.rd || '') !== (b.rd || '')) set.rd = b.rd || '';
  if (!same(a.ds, b.ds)) set.ds = b.ds;
  for (const k of COUNTS) if (given.includes(k)) set[k] = b[k]; else if (a[k] !== b[k]) add[k] = b[k] - a[k];
  for (const k of MAPS) {
    const x = a[k] || {};
    const y = b[k] || {};
    const d = {};
    for (const i of new Set([...Object.keys(x), ...Object.keys(y)])) {
      if (x[i] === y[i]) continue;
      // a count set by hand means something else than none being set: there is nothing to count from
      if (k === 'qn' && (!(i in x) || !(i in y))) d[i] = [i in y ? y[i] : null];
      else d[i] = (y[i] || 0) - (x[i] || 0);
    }
    if (Object.keys(d).length) add[k] = d;
  }
  for (const k of LISTS) {
    if (same(a[k], b[k])) continue;
    if (!a[k] || !b[k]) list[k] = { all: b[k] || null };
    else list[k] = { on: less(b[k], a[k]), off: less(a[k], b[k]) };
  }
  const out = {};
  if (Object.keys(set).length) out.set = set;
  if (Object.keys(add).length) out.add = add;
  if (Object.keys(list).length) out.list = list;
  if (b.coins && !same(a.coins, b.coins)) {
    const from = a.coins || purse || {};
    const d = {};
    for (const c of COINS) if (b.coins[c] !== (from[c] || 0)) d[c] = b.coins[c] - (from[c] || 0);
    if (Object.keys(d).length) out.coins = d;
  }
  return out;
}
const count = (v) => (Number.isFinite(v) ? Math.round(v) : 0);
/** A sheet with a change put on it: { sh, short } (`short`: there weren't enough coins any more, so the coins stay). */
export function changeSheet(sh, d, { purse = null } = {}) {
  const out = sheetState(sh);
  const part = (/** @type {any} */ v) => (v && typeof v === 'object' ? v : {});
  const set = part(d && d.set);
  const add = part(d && d.add);
  const list = part(d && d.list);
  for (const k of [...FLAGS, ...COUNTS, 'rd', 'ds']) if (k in set) out[k] = set[k];
  for (const k of COUNTS) if (k in add) out[k] = Math.max(0, out[k] + count(add[k]));
  for (const k of MAPS) {
    if (!add[k]) continue;
    const m = { ...(out[k] || {}) };
    for (const [i, v] of Object.entries(part(add[k]))) {
      if (Array.isArray(v)) {
        if (v[0] === null) delete m[i];
        else m[i] = v[0];
      } else if (k !== 'qn' || i in m) m[i] = Math.max(0, (m[i] || 0) + count(v));
    }
    out[k] = m;
  }
  for (const k of LISTS) {
    if (!list[k]) continue;
    const { all, on, off } = part(list[k]);
    if (all !== undefined && (!all || !out[k])) out[k] = all || undefined;
    else out[k] = [...less(out[k] || [], Array.isArray(off) ? off : []), ...(Array.isArray(on || all) ? on || all : [])];
  }
  let short = false;
  if (d && d.coins) {
    const have = out.coins || purse || {};
    const next = Object.fromEntries(COINS.map((c) => [c, (have[c] || 0) + count(d.coins[c])]));
    short = COINS.some((c) => next[c] < 0);
    if (!short) out.coins = next;
  }
  return { sh: sheetState(out), short };
}

const plain = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
/**
 * A character edited on one screen while it changed on another: the fields this edit changed (against the copy it was
 * opened with) go on the character as it is now; everything else stays as it is now.
 */
export function mergeEdit(opened, saved, now) {
  const out = { ...now };
  for (const k of new Set([...Object.keys(opened), ...Object.keys(saved)])) {
    if (same(opened[k], saved[k])) continue;
    if (!(k in saved)) delete out[k];
    else out[k] = plain(opened[k]) && plain(saved[k]) && plain(now[k]) ? mergeEdit(opened[k], saved[k], now[k]) : saved[k];
  }
  return out;
}
