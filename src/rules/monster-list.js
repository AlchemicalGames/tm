// The table's monster list: every SRD monster's stat block, the training dummy and the DM's book monsters, and finding one by
// name or for a token. Small on purpose: the TV and players' pages carry this file from the start, so reading and adding to
// the list are in srd/load-monsters.js, which comes with the data the first time a monster is needed. (The Bestiary and Rules
// pages use that file directly: importing this one there too would split it off into a download of its own.)

/** `data`: { m: stat blocks by key, i: silhouettes (icon paths, 512 box) }, `names`: lower-case name → key; null until loaded. */
export const MONSTERS = { data: null, names: null };

const loader = () => import('./srd/load-monsters.js');
let loading = null;
/** Fetch and unpack the list once: a promise of its data, or of null when it couldn't be read. */
export function loadMonsters() {
  return (loading ||= loader().then((L) => L.readMonsters()).then((read) => Object.assign(MONSTERS, read).data)
    .catch((e) => (console.error('monster data', e), null)));
}

/** Add the DM's book monsters (his library's monsters/books.monsters.json): a promise of how many were new. */
export async function joinMonsters(more) {
  await loadMonsters();
  return MONSTERS.data ? (await loader()).joinMonsters(MONSTERS, more) : 0;
}

/** A creature's name without its number, lower case: "Goblin 3" → "goblin". */
export const monBase = (n) => String(n || '').trim().replace(/\s+\d+$/, '').toLowerCase();
/** The key of the monster with this name (its number ignored), or null. */
export const monFind = (n) => (MONSTERS.names && (MONSTERS.names.get(String(n || '').trim().toLowerCase()) || MONSTERS.names.get(monBase(n)))) || null;
/** The key of the monster a token is: the one it was given (`mon`, '-' for none), else by its name; null for a player. */
export function monKeyOf(t) {
  if (!t || t.k === 'p' || t.mon === '-' || !MONSTERS.data) return null;
  return t.mon && MONSTERS.data.m[t.mon] ? t.mon : monFind(t.nm);
}
/** A token's stat block, or null. */
export const monOf = (t) => {
  const k = monKeyOf(t);
  return k ? MONSTERS.data.m[k] : null;
};
