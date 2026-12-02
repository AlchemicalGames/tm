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

export const settings = createSettings({ onError: () => showWarning(SAVE_WARNING) });

// keys whose values are kept in IndexedDB (big); everything else is a small setting
const BIG = new Set(['viewer-session-map', 'characters']); // TM0.9: the DM's saved characters
const big = new Map();
let storage = null;

/** Read the big values before the viewer code starts (it reads them synchronously, as v63 read localStorage). */
export async function loadPrefs(store) {
  storage = store;
  for (const key of BIG) {
    try {
      const value = await store.get('state', 'table:' + key);
      if (typeof value === 'string') big.set(key, value);
    } catch {
      // reported by the storage layer
    }
  }
}

export const prefs = {
  /** The saved value as text, or null when there is none. */
  getItem(name) {
    if (BIG.has(name)) return big.has(name) ? big.get(name) : null;
    const value = settings.get(name, null);
    if (value === null || value === undefined) return null;
    return typeof value === 'string' ? value : JSON.stringify(value);
  },
  setItem(name, text) {
    if (BIG.has(name)) {
      big.set(name, String(text));
      if (storage) storage.put('state', 'table:' + name, String(text)).catch(() => {}); // a failure shows the warning bar
      return;
    }
    let value = text;
    try {
      value = JSON.parse(text);
    } catch {
      // plain text such as "1"
    }
    settings.set(name, value);
  },
};
