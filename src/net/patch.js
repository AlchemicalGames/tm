// Snapshot, then patches: a remote screen gets the whole (filtered) table state once, then only what changed.
//
// A patch lists the top-level fields that changed (set / del) and, for the lists whose entries carry an id
// (tokens, spell areas, marks), the entries that changed, the ids that went and the new order if it changed.
// The receiver applies patches in sequence; a gap in the numbers means it missed one and asks for a snapshot.
// v63 sent the whole state to every player on every change.

import { PROTOCOL } from './schema.js';

/** Is this scene message from a table that speaks another version of the contract? (In other messages `v` is something else.) */
export const otherVersion = (m) => ['map', 'snap', 'patch'].includes(m.t) && m.v !== undefined && m.v !== PROTOCOL;

/** Lists diffed entry by entry (every entry has a string `id`). */
export const ID_LISTS = ['tokens', 'tpls', 'scars'];

const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
const byId = (list) => new Map(list.map((entry) => [entry.id, entry]));
const hasIds = (list) => Array.isArray(list) && list.every((entry) => entry && typeof entry.id === 'string');

function diffList(before, after) {
  const old = byId(before);
  const set = [];
  for (const entry of after) if (!old.has(entry.id) || !same(old.get(entry.id), entry)) set.push(entry);
  const now = new Set(after.map((entry) => entry.id));
  const del = before.filter((entry) => !now.has(entry.id)).map((entry) => entry.id);
  const kept = before.filter((entry) => now.has(entry.id)).map((entry) => entry.id);
  const added = after.map((entry) => entry.id);
  // the order matters (tokens draw in list order): send it when it isn't "the old order with new ones at the end"
  const expected = [...kept, ...set.filter((entry) => !old.has(entry.id)).map((entry) => entry.id)];
  const out = {};
  if (set.length) out.set = set;
  if (del.length) out.del = del;
  if (!same(expected, added)) out.ord = added;
  return Object.keys(out).length ? out : null;
}

/** What changed from `before` to `after` (both plain state objects), or null if nothing did. */
export function diffState(before, after) {
  const set = {};
  const del = [];
  const lists = {};
  for (const key of Object.keys(after)) {
    if (ID_LISTS.includes(key) && hasIds(before[key]) && hasIds(after[key])) {
      const d = diffList(before[key], after[key]);
      if (d) lists[key] = d;
    } else if (!(key in before) || !same(before[key], after[key])) set[key] = after[key];
  }
  for (const key of Object.keys(before)) if (!(key in after)) del.push(key);
  const patch = {};
  if (Object.keys(set).length) patch.set = set;
  if (del.length) patch.del = del;
  if (Object.keys(lists).length) patch.lists = lists;
  return Object.keys(patch).length ? patch : null;
}

/** The state after applying `patch` to `before` (neither is changed). */
export function applyPatch(before, patch) {
  const after = { ...before, ...(patch.set || {}) };
  for (const key of patch.del || []) delete after[key];
  for (const [key, d] of Object.entries(patch.lists || {})) {
    if (!Object.hasOwn(before, key) && !Array.isArray(after[key])) after[key] = [];
    const list = new Map((after[key] || []).map((entry) => [entry.id, entry]));
    for (const id of d.del || []) list.delete(id);
    const order = [...list.keys()];
    for (const entry of d.set || []) {
      if (!list.has(entry.id)) order.push(entry.id);
      list.set(entry.id, entry);
    }
    after[key] = (d.ord || order).filter((id) => list.has(id)).map((id) => list.get(id));
  }
  return after;
}

/**
 * The sending side for one screen: `next(state)` returns the message to send ({t:'snap'} the first time or after
 * reset(), {t:'patch'} after that, or null when nothing changed).
 */
export function createSender() {
  let last = null;
  let seq = 0;
  return {
    next(live) {
      // a copy: the table changes its tokens and lists in place, so the next state must be compared with what was sent
      const state = JSON.parse(JSON.stringify(live));
      if (!last) {
        last = state;
        seq++;
        return { t: 'snap', v: PROTOCOL, seq, s: state };
      }
      const d = diffState(last, state);
      if (!d) return null;
      last = state;
      seq++;
      return { t: 'patch', v: PROTOCOL, seq, d };
    },
    /** The screen missed something (or just joined): the next message is a full snapshot. */
    reset() {
      last = null;
    },
  };
}

/**
 * The receiving side: `take(message)` returns the full state after a snap or patch, or null when a patch can't be
 * applied (a gap in the numbers, or no snapshot yet); then the screen asks for a snapshot.
 */
export function createReceiver() {
  let state = null;
  let seq = 0;
  return {
    take(m) {
      if (m.t === 'snap') {
        state = m.s;
        seq = m.seq;
        return state;
      }
      if (!state || m.seq !== seq + 1) {
        state = null;
        return null;
      }
      state = applyPatch(state, m.d);
      seq = m.seq;
      return state;
    },
    current: () => state,
  };
}
