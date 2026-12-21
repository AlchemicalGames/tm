// Stamp and ground art registers explicitly (stamps/art/index.js calls each file's register()). The page and the tile
// worker each load the art through the index, so both must draw a map without errors.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serveFolder } from '../../tools/serve.mjs';
import { openTable } from '../helpers/table-page.mjs';
import { openEditor } from '../helpers/editor-page.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const FAST = "localStorage.setItem('tm1:layers', '1'); localStorage.setItem('tm1:tileWorker', '1');";
let server;
let browser;
before(async () => {
  assert.ok(existsSync(REPO + 'dist/version.json'), 'dist/ is missing: run "npm run build" first');
  server = await serveFolder(REPO + 'dist', { basePath: '/tm/' });
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  await server?.close();
});

test('the DM table draws a map with the tile worker, which registers the art itself', async () => {
  const { context, page, problems, app } = await openTable(browser, server.url, { setup: FAST });
  await app.open();
  await app.settled();
  assert.ok(await page.evaluate(() => window.tmTableNow.scene.mapScene.cols > 0), 'a map is on the board');
  assert.deepEqual(problems, []);
  await context.close();
});

test('the editor opens and draws its map without errors', async () => {
  const { context, page, problems } = await openEditor(browser, server.url, { setup: FAST });
  await page.evaluate(async () => { await window.tmEditor; });
  assert.deepEqual(problems, []);
  await context.close();
});
