// Sound, traps and hidden things moved out of v63 into owned modules that the DM table and the player's page share. They
// reach the rest of the table's moved code only through one adapter (session-link.js), and a player's files take them
// straight from their new home, not through the player's v63 adapter.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const TABLE = new URL('../../src/apps/table/', import.meta.url);
const PLAYER = new URL('../../src/apps/player/', import.meta.url);
const read = (url) => readFileSync(url, 'utf8');
const importsOf = (text) => [...text.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)['"]([^'"]+)['"]/g)].map((m) => m[1]);
const MOVED = [
  ...readdirSync(new URL('sound/', TABLE)).map((f) => new URL('sound/' + f, TABLE)),
  new URL('screen/hidden.js', TABLE),
  new URL('screen/traps.js', TABLE),
  new URL('session-link.js', TABLE),
];
const SOUND_NAMES = ['AMB_KINDS', 'SND_DEF', 'SND_KINDS', 'ambRefresh', 'doorSfx', 'pingSfx', 'setSound', 'sfxCtx', 'sfxKit', 'showSndPanel', 'sndLoad', 'sndSync', 'sparkleSfx', 'spellSfx', 'trapSfx', 'travelSfx'];

test('the sound, trap and hidden-thing modules import no v63 and no remote host', () => {
  assert.ok(MOVED.length >= 7);
  for (const url of MOVED) for (const spec of importsOf(read(url))) assert.ok(!/v63|\/remote\//.test(spec), `${url.pathname.split('/apps/')[1]} imports ${spec}`);
});

test('v63 has no sound files left and nothing loads them', () => {
  for (const name of ['sound.js', 'sound-2.js', 'sound-3.js']) assert.ok(!existsSync(new URL('v63/' + name, TABLE)), `v63/${name}`);
  for (const name of readdirSync(new URL('v63/', TABLE))) {
    for (const spec of importsOf(read(new URL('v63/' + name, TABLE)))) assert.ok(!/^\.\/sound/.test(spec), `v63/${name} imports ${spec}`);
  }
  assert.doesNotMatch(read(new URL('v63/basics.js', TABLE)), /trapSfx|SFX_/);
});

test('a player’s files take sound from its own modules, not through the v63 adapter', () => {
  for (const name of readdirSync(PLAYER).filter((f) => f.endsWith('.js') && f !== 'table-link.js')) {
    const text = read(new URL(name, PLAYER));
    for (const m of text.matchAll(/import \{([^}]*)\} from '\.\/table-link\.js'/g)) {
      const names = m[1].split(',').map((n) => n.trim());
      for (const n of SOUND_NAMES) assert.ok(!names.includes(n), `player/${name} takes ${n} through table-link.js`);
      assert.ok(!names.includes('vs') || !/vs\.(SFX_|SND)/.test(text), `player/${name} reads sound from vs`);
    }
  }
});

test('one adapter back into v63’s session, filled by v63/session.js; the sound state reaches vs through one adapter', () => {
  assert.match(read(new URL('session-link.js', TABLE)), /^\/\/ Adapter: .*Remove in TM1\.35\.4\./);
  assert.match(read(new URL('v63/session.js', TABLE)), /Object\.assign\(sessionLink, \{ saveOpts, saveSession, showGridPanel, wake, toggleDoor[ ,\w]*\}\)/);
  assert.match(read(new URL('v63/vars.js', TABLE)), /Adapter: the sound state .*\n.*Object\.keys\(snd\)/);
});
