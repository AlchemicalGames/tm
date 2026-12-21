// Combat, HP, monsters, blood and saved games moved out of v63 into owned modules that the DM table and the player's
// page share (src/apps/table/combat/, monsters/, tokens/pictures.js, screen/gore-marks.js; blood on a dying token joined
// tokens/death.js). They reach the table screen's own parts only through screen-link.js. combat-link.js is gone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const TABLE = new URL('../../src/apps/table/', import.meta.url);
// v63 on the table is gone since TM1.36.0: these checks hold for whatever is left (nothing)
const oldV63 = () => (existsSync(new URL('v63/', TABLE)) ? readdirSync(new URL('v63/', TABLE)) : []);
const read = (url) => readFileSync(url, 'utf8');
const importsOf = (text) => [...text.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)['"]([^'"]+)['"]/g)].map((m) => m[1]);
const MOVED = [
  ...readdirSync(new URL('combat/', TABLE)).map((f) => new URL('combat/' + f, TABLE)),
  ...readdirSync(new URL('monsters/', TABLE)).map((f) => new URL('monsters/' + f, TABLE)),
  new URL('tokens/pictures.js', TABLE),
  new URL('tokens/death.js', TABLE),
  new URL('screen/gore-marks.js', TABLE),
];
const OLD = ['combat.js', 'game.js', 'game-2.js', 'monsters.js', 'monsters-2.js'];

test('the combat, HP and monster modules import no v63 and no remote host', () => {
  assert.ok(MOVED.length >= 10);
  for (const url of MOVED) for (const spec of importsOf(read(url))) assert.ok(!/v63|\/remote\//.test(spec), `${url.pathname.split('/apps/')[1]} imports ${spec}`);
  assert.deepEqual(importsOf(read(new URL('tokens/kinds.js', TABLE))), []);
});

test('v63 has no combat, game or monster files left, and the combat adapter is gone', () => {
  for (const name of OLD) assert.ok(!existsSync(new URL('v63/' + name, TABLE)), `v63/${name}`);
  assert.ok(!existsSync(new URL('combat-link.js', TABLE)));
  const all = [...oldV63().map((f) => 'v63/' + f), ...readdirSync(new URL('tokens/', TABLE)).map((f) => 'tokens/' + f)];
  for (const name of all) {
    const text = read(new URL(name, TABLE));
    assert.doesNotMatch(text, /combatLink|combat-link/, name);
    if (name.startsWith('v63/')) for (const spec of importsOf(text)) assert.ok(!OLD.includes(spec.replace('./', '')), `${name} imports ${spec}`);
  }
});

test('the screen link is filled where its functions live', () => {
  assert.match(read(new URL('screen/map-session.js', TABLE)), /Object\.assign\(screenLink, \{[^}]*toWorldPt, sessObj, openMap \}\)/);
  assert.match(read(new URL('screen/tv-window.js', TABLE)), /Object\.assign\(screenLink, \{ liveSend, tvPush \}\)/);
  assert.match(read(new URL('tokens/party.js', TABLE)), /Object\.assign\(screenLink, \{ saveFileOut, saveParty \}\)/);
  assert.match(read(new URL('screen/spell-panel.js', TABLE)), /Object\.assign\(screenLink, \{ renderTplPanel \}\)/);
  assert.match(read(new URL('tokens/menu.js', TABLE)), /Object\.assign\(screenLink, \{ showTokMenu, hideTokMenu \}\)/);
});

test('the party, the open token menu and the map’s library id live on the screen state, not set as vs fields', () => {
  const state = read(new URL('screen/state.js', TABLE));
  for (const k of ['menuTok', 'PARTY', 'libId']) assert.match(state, new RegExp(`\\b${k}:`), k);
  for (const name of oldV63()) assert.doesNotMatch(read(new URL('v63/' + name, TABLE)), /^vs\.(menuTok|PARTY|libId|MPIC) = /m, `v63/${name}`);
});
