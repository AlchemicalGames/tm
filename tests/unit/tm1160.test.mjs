// TM1.16.0: where things are saved (store.js): a folder or this browser (local.js) or a GitHub repo, the "Remember my
// token" tick box, and the public maps (read only: saving one makes a new map).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSettings } from '../../src/core/settings.js';
import { createStore, isPublicId, readGhConfig, writeGhConfig } from '../../src/library/store.js';
import { browserFiles, libraryOnFiles } from '../../src/library/local.js';
import { createFakeGitHub } from '../helpers/fake-github.mjs';

const MAP = (objects) => JSON.stringify({ cols: 20, rows: 10, objects: Array.from({ length: objects }, () => ['tree', 60, 60]) });
const failsWith = (code) => (error) => error.code === code;

function memoryBackend() {
  const values = new Map();
  return {
    values,
    getItem: (key) => (values.has(key) ? values.get(key) : null),
    setItem: (key, value) => void values.set(key, String(value)),
    removeItem: (key) => void values.delete(key),
    key: (index) => [...values.keys()][index] ?? null,
    get length() {
      return values.size;
    },
  };
}
const memoryFiles = () => {
  const files = new Map();
  return {
    files,
    read: async (path) => (files.has(path) ? files.get(path) : null),
    write: async (path, text) => void files.set(path, text),
    list: async (folder) => [...files.keys()].filter((p) => p.startsWith(folder + '/') && !p.slice(folder.length + 1).includes('/')).map((p) => p.slice(folder.length + 1)).sort(),
    remove: async (path) => void files.delete(path),
  };
};
const PUBLIC = [{ id: 'camp', file: 'camp.json', name: 'Camp', cols: 38, rows: 22, count: 1 }];
/** A fetch that serves the public maps and passes GitHub's calls on. */
const withPublic = (github) => async (url, options) => {
  const u = String(url);
  if (u.endsWith('/maps/public/index.json')) return new Response(JSON.stringify(PUBLIC));
  if (u.endsWith('/maps/public/camp.json')) return new Response(MAP(1));
  if (u.includes('/maps/public/')) return new Response('', { status: 404 });
  return github.fetch(url, options);
};
function setUp({ kind, files = memoryFiles(), github = createFakeGitHub() } = {}) {
  const backend = memoryBackend();
  const settings = createSettings({ backend });
  if (kind) settings.set('store', kind);
  const local = async () => ({ createLocalLibrary: () => libraryOnFiles(files), keepFolder: async () => {}, folderName: async () => 'Maps',
    needsAllow: async () => false, allowFolder: async () => true });
  const store = createStore({ settings, fetch: withPublic(github), local });
  return { store, settings, backend, files, github };
}

// TM1.20.0 (B): changed on purpose: until a place is chosen, things are kept in this browser for the moment
test('nothing chosen yet: this browser for the moment, not chosen', () => {
  const { store } = setUp();
  assert.equal(store.kind(), null);
  assert.equal(store.chosen(), false);
  assert.equal(store.connected(), true);
});

test('an old GitHub setting alone does not pick GitHub (the first-run choice still shows)', () => {
  const { store, settings } = setUp();
  settings.set('gh', { owner: 'o', repo: 'r', token: 't' });
  assert.equal(store.kind(), null);
  assert.equal(store.chosen(), false); // TM1.20.0: the first save asks where
});

test('a folder (or this browser): save, list, load, save over, characters and custom files, delete', async () => {
  const { store, files } = setUp({ kind: 'folder' });
  assert.equal(store.connected(), true);
  assert.deepEqual(await store.list(), []);
  const saved = await store.save({ name: 'Goblin cave', text: MAP(3) });
  assert.match(saved.id, /^goblin-cave-[a-z0-9]+$/);
  assert.equal(files.files.get(`maps/${saved.id}.json`), MAP(3));
  const [entry] = await store.list();
  assert.deepEqual([entry.id, entry.name, entry.cols, entry.rows, entry.count], [saved.id, 'Goblin cave', 20, 10, 3]);
  assert.equal((await store.load(saved.id)).text, MAP(3));
  await store.save({ id: saved.id, name: 'Goblin cave', text: MAP(5) });
  assert.equal((await store.load(saved.id)).text, MAP(5));
  assert.equal((await store.list()).length, 1);
  // the same layout as the repo: characters/, custom/, slots/
  await store.saveDoc('characters/a1.json', '{"character":{}}');
  assert.deepEqual(await store.listDocs('characters'), [{ name: 'a1.json', path: 'characters/a1.json' }]);
  assert.equal(await store.loadDoc('characters/a1.json'), '{"character":{}}');
  await assert.rejects(store.loadDoc('custom/custom-slots.json'), failsWith('missing'));
  assert.deepEqual(await store.loadDocAt('slots/books.slots.json'), { text: null, sha: null });
  await store.saveDocAt('slots/books.slots.json', '{"slots":[]}', null, 'x');
  assert.equal((await store.loadDocAt('slots/books.slots.json')).text, '{"slots":[]}');
  assert.equal(await store.canWrite(), true);
  await store.removeDoc('characters/a1.json');
  assert.deepEqual(await store.listDocs('characters'), []);
  await store.remove(saved.id);
  assert.deepEqual(await store.list(), []);
  assert.equal(files.files.has(`maps/${saved.id}.json`), false);
  // a backup reads every map
  await store.save({ name: 'One', text: MAP(1) });
  await store.save({ name: 'Two', text: MAP(2) });
  const all = await store.readAll();
  assert.deepEqual(all.files.map((f) => f.name).sort(), ['one.json', 'two.json']);
});

test('a folder with maps but no index lists them from the files; a bad id is refused', async () => {
  const files = memoryFiles();
  files.files.set('maps/old-cave.json', MAP(2));
  const { store } = setUp({ kind: 'browser', files });
  assert.deepEqual((await store.list()).map((m) => [m.id, m.name]), [['old-cave', 'Old Cave']]);
  await assert.rejects(store.load('../token'), failsWith('missing'));
  await assert.rejects(store.loadDoc('../secrets.json'), failsWith('missing'));
});

test('this browser\'s files sit under their own keys in the database', async () => {
  const kept = new Map();
  const db = { get: async (s, k) => kept.get(k), put: async (s, k, v) => void kept.set(k, v), keys: async () => [...kept.keys()], remove: async (s, k) => void kept.delete(k) };
  const files = browserFiles(db);
  await files.write('maps/a.json', 'A');
  await files.write('maps/index.json', '[]');
  await files.write('characters/b.json', 'B');
  assert.deepEqual([...kept.keys()].sort(), ['lib:file:characters/b.json', 'lib:file:maps/a.json', 'lib:file:maps/index.json']);
  assert.deepEqual(await files.list('maps'), ['a.json', 'index.json']);
  assert.equal(await files.read('maps/a.json'), 'A');
  assert.equal(await files.read('maps/none.json'), null);
  await files.remove('maps/a.json');
  assert.deepEqual(await files.list('maps'), ['index.json']);
});

test('GitHub as the choice: the existing library, with the slot editor\'s calls', async () => {
  const github = createFakeGitHub();
  const { store, settings } = setUp({ github });
  await store.choose('github', { github: { owner: github.owner, repo: github.repo, branch: 'main', token: github.token, remember: true } });
  assert.equal(settings.get('store'), 'github');
  assert.equal(store.connected(), true);
  const saved = await store.save({ name: 'Camp copy', text: MAP(2) });
  assert.equal(github.files.get(`maps/${saved.id}.json`), MAP(2));
  assert.equal(await store.canWrite(), true);
  await store.saveDocAt('custom/custom-slots.json', '{"slots":[]}', null, 'Custom abilities');
  assert.equal(github.files.get('custom/custom-slots.json'), '{"slots":[]}');
});

test('Remember my token: on keeps it in this browser; off keeps it in this tab only', () => {
  const tab = memoryBackend();
  const had = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  Object.defineProperty(globalThis, 'sessionStorage', { value: tab, configurable: true, writable: true });
  try {
    const backend = memoryBackend();
    const settings = createSettings({ backend });
    writeGhConfig(settings, { owner: 'o', repo: 'r', branch: 'main', token: 'secret', remember: true });
    assert.equal(settings.get('gh').token, 'secret');
    assert.equal(tab.getItem('tm1:gh-token'), null);
    writeGhConfig(settings, { owner: 'o', repo: 'r', branch: 'main', token: 'secret', remember: false });
    assert.equal(settings.get('gh').token, undefined, 'not in the browser\'s lasting settings');
    assert.equal([...backend.values.values()].some((v) => v.includes('secret')), false);
    assert.equal(tab.getItem('tm1:gh-token'), 'secret');
    assert.equal(readGhConfig(settings).token, 'secret');
    tab.removeItem('tm1:gh-token'); // a new tab: asked for again
    assert.equal(readGhConfig(settings).token, '');
    writeGhConfig(settings, { owner: 'o', repo: 'r', token: 'again', remember: true });
    assert.equal(settings.get('gh').token, 'again');
    assert.equal(tab.getItem('tm1:gh-token'), null);
  } finally {
    if (had) Object.defineProperty(globalThis, 'sessionStorage', had);
    else delete globalThis.sessionStorage;
  }
});

test('public maps: listed and opened by anyone, never saved over or deleted', async () => {
  const { store, files } = setUp(); // nothing chosen: the public maps still open
  const [camp] = await store.listPublic();
  assert.equal(camp.id, 'public:camp');
  assert.equal(isPublicId(camp.id), true);
  assert.deepEqual([camp.name, camp.cols, camp.rows, camp.public], ['Camp', 38, 22, true]);
  const opened = await store.load('public:camp');
  assert.equal(opened.text, MAP(1));
  assert.equal(opened.name, 'Camp');
  await assert.rejects(store.load('public:nothere'), failsWith('missing'));
  await assert.rejects(store.remove('public:camp'), failsWith('forbidden'));
  // saving it (once a place is chosen) makes a new map of the user's own
  await store.choose('browser');
  const saved = await store.save({ id: 'public:camp', name: 'Camp', text: MAP(4) });
  assert.match(saved.id, /^camp-[a-z0-9]+$/);
  assert.equal(files.files.get(`maps/${saved.id}.json`), MAP(4));
});
