// TM1.18.0 (A, B, D): players and NPCs keep their stuff between sessions and maps. Each party token's and Add NPC
// token's play state (HP, temporary HP, lasting conditions, slots, hit dice, uses, coins, items) is copied into its
// character's `live` block: in this browser at once (cheap), and to the save place (folder, GitHub or this browser)
// when a combat turn ends, every 5 minutes out of combat if anything changed, and on Save session / End session. Only
// characters that changed are written. A token that gets a character (a join, a link, a map or game opened, an NPC
// placed) starts from that character's `live`. Save session writes sessions/<map>.session.json; Resume (home page)
// loads the newest.
import { TABLE } from '../table-api.js';
import { liveOfToken, liveToToken, sameLive } from '../../rules/character.js';

let api = null; // dm.js: { CH, dirty, pushRepo, saveLocal }
const bound = new Set(); // "tokenId:characterId" already given its character's play state on this map
const tried = new Set(); // party tokens already matched by name
const changed = new Set(); // characters whose play state changed since they were last written
let localT = 0;
export const LIVE = { every: 5 * 60 * 1000, latest: 'sessions/latest.json' };

export function initLive(a) {
  api = a;
  setInterval(() => {
    if (changed.size) flushLive();
  }, LIVE.every);
  addEventListener('pagehide', () => api.saveLocal());
}
/** A map or game opened: every token takes its character's play state again. */
export function unbindAll() {
  bound.clear();
  tried.clear();
}
// tokens that share a character (an NPC placed three times) keep no play state of their own
function single(tokens) {
  const n = new Map();
  for (const t of tokens) if (t.ch && (t.k === 'p' || t.npc)) n.set(t.ch, (n.get(t.ch) || 0) + 1);
  return (t) => t.ch && (t.k === 'p' || t.npc) && n.get(t.ch) === 1;
}
/** A token linked just now (syncToken, fresh): it starts from its character's play state. Returns true if it had one. */
export function bindNow(t, c) {
  bound.add(t.id + ':' + t.ch);
  return liveToToken(t, c);
}
/**
 * Each table tick: party tokens with no character take a saved one with the same name; tokens new to their character
 * take its play state; then every token's state goes into its character (in this browser) when it changed.
 */
export function liveTick() {
  if (!api) return;
  const { V } = TABLE;
  const { CH } = api;
  for (const t of V.tokens) {
    if (t.k !== 'p' || t.ch || tried.has(t.id)) continue;
    tried.add(t.id);
    const nm = String(t.nm || '').toLowerCase();
    const same = nm && [...CH.values()].find((c) => c.src !== 'npc' && c.nm.toLowerCase() === nm);
    if (same && !V.tokens.some((q) => q.ch === same.id)) t.ch = same.id;
  }
  const one = single(V.tokens);
  let moved = false;
  for (const t of V.tokens) {
    if (!one(t)) continue;
    const c = CH.get(t.ch);
    if (!c) continue;
    const key = t.id + ':' + t.ch;
    if (!bound.has(key)) {
      bound.add(key);
      if (liveToToken(t, c, t.sh)) {
        moved = true;
        continue;
      }
    }
    noteLive(t, c);
  }
  if (moved) TABLE.tokChanged();
}
function noteLive(t, c) {
  const L = liveOfToken(t);
  if (!L || sameLive(L, c.live)) return;
  const now = Date.now();
  c.live = { ...L, at: now };
  c.at = now;
  changed.add(c.id);
  clearTimeout(localT);
  localT = setTimeout(() => api.saveLocal(), 1000);
}
/** Write the characters whose play state changed (all: every party and NPC character on the map). Returns how many. */
export async function flushLive(all = false) {
  if (!api) return 0;
  liveTick();
  const ids = new Set(changed);
  if (all) for (const t of TABLE.V.tokens) if (t.ch && (t.k === 'p' || t.npc) && api.CH.has(t.ch)) ids.add(t.ch);
  changed.clear();
  api.saveLocal();
  for (const id of ids) api.dirty.add(id);
  if (ids.size) await api.pushRepo();
  return ids.size;
}
/** Combat: a turn ended. */
export const turnEnded = () => changed.size && flushLive();

const store = () => {
  const gh = TABLE.github;
  return gh && gh.connected() && gh.saveDoc ? gh : null;
};
const slugOf = (name) => TABLE.gameSlug(String(name || 'map').replace(/\.json$/i, ''));
/**
 * Save session (Ctrl+S): the game (map, every token, monsters' HP and conditions, fog, doors, combat, blood) to
 * sessions/<map>.session.json in the save place, overwritten each time; the party's and NPCs' characters are written
 * too (changed ones; End session: all). With no save place chosen, the game file is downloaded as before.
 */
export async function saveSession(end = false) {
  const { V } = TABLE;
  if (!V.loaded) return TABLE.toast('Open a map first.');
  const n = await flushLive(end);
  const gh = store();
  const name = V.gameName || V.name.replace(/\.json$/i, '');
  if (!gh) {
    TABLE.gameSave(name);
    return TABLE.toast('No save place chosen: the game was downloaded instead (home page → Choose…).');
  }
  const file = `sessions/${slugOf(V.name)}.session.json`;
  if (gh.askFirst) await gh.askFirst(); // TM1.20.0 (B): the first Save session asks where things are saved
  try {
    const G = TABLE.gameSnap(name);
    await gh.saveDoc(file, JSON.stringify(G), `Session: ${name}`);
    await gh.saveDoc(LIVE.latest, JSON.stringify({ file, name, map: V.name, saved: G.saved }) + '\n', `Latest session: ${name}`);
    V.gameName = name;
    TABLE.prefs.setItem('session-saved', JSON.stringify({ at: Date.now(), name })); // TM1.21.0 (K): for the home page's Continue
    TABLE.vs.savedAt = Date.now(); // TM1.20.0 (C): the toolbar's "Saved … ago"
    if (end) dispatchEvent(new Event('tm1:endsession')); // TM1.20.0 (A): players let in ask again next session
    TABLE.toast(end ? `Session saved: ${n} character${n === 1 ? '' : 's'}` : 'Session saved');
  } catch (e) {
    console.error('session', e);
    TABLE.gameSave(name);
    TABLE.toast('The session couldn’t be saved to your save place (' + (e.message || e.code || 'error') + '): it was downloaded instead.');
  }
}
/** Home page → Resume saved session: the newest session save from the save place. */
export async function resumeSession() {
  const gh = TABLE.github;
  if (!gh || !gh.connected() || !gh.loadDoc) return TABLE.toast('No save place chosen yet: choose one on the home page.');
  try {
    let file = '';
    try {
      file = JSON.parse(await gh.loadDoc(LIVE.latest)).file;
    } catch {
      // no pointer yet: the newest of the session files
      let best = 0;
      for (const f of await gh.listDocs('sessions')) {
        if (!/\.session\.json$/.test(f.name)) continue;
        const at = Date.parse(JSON.parse(await gh.loadDoc(f.path)).saved) || 0;
        if (at > best) (best = at), (file = f.path);
      }
    }
    if (!file) return TABLE.toast('There’s no saved session yet: Save session (Ctrl+S) makes one.');
    const text = await gh.loadDoc(file);
    if (TABLE.gameLoad(text, file.replace(/^sessions\//, ''))) TABLE.toast('Session resumed');
  } catch (e) {
    console.error('session', e);
    TABLE.toast('The saved session couldn’t be opened: ' + (e.message || e.code || 'error'));
  }
}
