// Small per-browser settings (interface size, picture quality, ...), kept in localStorage.
//
// Every key is stored as "tm1:<name>". TM1 shares its web address with the v63 app, whose keys all
// start "tme-"; because this module always adds its own prefix, it cannot read or change those.

export const SETTINGS_PREFIX = 'tm1:';

function memoryBackend() {
  const values = new Map();
  return {
    getItem: (key) => (values.has(key) ? values.get(key) : null),
    setItem: (key, value) => void values.set(key, String(value)),
    removeItem: (key) => void values.delete(key),
    key: (index) => [...values.keys()][index] ?? null,
    get length() {
      return values.size;
    },
  };
}

function browserBackend() {
  try {
    const storage = globalThis.localStorage;
    if (!storage) return null;
    storage.getItem(SETTINGS_PREFIX + 'probe');
    return storage;
  } catch {
    return null;
  }
}

/**
 * `onError({ operation, name, error })` is called whenever a setting could not be read or saved,
 * so the screen can warn the user. Nothing fails silently.
 */
export function createSettings({ backend, onError = () => {} } = {}) {
  let storage = backend || browserBackend();
  const persistent = !!storage;
  if (!storage) {
    storage = memoryBackend();
    onError({ operation: 'open', name: '', error: new Error('Browser storage is not available') });
  }
  const listeners = new Map();

  function get(name, fallback) {
    try {
      const raw = storage.getItem(SETTINGS_PREFIX + name);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (error) {
      onError({ operation: 'read', name, error });
      return fallback;
    }
  }

  /** Save a setting. Returns false (after reporting through onError) if it could not be saved. */
  function set(name, value) {
    try {
      storage.setItem(SETTINGS_PREFIX + name, JSON.stringify(value));
    } catch (error) {
      onError({ operation: 'save', name, error });
      return false;
    }
    for (const listener of [...(listeners.get(name) || [])]) listener(value);
    return true;
  }

  function remove(name) {
    try {
      storage.removeItem(SETTINGS_PREFIX + name);
    } catch (error) {
      onError({ operation: 'remove', name, error });
      return false;
    }
    for (const listener of [...(listeners.get(name) || [])]) listener(undefined);
    return true;
  }

  function names() {
    const found = [];
    for (let index = 0; index < storage.length; index++) {
      const key = storage.key(index);
      if (key && key.startsWith(SETTINGS_PREFIX)) found.push(key.slice(SETTINGS_PREFIX.length));
    }
    return found.sort();
  }

  function subscribe(name, listener) {
    if (!listeners.has(name)) listeners.set(name, new Set());
    listeners.get(name).add(listener);
    return () => listeners.get(name).delete(listener);
  }

  return { persistent, get, set, remove, names, subscribe };
}
