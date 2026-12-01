// Proves the lint rules really stop a layer importing from a layer above it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ESLint } from 'eslint';
import { LAYERS, forbiddenFor } from '../../tools/layers.mjs';

const eslint = new ESLint({ cwd: new URL('../..', import.meta.url).pathname });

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
