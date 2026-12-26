// @ts-check
// "The first time on a turn": what already happened to a creature this turn. In a fight a turn is a round and whose turn it
// is; outside one it is the last six seconds. Pure.

/**
 * @typedef {{ on?: boolean, started?: boolean, round?: number, pos?: number, ord?: { id: string }[] }} Fight
 * @typedef {{ clock: number, real: number }} Moment the game's clock (seconds) and the real one (ms)
 */
export const SIX = 6;

/** The turn it is, or, with `ended`, the one of that creature that has just ended: 'round:id', or '' outside a fight. @param {Fight | null | undefined} CB @param {string} [ended] */
export function turnOf(CB, ended = '') {
  const ord = (CB && CB.ord) || [];
  const at = (CB && CB.pos) || 0;
  if (!CB || !CB.on || !CB.started || !ord[at]) return '';
  if (!ended) return `${CB.round}:${ord[at].id}`;
  const i = ord.findIndex((o) => o.id === ended);
  return `${(CB.round || 0) - (i > at ? 1 : 0)}:${ended}`; // the last of a round ends as the next begins
}
/**
 * May it happen (again) now? Then it is noted in `marks` (key → when).
 * @param {Record<string, string>} marks @param {string} key @param {string} turn turnOf's @param {Moment} at
 */
export function firstTime(marks, key, turn, at) {
  const was = String(marks[key] || '');
  if (turn ? was === turn : lately(was, at)) return false;
  marks[key] = turn || `~${Math.round(at.clock)}:${Math.round(at.real)}`;
  return true;
}
/** Outside a fight: less than six seconds ago, by both clocks. @param {string} was @param {Moment} at */
function lately(was, at) {
  if (was[0] !== '~') return false;
  const [clock, real] = was.slice(1).split(':').map(Number);
  return Math.abs(at.clock - clock) < SIX && Math.abs(at.real - real) < SIX * 1000;
}
