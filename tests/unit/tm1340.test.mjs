// TM1.34.0: the viewer core (src/viewer/) draws the map on the DM table and the TV, and never reaches into v63.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const REPO = new URL('../../', import.meta.url);
const VIEWER = new URL('src/viewer/', REPO);
const importsOf = (text) => [...text.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)['"]([^'"]+)['"]/g)].map((m) => m[1]);

test('the viewer imports nothing from the apps (v63 included): the table hands its parts in through link.js', () => {
  for (const file of readdirSync(VIEWER).filter((name) => name.endsWith('.js'))) {
    for (const spec of importsOf(readFileSync(new URL(file, VIEWER), 'utf8')))
      assert.ok(!/(^|\/)apps\/|v63/.test(spec), `${file} imports ${spec}`);
  }
});

test('the screen code left v63: its old files are gone and nothing imports them', () => {
  for (const gone of ['rooms', 'roofs', 'screen', 'speed-2'])
    assert.ok(!existsSync(new URL(`src/apps/table/v63/${gone}.js`, REPO)), `v63/${gone}.js is still there`);
  for (const gone of ['frame', 'camera', 'tile-farm', 'tile-worker', 'frame-parts', 'fog-soft', 'roof-draw', 'what-changed', 'prep-hook', 'prepare'])
    assert.ok(!existsSync(new URL(`src/apps/table/${gone}.js`, REPO)), `apps/table/${gone}.js is still there`);
});

test('the camera and the rooms have one home: v63 reaches them only through the adapter', () => {
  const text = readFileSync(new URL('src/apps/table/v63/vars.js', REPO), 'utf8');
  assert.ok(text.includes('// Adapter:') && text.includes('Remove in TM1.36.0.'));
  for (const field of ['panX', 'panY', 'zoom']) assert.ok(!new RegExp('^vs\\.' + field + ' = ', 'm').test(readFileSync(new URL('src/apps/table/v63/basics.js', REPO), 'utf8')));
  assert.match(readFileSync(new URL('src/viewer/view.js', REPO), 'utf8'), /^export const cam = \{/m);
});
