// @ts-check
// the Armoury at the DM table. Every entry (the SRD's from its own download, the
// books' and the DM's own from the library: armoury/books.armoury.json and armoury/armoury.json) joins the slot set, so
// an item a creature carries uses it. Each player's sheet message carries only the entries for the items on their own
// character (`ar`). Items that work all the time (a Ring of Protection's +1, resistance from armour) go on the token
// as markers in `t.wear` (rules/blocks/fx.js counts them like lasting effects); no attunement.
import { board, library } from '../table-api.js';
import { DM } from './bar-state.js';
import { setArmoury, loadSrdArmoury } from '../../rules/srd/load.js';
import { acNow, itemsOf, startSet } from '../../rules/gear.js';
import { sheetState } from '../../rules/character.js';
import { fxOf } from '../../rules/blocks/fx.js';
import { gapFt } from '../../rules/effects.js';
import { CLS } from '../../rules/blocks/cls.js';
import { CELL } from '../../stamps/art/index.js';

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
export function loadArmoury(gh = library.github) {
  ARM.loaded = (async () => {
    const lists = [await loadSrdArmoury().catch(() => [])];
    if (gh && gh.connected && gh.connected() && gh.loadDoc) lists.push(await readEntries(gh, 'armoury/books.armoury.json'), await readEntries(gh, 'armoury/armoury.json'));
    const by = new Map();
    for (const l of lists) for (const e of l) if (e && e.id && e.name) by.set(e.id, e);
    ARM.byId = by;
    ARM.all = [...by.values()];
    // longest match first, so "Flame Tongue Longsword" is the Flame Tongue, not the longsword
    ARM.match = ARM.all.map((e) => ({ e, w: words(e.match || e.name) })).filter((x) => x.w.length).sort((a, b) => b.w.length - a.w.length);
    await setArmoury(ARM.all);
    return ARM.all;
  })();
  return ARM.loaded;
}
/** more entries (the Armoury's Try it in the Lab): they join the rest until the page closes. */
export async function addEntries(list) {
  await (ARM.loaded || loadArmoury());
  for (const e of list || []) if (e && e.id && e.name) ARM.byId.set(e.id, e);
  ARM.all = [...ARM.byId.values()];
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
const carried = (c, t) => [...(c ? itemsOf(c, t.sh || {}) : []), ...(!c || t.k !== 'p' ? (Array.isArray(t.gx) ? t.gx : []).map((n) => ({ n, kind: 'item' })) : [])];
/** What a creature carries: names (its sheet's gear and anything given, or a monster's or NPC's t.gx). */
function carriedNames(c, t) {
  return carried(c, t).map((g) => g.n);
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
/** The markers of the items it carries that work all the time (armour, a shield or a weapon: only while it is equipped). */
export function wearOf(c, t) {
  const out = [];
  const items = carried(c, t);
  const eq = c && items.some((g) => g.kind !== 'item') ? new Set((t.sh && t.sh.eq) || startSet(c, itemsOf(c, t.sh || {}))) : null;
  for (const g of items) {
    if (g.kind !== 'item' && eq && !eq.has(g.i)) continue;
    const e = entryFor(g.n);
    if (!e) continue;
    const has = (Array.isArray(e.wear) && e.wear.length) || ((e.type === 'armour' || e.type === 'shield') && e.resist);
    if (has) out.push('wear.' + e.id.replace(/^[a-z]+\./, ''));
  }
  return [...new Set(out)];
}
const OUT = ['unconscious', 'dead'];
/** The markers of the class features that are always on: a character's own (Danger Sense), and the auras of the party near it (Aura of
 *  Protection: the best one, while its paladin is conscious). */
export function classWear(t, tokens, charOf) {
  const best = new Map();
  if (!CLS.read || !CLS.read.wears) return [];
  for (const o of tokens) {
    if (o.k !== 'p' || o.lv !== t.lv) continue;
    const c = charOf(o);
    if (!c || (o !== t && c.enemy)) continue;
    for (const w of CLS.read.wears(c, () => acNow(c, sheetState(o.sh)))) {
      if (o !== t && (!w.aura || gapFt(o, t, CELL) > w.aura)) continue;
      if (w.aura && ((o.cond || []).some((k) => OUT.includes(k)) || !(o.hp > 0))) continue;
      const n = +w.c.split('.')[1] || 0;
      if (!best.has(w.k) || n > (+best.get(w.k).split('.')[1] || 0)) best.set(w.k, w.c);
    }
  }
  return [...best.values()];
}
/** Auras a spell keeps round an ally (Pass without Trace): the markers of those near enough. */
function spellWear(t, tokens) {
  const out = new Set();
  for (const o of tokens) if (o !== t && o.lv === t.lv && (o.k === 'p') === (t.k === 'p')) for (const c of o.cond || []) {
    const e = fxOf(c);
    if (e && e.aura && !(t.cond || []).includes(c) && gapFt(o, t, CELL) <= e.aura) out.add(c);
  }
  return [...out];
}
/** Keep every token's t.wear in step with what it carries (every 2 s; only a change is sent). */
export function startWear() {
  if (ARM.wearT) return;
  ARM.wearT = setInterval(() => {
    if (!ARM.match || !board.V || !board.V.loaded) return;
    let changed = false;
    for (const t of board.V.tokens) {
      const c = (t.k === 'p' || t.npc) && DM.charOf ? DM.charOf(t) : null;
      const w = [...wearOf(c, t), ...(t.k === 'p' && DM.charOf && !(c && c.enemy) ? classWear(t, board.V.tokens, DM.charOf) : []), ...spellWear(t, board.V.tokens)];
      const was = Array.isArray(t.wear) ? t.wear : [];
      if (w.join() === was.join()) continue;
      if (w.length) t.wear = w;
      else delete t.wear;
      if (c && DM.hpMoved) DM.hpMoved(t, DM.charOf(t).hp - c.hp); // an Amulet of Health put on or taken off
      changed = true;
    }
    if (changed && library.saveSession) library.saveSession();
  }, 2000);
}
