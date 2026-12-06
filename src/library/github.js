// The map library: maps kept as files in a GitHub repo (normally private), read and written through
// GitHub's contents API from the browser.
//
//   maps/<id>.json   one map per file, exactly the text the editor saves
//   maps/index.json  [{id, name, updated, cols, rows, count, bytes}], newest first
//
// The layout and the rules are v63's (TMELib), so a v63 library can be copied across as it is. Two v63
// faults are not copied: saving over a map this browser has never opened is now checked against the copy
// in the repo (v63 overwrote it), and backing up every map no longer downloads the index once per map.
//
// Nothing here touches the page; src/apps/shared/library-dialogs.js holds the dialogs.

export const GITHUB_API = 'https://api.github.com';

/** A library failure. `code` is one of: nodb auth forbidden rate missing conflict network http format. */
export function libraryError(code) {
  const error = new Error(code);
  error.code = code;
  return error;
}

/** What to tell the user about a failure. */
export function libraryMessage(error) {
  const code = error && error.code;
  if (code === 'nodb') return 'Your map library isn’t connected on this computer yet. Use Library settings to connect your GitHub repo.';
  if (code === 'auth') return 'GitHub didn’t accept the token (it may have expired). Update it in Library settings.';
  if (code === 'forbidden') return 'The token isn’t allowed to do that. It needs Contents: read and write on the map repo.';
  if (code === 'rate') return 'GitHub is limiting requests right now. Wait a minute and try again.';
  if (code === 'missing') return 'That map is no longer in the library.';
  if (code === 'conflict') return 'This map was changed somewhere else since you opened it.';
  return 'Couldn’t reach GitHub. Check your connection and try again.';
}

export const cleanMapName = (name) => String(name || '').replace(/\.json$/i, '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Untitled map';
export const mapSlug = (name) => cleanMapName(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'map';
export const nameFromFile = (fileName) => cleanMapName(String(fileName).replace(/\.json$/i, '').replace(/[-_]+/g, ' ')
  .replace(/\b\w/g, (letter) => letter.toUpperCase()));

/** Is this text a map file? (The full check happens when the map is opened.) */
export function looksLikeMap(text) {
  try {
    const data = JSON.parse(text);
    return !!data && typeof data === 'object' && Array.isArray(data.objects);
  } catch {
    return false;
  }
}

function toBase64(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let start = 0; start < bytes.length; start += 0x8000) binary += String.fromCharCode.apply(null, bytes.subarray(start, start + 0x8000));
  return btoa(binary);
}

/** The id git gives a file with this text (its "blob sha"), which the contents API uses to spot changes. */
export async function gitBlobSha(text) {
  const body = new TextEncoder().encode(text);
  const header = new TextEncoder().encode('blob ' + body.length + '\0');
  const all = new Uint8Array(header.length + body.length);
  all.set(header);
  all.set(body, header.length);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-1', all));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * createLibrary({ readConfig, readShas, writeShas, apiBase, fetch })
 *
 *   readConfig()   -> { owner, repo, branch, token } (any of them may be missing)
 *   readShas()     -> { mapId: sha } as last seen by this browser;  writeShas(shas) keeps it
 *
 * Every method rejects with libraryError(code) on failure.
 */
export function createLibrary({ readConfig, readShas, writeShas, apiBase = () => GITHUB_API, fetch: fetchFn = (...args) => globalThis.fetch(...args) }) {
  function config() {
    const raw = readConfig() || {};
    return raw.owner && raw.repo && raw.token ? { owner: raw.owner, repo: raw.repo, branch: raw.branch || 'main', token: raw.token } : null;
  }
  function need() {
    const found = config();
    if (!found) throw libraryError('nodb');
    return found;
  }
  function rememberSha(id, sha) {
    const shas = readShas() || {};
    if (sha) shas[id] = sha;
    else delete shas[id];
    writeShas(shas);
  }

  async function request(cfg, method, url, { raw = false, body } = {}) {
    const headers = {
      Authorization: 'Bearer ' + cfg.token,
      Accept: raw ? 'application/vnd.github.raw' : 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    };
    if (body) headers['Content-Type'] = 'application/json';
    let response;
    try {
      response = await fetchFn(url, { method, cache: 'no-store', headers, body: body ? JSON.stringify(body) : undefined });
    } catch {
      throw libraryError('network');
    }
    if (response.ok) return raw ? response.text() : response.json();
    let details = null;
    try {
      details = await response.json();
    } catch {
      // no readable error body
    }
    const message = String((details && details.message) || '');
    if (response.status === 401) throw libraryError('auth');
    if (response.status === 429 || (response.status === 403 && (response.headers.get('x-ratelimit-remaining') === '0' || /rate limit/i.test(message)))) {
      throw libraryError('rate');
    }
    if (response.status === 403) throw libraryError('forbidden');
    if (response.status === 404) throw libraryError('missing');
    if (response.status === 409 || (response.status === 422 && /sha/i.test(message))) throw libraryError('conflict');
    throw libraryError('http');
  }

  const repoUrl = (cfg) => `${apiBase()}/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}`;
  const contentsUrl = (cfg, path, forRead) => `${repoUrl(cfg)}/contents/${path.split('/').map(encodeURIComponent).join('/')}`
    + (forRead ? '?ref=' + encodeURIComponent(cfg.branch) : '');
  const readText = (cfg, path) => request(cfg, 'GET', contentsUrl(cfg, path, true), { raw: true });

  /** The sha of the file now in the repo, or null if there is none. */
  async function remoteSha(cfg, path) {
    try {
      const info = await request(cfg, 'GET', contentsUrl(cfg, path, true));
      return (info && info.sha) || null;
    } catch (error) {
      if (error.code === 'missing') return null;
      throw error;
    }
  }

  async function writeFile(cfg, path, text, sha, message) {
    const body = { message, content: toBase64(text), branch: cfg.branch };
    if (sha) body.sha = sha;
    const result = await request(cfg, 'PUT', contentsUrl(cfg, path), { body });
    return (result && result.content && result.content.sha) || null;
  }

  /** Read, change and write maps/index.json; tried again if another save got there first. */
  async function editIndex(cfg, change, what) {
    for (let attempt = 0; attempt < 4; attempt++) {
      let entries = [];
      let sha = null;
      try {
        const text = await readText(cfg, 'maps/index.json');
        entries = JSON.parse(text);
        if (!Array.isArray(entries)) entries = [];
        sha = await gitBlobSha(text);
      } catch (error) {
        if (error.code !== 'missing' && !(error instanceof SyntaxError)) throw error;
      }
      entries = change(entries).sort((a, b) => (+b.updated || 0) - (+a.updated || 0));
      try {
        await writeFile(cfg, 'maps/index.json', JSON.stringify(entries, null, 1) + '\n', sha, 'Index: ' + what);
        return;
      } catch (error) {
        if (error.code !== 'conflict') throw error;
      }
    }
    throw libraryError('conflict');
  }

  /** Every map in the library, newest first: [{ id, name, updated, cols, rows, count }]. */
  async function list() {
    const cfg = need();
    let entries;
    try {
      entries = JSON.parse(await readText(cfg, 'maps/index.json'));
    } catch (error) {
      if (error.code !== 'missing') throw error;
      // no index yet: fall back to the file list
      let folder = [];
      try {
        folder = await request(cfg, 'GET', contentsUrl(cfg, 'maps', true));
      } catch (folderError) {
        if (folderError.code !== 'missing') throw folderError;
      }
      entries = (Array.isArray(folder) ? folder : [])
        .filter((file) => file.type === 'file' && /\.json$/.test(file.name) && file.name !== 'index.json')
        .map((file) => ({ id: file.name.replace(/\.json$/, ''), name: nameFromFile(file.name) }));
    }
    return (Array.isArray(entries) ? entries : [])
      .filter((entry) => entry && entry.id)
      .map((entry) => ({ id: String(entry.id), name: cleanMapName(entry.name), updated: +entry.updated || 0, cols: +entry.cols || 0,
        rows: +entry.rows || 0, count: +entry.count || 0 }))
      .sort((a, b) => b.updated - a.updated);
  }

  /** Read one map's text, and remember which version this browser has. `name` saves looking it up in the index. */
  async function load(id, name) {
    const cfg = need();
    const text = await readText(cfg, `maps/${id}.json`);
    rememberSha(id, await gitBlobSha(text));
    let found = name;
    if (found === undefined) {
      found = id;
      try {
        const entry = (await list()).find((item) => item.id === id);
        if (entry) found = entry.name;
      } catch {
        // the map itself was read; its name is only for show
      }
    }
    return { id, name: cleanMapName(found), text };
  }

  /**
   * Save a map: { id (omit for a new map), name, text, force }.
   * Saving over an existing map fails with "conflict" when the copy in the repo is not the one this browser
   * last read or wrote, unless `force` is set (the user chose to overwrite).
   */
  async function save({ id: givenId, name: givenName, text, force = false }) {
    const cfg = need();
    let data = {};
    try {
      data = JSON.parse(text) || {};
    } catch {
      // saved as it is; the index just gets no size
    }
    const id = givenId || mapSlug(givenName) + '-' + Date.now().toString(36);
    const path = `maps/${id}.json`;
    const name = cleanMapName(givenName);
    let sha = null;
    if (givenId) {
      const known = (readShas() || {})[id];
      if (force) sha = await remoteSha(cfg, path);
      else if (known) sha = known;
      else {
        sha = await remoteSha(cfg, path);
        if (sha) throw libraryError('conflict'); // in the repo, but never read here: don't overwrite it unseen
      }
    }
    rememberSha(id, await writeFile(cfg, path, text, sha, `Save map: ${name}`));
    const entry = { id, name, updated: Date.now(), cols: +data.cols || 0, rows: +data.rows || 0,
      count: Array.isArray(data.objects) ? data.objects.length : 0, bytes: text.length };
    await editIndex(cfg, (entries) => entries.filter((item) => item && item.id !== id).concat([entry]), name);
    return { id, name };
  }

  async function remove(id) {
    const cfg = need();
    const path = `maps/${id}.json`;
    const sha = await remoteSha(cfg, path);
    if (sha) await request(cfg, 'DELETE', contentsUrl(cfg, path), { body: { message: 'Delete map: ' + id, sha, branch: cfg.branch } });
    rememberSha(id, null);
    await editIndex(cfg, (entries) => entries.filter((item) => item && item.id !== id), 'remove ' + id);
  }

  /** Check settings before they are saved: resolves to { ok, text }. */
  async function testConnection(candidate) {
    try {
      const repo = await request(candidate, 'GET', repoUrl(candidate));
      if (repo.permissions && !repo.permissions.push) {
        return { ok: false, text: 'Connected, but this token can only read the repo. Give it Contents: read and write.' };
      }
      let count = 0;
      try {
        count = JSON.parse(await readText(candidate, 'maps/index.json')).length;
      } catch {
        // an empty library has no index yet
      }
      return { ok: true, text: `Connected to ${repo.full_name}${repo.private ? ' (private)' : ''}. ${count} map${count === 1 ? '' : 's'} in the library.`
        + (repo.private ? '' : ' Warning: this repo is PUBLIC, so anyone can read your maps.') };
    } catch (error) {
      return { ok: false, text: error.code === 'missing'
        ? 'Repo not found. Check the owner and name, and that the token has access to this repo.' : libraryMessage(error) };
    }
  }

  /**
   * Read every map for a backup: resolves to { files: [{ name, text, time }], bad: [names] }.
   * The index is read once; `onProgress(done, total, name)` is called before each map.
   */
  async function readAll(onProgress = () => {}) {
    const items = await list();
    const files = [];
    const bad = [];
    const used = new Set();
    for (let position = 0; position < items.length; position++) {
      const item = items[position];
      onProgress(position, items.length, item.name);
      try {
        const map = await load(item.id, item.name);
        const base = mapSlug(map.name);
        let fileName = base;
        for (let copy = 2; used.has(fileName); copy++) fileName = base + '-' + copy;
        used.add(fileName);
        files.push({ name: fileName + '.json', text: map.text, time: item.updated });
      } catch {
        bad.push(item.name);
      }
    }
    return { files, bad };
  }

  // TM0.9: other files beside the maps (the DM's characters/ folder): last write wins, the DM is the only writer
  /** Files in a folder of the repo: [{ name, path }] (empty if the folder isn't there yet). */
  async function listDocs(folder) {
    const cfg = need();
    try {
      const found = await request(cfg, 'GET', contentsUrl(cfg, folder, true));
      return (Array.isArray(found) ? found : []).filter((f) => f.type === 'file').map((f) => ({ name: f.name, path: f.path }));
    } catch (error) {
      if (error.code === 'missing') return [];
      throw error;
    }
  }
  const loadDoc = (path) => readText(need(), path);
  async function saveDoc(path, text, message) {
    const cfg = need();
    await writeFile(cfg, path, text, await remoteSha(cfg, path), message);
  }
  async function removeDoc(path, message) {
    const cfg = need();
    const sha = await remoteSha(cfg, path);
    if (sha) await request(cfg, 'DELETE', contentsUrl(cfg, path), { body: { message, sha, branch: cfg.branch } });
  }

  // TM1.0.8: the slot editor — can this token write to the repo, and a file read and saved with a check that nobody
  // changed it in between (the same conflict check as maps)
  /** Whether the connected token can write to the repo (GitHub's permissions.push); false when not connected. */
  async function canWrite() {
    const cfg = config();
    if (!cfg) return false;
    const repo = await request(cfg, 'GET', repoUrl(cfg));
    return !!(repo && repo.permissions && repo.permissions.push);
  }
  /** A file's text and the version read: { text, sha }, or { text: null, sha: null } when it isn't there yet. */
  async function loadDocAt(path) {
    const cfg = need();
    const sha = await remoteSha(cfg, path);
    return sha ? { text: await readText(cfg, path), sha } : { text: null, sha: null };
  }
  /** Save over the version read (`sha`, or null for a new file): a 'conflict' error if it changed since. The new sha. */
  const saveDocAt = (path, text, sha, message) => writeFile(need(), path, text, sha, message);

  return { connected: () => !!config(), list, load, save, remove, testConnection, readAll, forgetShas: () => writeShas({}), listDocs, loadDoc, saveDoc, removeDoc, canWrite, loadDocAt, saveDocAt };
}
