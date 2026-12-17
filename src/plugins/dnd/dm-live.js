// TM1.18.0 (A, B, D): players and NPCs keep their stuff between sessions and maps. Each party token's and Add NPC
// token's play state (HP, temporary HP, lasting conditions, slots, hit dice, uses, coins, items) is copied into its
// character's `live` block: in this browser at once (cheap), and to the save place (folder, GitHub or this browser)
// when a combat turn ends, every 5 minutes out of combat if anything changed, and on Save session / End session. Only
// characters that changed are written. A token that gets a character (a join, a link, a map or game opened, an NPC
// placed) starts from that character's `live`. TM1.22.0: Save session writes the campaign's session.json (its one map in
// progress); Carry on (home page) loads it.
import { TABLE } from '../table-api.js';
import { liveForToken, liveOfToken, sameLive } from '../../rules/character.js';
import { cstore, paths, update } from './camp.js';

let api = null; // dm.js: { CH, dirty, pushRepo, saveLocal, syncToken }
const bound = new Set(); // "tokenId:characterId" already given its character's play state on this map
const tried = new Set(); // party tokens already matched by name
const changed = new Set(); // characters whose play state changed since they were last written
let localT = 0;
export const LIVE = { every: 5 * 60 * 1000 };

export function initLive(a) {
  api = a;
  setInterval(() => {
    if (changed.size) flushLive();
  }, LIVE.every);
  addEventListener('pagehide', () => api.saveLocal());
  TABLE.vs.flushParty = () => flushLive(true); // TM1.22.0: Finish map saves the party first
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
// a token takes its character's saved play state, if it has any
function takeLive(t, c, keep) {
  const stats = liveForToken(t, c, keep);
  if (stats) TABLE.game.dispatch({ type: 'setStats', tokenId: t.id, stats });
  return !!stats;
}
/** A token linked just now (syncToken, fresh): it starts from its character's play state. Returns true if it had one. */
export function bindNow(t, c) {
  bound.add(t.id + ':' + t.ch);
  return takeLive(t, c);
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
    if (same && !V.tokens.some((q) => q.ch === same.id)) {
      t.ch = same.id;
      api.syncToken(t, true); // max HP and speed too: this can come before linkToken (dm.js), which skips a linked token
    }
  }
  for (const t of V.tokens) if (t.npc && t.ch && CH.has(t.ch)) t.foe = CH.get(t.ch).enemy ? 1 : 0; // TM1.22.0 (D): an NPC marked Enemy
  const one = single(V.tokens);
  for (const t of V.tokens) {
    if (!one(t)) continue;
    const c = CH.get(t.ch);
    if (!c) continue;
    const key = t.id + ':' + t.ch;
    if (!bound.has(key)) {
      bound.add(key);
      if (takeLive(t, c, t.sh)) continue;
    }
    noteLive(t, c);
  }
}
function noteLive(t, c) {
  const L = liveOfToken(t);
  const lkNew = t.k === 'p' && t.lk && JSON.stringify(t.lk) !== JSON.stringify(c.lk || null); // TM1.25.0: their look and theme colour
  if (lkNew) c.lk = { ...t.lk };
  if (!L || (!lkNew && sameLive(L, c.live))) return;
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

/**
 * Save session (Ctrl+S): the game (map, every token, monsters' HP and conditions, fog, doors, combat, blood) to the
 * campaign's session.json in the save place, overwritten each time; the party's and NPCs' characters are written
 * too (changed ones; End session: all). With no campaign or no save place, the game file is downloaded as before.
 */
export async function saveSession(end = false) {
  const { V } = TABLE;
  if (!V.loaded) return TABLE.toast('Open a map first.');
  const n = await flushLive(end);
  const gh = cstore();
  const name = V.gameName || V.name.replace(/\.json$/i, '');
  if (!gh) {
    TABLE.gameSave(name);
    return TABLE.toast('No campaign is being hosted: the game was downloaded instead (home page → Host as DM).');
  }
  const file = paths().session;
  if (gh.askFirst) await gh.askFirst(); // TM1.20.0 (B): the first Save session asks where things are saved
  try {
    const G = TABLE.gameSnap(name);
    await gh.saveDoc(file, JSON.stringify(G), `Session: ${name}`);
    update((c) => ({ ...c, played: Date.now() }));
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
/** Home page → Carry on (TM1.22.0): the campaign's map in progress, as last saved. */
export async function resumeSession() {
  const gh = cstore();
  if (!gh || !gh.loadDoc) return TABLE.toast('No campaign is being hosted: pick one on the home page (Host as DM).');
  try {
    const text = await gh.loadDoc(paths().session).catch(() => null);
    if (!text) return TABLE.toast('There’s no saved session yet: Save session (Ctrl+S) makes one.');
    if (TABLE.gameLoad(text, 'session.json')) TABLE.toast('Session resumed');
  } catch (e) {
    console.error('session', e);
    TABLE.toast('The saved session couldn’t be opened: ' + (e.message || e.code || 'error'));
  }
}
