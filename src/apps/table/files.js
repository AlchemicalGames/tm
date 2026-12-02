// The DM table's ways in and out: the map library (the same GitHub repo and settings as the editor), the
// editor page (carrying the map), and the TV page.
import { createLibrary } from '../../library/github.js';
import { pageHref } from '../boot.js';
import { settings } from './prefs.js';

/** sessionStorage key the editor's Play and the table's Edit hand the map over in: { name, id, text }. */
export const HANDOFF_KEY = 'tm1:handoff';

// Library settings and the versions last seen are the editor's ("tm1:gh", "tm1:gh-sha"): one library per browser.
const readConfig = () => settings.get('gh', {}) || {};
const writeConfig = (config) => settings.set('gh', config);
export const github = createLibrary({ // TM0.9: lent to the dnd plug-in (characters/ in the same repo)
  readConfig,
  readShas: () => settings.get('gh-sha', {}) || {},
  writeShas: (shas) => settings.set('gh-sha', shas),
});

// TM1.0.1: the dialogs are fetched the first time the library is opened (the table was over its 600 KB budget by 0.4 KB
// on GitHub's machine; this takes about 3.5 KB off the first load).
let dialogs = null;
const loadDialogs = () => (dialogs ||= import('../shared/library-dialogs.js')
  .then((m) => m.createLibraryDialogs({ library: github, readConfig, writeConfig })));
const later = (name) => (...args) => loadDialogs().then((d) => d[name](...args)).catch((e) => {
  dialogs = null; // try again next time (a dropped connection)
  console.error(e);
});
/** v63's TMELib: openDialog({ current, onLocal, onDeleted, onOpen }) and the other library dialogs (loaded when first used). */
export const library = { openDialog: later('openDialog'), saveDialog: later('saveDialog'), settingsDialog: later('settingsDialog'), close: () => dialogs && dialogs.then((d) => d.close()) };

/** The map handed over by the editor's Play button, once (it is removed when read), or null. */
export function takeHandoff() {
  try {
    const handoff = JSON.parse(sessionStorage.getItem(HANDOFF_KEY) || 'null');
    sessionStorage.removeItem(HANDOFF_KEY);
    return handoff && typeof handoff.text === 'string' ? handoff : null;
  } catch {
    return null;
  }
}

// set by main.js: what the table has open ({ name, id, text }), for carrying it back to the editor
let current = () => null;
export function setCurrentMap(read) {
  current = read;
}

/** The Edit button: open the editor with the map that is on the table (as v63's editor reopened its own map). */
export function goEditor() {
  const open = current();
  if (open && open.text) {
    try {
      sessionStorage.setItem(HANDOFF_KEY, JSON.stringify(open));
      settings.set('lib-cur', open.id ? { id: String(open.id), name: String(open.name || 'Map').replace(/\.json$/i, '') } : null);
    } catch {
      // the editor opens its own autosaved map instead
    }
  }
  location.href = pageHref('editor');
}

/** Address of the players' screen page, for the TV window. */
export const openTvPage = () => new URL(pageHref('tv'), location.href).href;
