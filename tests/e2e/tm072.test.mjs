// TM0.7.2 speed: the screen in three layers drawn at their own pace, tiles' frame layer in steps and redone in the
// background after a door opens, and ground pictures drawn by the tile worker.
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

/** Largest difference in any channel between two tiles' canvases (or bitmaps), and how many pixels differ. */
const COMPARE = `(a, b, w, h) => {
  const read = (c) => { const g = new OffscreenCanvas(w, h).getContext('2d'); g.drawImage(c, 0, 0); return g.getImageData(0, 0, w, h).data; };
  const A = read(a), B = read(b); let most = 0, n = 0;
  for (let i = 0; i < A.length; i++) { const d = Math.abs(A[i] - B[i]); if (d) { n++; most = Math.max(most, d); } }
  return { most, n };
}`;

test('a tile\'s frame layer made in small steps is the same as made at once', async () => {
  const { context, page, problems, app } = await openTable(browser, server.url);
  await app.open();
  await app.settled();
  const r = await page.evaluate((compare) => {
    const t = window.tmTableNow.table, S = window.tmTableNow.scene.sceneVars, cmp = eval(compare);
    const a = t.newTile(0.5, 0, 0, 2160, 1440), b = t.newTile(0.5, 0, 0, 2160, 1440);
    t.buildBase(a);
    b.base = a.base;
    b.stage = 1;
    t.buildFrame(a);
    let steps = 0;
    while (b.stage < 2) {
      S.TILE_DL = 0; // every step yields as soon as it can
      t.stepTile(b);
      steps++;
    }
    return { steps, ...cmp(a.frame, b.frame, a.cw, a.ch) };
  }, COMPARE);
  assert.ok(r.steps > 5, 'it really went in steps: ' + r.steps);
  assert.equal(r.n, 0, 'not one pixel differs');
  assert.deepEqual(problems, []);
  await context.close();
});

test('the still picture is copied to its canvas only when it changes; the slow layer keeps its own pace', async () => {
  // layers on (a computer without a graphics card, like the test machines, keeps one canvas)
  const { context, page, problems, app } = await openTable(browser, server.url, { setup: "localStorage.setItem('tm1:layers', '1');" });
  await app.open();
  await app.settled();
  const r = await page.evaluate(() => new Promise((done) => {
    const T = window.tmTableNow, t = T.table, keys = new Set(), slow = new Set();
    const d0 = T.frame.drawnFrames(), t0 = performance.now();
    const tick = () => {
      t.draw();
      keys.add(t.SCR.blit);
      slow.add(t.LAY.next);
      if (performance.now() - t0 < 2000) setTimeout(tick, 20);
      else done({ frames: T.frame.drawnFrames() - d0, blits: keys.size, slowDraws: slow.size, layers: ['layGround', 'laySlow', 'view'].map((id) => document.getElementById(id).width) });
    };
    tick();
  }));
  assert.ok(r.frames >= 30, 'frames were drawn: ' + r.frames);
  assert.equal(r.blits, 1, 'the still picture was not copied again while nothing in it changed');
  assert.ok(r.slowDraws <= 2000 / 66 + 3, 'the slow layer at most 15 times a second: ' + r.slowDraws);
  assert.ok(r.layers.every((w) => w === r.layers[2]));
  assert.equal(await page.evaluate(() => window.tmTableNow.table.LAY.single), false);
  assert.deepEqual(problems, []);
  await context.close();
});

test('the tile worker draws ground pictures the same as the page does', async () => {
  // on (it is used only with 4 or more processor cores; the test machines may have 2)
  const { context, page, problems, app } = await openTable(browser, server.url, { setup: "localStorage.setItem('tm1:tileWorker', '1');" });
  await app.open();
  await app.settled();
  assert.equal(await page.evaluate(() => window.tmTableNow.farm.farmStats().on), true, 'the worker is in use');
  await page.evaluate(() => window.tmTableNow.table.setZoom(2.4));
  await page.waitForFunction(() => [...window.tmTableNow.table.VC.tiles.values()].some((x) => x.base && !x.base.getContext && x.stage === 3), null, { timeout: 30000 });
  const r = await page.evaluate((compare) => {
    const t = window.tmTableNow.table, cmp = eval(compare);
    const x = [...t.VC.tiles.values()].find((q) => q.base && !q.base.getContext && q.stage === 3);
    const y = t.newTile(x.k, x.x, x.y, x.w, x.h);
    t.buildBase(y);
    return cmp(x.base, y.base, x.cw, x.ch);
  }, COMPARE);
  assert.ok(r.most <= 8, 'at most rounding differences: ' + JSON.stringify(r));
  assert.equal(await page.evaluate(() => window.tmTableNow.farm.farmStats().dead), false);
  assert.deepEqual(problems, []);
  await context.close();
});

test('without a graphics card the screen stays one canvas', async () => {
  const { context, page, problems, app } = await openTable(browser, server.url);
  await app.open();
  await app.settled();
  const r = await page.evaluate(() => ({ single: window.tmTableNow.table.LAY.single, hidden: getComputedStyle(document.getElementById('layGround')).visibility }));
  assert.deepEqual(r, { single: true, hidden: 'hidden' }, 'the test browser draws in software');
  assert.deepEqual(problems, []);
  await context.close();
});
