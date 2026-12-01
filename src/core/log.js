// Logging with a short memory, so a screen can show recent problems instead of hiding them.

const LEVELS = ['debug', 'info', 'warn', 'error'];
const KEEP = 200;

export function createLog({ sink = globalThis.console, minLevel = 'info' } = {}) {
  const entries = [];
  const listeners = new Set();
  const threshold = LEVELS.indexOf(minLevel);

  function write(level, area, message, detail) {
    const entry = { time: Date.now(), level, area, message, detail };
    entries.push(entry);
    if (entries.length > KEEP) entries.shift();
    if (sink && LEVELS.indexOf(level) >= threshold) {
      const line = `[${area}] ${message}`;
      if (detail === undefined) sink[level](line);
      else sink[level](line, detail);
    }
    for (const listener of [...listeners]) listener(entry);
    return entry;
  }

  return {
    debug: (area, message, detail) => write('debug', area, message, detail),
    info: (area, message, detail) => write('info', area, message, detail),
    warn: (area, message, detail) => write('warn', area, message, detail),
    error: (area, message, detail) => write('error', area, message, detail),
    /** Recent entries, oldest first; pass a level to get only that level and worse. */
    recent: (level = 'debug') => entries.filter((entry) => LEVELS.indexOf(entry.level) >= LEVELS.indexOf(level)),
    onEntry(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
