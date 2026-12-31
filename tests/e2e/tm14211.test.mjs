// TM1.42.11: fewer lag spikes. Big stamps are never read back whole, the page leaves ground pictures to the tile worker,
// roofs lift only when the camera rests, one echo for each kind of sound. Made-up data only.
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

test('the pen slips of a big stamp are found on a small copy, once for all zooms, and are still drawn', async () => {
  const { context, page, problems, app } = await openTable(browser, server.url);
  await app.open();
  await app.settled();
  const r = await page.evaluate(() => {
    const { sprite, spriteCache } = window.tmTableNow.scene;
    const P = CanvasRenderingContext2D.prototype, read = P.getImageData, reads = [];
    P.getImageData = function (...a) {
      reads.push(Math.max(a[2], a[3]));
      return read.apply(this, a);
    };
    try {
      // the first variant of a table that has slips: found at a size where they are read exactly
      let v = 0;
      for (; v < 60; v++) {
        spriteCache.clear();
        reads.length = 0;
        sprite('table', 40, v);
        if (reads.length) break;
      }
      const small = reads.slice();
      reads.length = 0;
      const a = sprite('table', 400, v);
      const first = reads.slice();
      reads.length = 0;
      sprite('table', 500, v);
      return { v, small, first, second: reads.slice(), size: a.c.width };
    } finally {
      P.getImageData = read;
    }
  });
  assert.ok(r.v < 60 && r.small.length === 2, 'a stamp with slips: ' + JSON.stringify(r));
  assert.ok(r.size > 384, 'a big one: ' + r.size);
  assert.ok(r.first.length === 2 && r.first.every((n) => n <= 256), 'read from a small copy: ' + JSON.stringify(r.first));
  assert.deepEqual(r.second, [], 'and only once');
  assert.deepEqual(problems, []);
  await context.close();
});

test('with the tile worker on, the page draws no ground pictures itself, however many tiles wait', async () => {
  const { context, page, problems, app } = await openTable(browser, server.url, { setup: "localStorage.setItem('tm1:tileWorker', '1');" });
  await app.open();
  await app.settled();
  await page.waitForFunction(() => window.tmTableNow.farm.farmStats().ready && !window.tmTableNow.table.farmWarming(), null, { timeout: 30000 });
  await page.evaluate(() => window.tmTableNow.table.setZoom(2.4));
  await page.waitForFunction(() => {
    const T = window.tmTableNow.table;
    const need = T.useTiles() ? T.neededTiles(T.VC.k) : [];
    return need.length > 3 && need.every((n) => (T.VC.tiles.get(n.key) || {}).stage === 3);
  }, null, { timeout: 60000 });
  const own = await page.evaluate(() => [...window.tmTableNow.table.VC.tiles.values()].filter((t) => t.base?.getContext).length);
  assert.equal(own, 0, 'every ground picture came from the worker');
  assert.equal(await page.evaluate(() => window.tmTableNow.farm.farmStats().dead), false);
  assert.deepEqual(problems, []);
  await context.close();
});

test('a roof under the pointer lifts when the camera rests, not while it moves', async () => {
  const { context, page, problems, app } = await openTable(browser, server.url);
  await app.open();
  await app.settled();
  const at = await page.evaluate(() => {
    const T = window.tmTableNow.table, r = document.getElementById('view').getBoundingClientRect();
    for (let y = 20; y < r.height - 20; y += 12)
      for (let x = 20; x < r.width - 20; x += 12) {
        const e = { clientX: r.left + x, clientY: r.top + y };
        if (T.roofAt(T.toWorldPt(e)) && document.elementFromPoint(e.clientX, e.clientY)?.id === 'view') return e;
      }
    return null;
  });
  assert.ok(at, 'the test map has a roof on screen');
  const r = await page.evaluate(async (p) => {
    const T = window.tmTableNow.table, view = document.getElementById('view');
    const up = () => (T.V.peekB ?? -1) >= 0 || !!T.V.peekO || (T.V.peekS ?? -1) >= 0;
    const start = up();
    T.viewChanged(); // the camera moves
    T.viewChanged();
    view.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, pointerType: 'mouse', clientX: p.clientX, clientY: p.clientY, bubbles: true }));
    const moving = T.panning() || window.tmTableNow.camera.camMoving();
    return { start, moving, during: up() };
  }, at);
  assert.deepEqual(r, { start: false, moving: true, during: false });
  await page.waitForFunction(() => {
    const { V } = window.tmTableNow.table;
    return (V.peekB ?? -1) >= 0 || !!V.peekO || (V.peekS ?? -1) >= 0;
  }, null, { timeout: 10000 });
  assert.deepEqual(problems, []);
  await context.close();
});

test('sounds of one kind share one echo', async () => {
  const { context, page, app } = await openTable(browser, server.url);
  await app.open();
  await app.settled();
  const r = await page.evaluate(() => {
    const T = window.tmTableNow.table, P = BaseAudioContext.prototype, make = P.createConvolver;
    let n = 0;
    P.createConvolver = function () {
      n++;
      return make.call(this);
    };
    try {
      const kits = [1, 2, 3].map(() => T.sfxKit(0.5, 0.5, 'doors'));
      return { n, made: kits.filter(Boolean).length };
    } finally {
      P.createConvolver = make;
    }
  });
  assert.equal(r.made, 3);
  assert.ok(r.n <= 1, 'echoes made: ' + r.n);
  await context.close();
});
