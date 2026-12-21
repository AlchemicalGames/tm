// Proves the lint rules really stop a layer importing from a layer above it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import { LAYERS, forbiddenFor } from '../../tools/layers.mjs';

const eslint = new ESLint({ cwd: fileURLToPath(new URL('../..', import.meta.url)) });

async function importProblems(layer, importPath) {
  const [result] = await eslint.lintText(`import { thing } from '${importPath}';\nexport const used = thing;\n`,
    { filePath: `src/${layer}/example.js` });
  return result.messages.filter((message) => message.ruleId === 'no-restricted-imports');
}

test('the layer table matches the build plan', () => {
  assert.deepEqual(LAYERS.core, []);
  assert.deepEqual(LAYERS.model, ['core']);
  assert.deepEqual(LAYERS.net, ['core', 'model', 'rules']);
  assert.ok(forbiddenFor('model').includes('engine') && forbiddenFor('core').includes('model'));
  assert.deepEqual(forbiddenFor('apps'), []);
});

test('imports that go up a layer are lint errors', async () => {
  assert.equal((await importProblems('core', '../model/map.js')).length, 1);
  assert.equal((await importProblems('model', '../stamps/registry.js')).length, 1);
  assert.equal((await importProblems('model', '../../src/engine/camera.js')).length, 1);
  assert.equal((await importProblems('net', '../engine/camera.js')).length, 1);
  assert.equal((await importProblems('ui', '../model/map.js')).length, 1);
  assert.equal((await importProblems('stamps', '../apps/boot.js')).length, 1);
});

test('imports that go down a layer, or stay inside one, are fine', async () => {
  assert.equal((await importProblems('model', '../core/ids.js')).length, 0);
  assert.equal((await importProblems('model', './cells.js')).length, 0);
  assert.equal((await importProblems('stamps', '../terrain/registry.js')).length, 0);
  assert.equal((await importProblems('apps', '../model/map.js')).length, 0);
});

test('app code cannot import packages', async () => {
  assert.equal((await importProblems('core', 'lodash')).length, 1);
  assert.equal((await importProblems('apps', 'node:fs')).length, 1);
});

test('the stamp and ground art is imported through its index, which registers it', async () => {
  assert.equal((await importProblems('engine', '../stamps/art/core-set.js')).length, 1);
  assert.equal((await importProblems('engine', '../stamps/kit/draw.js')).length, 1);
  assert.equal((await importProblems('engine', '../stamps/art/index.js')).length, 0);
  assert.equal((await importProblems('apps', '../engine/scene/index.js')).length, 0);
  // the editor's tools and the scene drawing are ordinary modules: imported directly
  assert.equal((await importProblems('apps', '../engine/scene/objects.js')).length, 0);
  assert.equal((await importProblems('apps/editor', './tools/place.js')).length, 0);
  assert.equal((await importProblems('apps/editor/tools', './place.js')).length, 0);
  // inside the art folders the files import each other directly
  assert.equal((await importProblems('stamps/art', '../kit/draw.js')).length, 0);
  // the scene drawing reaches the art through its index like everything else
  assert.equal((await importProblems('engine/scene', './objects.js')).length, 0);
  assert.equal((await importProblems('engine/scene', '../../stamps/art/core-set.js')).length, 1);
  // and the layer rule still holds there
  assert.equal((await importProblems('stamps/art', '../../engine/camera.js')).length, 1);
});

test('only the frame scheduler may ask the browser for a frame', async () => {
  const lint = async (filePath) => (await eslint.lintText('requestAnimationFrame(() => {});\nwindow.requestAnimationFrame(() => {});\n', { filePath }))[0]
    .messages.filter((message) => message.ruleId.startsWith('no-restricted-')).length;
  assert.equal(await lint('src/apps/example.js'), 2);
  assert.equal(await lint('src/engine/map-view.js'), 2);
  assert.equal(await lint('src/engine/scheduler.js'), 0);
});

test('plug-ins (TM0.6) never import the table, and reach each other only through index.js', async () => {
  assert.equal((await importProblems('plugins/wind', '../../apps/table/table.js')).length, 1);
  assert.equal((await importProblems('plugins/wind', '../../apps/table/session.js')).length, 1);
  assert.equal((await importProblems('plugins/wind', '../wildlife/populations.js')).length, 1);
  assert.equal((await importProblems('plugins/wind', '../wildlife/index.js')).length, 0);
  assert.equal((await importProblems('plugins/wind', '../table-api.js')).length, 0);
  assert.equal((await importProblems('plugins/wind', './wind-air.js')).length, 0);
  assert.equal((await importProblems('plugins/wind', '../../engine/scene/index.js')).length, 0);
  // the table may use the plug-ins
  assert.equal((await importProblems('apps/table', '../../plugins/host.js')).length, 0);
});
