// Tokens, the ruler, spell areas and their marks moved out of v63 into owned modules that the DM table and the player's
// page share (src/apps/table/tokens/, screen/spell-cast.js, the marks in screen/scars.js, a spell effect's sound in
// sound/effects.js). They reach v63 only through two adapters: combat-link.js (combat, HP and monsters; filled by v63's
// combat, game and monster files) and session-link.js (the session and the TV link). A player's files take them straight
// from their new home.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const TABLE = new URL('../../src/apps/table/', import.meta.url);
const PLAYER = new URL('../../src/apps/player/', import.meta.url);
const read = (url) => readFileSync(url, 'utf8');
const importsOf = (text) => [...text.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)['"]([^'"]+)['"]/g)].map((m) => m[1]);
const MOVED = [
  ...readdirSync(new URL('tokens/', TABLE)).map((f) => new URL('tokens/' + f, TABLE)),
  new URL('screen/spell-cast.js', TABLE),
  new URL('screen/scars.js', TABLE),
  new URL('screen/state.js', TABLE),
  new URL('combat-link.js', TABLE),
];
const OLD = ['tokens.js', 'tokens-2.js', 'tokens-3.js', 'tokens-5.js', 'tok-badges.js', 'death.js', 'effect-hover.js'];
const TOKEN_NAMES = ['KIND', 'SHAPES', 'SPELLS', 'mkEl', 'tokInitials', 'snapTok', 'tokAt', 'snapC', 'tplAt', 'fxSnap', 'fxSound', 'drawTokens'];

test('the token and spell-area modules import no v63 and no remote host', () => {
  assert.ok(MOVED.length >= 10);
  for (const url of MOVED) for (const spec of importsOf(read(url))) assert.ok(!/v63|\/remote\//.test(spec), `${url.pathname.split('/apps/')[1]} imports ${spec}`);
  // the kinds load first on a player's page (the join card): they import nothing
  assert.deepEqual(importsOf(read(new URL('tokens/kinds.js', TABLE))), []);
});

test('v63 has no token files left and nothing loads them', () => {
  for (const name of OLD) assert.ok(!existsSync(new URL('v63/' + name, TABLE)), `v63/${name}`);
  for (const name of readdirSync(new URL('v63/', TABLE))) {
    for (const spec of importsOf(read(new URL('v63/' + name, TABLE)))) assert.ok(!OLD.includes(spec.replace('./', '')), `v63/${name} imports ${spec}`);
  }
});

test('a player’s files take tokens and spell areas from their own modules, not through the v63 adapter', () => {
  for (const name of readdirSync(PLAYER).filter((f) => f.endsWith('.js') && f !== 'table-link.js')) {
    for (const m of read(new URL(name, PLAYER)).matchAll(/import \{([^}]*)\} from '\.\/table-link\.js'/g)) {
      const names = m[1].split(',').map((n) => n.trim());
      for (const n of TOKEN_NAMES) assert.ok(!names.includes(n), `player/${name} takes ${n} through table-link.js`);
    }
  }
});

test('two adapters back into v63, each filled where its functions live', () => {
  assert.match(read(new URL('combat-link.js', TABLE)), /^\/\/ Adapter: .*Remove in TM1\.35\.3\./);
  assert.match(read(new URL('v63/combat.js', TABLE)), /Object\.assign\(combatLink, \{ picImg \}\)/);
  assert.match(read(new URL('v63/game.js', TABLE)), /Object\.assign\(combatLink, \{ bloodSeen, bloodDraw, tokBl, tokHpBar, tokWound \}\)/);
  assert.match(read(new URL('v63/monsters.js', TABLE)), /Object\.assign\(combatLink, \{ monFill, monIcon, monPicImg \}\)/);
  assert.match(read(new URL('v63/session.js', TABLE)), /Object\.assign\(sessionLink, \{[^}]*toWorldPt \}\)/);
  assert.match(read(new URL('v63/tv.js', TABLE)), /Object\.assign\(sessionLink, \{ liveSend, tvPush \}\)/);
  assert.match(read(new URL('v63/tv-2.js', TABLE)), /Object\.assign\(sessionLink, \{ renderTplPanel \}\)/);
});

test('the token and spell-area state lives on the screen state, not set as vs fields', () => {
  const state = read(new URL('screen/state.js', TABLE));
  for (const k of ['hoverTok', 'RULER', 'TPLC', 'TPLP', 'HOVT', 'FXD', 'castN', 'SCAR_ON', 'tokSeq', 'turnRing', 'showDs', 'ptr', 'vTool', 'PLACE']) assert.match(state, new RegExp(`\\b${k}:`), k);
  for (const name of readdirSync(new URL('v63/', TABLE))) assert.doesNotMatch(read(new URL('v63/' + name, TABLE)), /^vs\.(hoverTok|RULER|TPLC|TPLP|HOVT|FXD|castN|SCAR_ON|tokSeq|ptr|vTool|PLACE) = /m, `v63/${name}`);
});
