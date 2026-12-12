// TM1.20.0 (C): the backup reminder and the "Saved … ago" status. Pure functions, plus the one localStorage key that
// keeps when Download all last finished.
export const BACKUP_KEY = 'tm1:last-backup';
export const REMIND_DAYS = 7;
const DAY = 86400000;
/** The folders Download all packs besides the maps (everything the library keeps). */
export const BACKUP_FOLDERS = ['characters', 'npcs', 'sessions', 'armoury', 'custom', 'slots', 'monsters', 'settings'];

/** The reminder under the storage line, or '' for none: only when things are kept in this browser (or nothing is
 *  chosen yet, which is this browser too) and the last backup is missing or over 7 days old. */
export function backupReminder(kind, last, now = Date.now()) {
  if (kind && kind !== 'browser') return '';
  if (!last) return 'Never backed up';
  const days = Math.floor((now - last) / DAY);
  return days > REMIND_DAYS ? `Last backup ${days} days ago` : '';
}
/** "Saved just now", "Saved 2 min ago", "Saved 3 h ago", "Saved 2 days ago", or "Not saved" (no time). */
export function savedText(time, now = Date.now()) {
  if (!time) return 'Not saved';
  const s = Math.max(0, (now - time) / 1000);
  if (s < 45) return 'Saved just now';
  if (s < 3600) return `Saved ${Math.max(1, Math.round(s / 60))} min ago`;
  if (s < DAY / 1000) return `Saved ${Math.round(s / 3600)} h ago`;
  const d = Math.round(s / 86400);
  return `Saved ${d} day${d === 1 ? '' : 's'} ago`;
}
export function readLastBackup() {
  try {
    return +globalThis.localStorage.getItem(BACKUP_KEY) || 0;
  } catch {
    return 0;
  }
}
export function markBackup(now = Date.now()) {
  try {
    globalThis.localStorage.setItem(BACKUP_KEY, String(now));
  } catch {
    // no reminder kept
  }
}
