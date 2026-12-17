// @ts-check
// the DM's private rules from his library (moved out of dm.js): the book slots, the book features and the
// rules rows each player gets for their own spells and features. Never part of the app's data.
import { board, library } from '../table-api.js';
import { B, BAR } from './bar-state.js';
import { norm } from '../../rules/features.js';
import { setBookSlots, loadSlots, setBookFeatures, setBookMonsterSlots } from '../../rules/srd/load.js';
import { rowOf } from '../../rules/blocks/row.js';
import { sendSheet } from './dm.js';
import { loadArmoury, startWear } from './armoury-dm.js';

/** The DM's private rules once they are read: `rows` (name → row) and `features` (the book features file). */
export const RULES = { rows: null, features: null };
/**
 * The rules from the DM's own books — the maps repo's private rules/ folder (one JSON file per book:
 * mechanics and our own one-line descriptions, never the books' text) — read once into RULES.rows (name → row) for
 * the DM’s table only. It is never part of the app or its build: it only ever comes from his private repo.
 */
export async function loadRules() {
  const gh = library.github;
  loadArmoury(gh).then(() => (startWear(), BAR.redraw && BAR.redraw())).catch((e) => console.error('armoury', e));
  if (!gh || !gh.connected() || !gh.listDocs) return;
  try {
    const map = new Map();
    // the book slots (slots/books.slots.json, made from rules/ by tools/make-book-slots.mjs) win; each gives
    // the row the bar reads, carrying the slot. rules/*.json is read only when there are no book slots yet.
    const books = await bookSlots(gh);
    setBookSlots(books);
    // the book features (feats, maneuvers, subclass features, race traits) in their own private file
    const feats = await bookSlots(gh, 'books-features.slots.json');
    RULES.features = feats;
    const fp = setBookFeatures(feats);
    if (fp) fp.then(() => BAR.redraw && BAR.redraw()).catch(() => {});
    // the book monsters (the picker, the search, stat cards) and their actions as slots
    bookMonsters(gh).catch(() => {});
    if (feats) for (const s of feats.slots || []) {
      const row = rowOf(s);
      if (row && !map.has(row.n.toLowerCase())) map.set(row.n.toLowerCase(), row);
    }
    if (books) for (const s of books.slots || []) {
      const row = rowOf(s);
      if (row && !map.has(row.n.toLowerCase())) map.set(row.n.toLowerCase(), row);
    }
    if (!books) for (const f of await gh.listDocs('rules')) {
      if (!/\.json$/.test(f.name)) continue;
      try {
        const data = JSON.parse(await gh.loadDoc(f.path));
        for (const e of (data && Array.isArray(data.entries) ? data.entries : [])) if (e && typeof e.n === 'string' && !map.has(e.n.toLowerCase())) map.set(e.n.toLowerCase(), e);
      } catch {
        // one unreadable file: skip it
      }
    }
    RULES.rows = map;
    for (const t of board.V.tokens) if (t.k === 'p' && t.ch) sendSheet(t);
  } catch (e) {
    if (e && e.code !== 'missing') console.error('rules: library', e);
  }
}
/** the library's monsters/books.monsters.json joins the monster list, its slots the slot set. */
async function bookMonsters(gh) {
  const f = (await gh.listDocs('monsters')).find((x) => x.name === 'books.monsters.json');
  const data = f ? JSON.parse(await gh.loadDoc(f.path)) : null;
  if (!data || !data.m) return;
  setBookMonsterSlots(await bookSlots(gh, 'books-monsters.slots.json'));
  if (library.addMonsters) await library.addMonsters(data.m);
}
/** The DM's book slots file, or null when there is none. */
async function bookSlots(gh, name = 'books.slots.json') {
  try {
    const f = (await gh.listDocs('slots')).find((x) => x.name === name);
    const data = f ? JSON.parse(await gh.loadDoc(f.path)) : null;
    return data && Array.isArray(data.slots) ? data : null;
  } catch {
    return null; // no slots folder yet
  }
}
export { armouryFor } from './armoury-dm.js'; // a player's sheet carries their items' Armoury entries
/** The rules rows one character needs (its spells and the features its sheet names), for its player's bar. */
export function rulesFor(c, t) {
  const M = RULES.rows;
  const out = [];
  if (M && c) for (const s of c.spells || []) {
    const r = M.get(s.n.replace(/^zzz_\s*/i, '').trim().toLowerCase());
    if (r && out.length < 80) out.push(r);
  }
  // the book features their sheet names (name or another name), each carrying its slot
  const T = ' ' + norm(`${(c && c.feats) || ''} ${(c && c.acts) || ''}`) + ' ';
  const feats = (RULES.features && RULES.features.slots) || [];
  if (c) for (const s of feats) {
    if (out.length >= 80 || ![s.name, ...(s.aka || [])].some((n) => T.includes(' ' + norm(n) + ' '))) continue;
    const row = rowOf(s);
    if (row && JSON.stringify(row).length < 1500) out.push(row);
  }
  // the DM's book and custom slots this player added from the + catalogue (SRD ones are on their screen)
  const ax = (t && t.sh && t.sh.ax) || [];
  if (ax.length && !B.aslots) loadSlots(true).then((set) => ((B.aslots ||= set), sendSheet(t))).catch(() => {});
  for (const id of ax) {
    const s = B.aslots && B.aslots.get(id);
    // a monster attack (Wild Shape, Polymorph: the player has no monster data) goes without its DCs, which stay the DM’s
    const z = s && s.for === 'monster' ? JSON.parse(JSON.stringify(s, (k, v) => (k === 'dc' ? undefined : v))) : s;
    if (z && (z.src !== 'SRD' || z.for === 'monster') && out.length < 80 && !out.some((r) => r.slot && r.slot.id === id)) out.push(rowOf(z));
  }
  return M || out.length ? out : undefined;
}
