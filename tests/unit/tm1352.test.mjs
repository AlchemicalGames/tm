// Tokens, the ruler, spell areas and their marks moved out of v63 into owned modules that the DM table and the player's
// page share (src/apps/table/tokens/, screen/spell-cast.js, the marks in screen/scars.js, a spell effect's sound in
// sound/effects.js). They reach the table screen's own parts only through screen-link.js; the combat adapter they used went
// in TM1.35.3 (tm1353).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const TABLE = new URL('../../src/apps/table/', import.meta.url);
// v63 on the table is gone since TM1.36.0: these checks hold for whatever is left (nothing)
const oldV63 = () => (existsSync(new URL('v63/', TABLE)) ? readdirSync(new URL('v63/', TABLE)) : []);
const read = (url) => readFileSync(url, 'utf8');
const importsOf = (text) => [...text.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)['"]([^'"]+)['"]/g)].map((m) => m[1]);
const MOVED = [
  ...readdirSync(new URL('tokens/', TABLE)).map((f) => new URL('tokens/' + f, TABLE)),
  new URL('screen/spell-cast.js', TABLE),
  new URL('screen/scars.js', TABLE),
  new URL('screen/state.js', TABLE),
];
const OLD = ['tokens.js', 'tokens-2.js', 'tokens-3.js', 'tokens-5.js', 'tok-badges.js', 'death.js', 'effect-hover.js'];

test('the token and spell-area modules import no v63 and no remote host', () => {
  assert.ok(MOVED.length >= 10);
  for (const url of MOVED) for (const spec of importsOf(read(url))) assert.ok(!/v63|\/remote\//.test(spec), `${url.pathname.split('/apps/')[1]} imports ${spec}`);
  // the kinds load first on a player's page (the join card): they import nothing
  assert.deepEqual(importsOf(read(new URL('tokens/kinds.js', TABLE))), []);
});

test('v63 has no token files left and nothing loads them', () => {
  for (const name of OLD) assert.ok(!existsSync(new URL('v63/' + name, TABLE)), `v63/${name}`);
  for (const name of oldV63()) {
    for (const spec of importsOf(read(new URL('v63/' + name, TABLE)))) assert.ok(!OLD.includes(spec.replace('./', '')), `v63/${name} imports ${spec}`);
  }
});

test('the screen link is filled where its functions live', () => {
  assert.match(read(new URL('screen/map-session.js', TABLE)), /Object\.assign\(screenLink, \{[^}]*toWorldPt, sessObj, openMap \}\)/);
  assert.match(read(new URL('screen/tv-window.js', TABLE)), /Object\.assign\(screenLink, \{ liveSend, tvPush \}\)/);
  assert.match(read(new URL('tokens/party.js', TABLE)), /Object\.assign\(screenLink, \{ saveFileOut, saveParty \}\)/);
  assert.match(read(new URL('screen/spell-panel.js', TABLE)), /Object\.assign\(screenLink, \{ renderTplPanel \}\)/);
  assert.match(read(new URL('tokens/menu.js', TABLE)), /Object\.assign\(screenLink, \{ showTokMenu, hideTokMenu \}\)/);
});

test('the token and spell-area state lives on the screen state, not set as vs fields', () => {
  const state = read(new URL('screen/state.js', TABLE));
  for (const k of ['hoverTok', 'RULER', 'TPLC', 'TPLP', 'HOVT', 'FXD', 'castN', 'SCAR_ON', 'tokSeq', 'turnRing', 'showDs', 'ptr', 'vTool', 'PLACE']) assert.match(state, new RegExp(`\\b${k}:`), k);
  for (const name of oldV63()) assert.doesNotMatch(read(new URL('v63/' + name, TABLE)), /^vs\.(hoverTok|RULER|TPLC|TPLP|HOVT|FXD|castN|SCAR_ON|tokSeq|ptr|vTool|PLACE) = /m, `v63/${name}`);
});
