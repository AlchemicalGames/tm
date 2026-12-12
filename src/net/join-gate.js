// TM1.20.0 (A): the join gate's rules, as pure functions (the DM table's remote/host-gate.js uses them).
export const BLOCK_AFTER = 3; // the third Turn away blocks that browser

/** One more Turn away for this browser: { counts (a new object), n, block (true on the third) }. */
export function addTurnAway(counts, pid) {
  const n = ((counts && +counts[pid]) || 0) + 1;
  return { counts: { ...(counts || {}), [pid]: n }, n, block: n >= BLOCK_AFTER };
}
/** A blocklist row: the name they gave, their character, when, and the browser's random ID. */
export const blockEntry = (pid, name, ch = '', at = Date.now()) => ({ id: String(pid), name: String(name || 'Player').slice(0, 40), ch: String(ch || '').slice(0, 80), at });
export const isBlocked = (list, pid) => Array.isArray(list) && list.some((b) => b && b.id === pid);
export const unblock = (list, pid) => (Array.isArray(list) ? list.filter((b) => b && b.id !== pid) : []);
