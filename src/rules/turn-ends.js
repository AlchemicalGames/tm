// @ts-check
// Conditions that end with a turn ("until the end of its next turn"), counted in turns and not on the clock. A token
// keeps them in `cte`: { condition: { who, at, skip } }, `who` the token whose turn ends it. The clock's end (`cdu`)
// stays beside it, for when there is no fight, or `who` has left it. Pure.

/**
 * @typedef {{ who: string, at: 'start' | 'end', skip?: number }} TurnEnd skip: `who` is having its turn now and "next" means the one after
 * @typedef {{ id: string, nm?: string, cond?: string[], cte?: Record<string, TurnEnd>, [field: string]: any }} Token
 */

/** What a slot's condition can say (its `till`). Left out: the end of your next turn, "you" being the one who caused it. */
export const TILLS = ['end of its next turn', 'start of your next turn', 'start of its next turn'];
/** Seconds of a condition that lasts one turn: those are counted in turns. */
export const ONE_TURN = 6;

/**
 * When a one-turn condition ends.
 * @param {string} till one of TILLS, or ''
 * @param {string} its the creature that has it
 * @param {string} your who caused it ('' when nobody did: its own turn counts then)
 * @param {string} now the token whose turn it is ('' outside a fight)
 * @returns {TurnEnd}
 */
export function turnEnd(till, its, your, now) {
  const who = /\bits\b/.test(till) || !your ? its : your;
  const at = till.startsWith('start') ? 'start' : 'end';
  return { who, at, ...(at === 'end' && who === now ? { skip: 1 } : {}) };
}

/**
 * What a turn's start or end does to a creature's conditions: those that end now, and those that only had this one to sit out.
 * @param {Token} t @param {string} who @param {'start' | 'end'} at @returns {{ over: string[], next: string[] }}
 */
export function atTurn(t, who, at) {
  /** @type {{ over: string[], next: string[] }} */
  const out = { over: [], next: [] };
  for (const [c, e] of Object.entries(t.cte || {})) {
    if (e.who !== who || e.at !== at || !(t.cond || []).includes(c)) continue;
    (e.skip ? out.next : out.over).push(c);
  }
  return out;
}

/** Do turns end this condition now, and not the clock? @param {Token} t @param {string} c @param {{ started?: boolean, ord?: { id: string }[] } | null | undefined} turns */
export function turnCounts(t, c, turns) {
  const e = t.cte && t.cte[c];
  return !!(e && turns && turns.started && (turns.ord || []).some((o) => o.id === e.who));
}

/** "until the end of Grak's next turn". @param {TurnEnd} e @param {Token} t whose condition it is @param {Token | null | undefined} who */
export function untilWords(e, t, who) {
  const whose = e.who === t.id ? 'its' : who && who.nm ? `${who.nm}’s` : 'the other creature’s';
  return `until the ${e.at} of ${whose} next turn`;
}
