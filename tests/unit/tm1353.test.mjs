// Combat, HP, monsters, blood and saved games moved out of v63 into owned modules that the DM table and the player's
// page share (src/apps/table/combat/, monsters/, tokens/pictures.js, screen/gore-marks.js; blood on a dying token joined
// tokens/death.js). They reach v63 only through session-link.js. combat-link.js is gone, and a player's files take these
// straight from their new home.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const TABLE = new URL('../../src/apps/table/', import.meta.url);
const PLAYER = new URL('../../src/apps/player/', import.meta.url);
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
const NAMES = ['CB', 'cbRender', 'PICS', 'picSet', 'picImg', 'pbFor', 'tokSetHp', 'hpShow', 'gameLoad', 'monCardShow', 'goreMove'];

test('the combat, HP and monster modules import no v63 and no remote host', () => {
  assert.ok(MOVED.length >= 10);
  for (const url of MOVED) for (const spec of importsOf(read(url))) assert.ok(!/v63|\/remote\//.test(spec), `${url.pathname.split('/apps/')[1]} imports ${spec}`);
  assert.deepEqual(importsOf(read(new URL('tokens/kinds.js', TABLE))), []);
});

test('v63 has no combat, game or monster files left, and the combat adapter is gone', () => {
  for (const name of OLD) assert.ok(!existsSync(new URL('v63/' + name, TABLE)), `v63/${name}`);
  assert.ok(!existsSync(new URL('combat-link.js', TABLE)));
  const all = [...readdirSync(new URL('v63/', TABLE)).map((f) => 'v63/' + f), ...readdirSync(new URL('tokens/', TABLE)).map((f) => 'tokens/' + f)];
  for (const name of all) {
    const text = read(new URL(name, TABLE));
    assert.doesNotMatch(text, /combatLink|combat-link/, name);
    if (name.startsWith('v63/')) for (const spec of importsOf(text)) assert.ok(!OLD.includes(spec.replace('./', '')), `${name} imports ${spec}`);
  }
});

test('a player’s files take combat, pictures and paths from their own modules, not through the v63 adapter', () => {
  for (const name of readdirSync(PLAYER).filter((f) => f.endsWith('.js') && f !== 'table-link.js')) {
    for (const m of read(new URL(name, PLAYER)).matchAll(/import \{([^}]*)\} from '\.\/table-link\.js'/g)) {
      const names = m[1].split(',').map((n) => n.trim());
      for (const n of NAMES) assert.ok(!names.includes(n), `player/${name} takes ${n} through table-link.js`);
    }
  }
});

test('the session adapter is filled where its functions live', () => {
  assert.match(read(new URL('session-link.js', TABLE)), /^\/\/ Adapter: .*Remove in TM1\.35\.4\./);
  assert.match(read(new URL('v63/session.js', TABLE)), /Object\.assign\(sessionLink, \{[^}]*toWorldPt, sessObj, openMap \}\)/);
  assert.match(read(new URL('v63/tv.js', TABLE)), /Object\.assign\(sessionLink, \{ liveSend, tvPush, saveFileOut, saveParty, setTool \}\)/);
  assert.match(read(new URL('v63/tv-2.js', TABLE)), /Object\.assign\(sessionLink, \{ renderTplPanel, renderTokPanel, showTokMenu, hideTokMenu \}\)/);
});

test('the party, the open token menu and the map’s library id live on the screen state, not set as vs fields', () => {
  const state = read(new URL('screen/state.js', TABLE));
  for (const k of ['menuTok', 'PARTY', 'libId']) assert.match(state, new RegExp(`\\b${k}:`), k);
  for (const name of readdirSync(new URL('v63/', TABLE))) assert.doesNotMatch(read(new URL('v63/' + name, TABLE)), /^vs\.(menuTok|PARTY|libId|MPIC) = /m, `v63/${name}`);
});
