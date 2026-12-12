// TM1.16.0: where the user's things are saved — one choice per browser ("tm1:store"):
//   'folder'  a folder on this computer (Chrome and Edge's folder picker)
//   'browser' this browser only (IndexedDB), for browsers with no folder picker
//   'github'  a GitHub repo (github.js), as before
// createStore() gives the editor, the DM table, the Lab and the Bestiary one library object whatever the choice: the
// same calls as createLibrary() (list, load, save, remove, readAll, listDocs, loadDoc, saveDoc, removeDoc) plus the
// slot editor's (canWrite, loadDocAt, saveDocAt). The folder and browser code is in local.js, loaded when first used,
// so the players' download only gains this file. Public maps (maps/public/ beside the pages) open for everyone,
// read only: their ids start "public:" and saving one makes a new map.
import { createLibrary, libraryError } from './github.js';

export const STORE_KINDS = ['folder', 'browser', 'github'];
export const PUBLIC_PREFIX = 'public:';
export const isPublicId = (id) => typeof id === 'string' && id.startsWith(PUBLIC_PREFIX);
const TOKEN_KEY = 'tm1:gh-token'; // sessionStorage: the token when "Remember my token" is off

// TM1.20.0 (B): until a place is chosen, things are kept in this browser for the moment ('browser' files), and the
// first save asks where (the page's asker, setAskWhere). The choice copies those files to the chosen place (copy,
// check, then delete the browser copy, so a failure loses nothing).
let askWhere = null;
let asking = null;
/** The page's "where should your things be saved?" dialog: () => Promise<boolean> (true when a place was chosen). */
export function setAskWhere(fn) {
  askWhere = fn;
}
const LATER_KEY = 'tm1:store-later'; // sessionStorage: cancelled on this page visit; asked again next time

/** Can this browser save to a folder the user picks? */
export const canPickFolder = () => typeof globalThis.showDirectoryPicker === 'function';

function session() {
  try {
    return globalThis.sessionStorage || null;
  } catch {
    return null;
  }
}

/** The GitHub settings { owner, repo, branch, token, remember }: the token from this tab when it isn't remembered. */
export function readGhConfig(settings) {
  const saved = { ...(settings.get('gh', {}) || {}) };
  if (saved.remember === false) saved.token = (session() && session().getItem(TOKEN_KEY)) || '';
  return saved;
}

/** Keep the GitHub settings: the token in this browser when `remember` isn't false, else in this tab only. */
export function writeGhConfig(settings, config) {
  const { token, ...rest } = config || {};
  const tab = session();
  if (rest.remember === false) {
    if (tab) {
      if (token) tab.setItem(TOKEN_KEY, token);
      else tab.removeItem(TOKEN_KEY);
    }
    settings.set('gh', rest);
  } else {
    if (tab) tab.removeItem(TOKEN_KEY);
    settings.set('gh', token ? { ...rest, token } : rest);
  }
}

/** Where public maps are read from: maps/public/ beside the page. */
const publicBase = () => new URL('maps/public/', globalThis.location ? globalThis.location.href : 'http://localhost/').href;

/**
 * createStore({ settings, fetch, local })
 *   settings: core/settings.js (get/set), the same "tm1:" keys every page uses
 *   local:    () => import('./local.js') (a test may give its own)
 */
export function createStore({ settings, fetch: fetchFn = (...args) => globalThis.fetch(...args), local = () => import('./local.js'), apiBase } = {}) {
  const readConfig = () => readGhConfig(settings);
  const writeConfig = (config) => writeGhConfig(settings, config);
  const github = createLibrary({
    readConfig,
    readShas: () => settings.get('gh-sha', {}) || {},
    writeShas: (shas) => settings.set('gh-sha', shas),
    fetch: fetchFn,
    ...(apiBase ? { apiBase } : {}),
  });
  const kind = () => {
    const k = settings.get('store', null);
    return STORE_KINDS.includes(k) ? k : null;
  };
  let localLib = null; // { kind, lib }
  async function backend() {
    const k = kind() || 'browser'; // TM1.20.0 (B): not chosen yet: this browser for the moment
    if (k === 'github') return github;
    if (!localLib || localLib.kind !== k) {
      const made = (await local()).createLocalLibrary(k, settings);
      localLib = { kind: k, lib: made };
    }
    return localLib.lib;
  }
  const call = (name) => async (...args) => (await backend())[name](...args);
  // TM1.20.0 (B): the first save (no place chosen yet) asks where; one question however many saves are waiting
  async function firstSave() {
    if (kind() || !askWhere) return;
    try {
      if (session() && session().getItem(LATER_KEY)) return;
    } catch {
      // asked as usual
    }
    asking ||= Promise.resolve().then(() => askWhere()).catch(() => false).finally(() => {
      asking = null;
    });
    const chosen = await asking;
    if (!chosen && !kind()) try {
      if (session()) session().setItem(LATER_KEY, '1');
    } catch {
      // asked again at the next save
    }
  }
  // documents (characters, sessions, the Armoury…) don't ask by themselves: the table writes some while you play.
  // The Save buttons that write them call askFirst() first; until then they're kept in this browser.
  const write = (name) => async (...args) => (await backend())[name](...args);
  /** Copy what was kept in this browser before the choice to the chosen place; true when everything arrived. */
  async function moveProvisional() {
    const k = kind();
    if (!k || k === 'browser') return true;
    const L = await local();
    if (!L.browserFiles) return true;
    const from = L.browserFiles();
    const paths = await from.all();
    let ok = true;
    for (const path of paths) {
      const text = await from.read(path);
      if (text === null) continue;
      try {
        let out = text;
        const there = await this_.loadDocAt(path).catch(() => ({ text: null, sha: null }));
        if (path === 'maps/index.json' && there && there.text) out = mergeIndex(there.text, text);
        await this_.saveDocAt(path, out, (there && there.sha) || null, 'Copied from this browser');
        const back = await this_.loadDocAt(path);
        if (!back || back.text === null || (path !== 'maps/index.json' && back.text !== out)) throw new Error('not saved');
        await from.remove(path);
      } catch {
        ok = false; // kept in this browser; tried again at the next choice
      }
    }
    return ok;
  }
  let this_ = null;
  let docs = null; // the slot editor's GitHub calls (docs-at.js), loaded when first used
  const githubDocs = async () => (docs ||= import('./docs-at.js').then((m) => m.docsAt(github)));
  const onConnect = new Set();

  // ---- public maps
  let publicList = null;
  async function listPublic() {
    if (!publicList) publicList = (async () => {
      const response = await fetchFn(publicBase() + 'index.json', { cache: 'no-cache' });
      if (!response.ok) throw libraryError('missing');
      const entries = await response.json();
      return (Array.isArray(entries) ? entries : []).filter((e) => e && e.id && e.file).map((e) => ({ id: PUBLIC_PREFIX + e.id, file: String(e.file),
        name: String(e.name || e.id), updated: +e.updated || 0, cols: +e.cols || 0, rows: +e.rows || 0, count: +e.count || 0, public: true }));
    })().catch((error) => {
      publicList = null;
      throw error.code ? error : libraryError('network');
    });
    return publicList;
  }
  async function loadPublic(id, name) {
    const entry = (await listPublic()).find((e) => e.id === id);
    if (!entry || !/^[a-z0-9-]+\.json$/.test(entry.file)) throw libraryError('missing');
    let response;
    try {
      response = await fetchFn(publicBase() + entry.file, { cache: 'no-cache' });
    } catch {
      throw libraryError('network');
    }
    if (!response.ok) throw libraryError('missing');
    return { id, name: name || entry.name, text: await response.text(), public: true };
  }

  this_ = {
    kind,
    readConfig,
    writeConfig,
    github,
    /** Is the library usable (and, for GitHub, a token given)? Not chosen yet: this browser, for the moment. A folder may still need the browser's OK (needsAllow). */
    connected: () => (kind() === 'github' ? github.connected() : true),
    /** TM1.20.0 (B): has a place been chosen? */
    chosen: () => !!kind(),
    moveProvisional: () => moveProvisional(),
    /** Choose where things are saved. `folder` is the picked FileSystemDirectoryHandle when kind is 'folder'. */
    async choose(k, { folder, github: gh } = {}) {
      if (!STORE_KINDS.includes(k)) throw new Error('Unknown store ' + k);
      if (k === 'github') {
        writeConfig(gh || readConfig());
        github.forgetShas();
      }
      if (k === 'folder' && folder) await (await local()).keepFolder(folder);
      const was = kind();
      settings.set('store', k);
      localLib = null;
      try {
        if (session()) session().removeItem(LATER_KEY);
      } catch {
        // nothing to forget
      }
      if (!was && k !== 'browser') await moveProvisional().catch(() => false);
      for (const fn of onConnect) fn();
    },
    /** The folder's name, or '' (folder only). */
    async folderName() {
      return kind() === 'folder' ? (await local()).folderName() : '';
    },
    /** Does the folder need the user's OK again (after the browser restarted)? */
    async needsAllow() {
      return kind() === 'folder' ? (await local()).needsAllow() : false;
    },
    /** Ask for the folder's OK; call from a click. Resolves true when it is given. */
    async allow() {
      const ok = kind() === 'folder' ? await (await local()).allowFolder() : true;
      if (ok) for (const fn of onConnect) fn();
      return ok;
    },
    /** Run `fn` when the place is chosen or the folder allowed (the DM table re-reads its characters). */
    onConnect: (fn) => onConnect.add(fn),
    /** TM1.20.0 (B): a Save button's first press with no place chosen asks where (once, however many wait). */
    askFirst: () => firstSave(),
    list: call('list'),
    async load(id, name) {
      return isPublicId(id) ? loadPublic(id, name) : (await backend()).load(id, name);
    },
    async save(options) {
      await firstSave();
      // a public map is never saved over: it becomes a new map of the user's own
      const o = isPublicId(options.id) ? { ...options, id: null, force: false } : options;
      return (await backend()).save(o);
    },
    async remove(id) {
      if (isPublicId(id)) throw libraryError('forbidden');
      return (await backend()).remove(id);
    },
    listPublic,
    testConnection: (candidate) => github.testConnection(candidate),
    readAll: call('readAll'),
    forgetShas: () => github.forgetShas(),
    listDocs: call('listDocs'),
    loadDoc: call('loadDoc'),
    saveDoc: write('saveDoc'),
    removeDoc: call('removeDoc'),
    async canWrite() {
      const k = kind();
      if (k === 'github') return (await githubDocs()).canWrite();
      return !(await this.needsAllow());
    },
    async loadDocAt(path) {
      return kind() === 'github' ? (await githubDocs()).loadDocAt(path) : (await backend()).loadDocAt(path);
    },
    async saveDocAt(path, text, sha, message) {
      return kind() === 'github' ? (await githubDocs()).saveDocAt(path, text, sha, message) : (await backend()).saveDocAt(path, text, sha, message);
    },
  };
  return this_;
}

/** Two maps/index.json texts as one (the chosen place's entries, then this browser's by id). */
export function mergeIndex(thereText, hereText) {
  const read = (t) => {
    try {
      const v = JSON.parse(t);
      return Array.isArray(v) ? v : [];
    } catch {
      return [];
    }
  };
  const here = read(hereText);
  const ids = new Set(here.map((e) => e && e.id));
  return JSON.stringify([...read(thereText).filter((e) => e && !ids.has(e.id)), ...here], null, 1) + '\n';
}
