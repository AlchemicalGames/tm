// @ts-check
// The initiative queue: who is in it, whose turn it is, and what each change does to it. Pure: every function gives back a
// new queue. Random numbers come in through `dice`.
//
// `ord` is the queue, `pos` the one whose turn it is; `wait` holds hidden monsters that rolled but aren't seen yet, and
// `need` the party tokens whose roll hasn't come in. Ties are settled once, by `tb`.

/**
 * @typedef {{ id: string, init: number, tb: number }} Entry
 * @typedef {{ on: boolean, started: boolean, round: number, ord: Entry[], pos: number, wait: Entry[], need: string[] }} Turns
 * @typedef {{ id: string, party: boolean, dead: boolean, here: boolean, seen: boolean, hidden?: boolean, mod?: number }} Fighter a token as the queue sees it: `here` on
 *   the level being played (or with a player behind it), `seen` by the players, `hidden` by the DM, `mod` what it adds to its roll (Dexterity)
 * @typedef {{ roll: () => number, tie: () => number }} Dice
 */

/** @returns {Turns} */
export const noCombat = () => ({ on: false, started: false, round: 1, ord: [], pos: 0, wait: [], need: [] });

/** Highest first. @param {Entry} a @param {Entry} b */
export const byInitiative = (a, b) => b.init - a.init || b.tb - a.tb;

/** @param {Turns} q @returns {Turns} */
export const begin = (q) => ({ ...q, started: true, ord: [...q.ord].sort(byInitiative), pos: 0, round: 1 });

/** Where its number belongs; whoever's turn it is keeps it. @param {Turns} q @param {Entry} e @returns {Turns} */
export function insert(q, e) {
  const ord = [...q.ord];
  if (!q.started) return { ...q, ord: [...ord, e] };
  const found = ord.findIndex((o) => byInitiative(e, o) < 0);
  const at = found < 0 ? ord.length : found;
  ord.splice(at, 0, e);
  return { ...q, ord, pos: ord.length > 1 && at <= q.pos ? q.pos + 1 : q.pos };
}

/**
 * The turn goes to place `at`, or on from there past the dead characters (`out`: they keep their place, for when they are
 * revived). Past the end a new round begins, and numbers changed in the last one count.
 * @param {Turns} q @param {number} at @param {string[]} out @returns {Turns}
 */
function turnTo(q, at, out) {
  let { ord, round } = q;
  const nobody = ord.every((e) => out.includes(e.id));
  for (let pos = at; ; pos++) {
    if (pos >= ord.length) {
      pos = 0;
      round++;
      ord = [...ord].sort(byInitiative);
    }
    if (nobody || !out.includes(ord[pos].id)) return { ...q, ord, round, pos };
  }
}

/**
 * The queue brought in step with the map: gone tokens and dead monsters leave, those the DM hides again wait, new monsters
 * roll, new party tokens are asked, hidden ones join once seen. It begins when nobody's roll is missing.
 * @param {Turns} q @param {Fighter[]} fighters @param {Dice} dice @returns {Turns}
 */
export function sync(q, fighters, dice) {
  if (!q.on) return q;
  const by = new Map(fighters.map((f) => [f.id, f]));
  /** @param {string} id */
  const gone = (id) => {
    const f = by.get(id);
    return !f || (!f.party && f.dead);
  };
  /** @param {string} id */
  const hidden = (id) => {
    const f = by.get(id);
    return !!f && !f.party && !!f.hidden && !gone(id);
  };
  /** @param {string} id */
  const leaves = (id) => gone(id) || hidden(id);
  const pos = q.pos - q.ord.slice(0, q.pos).filter((e) => leaves(e.id)).length;
  let next = { ...q, pos, ord: q.ord.filter((e) => !leaves(e.id)), wait: [...q.wait.filter((e) => !gone(e.id)), ...q.ord.filter((e) => hidden(e.id))], need: q.need.filter((id) => by.has(id)) };
  // whoever's turn it was has left: the next one's
  if (q.started && next.ord.length && q.ord[q.pos] && leaves(q.ord[q.pos].id)) next = turnTo(next, pos, fighters.filter((f) => f.party && f.dead).map((f) => f.id));
  else if (pos >= next.ord.length) next.pos = 0;
  const tracked = new Set([...next.ord, ...next.wait].map((e) => e.id).concat(next.need));
  for (const f of fighters) {
    if (tracked.has(f.id) || f.dead || !f.here) continue;
    if (f.party) next.need.push(f.id);
    else {
      const e = { id: f.id, init: dice.roll() + (f.mod || 0), tb: dice.tie() };
      if (f.seen) next = insert(next, e);
      else next.wait.push(e);
    }
  }
  for (const e of [...next.wait]) {
    const f = by.get(e.id);
    if (f && f.seen) next = insert({ ...next, wait: next.wait.filter((o) => o !== e) }, e);
  }
  return !next.started && !next.need.length ? begin(next) : next;
}

/** Combat starts: monsters roll, party tokens are asked. @param {Fighter[]} fighters @param {Dice} dice */
export const start = (fighters, dice) => sync({ ...noCombat(), on: true }, fighters, dice);

/** A party token's roll came in (only while it's being waited for). @param {Turns} q @param {string} id @param {number} value @param {Dice} dice @returns {Turns} */
export function rolled(q, id, value, dice) {
  if (!q.on || !q.need.includes(id) || !Number.isFinite(+value)) return q;
  const init = Math.max(-10, Math.min(60, Math.round(+value)));
  const next = insert({ ...q, need: q.need.filter((n) => n !== id) }, { id, init, tb: dice.tie() });
  return !next.started && !next.need.length ? begin(next) : next;
}

/**
 * A number put right by the DM, or a turn delayed. Whoever's turn it is keeps it, unless their own number goes down: then
 * the next one goes and they follow in their new place. Up on their own turn, the new place counts from the next round, so
 * that nobody goes twice. @param {Turns} q @param {string} id @param {any} value @returns {Turns}
 */
export function changeInitiative(q, id, value) {
  if (value === '' || value === null || !Number.isFinite(+value)) return q;
  const init = Math.max(-10, Math.min(60, Math.round(+value)));
  /** @param {Entry[]} list */
  const put = (list) => list.map((e) => (e.id === id ? { ...e, init } : e));
  if (q.wait.some((e) => e.id === id)) return { ...q, wait: put(q.wait) };
  const at = q.ord.findIndex((e) => e.id === id);
  if (at < 0) return q;
  const current = q.started && at === q.pos;
  if (!q.started || (current && init >= q.ord[at].init)) return { ...q, ord: put(q.ord) };
  const rest = q.ord.filter((e) => e.id !== id);
  const e = { ...q.ord[at], init };
  const found = rest.findIndex((o) => byInitiative(e, o) < 0);
  const to = found < 0 ? rest.length : found;
  const ord = [...rest.slice(0, to), e, ...rest.slice(to)];
  if (current) return { ...q, ord };
  return { ...q, ord, pos: ord.findIndex((o) => o.id === q.ord[q.pos].id) };
}

/**
 * The next one's turn. `id`: only if it is this token's turn now (a player ending their own); `out`: the dead characters.
 * @param {Turns} q @param {string} [id] @param {string[]} [out] @returns {Turns}
 */
export function nextTurn(q, id, out = []) {
  if (!q.started || !q.ord.length || (id !== undefined && (q.ord[q.pos] || {}).id !== id)) return q;
  return turnTo(q, q.pos + 1, out);
}

/** A saved queue, without the tokens that aren't there any more. @param {any} saved @param {string[]} ids @returns {Turns} */
export function restored(saved, ids) {
  if (!saved || !saved.on) return noCombat();
  /** @param {Entry} e */
  const ok = (e) => e && ids.includes(e.id) && Number.isFinite(e.init);
  const ord = (saved.ord || []).filter(ok);
  const pos = Math.max(0, +saved.pos || 0);
  return { on: true, started: !!saved.started, round: Math.max(1, +saved.round || 1), ord, pos: pos >= ord.length ? 0 : pos, wait: (saved.wait || []).filter(ok), need: (saved.need || []).filter((/** @type {string} */ id) => ids.includes(id)) };
}
