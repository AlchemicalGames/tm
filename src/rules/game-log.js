// The game log (TM0.8): rolls, group roll results, spells, conditions, movement, doors and other actions.
// The DM table keeps the full log; players get only what they may see (never secret DM rolls). Pure functions.

export const LOG_MAX = 300;
export const LOG_SEND = 150;

export const KINDS = [['all', 'All'], ['roll', 'Rolls'], ['attack', 'Attacks'], ['spell', 'Spells'], ['condition', 'Conditions'], ['move', 'Movement'], ['talk', 'Speech']];

/**
 * A log entry. who: {id, nm, k ('p' player, 'm' monster, 'n' NPC, 'dm'), col}; text: [[text, bold], …];
 * sub: a short line under it (or a roll: {dice, res, drop, bonus}); res: the total (rolls), tm: game seconds, round: 0 out of combat.
 * secret: only the DM sees it. Text is plain text: the screens escape it.
 */
export function makeEntry({ id, kind = 'other', who, text, sub = '', roll = null, res = null, tm = 0, round = 0, secret = false, mine = '' }) {
  return {
    id: String(id),
    kind,
    who: { id: String(who.id || ''), nm: String(who.nm || '').slice(0, 40), k: who.k || 'm', col: who.col || null },
    text: text.map(([t, b]) => [String(t).slice(0, 120), b ? 1 : 0]),
    sub: String(sub).slice(0, 160),
    roll,
    res: Number.isFinite(res) ? res : null,
    tm,
    round,
    secret: !!secret,
    mine: String(mine || ''),
  };
}

/** Add to the newest end and keep at most LOG_MAX. Returns the list. */
export function addEntry(list, e) {
  const at = list.findIndex((q) => q.id === e.id);
  if (at >= 0) list[at] = e;
  else list.push(e);
  if (list.length > LOG_MAX) list.splice(0, list.length - LOG_MAX);
  return list;
}

/** What players may see, in the words they may read (`pl`: where those aren't the DM's). */
export const forPlayers = (list) => list.filter((e) => !e.secret).map(({ pl, ...e }) => (pl ? { ...e, ...pl } : e));

/**
 * Filter for the log panel. kind: 'all' or a kind; who: 'all', 'me', 'enemy', 'dm' or a creature id. me: the viewer's id.
 */
export function filterLog(list, { kind = 'all', who = 'all', me = '' } = {}) {
  return list.filter((e) => {
    if (kind !== 'all' && e.kind !== kind) return false;
    if (who === 'all') return true;
    if (who === 'me') return !!me && (e.who.id === me || e.mine === me);
    if (who === 'enemy') return e.who.k === 'm' || e.who.k === 'n';
    if (who === 'dm') return e.who.k === 'dm';
    return e.who.id === who;
  });
}

/** Newest first, in groups by round: [{round, items}] ("Round 4", …, "Exploring" for round 0). */
export function groupByRound(list) {
  const out = [];
  for (let i = list.length - 1; i >= 0; i--) {
    const e = list[i];
    const last = out[out.length - 1];
    if (last && last.round === e.round) last.items.push(e);
    else out.push({ round: e.round, items: [e] });
  }
  return out;
}
