// TM1.20.0 (E, armoury-plan.md F): the Armoury at the DM table. Every entry (the SRD's from its own download, the
// books' and the DM's own from the library: armoury/books.armoury.json and armoury/armoury.json) joins the slot set, so
// an item a creature carries uses it. Each player's sheet message carries only the entries for the items on their own
// character (`ar`). Items that work all the time (a Ring of Protection's +1, resistance from armour) go on the token
// as markers in `t.wear` (rules/blocks/fx.js counts them like lasting effects); no attunement.
import { TABLE } from '../table-api.js';
import { DM } from './bar-state.js';
import { setArmoury, loadSrdArmoury } from '../../rules/srd/load.js';
import { itemsOf } from '../../rules/gear.js';

export const ARM = { all: [], byId: new Map(), loaded: null };
const words = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9+]+/g, ' ').trim().split(' ').filter(Boolean);

async function readEntries(gh, path) {
  try {
    const data = JSON.parse(await gh.loadDoc(path));
    return Array.isArray(data && data.entries) ? data.entries : [];
  } catch {
    return [];
  }
}
/** Load the Armoury: the SRD's, then the books', then the DM's own (a later id wins). Resolves to every entry. */
export function loadArmoury(gh = TABLE.github) {
  ARM.loaded = (async () => {
    const lists = [await loadSrdArmoury().catch(() => [])];
    if (gh && gh.connected && gh.connected() && gh.loadDoc) lists.push(await readEntries(gh, 'armoury/books.armoury.json'), await readEntries(gh, 'armoury/armoury.json'));
    const by = new Map();
    for (const l of lists) for (const e of l) if (e && e.id && e.name) by.set(e.id, e);
    ARM.byId = by;
    ARM.all = [...by.values()];
    TABLE.armoury = ARM.all;
    // longest match first, so "Flame Tongue Longsword" is the Flame Tongue, not the longsword
    ARM.match = ARM.all.map((e) => ({ e, w: words(e.match || e.name) })).filter((x) => x.w.length).sort((a, b) => b.w.length - a.w.length);
    await setArmoury(ARM.all);
    return ARM.all;
  })();
  return ARM.loaded;
}
/** TM1.20.0 (E): more entries (the Armoury's Try it in the Lab): they join the rest until the page closes. */
export async function addEntries(list) {
  await (ARM.loaded || loadArmoury());
  for (const e of list || []) if (e && e.id && e.name) ARM.byId.set(e.id, e);
  ARM.all = [...ARM.byId.values()];
  TABLE.armoury = ARM.all;
  ARM.match = ARM.all.map((e) => ({ e, w: words(e.match || e.name) })).filter((x) => x.w.length).sort((a, b) => b.w.length - a.w.length);
  await setArmoury(ARM.all);
}
/** The Armoury entry an item's name is (all of the entry's words in the name), or null. */
export function entryFor(name) {
  if (!ARM.match) return null;
  const have = new Set(words(name));
  const hit = ARM.match.find((x) => x.w.every((w) => have.has(w)));
  return hit ? hit.e : null;
}
/** What a creature carries: names (its sheet's gear and anything given, or a monster's or NPC's t.gx). */
function carriedNames(c, t) {
  if (c) return itemsOf(c, t.sh || {}).map((g) => g.n);
  return Array.isArray(t.gx) ? t.gx : [];
}
/** The entries for a character's items (no others: players never get the whole Armoury): { ar: [...] } or {}. */
export function armouryFor(c, t) {
  if (!ARM.match || !t) return {};
  const out = new Map();
  for (const n of carriedNames(c, t)) {
    const e = entryFor(n);
    if (e && !out.has(e.id)) out.set(e.id, e);
  }
  return out.size ? { ar: [...out.values()].slice(0, 60) } : {};
}
/** The markers of the items it carries that work all the time. */
export function wearOf(c, t) {
  const out = [];
  for (const n of carriedNames(c, t)) {
    const e = entryFor(n);
    if (!e) continue;
    const has = (Array.isArray(e.wear) && e.wear.length) || ((e.type === 'armour' || e.type === 'shield') && e.resist);
    if (has) out.push('wear.' + e.id.replace(/^[a-z]+\./, ''));
  }
  return [...new Set(out)];
}
/** Keep every token's t.wear in step with what it carries (every 2 s; only a change is sent). */
export function startWear() {
  if (ARM.wearT) return;
  ARM.wearT = setInterval(() => {
    if (!ARM.match || !TABLE.V || !TABLE.V.loaded) return;
    let changed = false;
    for (const t of TABLE.V.tokens) {
      const c = t.k === 'p' && DM.charOf ? DM.charOf(t) : null;
      const w = wearOf(c, t);
      const was = Array.isArray(t.wear) ? t.wear : [];
      if (w.join() === was.join()) continue;
      if (w.length) t.wear = w;
      else delete t.wear;
      changed = true;
    }
    if (changed && TABLE.saveSession) TABLE.saveSession();
  }, 2000);
}
