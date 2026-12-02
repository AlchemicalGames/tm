// Group rolls (TM0.8): the DM asks for a roll ("Dexterity saving throw") from creatures he picks. No DC is entered and
// nobody sees pass/fail: the board shows each total. It stays up until the DM locks it in (any time, even before
// everyone has rolled; anyone who hasn't rolled is then "Not included"). Pure functions on a plain object.

/** who: [{id, nm, col, k}] */
export function newGroup(id, label, who) {
  return {
    id: String(id),
    label: String(label || 'Group roll').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Group roll',
    who: who.slice(0, 12).map((w) => ({ id: String(w.id), nm: String(w.nm || '').slice(0, 40), col: w.col || null, k: w.k || 'p', ...(w.pat ? { pat: String(w.pat).slice(0, 12) } : {}) })),
    r: {},
    out: {},
    rolling: {},
    locked: false,
  };
}
export const inGroup = (G, id) => !!G && G.who.some((w) => w.id === id);
/** May `id` roll in this group now? */
export const canRoll = (G, id) => !!G && !G.locked && inGroup(G, id) && !G.r[id] && !G.out[id] && !G.rolling[id];
/** A roll for the group started (its result arrives with the animation). */
export function markRolling(G, id) {
  if (canRoll(G, id)) G.rolling[id] = 1;
}
/** n: the die (20), nat: the kept d20, tot: the total. */
export function groupResult(G, id, n, nat, tot) {
  if (!G || G.locked || !inGroup(G, id) || G.out[id]) return false;
  delete G.rolling[id];
  G.r[id] = { n, nat, tot };
  return true;
}
/** "Leave out who hasn't rolled". */
export function leaveOut(G) {
  for (const w of G.who) if (!G.r[w.id] && !G.rolling[w.id]) G.out[w.id] = 1;
}
/** Lock in: anyone without a result is not included. */
export function lockGroup(G) {
  for (const w of G.who) if (!G.r[w.id]) G.out[w.id] = 1;
  G.rolling = {};
  G.locked = true;
}
export const rolledCount = (G) => G.who.filter((w) => G.r[w.id]).length;
export const includedCount = (G) => G.who.filter((w) => !G.out[w.id]).length;
