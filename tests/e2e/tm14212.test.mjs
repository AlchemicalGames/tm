// TM1.42.12: fewer lag spikes, second batch. Doors are drawn wholly in the background, the loading bar draws two zoom steps in
// and every look of a token, and pictures are handed back instead of being left to the browser. Made-up data only.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serveFolder } from '../../tools/serve.mjs';
import { openTable } from '../helpers/table-page.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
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

test('a change that fades in draws nothing at once; it is all there soon after, and the fade starts with its first tile', async () => {
  const { context, page, problems, app } = await openTable(browser, server.url);
  await app.open();
  await app.settled();
  const r = await page.evaluate(() => {
    const { table: T } = window.tmTableNow;
    T.V.dark = true;
    const shown = T.VC.ov.frame;
    T.refreshState(true);
    return { same: T.VC.ov.frame === shown, waiting: T.VC.redo.size, wait: T.VC.fade && T.VC.fade.wait > 0 };
  });
  assert.equal(r.same, true, 'the old picture still shows');
  assert.ok(r.waiting > 0 && r.wait, JSON.stringify(r));
  await page.waitForFunction(() => !window.tmTableNow.table.VC.redo.size && !window.tmTableNow.table.VC.fade, null, { timeout: 20000 });
  assert.deepEqual(problems, []);
  await context.close();
});

test('the loading bar draws the next zoom steps in, whole, and a zoom step is stored once', async () => {
  const { context, page, problems, app } = await openTable(browser, server.url, { setup: "localStorage.setItem('tm1:prepare', '1');" });
  await app.open();
  await page.waitForFunction(() => window.tmPrep && document.getElementById('prep')?.hidden, null, { timeout: 60000 });
  const stored = await page.evaluate(() => window.tmPrep.prepStats().stored);
  assert.ok(stored.some((s) => s.tiles > 0), 'a zoom step is ready when the bar closes: ' + JSON.stringify(stored));
  const ks = stored.map((s) => s.k).sort((a, b) => a - b);
  assert.ok(ks.every((k, i) => !i || k / ks[i - 1] > 1.02), 'no step twice: ' + ks);
  assert.deepEqual(problems, []);
  await context.close();
});

test('a stamp is drawn without leaving its working pictures behind', async () => {
  const { context, page, problems, app } = await openTable(browser, server.url);
  await app.open();
  await app.settled();
  const left = await page.evaluate(() => {
    const { sprite, spriteCache } = window.tmTableNow.scene;
    const made = [], create = Document.prototype.createElement;
    Document.prototype.createElement = function (...a) {
      const el = create.apply(this, a);
      if (a[0] === 'canvas') made.push(el);
      return el;
    };
    try {
      spriteCache.clear();
      const sp = sprite('table', 90, 1);
      return { made: made.length, left: made.filter((c) => c.width && c !== sp.c).length, own: sp.c.width };
    } finally {
      Document.prototype.createElement = create;
    }
  });
  assert.ok(left.made >= 3 && left.own > 0, JSON.stringify(left));
  assert.equal(left.left, 0, JSON.stringify(left));
  assert.deepEqual(problems, []);
  await context.close();
});
