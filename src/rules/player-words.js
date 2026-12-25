// @ts-check
// The words a player may read. The DM table writes names and actions as he knows them; before any of it goes to a player, the
// names of creatures the players can't see become "a creature", and what only the DM needs of an action's name ("Recharge 5–6",
// "Costs 2 Actions") goes. Pure: the plug-ins' way in is play/names.js, the scene's is apps/table/seen-by-players.js.

/** The keys of a message whose words are read by people; the rest are ids, kinds and numbers. */
const SAID = new Set(['m', 'nm', 'why', 'label', 'act', 'by', 'sub', 'sn', 'text']);
const DM_ONLY = /\s*\((?:recharges?\b[^)]*|costs? \d+ actions?|\d+\/day[^)]*)\)/gi;


/**
 * @param {{ nm?: string }[]} tokens every creature on the table
 * @param {(t: any) => boolean} seen may the players know this one?
 * @returns {(text: string) => string}
 */
export function playerWords(tokens, seen) {
  const shown = new Set();
  const hidden = new Set();
  for (const t of tokens) {
    const nm = String(t.nm || '').trim();
    if (nm) (seen(t) ? shown : hidden).add(nm);
  }
  for (const nm of shown) hidden.delete(nm); // one of that name is in plain sight
  if (!hidden.size) return (text) => text.replace(DM_ONLY, '');
  // the names they know are looked for too, so "Goblin 2" isn't read as the hidden "Goblin"
  const names = [...hidden, ...shown].sort((a, b) => b.length - a.length).map((nm) => nm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const any = new RegExp(`(?<![\\p{L}\\p{N}])(?:${names.join('|')})(?![\\p{L}\\p{N}])`, 'gu');
  return (text) => text.replace(any, (nm, /** @type {number} */ at) => (shown.has(nm) ? nm : at ? 'a creature' : 'A creature')).replace(DM_ONLY, '');
}
/**
 * A message, a roll or a log entry with every word in it put through `say`.
 * @template T
 * @param {T} m
 * @param {(text: string) => string} say
 * @returns {T}
 */
export function saidTo(m, say) {
  /** @param {any} o @param {string} key @returns {any} */
  const walk = (o, key) => {
    if (typeof o === 'string') return SAID.has(key) ? say(o) : o;
    if (Array.isArray(o)) return key === 'text' ? o.map((x) => (Array.isArray(x) ? [say(String(x[0])), ...x.slice(1)] : walk(x, key))) : key === 'bonus' ? o.map((b) => ({ ...b, k: say(String(b.k || '')) })) : o.map((x) => walk(x, typeof x === 'object' ? '' : key));
    if (o && typeof o === 'object') return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, walk(v, k)]));
    return o;
  };
  return walk(m, '');
}
