// Stamp and ground art registers explicitly: an art file's top level only declares, and stamps/art/index.js calls each
// file's register() once, in v63's order. No file has to load before another.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as espree from 'espree';

const SRC = new URL('../../src/', import.meta.url);
const FOLDERS = ['stamps/art', 'stamps/kit', 'terrain/art'];
const artFiles = FOLDERS.flatMap((folder) => readdirSync(new URL(folder, SRC)).filter((name) => name.endsWith('.js')).map((name) => `${folder}/${name}`));
const parse = (path) => espree.parse(readFileSync(new URL(path, SRC), 'utf8'), { ecmaVersion: 'latest', sourceType: 'module' });

test('an art file only declares at load: no load-order imports, no top-level statements that fill tables', () => {
  const problems = [];
  for (const path of artFiles.filter((file) => file !== 'stamps/art/index.js')) {
    for (const node of parse(path).body) {
      if (node.type === 'ImportDeclaration' && !node.specifiers.length) problems.push(`${path}: import '${node.source.value}' only for its load order`);
      const decl = node.type === 'ExportNamedDeclaration' ? node.declaration : node;
      if (decl && !['ImportDeclaration', 'FunctionDeclaration', 'ClassDeclaration', 'VariableDeclaration'].includes(decl.type)) {
        problems.push(`${path}: a top-level ${decl.type} (put it in register())`);
      }
    }
  }
  assert.deepEqual(problems, []);
});

test('the index calls every art file\'s register() once, v63 ground first and the graveyard stamps last', () => {
  const withRegister = artFiles.filter((path) => /^export function register\(\)/m.test(readFileSync(new URL(path, SRC), 'utf8')));
  const index = readFileSync(new URL('stamps/art/index.js', SRC), 'utf8');
  const imported = [...index.matchAll(/^import \{ register as (\w+) \} from '([^']+)';$/gm)];
  const files = imported.map(([, , spec]) => new URL(spec, new URL('stamps/art/', SRC)).href.slice(SRC.href.length));
  assert.deepEqual([...files].sort(), [...withRegister].sort(), 'every file with a register() is imported once');
  const called = index.match(/for \(const register of \[([\s\S]*?)\]\) register\(\);/)[1].split(',').map((name) => name.trim()).filter(Boolean);
  assert.deepEqual(called, imported.map(([, name]) => name), 'and called once, in the listed order');
  assert.equal(files[0], 'terrain/art/texture-kit.js');
  assert.equal(files.at(-1), 'stamps/art/graveyard.js');
  assert.equal(artFiles.filter((path) => /-\d+\.js$/.test(path)).length, 0, 'no numbered art files');
});

test('the index fills the stamp, wall and ground tables', async () => {
  const art = await import('../../src/stamps/art/index.js');
  assert.ok(Object.keys(art.STAMPS).length >= 395, 'every stamp');
  assert.ok(Object.values(art.STAMPS).every((stamp) => typeof stamp.draw === 'function'), 'each with its drawing');
  assert.ok(art.STAMPS.chesttomb && art.STAMPS.windsock && art.STAMPS.doubledoor, 'from the first, middle and last files');
  assert.ok(Object.keys(art.TERRAIN).length > 40 && art.TERRAIN.lavacracks, 'every ground');
  assert.equal(art.artVars.VSTR, 1, 'the variant defaults are set');
});
