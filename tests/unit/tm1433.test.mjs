// TM1.43.3: recorded sounds. Every recording has a file, an address, a volume and a line in the credits, and none is left over.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const DIR = fileURLToPath(new URL('../../src/apps/table/sound/', import.meta.url));
const read = (f) => readFileSync(DIR + f, 'utf8');

test('files, addresses, volumes and credits name the same recordings', () => {
  const files = readdirSync(DIR + 'clips').filter((f) => f.endsWith('.mp3')).map((f) => f.slice(0, -4)).sort();
  const names = (text, re) => [...text.matchAll(re)].map((m) => m[1]).sort();
  const vol = read('recorded.js').split('const VOL = {')[1].split('};')[0];
  assert.ok(files.length >= 21);
  assert.deepEqual(names(read('clips.js'), /^ {2}'([\w-]+)': \w+,$/gm), files, 'clips.js');
  assert.deepEqual(names(vol, /'([\w-]+)': [\d.]+/g), files, 'the volumes in recorded.js');
  assert.deepEqual(names(read('clips/CREDITS.md'), /^\| ([\w-]+)\.mp3 \|/gm), files, 'CREDITS.md');
});

test('the recordings stay small: a player may be on a phone', () => {
  const size = readdirSync(DIR + 'clips').filter((f) => f.endsWith('.mp3')).reduce((n, f) => n + statSync(DIR + 'clips/' + f).size, 0);
  assert.ok(size < 800 * 1024, `${Math.round(size / 1024)} KB`);
});
