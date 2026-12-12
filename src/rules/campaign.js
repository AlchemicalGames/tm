// TM1.22.0 (A, B): campaigns. Everything that changes in play belongs to a campaign: its characters (whole ones, with
// their play state), its NPCs, the one map it is on (the session: tokens, fog, doors, monsters' HP…) and a journal.
// Maps and characters' PDFs don't change, so they stay where they are. Where a campaign's things are saved (the same
// folder, browser or GitHub repo as everything else):
//   campaigns/index.json                      one line per campaign, for the lists (name, icon, last played, party…)
//   campaigns/<id>/campaign.json              name, icon, description, the current map, maps played, the journal
//   campaigns/<id>/characters/<character>.json
//   campaigns/<id>/npcs.json                  the NPCs made in this campaign (each with its character's id)
//   campaigns/<id>/session.json               the map in progress (what sessions/<map>.session.json held before)
// The functions that read and write take the store (library/store.js) as an argument, so this file needs no page.
import { cleanCharacter, cleanLive, sheetState } from './character.js';

export const CAMPAIGN_KEY = 'campaign'; // the setting (tm1:campaign): the campaign this computer is playing
export const INDEX = 'campaigns/index.json';
export const CAMPAIGN_ICONS = ['swords', 'skull', 'map', 'shield', 'book', 'compass', 'star', 'moon', 'tree', 'flask', 'scroll', 'key', 'flag', 'spark', 'users', 'hammer', 'dice', 'home', 'eye', 'trap'];

const clip = (s, n) => [...String(s === null || s === undefined ? '' : s)].map((ch) => (ch < ' ' ? ' ' : ch)).join('').trim().slice(0, n);
const num = (v) => (Number.isFinite(+v) && +v > 0 ? Math.round(+v) : 0);
const ID_RE = /^[a-z0-9][a-z0-9-]{0,47}$/;
export const isCampaignId = (id) => typeof id === 'string' && ID_RE.test(id);
const slug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) || 'campaign';
/** A new campaign's id: its name and a time ("the-lost-mine-m3x9k2"). */
export const newCampaignId = (name, now = Date.now()) => slug(name) + '-' + now.toString(36) + Math.random().toString(36).slice(2, 5);

/** The files of a campaign. */
export function campPaths(id) {
  if (!isCampaignId(id)) throw new Error('Not a campaign id: ' + id);
  const dir = `campaigns/${id}`;
  return { dir, file: dir + '/campaign.json', chars: dir + '/characters', char: (c) => `${dir}/characters/${c}.json`, npcs: dir + '/npcs.json', session: dir + '/session.json' };
}

const cleanMapRef = (m) => (m && typeof m === 'object' && clip(m.name, 80) ? { name: clip(m.name, 80), id: m.id ? clip(m.id, 80) : null, at: num(m.at) } : null);
function cleanJournal(L) {
  return (Array.isArray(L) ? L : []).filter((j) => j && typeof j === 'object').slice(-500).map((j) => ({
    at: num(j.at), map: clip(j.map, 80), who: (Array.isArray(j.who) ? j.who : []).map((w) => clip(w, 40)).filter(Boolean).slice(0, 12),
    ...(j.fin ? { fin: 1 } : {}), note: typeof j.note === 'string' ? j.note.slice(0, 4000) : '',
  }));
}

/** A campaign as saved (anything odd is dropped); null when it isn't one. */
export function cleanCampaign(c) {
  if (!c || typeof c !== 'object' || !isCampaignId(c.id)) return null;
  return {
    v: 1, id: c.id, nm: clip(c.nm, 60) || 'Campaign', ic: CAMPAIGN_ICONS.includes(c.ic) ? c.ic : 'swords', desc: String(c.desc === null || c.desc === undefined ? '' : c.desc).slice(0, 4000),
    made: num(c.made), played: num(c.played), map: cleanMapRef(c.map),
    maps: (Array.isArray(c.maps) ? c.maps : []).map((m) => m && cleanMapRef(m) && { ...cleanMapRef(m), state: m.state === 'finished' ? 'finished' : 'left' }).filter(Boolean).slice(-200),
    journal: cleanJournal(c.journal), archived: c.archived ? 1 : 0,
    // characters removed from the campaign (Party → Remove): the DM table drops its own copy instead of saving it back
    gone: (Array.isArray(c.gone) ? c.gone : []).filter((g) => typeof g === 'string' && /^[a-z0-9-]{1,60}$/i.test(g)).slice(-500),
  };
}

/** A new campaign from the form: { name, icon, desc }. */
export function newCampaign({ name, icon, desc } = {}, now = Date.now()) {
  return cleanCampaign({ id: newCampaignId(name, now), nm: name, ic: icon, desc, made: now, played: 0, map: null, maps: [], journal: [] });
}

/** The campaign's line in campaigns/index.json: what the lists show. `party`: the party's names. */
// TM1.23.0 (A, B): `mid` the current map's id (its preview on the home page), `ns` how many sessions (journal lines)
export const indexLine = (c, party = []) => ({ id: c.id, nm: c.nm, ic: c.ic, d1: String(c.desc || '').split('\n')[0].slice(0, 140), played: c.played, made: c.made,
  map: c.map ? c.map.name : '', mid: c.map && c.map.id ? c.map.id : '', ns: Array.isArray(c.journal) ? c.journal.length : 0, party: party.map((n) => clip(n, 40)).filter(Boolean).slice(0, 12), archived: c.archived ? 1 : 0 });
export function cleanIndex(L) {
  return (Array.isArray(L) ? L : []).filter((e) => e && isCampaignId(e.id)).map((e) => ({ id: e.id, nm: clip(e.nm, 60) || 'Campaign', ic: CAMPAIGN_ICONS.includes(e.ic) ? e.ic : 'swords',
    d1: clip(e.d1, 140), played: num(e.played), made: num(e.made), map: clip(e.map, 80), mid: clip(e.mid, 80), ns: num(e.ns), party: (Array.isArray(e.party) ? e.party : []).map((n) => clip(n, 40)).filter(Boolean).slice(0, 12), archived: e.archived ? 1 : 0 }));
}
/** Most recently played first (never played: newest made first). */
export const byRecent = (L) => [...L].sort((a, b) => (b.played || b.made || 0) - (a.played || a.made || 0));

// ---- the map in progress (Hugh, 2026-12-12: one map at a time; no Reset button)

/** The campaign starts (or carries on) a map. A different map than the current one: the old one is left. */
export function startMap(c, map, now = Date.now()) {
  const ref = cleanMapRef({ ...map, at: now });
  if (!ref) return c;
  const same = c.map && c.map.name === ref.name;
  const maps = same || !c.map ? c.maps : [...c.maps, { ...c.map, at: now, state: 'left' }];
  return { ...c, map: { ...ref, id: ref.id || (same ? c.map.id : null) }, maps, played: now };
}
/** Finish map: the current map goes to the maps played; the campaign has no map in progress. */
export function finishMap(c, now = Date.now()) {
  if (!c.map) return c;
  const journal = [...c.journal];
  const last = journal[journal.length - 1];
  if (last && last.map === c.map.name) journal[journal.length - 1] = { ...last, fin: 1 };
  return { ...c, map: null, maps: [...c.maps, { ...c.map, at: now, state: 'finished' }], journal, played: now };
}
/** Would opening `name` clear another map's progress? (the "Leave …?" question) */
export const leavesMap = (c, name) => !!(c && c.map && name && c.map.name !== name);
export const leaveQuestion = (c) => `Leave ${c.map.name}? Its progress (fog, doors, monsters) will be cleared. Your party keeps everything.`;

/** The journal: one line per session (a day on a map), written by itself; `who` joins add to it. */
export function journalTouch(c, { map, who = [], fin = false } = {}, now = Date.now()) {
  const journal = [...c.journal];
  const last = journal[journal.length - 1];
  const day = (t) => new Date(t).toDateString();
  if (last && last.map === map && day(last.at) === day(now)) {
    const names = [...new Set([...last.who, ...who])].slice(0, 12);
    journal[journal.length - 1] = { ...last, who: names, ...(fin ? { fin: 1 } : {}) };
  } else journal.push({ at: now, map: clip(map, 80), who: [...new Set(who)].slice(0, 12), ...(fin ? { fin: 1 } : {}), note: '' });
  return { ...c, journal: journal.slice(-500) };
}

// ---- copies (a character or NPC from another campaign; a whole campaign)

/**
 * A fresh copy as after a long rest: full HP, every slot, hit die and use back, no conditions, death saves cleared,
 * alive. Items, coins, equipped gear and level come with it. A new id; nothing ties it to the original afterwards.
 */
export function longRestCopy(c, id, now = Date.now()) {
  const s = sheetState(c && c.live && c.live.sh);
  const keep = {};
  for (const k of ['gx', 'eq', 'iu', 'ax', 'axw', 'qn', 'as', 'coins']) if (s[k] !== undefined) keep[k] = s[k];
  const fresh = cleanCharacter({ ...c, id, at: now });
  if (!fresh) return null;
  return { ...fresh, id, at: now, live: cleanLive({ hp: fresh.hp, thp: 0, cond: [], sh: keep, at: now }) };
}

/** The character file's text (the same shape as characters/ held). */
export const characterText = (c) => JSON.stringify({ app: 'tabletop-map-editor', kind: 'character', character: c }, null, 1) + '\n';
export function readCharacterText(text) {
  try {
    const j = JSON.parse(text);
    return cleanCharacter(j && (j.character || j));
  } catch {
    return null;
  }
}
/** The campaign's npcs.json: [{ nm, race, cls, level, side, enemy, ch, c }] (ch: its character's id in this campaign). */
export function cleanNpcs(L) {
  return (Array.isArray(L) ? L : []).map((s) => s && { ...s, nm: clip(s.nm, 40), c: cleanCharacter(s.c), ch: typeof s.ch === 'string' ? s.ch.slice(0, 60) : null, enemy: s.enemy ? 1 : 0 })
    .filter((s) => s && s.c && s.nm).slice(0, 200);
}
export const npcsText = (L) => JSON.stringify({ v: 1, npcs: L }, null, 1) + '\n';

// ---- the store: list, load, save, copy, export, import, delete

const parse = (t, d) => {
  try {
    return t ? JSON.parse(t) : d;
  } catch {
    return d;
  }
};
const tryLoad = async (store, path) => {
  try {
    return await store.loadDoc(path);
  } catch (e) {
    if (e && (e.code === 'missing' || e.code === undefined)) return null;
    throw e;
  }
};
export async function listCampaigns(store) {
  return byRecent(cleanIndex(parse(await tryLoad(store, INDEX), [])));
}
export async function loadCampaign(store, id) {
  return cleanCampaign(parse(await tryLoad(store, campPaths(id).file), null));
}
/** The characters of a campaign (party and NPCs' sheets). */
export async function loadCharacters(store, id) {
  const P = campPaths(id);
  const files = await store.listDocs(P.chars).catch(() => []);
  const out = [];
  for (const f of files) {
    if (!/\.json$/.test(f.name)) continue;
    const c = readCharacterText(await tryLoad(store, f.path).catch(() => null));
    if (c) out.push({ ...c, id: f.name.replace(/\.json$/, '') });
  }
  return out;
}
export async function loadNpcs(store, id) {
  return cleanNpcs((parse(await tryLoad(store, campPaths(id).npcs), {}) || {}).npcs);
}
/** Save the campaign and its line in the index. `party`: names for the index (kept from before when not given). */
export async function saveCampaign(store, c, party = null) {
  const clean = cleanCampaign(c);
  await store.saveDoc(campPaths(clean.id).file, JSON.stringify(clean, null, 1) + '\n', `Campaign: ${clean.nm}`);
  const L = cleanIndex(parse(await tryLoad(store, INDEX), []));
  const old = L.find((e) => e.id === clean.id);
  const line = indexLine(clean, party || (old ? old.party : []));
  const next = [...L.filter((e) => e.id !== clean.id), line];
  await store.saveDoc(INDEX, JSON.stringify(next, null, 1) + '\n', `Campaigns: ${clean.nm}`);
  return clean;
}
/** The party's names (characters that aren't NPCs). */
export const partyNames = (chars) => chars.filter((c) => c.src !== 'npc' && !c.npc).map((c) => c.nm);

/** Everything of one campaign as one file (Export): { app, kind: 'campaign', campaign, characters, npcs, session }. */
export async function exportCampaign(store, id) {
  const campaign = await loadCampaign(store, id);
  if (!campaign) throw new Error('That campaign couldn’t be read.');
  return { app: 'tabletop-map-editor', kind: 'campaign', v: 1, campaign, characters: await loadCharacters(store, id), npcs: await loadNpcs(store, id), session: parse(await tryLoad(store, campPaths(id).session), null) };
}
/**
 * Import (or Copy): a new campaign from an exported one, with a new id. Copy names it "… (copy)". Returns the campaign.
 * `session`: keep the map in progress (an import does; a copy starts the same map fresh is still the same: kept).
 */
export async function importCampaign(store, bundle, { copy = false } = {}, now = Date.now()) {
  if (!bundle || bundle.kind !== 'campaign' || !bundle.campaign) throw new Error('That file isn’t a campaign exported from this app.');
  const from = cleanCampaign(bundle.campaign);
  if (!from) throw new Error('That file isn’t a campaign exported from this app.');
  const nm = copy ? (from.nm + ' (copy)').slice(0, 60) : from.nm;
  const c = cleanCampaign({ ...from, id: newCampaignId(nm, now), nm, made: now, archived: 0 });
  const P = campPaths(c.id);
  const chars = (Array.isArray(bundle.characters) ? bundle.characters : []).filter((x) => x && typeof x.id === 'string' && /^[a-z0-9-]{1,60}$/i.test(x.id))
    .map((x) => { const ch = cleanCharacter(x); return ch && { ...ch, id: x.id }; }).filter(Boolean);
  for (const ch of chars) await store.saveDoc(P.char(ch.id), characterText(ch), `Character: ${ch.nm}`);
  const npcs = cleanNpcs(bundle.npcs);
  if (npcs.length) await store.saveDoc(P.npcs, npcsText(npcs), 'NPCs');
  if (bundle.session && typeof bundle.session === 'object') await store.saveDoc(P.session, JSON.stringify(bundle.session), `Session: ${nm}`);
  return saveCampaign(store, c, partyNames(chars));
}
/** Delete a campaign and all its files (only from the Archived list, after the confirm). */
export async function deleteCampaign(store, id) {
  const P = campPaths(id);
  const gone = async (path) => {
    try {
      await store.removeDoc(path, 'Delete ' + path);
    } catch {
      // not there
    }
  };
  for (const f of await store.listDocs(P.chars).catch(() => [])) await gone(f.path);
  for (const p of [P.npcs, P.session, P.file]) await gone(p);
  const L = cleanIndex(parse(await tryLoad(store, INDEX), [])).filter((e) => e.id !== id);
  await store.saveDoc(INDEX, JSON.stringify(L, null, 1) + '\n', 'Campaigns');
}
/** Clear the map in progress's saved session (a new map, or Finish map). The party keeps everything. */
export async function clearSession(store, id) {
  try {
    await store.removeDoc(campPaths(id).session, 'Map progress cleared');
  } catch {
    // none saved
  }
}
