// Sound, traps and hidden things moved out of v63 into owned modules that the DM table and the player's page share. They
// reach the table screen's own parts only through screen-link.js (since TM1.35.4, when the rest of v63 moved out).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const TABLE = new URL('../../src/apps/table/', import.meta.url);
// v63 on the table is gone since TM1.36.0: these checks hold for whatever is left (nothing)
const oldV63 = () => (existsSync(new URL('v63/', TABLE)) ? readdirSync(new URL('v63/', TABLE)) : []);
const read = (url) => readFileSync(url, 'utf8');
const importsOf = (text) => [...text.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)['"]([^'"]+)['"]/g)].map((m) => m[1]);
const MOVED = [
  ...readdirSync(new URL('sound/', TABLE)).filter((f) => f.endsWith('.js')).map((f) => new URL('sound/' + f, TABLE)),
  new URL('screen/hidden.js', TABLE),
  new URL('screen/traps.js', TABLE),
  new URL('screen-link.js', TABLE),
];

test('the sound, trap and hidden-thing modules import no v63 and no remote host', () => {
  assert.ok(MOVED.length >= 7);
  for (const url of MOVED) for (const spec of importsOf(read(url))) assert.ok(!/v63|\/remote\//.test(spec), `${url.pathname.split('/apps/')[1]} imports ${spec}`);
});

test('v63 has no sound files left and nothing loads them', () => {
  for (const name of ['sound.js', 'sound-2.js', 'sound-3.js']) assert.ok(!existsSync(new URL('v63/' + name, TABLE)), `v63/${name}`);
  for (const name of oldV63()) {
    for (const spec of importsOf(read(new URL('v63/' + name, TABLE)))) assert.ok(!/^\.\/sound/.test(spec), `v63/${name} imports ${spec}`);
  }
});

test('the screen link is filled by the map session; the old vs adapter is gone', () => {
  assert.match(read(new URL('screen/map-session.js', TABLE)), /Object\.assign\(screenLink, \{ saveOpts, saveSession, showGridPanel, wake, toggleDoor[ ,\w]*\}\)/);
  assert.ok(!existsSync(new URL('vs.js', TABLE)), 'vs.js');
});
