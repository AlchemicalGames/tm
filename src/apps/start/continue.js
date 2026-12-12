// TM1.21.0 (K): the home page's one Continue button opens the newer of two things: the map as the DM table left it in
// this browser (its remembered session, `at`) or the last Save session (`session-saved`, written by dnd/dm-live.js).
// Pure: no page, no storage.

/** "5 min ago", "2 h ago", "3 days ago". */
export function agoText(at, now = Date.now()) {
  const m = Math.max(0, Math.round((now - at) / 60000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 36) return `${h} h ago`;
  const d = Math.round(h / 24);
  return `${d} day${d === 1 ? '' : 's'} ago`;
}

/**
 * local: { name, at } (the table's remembered session) or null; saved: { name, at } (the last Save session) or null.
 * Returns { kind: 'table' | 'resume', name, tip } or null when there is nothing to continue.
 */
export function continueChoice(local, saved, now = Date.now()) {
  const L = local && local.name ? local : null;
  const S = saved && saved.at ? saved : null;
  if (!L && !S) return null;
  if (S && (!L || (S.at || 0) > (L.at || 0)))
    return { kind: 'resume', name: S.name || (L && L.name) || 'Saved session', tip: `Your session saved ${agoText(S.at, now)} (Save session, from where your things are saved)` };
  return { kind: 'table', name: L.name, tip: L.at ? `As the table left it ${agoText(L.at, now)}` : 'As the table left it in this browser' };
}
