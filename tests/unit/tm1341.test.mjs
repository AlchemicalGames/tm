// TM1.34.1: the in-person TV runs on the viewer and never loads the DM table's code. The build's own record of what
// went into the TV page (esbuild's metafile, every file it can load, now or later) must hold no DM-only module.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { siteScripts } from '../../tools/build.mjs';

const REPO = fileURLToPath(new URL('../../', import.meta.url));

/** What the TV may load from the DM table's folder: what every table screen shares, and the page's look. */
const TABLE_OK = /^src\/apps\/table\/(screen\/[\w-]+|session|net-link|tv-scene|prints|prefs|style|template)\.js$/;
/** Plug-ins the TV never runs. The play plug-in is fetched only for a finisher (the one attack the TV plays). */
const PLUGIN_NOT = /^src\/plugins\/(ambience|dnd)\//;

async function tvInputs() {
  const { metafile } = await build({
    ...siteScripts,
    entryPoints: { tv: 'src/apps/tv/main.js' },
    absWorkingDir: REPO,
    outdir: 'dist-tv-check',
    write: false,
    metafile: true,
    logLevel: 'silent',
  });
  return Object.keys(metafile.inputs).map((file) => file.replace(/\\/g, '/'));
}

test('no DM-only module reaches the TV page, now or later', async () => {
  const inputs = await tvInputs();
  assert.ok(inputs.includes('src/viewer/draw-frame.js'), 'the TV draws with the viewer');
  assert.ok(inputs.includes('src/apps/table/screen/over.js'), 'and what every table screen draws over the map');
  const dmOnly = inputs.filter((file) => (file.startsWith('src/apps/table/') && !TABLE_OK.test(file)) || PLUGIN_NOT.test(file));
  assert.deepEqual(dmOnly, [], 'DM-only modules in the TV page');
  assert.ok(!inputs.some((file) => file.includes('/v63/')), 'no v63 code on the TV');
});

test('what every table screen shares never imports the DM table', () => {
  const importsOf = (text) => [...text.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)['"]([^'"]+)['"]/g)].map((m) => m[1]);
  for (const name of ['state', 'toast', 'spell-areas', 'spell-art', 'spell-live', 'scars', 'gore', 'marks', 'tags', 'explore', 'level-sound', 'open-map', 'follow', 'tv-link', 'over']) {
    const file = new URL(`../../src/apps/table/screen/${name}.js`, import.meta.url);
    assert.ok(existsSync(file), `screen/${name}.js`);
    for (const spec of importsOf(readFileSync(file, 'utf8'))) assert.ok(!/v63|remote\//.test(spec), `screen/${name}.js imports ${spec}`);
  }
});

test('the TV page starts the TV, not the table', () => {
  const main = readFileSync(new URL('../../src/apps/tv/main.js', import.meta.url), 'utf8');
  assert.match(main, /from '\.\/start\.js'/);
  assert.doesNotMatch(main, /table\/start\.js/);
});
