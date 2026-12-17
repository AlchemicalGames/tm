// TM1.27.1: the browser tests' four parts cover every file once and take about equally long, and the dev server rebuilds
// and tells the open pages (on a tiny site of its own, not this repo's source).
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { startDev } from '../../tools/dev.mjs';
import { readTimings, splitFiles } from '../../tools/e2e.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));

test('the parts the browser tests run in hold every file exactly once', () => {
  const files = readdirSync(REPO + 'tests/e2e').filter((file) => file.endsWith('.test.mjs'));
  const timings = JSON.parse(readFileSync(REPO + 'tests/e2e-timings.json', 'utf8'));
  for (const parts of [1, 2, 4, 7]) {
    const lists = splitFiles(files, timings, parts);
    assert.equal(lists.length, parts);
    assert.deepEqual(lists.flatMap((list) => list.files).sort(), [...files].sort());
  }
  const four = splitFiles(files, timings, 4).map((list) => list.seconds);
  assert.ok(Math.max(...four) < 1.15 * Math.min(...four), `about equally long: ${four.map(Math.round)}`);
  // deploy.yml runs as many parts as it splits into
  const workflow = readFileSync(REPO + '.github/workflows/deploy.yml', 'utf8');
  const [, list] = /part: \[([\d, ]+)\]/.exec(workflow);
  const [, of] = /--part=\$\{\{ matrix\.part \}\}\/(\d+)/.exec(workflow);
  assert.deepEqual(list.split(',').map(Number), Array.from({ length: Number(of) }, (_, i) => i + 1));
});

test('a new test file counts as average; times are read back from a run’s log', () => {
  const lists = splitFiles(['a', 'b', 'c', 'new'], { a: 60, b: 20, c: 10, gone: 500 }, 2);
  assert.deepEqual(lists, [{ files: ['a'], seconds: 60 }, { files: ['b', 'c', 'new'], seconds: 60 }]);
  const log = 'browser (2)\tBrowser tests\t2026-12-17T03:06:43Z browser test file tm10.test.mjs took 50.4 s\nok 1\nbrowser test file editor.test.mjs took 46.6 s\n';
  assert.deepEqual(readTimings(log), { 'editor.test.mjs': 47, 'tm10.test.mjs': 50 });
});

/** The messages of the dev server's event stream, one per next(). */
async function* events(url) {
  const stop = new AbortController();
  const { body } = await fetch(url + 'dev-events', { signal: stop.signal });
  let text = '';
  try {
    for await (const chunk of body.pipeThrough(new TextDecoderStream())) {
      text += chunk;
      for (let end; (end = text.indexOf('\n\n')) >= 0; text = text.slice(end + 2)) yield JSON.parse(text.slice(6, end));
    }
  } finally {
    stop.abort();
  }
}

test('the dev server: a changed script or page reloads; a mistake is shown and the next good build clears it', { timeout: 30000 }, async () => {
  const root = mkdtempSync(join(tmpdir(), 'tm1271-'));
  const put = (path, text) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  put('a.html', '<html><head><link rel="stylesheet" href="./src/ui/base.css"></head><body><script type="module" src="./src/a.js"></script></body></html>');
  put('src/a.js', 'document.title = "one";');
  put('src/ui/base.css', 'body { color: red }');
  const site = { pages: { 'a.html': { entry: 'a', source: 'src/a.js' } }, scripts: { entryPoints: { a: 'src/a.js' }, bundle: true, format: 'esm' }, style: 'src/ui/base.css' };
  const dev = await startDev({ root, site });
  const stream = events(dev.url);
  const next = async () => (await stream.next()).value;
  const text = async (path) => (await fetch(dev.url + path)).text();
  try {
    const page = await text('a.html');
    for (const want of ['./assets/a.js', './assets/style.css', '/dev-reload.js']) assert.ok(page.includes(want), want);
    assert.match(await text('dev-reload.js'), /location\.reload/);
    const first = await next();
    assert.equal(first.error, '');
    put('src/a.js', 'document.title = "two";');
    const second = await next();
    assert.notEqual(second.build, first.build);
    assert.match(await text('assets/a.js'), /two/);
    put('src/a.js', 'document.title = ;');
    assert.match((await next()).error, /^src\/a\.js:1: /);
    put('src/a.js', 'document.title = "three";');
    assert.equal((await next()).error, '');
    put('a.html', page.replace('./assets/a.js', './src/a.js').replace('./assets/style.css', './src/ui/base.css').replace('<body>', '<body><p>hello</p>'));
    assert.equal((await next()).error, '');
    assert.match(await text('a.html'), /hello/);
  } finally {
    await stream.return();
    await dev.close();
    rmSync(root, { recursive: true, force: true });
  }
});
