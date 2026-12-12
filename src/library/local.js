// TM1.16.0: the user's things kept on this computer (store.js loads this when first used):
//   'folder'  a folder the user picked (the File System Access API in Chrome and Edge). Its handle is kept in this
//             browser's database; after the browser restarts it asks once more before the page may use the folder.
//   'browser' this browser's own database, for browsers with no folder picker (Firefox, Safari).
// Both keep the GitHub library's layout, so a folder, a zip backup and a repo hold the same files:
//   maps/<id>.json, maps/index.json, characters/<id>.json, custom/custom-slots.json, slots/books.slots.json
// There is one writer (this browser), so saves never check for changes made somewhere else.
import { openStorage } from '../core/storage.js';
import { cleanMapName, libraryError, mapSlug, nameFromFile } from './github.js';

const HANDLE_KEY = 'lib:folder';
const FILE_KEY = 'lib:file:';
let db = null;
const database = () => (db ||= openStorage({}));

/** Keep the folder the user picked. */
export async function keepFolder(handle) {
  await (await database()).put('state', HANDLE_KEY, handle);
}
const folderHandle = async () => (await database()).get('state', HANDLE_KEY);
export async function folderName() {
  const handle = await folderHandle();
  return handle ? handle.name : '';
}
async function permission(handle, ask) {
  const options = { mode: 'readwrite' };
  if (!handle.queryPermission) return 'granted';
  let state = await handle.queryPermission(options);
  if (state === 'prompt' && ask) {
    try {
      state = await handle.requestPermission(options);
    } catch {
      // no click to ask from: stays 'prompt'
    }
  }
  return state;
}
export async function needsAllow() {
  const handle = await folderHandle();
  return !!handle && (await permission(handle, false)) !== 'granted';
}
/** Ask the browser for the folder again (call from a click). */
export async function allowFolder() {
  const handle = await folderHandle();
  return !!handle && (await permission(handle, true)) === 'granted';
}

const cleanPath = (path) => {
  const parts = String(path).split('/').filter(Boolean);
  if (!parts.length || parts.some((p) => p === '.' || p === '..')) throw libraryError('missing');
  return parts;
};

/** Files in the picked folder: read(path) -> text | null, write, list(folder) -> names, remove. */
function folderFiles() {
  async function root() {
    const handle = await folderHandle();
    if (!handle) throw libraryError('nodb');
    if ((await permission(handle, true)) !== 'granted') throw libraryError('folder');
    return handle;
  }
  async function dir(parts, create) {
    let at = await root();
    for (const name of parts) at = await at.getDirectoryHandle(name, { create });
    return at;
  }
  const notFound = (error) => error && (error.name === 'NotFoundError' || error.name === 'TypeMismatchError');
  const wrap = async (work) => {
    try {
      return await work();
    } catch (error) {
      if (error && error.code) throw error;
      if (error && error.name === 'NotAllowedError') throw libraryError('folder');
      throw libraryError('http');
    }
  };
  return {
    read: (path) => wrap(async () => {
      const parts = cleanPath(path);
      try {
        const file = await (await (await dir(parts.slice(0, -1), false)).getFileHandle(parts.at(-1))).getFile();
        return await file.text();
      } catch (error) {
        if (notFound(error)) return null;
        throw error;
      }
    }),
    write: (path, text) => wrap(async () => {
      const parts = cleanPath(path);
      const file = await (await dir(parts.slice(0, -1), true)).getFileHandle(parts.at(-1), { create: true });
      const out = await file.createWritable();
      await out.write(text);
      await out.close();
    }),
    list: (folder) => wrap(async () => {
      let at;
      try {
        at = await dir(cleanPath(folder), false);
      } catch (error) {
        if (notFound(error)) return [];
        throw error;
      }
      const names = [];
      for await (const [name, entry] of at.entries()) if (entry.kind === 'file') names.push(name);
      return names.sort();
    }),
    remove: (path) => wrap(async () => {
      const parts = cleanPath(path);
      try {
        await (await dir(parts.slice(0, -1), false)).removeEntry(parts.at(-1));
      } catch (error) {
        if (!notFound(error)) throw error;
      }
    }),
  };
}

/** Files in this browser's database. */
export function browserFiles(store = database()) {
  const key = (path) => FILE_KEY + cleanPath(path).join('/');
  const s = async () => store;
  return {
    read: async (path) => {
      const value = await (await s()).get('state', key(path));
      return typeof value === 'string' ? value : null;
    },
    write: async (path, text) => (await s()).put('state', key(path), String(text)),
    list: async (folder) => {
      const pre = FILE_KEY + cleanPath(folder).join('/') + '/';
      return (await (await s()).keys('state')).filter((k) => String(k).startsWith(pre)).map((k) => String(k).slice(pre.length))
        .filter((name) => !name.includes('/')).sort();
    },
    remove: async (path) => (await s()).remove('state', key(path)),
    /** TM1.20.0 (B): every file kept here, as paths (what the first choice copies to the chosen place). */
    all: async () => (await (await s()).keys('state')).filter((k) => String(k).startsWith(FILE_KEY)).map((k) => String(k).slice(FILE_KEY.length)).sort(),
  };
}

/** A library with createLibrary()'s calls on top of files { read, write, list, remove }. */
export function libraryOnFiles(files) {
  async function readIndex() {
    const text = await files.read('maps/index.json');
    if (text !== null) {
      try {
        const entries = JSON.parse(text);
        if (Array.isArray(entries)) return entries;
      } catch {
        // rebuilt from the files below
      }
    }
    return (await files.list('maps')).filter((n) => /\.json$/.test(n) && n !== 'index.json')
      .map((n) => ({ id: n.replace(/\.json$/, ''), name: nameFromFile(n) }));
  }
  const writeIndex = (entries) => files.write('maps/index.json',
    JSON.stringify(entries.sort((a, b) => (+b.updated || 0) - (+a.updated || 0)), null, 1) + '\n');
  const safeId = (id) => {
    if (!/^[a-z0-9][a-z0-9-]*$/i.test(String(id))) throw libraryError('missing');
    return String(id);
  };

  async function list() {
    return (await readIndex()).filter((e) => e && e.id).map((e) => ({ id: String(e.id), name: cleanMapName(e.name), updated: +e.updated || 0,
      cols: +e.cols || 0, rows: +e.rows || 0, count: +e.count || 0 })).sort((a, b) => b.updated - a.updated);
  }
  async function load(id, name) {
    const text = await files.read(`maps/${safeId(id)}.json`);
    if (text === null) throw libraryError('missing');
    let found = name;
    if (found === undefined) {
      const entry = (await list()).find((item) => item.id === id);
      found = entry ? entry.name : id;
    }
    return { id, name: cleanMapName(found), text };
  }
  async function save({ id: givenId, name: givenName, text }) {
    let data = {};
    try {
      data = JSON.parse(text) || {};
    } catch {
      // saved as it is
    }
    const id = givenId ? safeId(givenId) : mapSlug(givenName) + '-' + Date.now().toString(36);
    const name = cleanMapName(givenName);
    await files.write(`maps/${id}.json`, text);
    const entry = { id, name, updated: Date.now(), cols: +data.cols || 0, rows: +data.rows || 0,
      count: Array.isArray(data.objects) ? data.objects.length : 0, bytes: text.length };
    await writeIndex((await readIndex()).filter((e) => e && e.id !== id).concat([entry]));
    return { id, name };
  }
  async function remove(id) {
    await files.remove(`maps/${safeId(id)}.json`);
    await writeIndex((await readIndex()).filter((e) => e && e.id !== id));
  }
  async function readAll(onProgress = () => {}) {
    const items = await list();
    const out = [];
    const bad = [];
    const used = new Set();
    for (let i = 0; i < items.length; i++) {
      onProgress(i, items.length, items[i].name);
      try {
        const map = await load(items[i].id, items[i].name);
        const base = mapSlug(map.name);
        let fileName = base;
        for (let copy = 2; used.has(fileName); copy++) fileName = base + '-' + copy;
        used.add(fileName);
        out.push({ name: fileName + '.json', text: map.text, time: items[i].updated });
      } catch {
        bad.push(items[i].name);
      }
    }
    return { files: out, bad };
  }
  async function loadDoc(path) {
    const text = await files.read(path);
    if (text === null) throw libraryError('missing');
    return text;
  }
  return {
    connected: () => true,
    list,
    load,
    save,
    remove,
    readAll,
    listDocs: async (folder) => (await files.list(folder)).map((name) => ({ name, path: cleanPath(folder).join('/') + '/' + name })),
    loadDoc,
    saveDoc: (path, text) => files.write(path, text),
    removeDoc: (path) => files.remove(path),
    loadDocAt: async (path) => ({ text: await files.read(path), sha: null }),
    saveDocAt: async (path, text) => {
      await files.write(path, text);
      return null;
    },
  };
}

/**
 * TM1.23.0 (B): pictures (map previews) as bytes: read(path) -> Blob | null, write(path, blob). A folder keeps a real
 * file; this browser keeps the Blob in its database (its text reads skip it, so the first choice of a place doesn't copy it).
 */
export function blobFiles(kind) {
  if (kind === 'folder') {
    const f = folderFiles();
    return {
      write: f.write,
      read: async (path) => {
        const parts = cleanPath(path);
        const handle = await folderHandle();
        if (!handle || (await permission(handle, false)) !== 'granted') return null;
        try {
          let at = handle;
          for (const name of parts.slice(0, -1)) at = await at.getDirectoryHandle(name);
          return await (await at.getFileHandle(parts.at(-1))).getFile();
        } catch {
          return null;
        }
      },
    };
  }
  const key = (path) => FILE_KEY + cleanPath(path).join('/');
  return {
    write: async (path, blob) => (await database()).put('state', key(path), blob),
    read: async (path) => {
      const v = await (await database()).get('state', key(path));
      return v instanceof Blob ? v : null;
    },
  };
}

/** The library for store kind 'folder' or 'browser'. */
export function createLocalLibrary(kind) {
  return libraryOnFiles(kind === 'folder' ? folderFiles() : browserFiles());
}
