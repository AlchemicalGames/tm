// The map library adapter against a pretend GitHub, and the zip reader and writer.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLibrary, gitBlobSha, libraryMessage, looksLikeMap, mapSlug, nameFromFile } from '../../src/library/github.js';
import { crc32, makeZip, readZip } from '../../src/library/zip.js';
import { blobSha, createFakeGitHub } from '../helpers/fake-github.mjs';

const MAP = (objects) => JSON.stringify({ cols: 20, rows: 10, objects: Array.from({ length: objects }, () => ['tree', 60, 60]) });

function connect(github, config = github.config()) {
  let shas = {};
  const library = createLibrary({ readConfig: () => config, readShas: () => shas, writeShas: (next) => { shas = next; }, fetch: github.fetch });
  return { library, shas: () => shas };
}
const failsWith = (code) => (error) => error.code === code;

test('names, slugs and map detection', async () => {
  assert.equal(mapSlug('  The Wizard’s  Tower.json'), 'the-wizard-s-tower');
  assert.equal(nameFromFile('goblin_cave-v2.json'), 'Goblin Cave V2');
  assert.equal(looksLikeMap(MAP(1)), true);
  assert.equal(looksLikeMap('{"hello":1}'), false);
  assert.equal(looksLikeMap('not json'), false);
  assert.equal(await gitBlobSha('héllo\n'), blobSha('héllo\n'), 'the blob sha matches git\'s');
});

test('a library that is not set up says so', async () => {
  const github = createFakeGitHub();
  const { library } = connect(github, { owner: 'someone', repo: 'tm-maps' });
  assert.equal(library.connected(), false);
  await assert.rejects(library.list(), failsWith('nodb'));
  assert.match(libraryMessage({ code: 'nodb' }), /isn’t connected on this computer yet/);
  assert.equal(github.requests.length, 0);
});

test('save, list, load, save again, delete', async () => {
  const github = createFakeGitHub();
  const { library, shas } = connect(github);
  assert.deepEqual(await library.list(), []);
  const saved = await library.save({ name: 'Goblin cave', text: MAP(3) });
  assert.match(saved.id, /^goblin-cave-[a-z0-9]+$/);
  assert.equal(github.files.get(`maps/${saved.id}.json`), MAP(3), 'the file is exactly the text the editor saved');
  const [entry] = await library.list();
  assert.deepEqual([entry.id, entry.name, entry.cols, entry.rows, entry.count], [saved.id, 'Goblin cave', 20, 10, 3]);
  assert.equal(shas()[saved.id], blobSha(MAP(3)));

  await library.save({ id: saved.id, name: 'Goblin cave', text: MAP(5) });
  assert.equal((await library.load(saved.id)).text, MAP(5));
  assert.equal((await library.list())[0].count, 5);
  assert.equal((await library.list()).length, 1);

  await library.remove(saved.id);
  assert.deepEqual(await library.list(), []);
  assert.equal(github.files.has(`maps/${saved.id}.json`), false);
  await assert.rejects(library.load(saved.id), failsWith('missing'));
});

test('a map changed somewhere else is not overwritten: conflict, then copy or overwrite on purpose', async () => {
  const github = createFakeGitHub();
  const here = connect(github).library;
  const elsewhere = connect(github).library; // another computer: its own record of what it has seen
  const { id } = await here.save({ name: 'Shared', text: MAP(1) });
  await elsewhere.load(id);
  await elsewhere.save({ id, name: 'Shared', text: MAP(2) });
  await assert.rejects(here.save({ id, name: 'Shared', text: MAP(9) }), failsWith('conflict'));
  assert.equal(github.files.get(`maps/${id}.json`), MAP(2), 'nothing was overwritten');
  await here.save({ id, name: 'Shared', text: MAP(9), force: true });
  assert.equal(github.files.get(`maps/${id}.json`), MAP(9));
});

test('saving over a map this browser never opened is a conflict too (v63 overwrote it)', async () => {
  const github = createFakeGitHub();
  const { id } = await connect(github).library.save({ name: 'Old map', text: MAP(4) });
  const fresh = connect(github).library; // has the id (from a link or old settings) but never read the map
  await assert.rejects(fresh.save({ id, name: 'Old map', text: MAP(0) }), failsWith('conflict'));
  assert.equal(github.files.get(`maps/${id}.json`), MAP(4));
  // an id that is not in the repo at all is simply created
  await fresh.save({ id: 'brand-new-id', name: 'New', text: MAP(1) });
  assert.equal(github.files.get('maps/brand-new-id.json'), MAP(1));
});

test('errors are told apart: bad token, missing repo, read-only token', async () => {
  const github = createFakeGitHub();
  await assert.rejects(connect(github, { ...github.config(), token: 'wrong' }).library.list(), failsWith('auth'));
  const { library } = connect(github);
  assert.match((await library.testConnection(github.config())).text, /^Connected to someone\/tm-maps \(private\)\. 0 maps in the library\.$/);
  assert.match((await library.testConnection({ ...github.config(), repo: 'nope' })).text, /Repo not found/);
  const readOnly = createFakeGitHub({ canPush: false });
  assert.match((await connect(readOnly).library.testConnection(readOnly.config())).text, /can only read the repo/);
  const open = createFakeGitHub({ isPrivate: false });
  assert.match((await connect(open).library.testConnection(open.config())).text, /this repo is PUBLIC/);
});

test('without an index the map files themselves are listed', async () => {
  const github = createFakeGitHub();
  github.files.set('maps/the-boat.json', MAP(2));
  github.files.set('maps/riverside_cabin.json', MAP(7));
  const names = (await connect(github).library.list()).map((entry) => entry.name).sort();
  assert.deepEqual(names, ['Riverside Cabin', 'The Boat']);
});

test('backing up every map reads the index once (v63 read it again for each map)', async () => {
  const github = createFakeGitHub();
  const { library } = connect(github);
  for (const name of ['One', 'Two', 'Two', 'Three']) await library.save({ name, text: MAP(name.length) });
  github.requests.length = 0;
  const seen = [];
  const { files, bad } = await library.readAll((done, total, name) => seen.push(`${done + 1}/${total} ${name}`));
  assert.equal(files.length, 4);
  assert.deepEqual(bad, []);
  assert.equal(new Set(files.map((file) => file.name)).size, 4, 'two maps with one name get different file names');
  assert.equal(seen.length, 4);
  assert.equal(github.requests.filter((request) => request.path.endsWith('/maps/index.json')).length, 1);
  assert.equal(github.requests.length, 5);
});

test('zip: what is packed can be read back, compressed or not', async () => {
  const files = [
    { name: 'goblin-cave.json', text: MAP(400) },
    { name: 'tiny.json', text: '{}' },
    { name: 'folder/naïve name.json', text: 'häagen “quotes” ✓' },
  ];
  const blob = await makeZip(files);
  assert.ok(blob.size < MAP(400).length, 'repetitive text is compressed');
  assert.deepEqual(await readZip(blob), files.map(({ name, text }) => ({ name, text })));
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xCBF43926);
  await assert.rejects(readZip(new Blob(['this is not a zip file'])), /Not a zip file/);
});
