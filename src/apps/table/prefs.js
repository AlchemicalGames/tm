// What the DM table remembers in this browser: its options, the session (doors, rooms, tokens, the view), the
// party, monster pictures, wind and weather settings.
//
// v63 kept these in localStorage under "tme-" keys. Here they live under "tm1:" keys (core/settings.js), apart
// from v63's, and the map of the session (which can be megabytes) goes to IndexedDB instead. `prefs` has the
// getItem/setItem shape the viewer code moved from v63 expects; a value that cannot be saved shows the warning bar.
import { createSettings } from '../../core/settings.js';
import { showWarning } from '../../ui/shell.js';

const SAVE_WARNING = 'Settings can’t be saved in this browser, so the session and options won’t be remembered. '
  + 'Check that the browser isn’t in a private window.';

export let settings = createSettings({ onError: () => showWarning(SAVE_WARNING) });

// keys whose values are kept in IndexedDB (big); everything else is a small setting
const BIG = new Set(['viewer-session-map', 'characters']); // TM0.9: the DM's saved characters
const big = new Map();
let storage = null;
// TM1.22.0 (A): what belongs to the campaign being played (one at a time on a computer) is kept under its id: the
// table's own session ("as the table left it"), the characters and the last Save session's time
const CAMP = new Set(['viewer-session', 'viewer-session-map', 'characters', 'session-saved']);
let camp = '';
/** The campaign this table is playing ('' for none: the Lab, or the table opened without one). */
export const campaignId = () => camp;
const key = (name) => (camp && CAMP.has(name) ? name + '@' + camp : name);

/** Read the big values before the viewer code starts (it reads them synchronously, as v63 read localStorage). */
export async function loadPrefs(store, lab = false) {
  if (lab) return void (settings = createSettings({ backend: readOnly() })); // TM1.11.0: the Lab's table keeps nothing
  storage = store;
  const c = settings.get('campaign', null);
  camp = typeof c === 'string' && /^[a-z0-9][a-z0-9-]{0,47}$/.test(c) ? c : '';
  for (const name of BIG) {
    try {
      const value = await store.get('state', 'table:' + key(name));
      if (typeof value === 'string') big.set(name, value);
    } catch {
      // reported by the storage layer
    }
  }
}

export const prefs = {
  /** The saved value as text, or null when there is none. */
  getItem(name) {
    if (BIG.has(name)) return big.has(name) ? big.get(name) : null;
    const value = settings.get(key(name), null);
    if (value === null || value === undefined) return null;
    return typeof value === 'string' ? value : JSON.stringify(value);
  },
  setItem(name, text) {
    if (BIG.has(name)) {
      big.set(name, String(text));
      if (storage) storage.put('state', 'table:' + key(name), String(text)).catch(() => {}); // a failure shows the warning bar
      return;
    }
    let value = text;
    try {
      value = JSON.parse(text);
    } catch {
      // plain text such as "1"
    }
    settings.set(key(name), value);
  },
};

// TM1.11.0: the Lab's table (table.html?lab) reads this browser's settings (the library's key among them), but every
// change stays in memory, so the DM's own session, characters and options are never touched
function readOnly() {
  const mem = new Map();
  const real = globalThis.localStorage;
  return {
    getItem: (k) => (mem.has(k) ? mem.get(k) : real.getItem(k)),
    setItem: (k, v) => void mem.set(k, String(v)),
    removeItem: (k) => void mem.set(k, null),
    key: (i) => real.key(i),
    get length() {
      return real.length;
    },
  };
}
