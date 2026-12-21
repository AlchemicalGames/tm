// A remote player's page runs its own app (src/apps/player/), never the DM table's own parts. The build's record of what
// went into the player's page (esbuild's metafile: every file it can load, now or later) must hold none of them, and
// none of the table's moved code (v63) either: the screen code it shares with the DM table is owned modules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { siteScripts } from '../../tools/build.mjs';

const REPO = fileURLToPath(new URL('../../', import.meta.url));
const PLAYER = new URL('../../src/apps/player/', import.meta.url);

/** The DM table's own parts: its start, dm/ (its host for remote screens, the Creatures panel, the toolbar menus), the game coordinator, the Lab, Settings → Speed and what it sends the TV. */
const DM_ONLY = /^src\/apps\/table\/(start|game-coordinator|lab-mode|lab-party|speed-settings|tv-feed|seen-by-players)\.js$|^src\/apps\/table\/dm\//;

async function playerInputs() {
  const { metafile } = await build({
    ...siteScripts,
    entryPoints: { play: 'src/apps/player/main.js' },
    absWorkingDir: REPO,
    outdir: 'dist-player-check',
    write: false,
    metafile: true,
    logLevel: 'silent',
  });
  return Object.keys(metafile.inputs).map((file) => file.replace(/\\/g, '/'));
}

test('no DM-only module reaches a player’s page, now or later', async () => {
  const inputs = await playerInputs();
  assert.ok(inputs.includes('src/apps/player/connection.js'), 'the player’s own connection');
  assert.ok(inputs.includes('src/viewer/draw-frame.js'), 'the viewer draws the map');
  assert.deepEqual(inputs.filter((file) => DM_ONLY.test(file)), [], 'DM-only modules in the player’s page');
  assert.deepEqual(inputs.filter((file) => /\/v63\//.test(file)), [], 'v63 in the player’s page');
});

test('the player’s files import no v63, nothing in dm/ and not the DM table’s start; the adapter is gone', () => {
  const importsOf = (text) => [...text.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)['"]([^'"]+)['"]/g)].map((m) => m[1]);
  for (const name of readdirSync(PLAYER).filter((f) => f.endsWith('.js'))) {
    for (const spec of importsOf(readFileSync(new URL(name, PLAYER), 'utf8'))) {
      assert.ok(!/v63|\/dm\//.test(spec), `player/${name} imports ${spec}`);
      assert.ok(!/table\/start\.js/.test(spec), `player/${name} starts the DM table`);
    }
  }
  assert.ok(!existsSync(new URL('table-link.js', PLAYER)), 'player/table-link.js');
});

test('the player’s page starts the player’s app; the DM table has no player role left', () => {
  assert.match(readFileSync(new URL('main.js', PLAYER), 'utf8'), /from '\.\/start\.js'/);
  const table = readFileSync(new URL('../../src/apps/table/start.js', import.meta.url), 'utf8');
  assert.doesNotMatch(table, /player-index|joinCode|role === 'player'/);
});

test('a request is never kept to send later: one made while the connection is down is not sent, and the player is told', () => {
  const state = readFileSync(new URL('state.js', PLAYER), 'utf8');
  const send = state.slice(state.indexOf('export function rpSend'));
  assert.doesNotMatch(send.slice(0, send.indexOf('\n}\n')), /push\(|queue|setTimeout/, 'no queue and no retry');
  assert.match(send, /Not sent/);
});
