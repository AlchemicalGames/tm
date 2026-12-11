// TM0.7.1 fixes from the DM's testing: trees keep their stacking order whichever of them sway, animals don't walk over cliffs,
// and the frame-rate meter (Options → "Show frame rate (debug)").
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

test('a still tree above a swaying one (and any tree above that) is drawn with the swaying trees, in the map\'s order', async () => {
  const { context, page, problems } = await openTable(browser, server.url);
  const over = await page.evaluate(() => {
    const { swayOver } = window.tmTableNow.fx.wind, CELL = window.tmTableNow.art.CELL;
    const T = (name, x) => ({ name, sz: 1, o: { x: x * CELL, y: 0 } });
    const A = T('A', 0), B = T('B', 0.8), C = T('C', 1.6), D = T('D', 6), E = T('E', -0.8);
    // map order: E (under A), A (sways), B over A, C over B, D far away
    return [...swayOver([E, A, B, C, D], new Set([A]))].map((t) => t.name).sort();
  });
  assert.deepEqual(over, ['B', 'C'], 'B overlaps A and C overlaps B; E is under A and D is far off');
  assert.deepEqual(problems, []);
  await context.close();
});

test('animals don\'t walk up or down a cliff, or stand on its face', async () => {
  const { context, page, problems } = await openTable(browser, server.url);
  await page.click('text=Try the sample map');
  await page.waitForFunction(() => window.tmTableNow.table.V.loaded && window.tmTableNow.fx.wildlife.WL.H, null, { timeout: 30000 });
  const r = await page.evaluate(() => {
    const W = window.tmTableNow.fx.wildlife, CELL = window.tmTableNow.art.CELL, H = W.WL.H;
    // the sample map's raised ground: x 0-8, y 0-4 at height 1 (the corner at height 2)
    const at = (x, y) => y * H.C + x;
    const walk = (x, y, tx, ty) => {
      const c = { hab: 'land', x: (x + 0.5) * CELL, y: (y + 0.5) * CELL, a: Math.atan2(ty - y, tx - x), st: 'walk' };
      const e0 = H.el[at(x, y)];
      let bad = 0;
      for (let i = 0; i < 200; i++) {
        W.wlSteer(c, (tx + 0.5) * CELL, (ty + 0.5) * CELL, CELL * 2, 1 / 30, 9);
        const k = at(Math.floor(c.x / CELL), Math.floor(c.y / CELL));
        if (H.el[k] !== e0 || H.face[k]) bad++;
      }
      return { bad, end: [Math.floor(c.x / CELL), Math.floor(c.y / CELL)] };
    };
    return {
      el: [H.el[at(5, 2)], H.el[at(5, 6)]],
      face: [H.face[at(5, 5)], H.face[at(5, 7)]],
      up: walk(5, 7, 5, 1), // from below the cliff towards the top
      down: walk(5, 2, 5, 10), // from the top towards below
      level: walk(12, 14, 20, 14), // flat ground: gets there
    };
  });
  assert.deepEqual(r.el, [1, 0]);
  assert.deepEqual(r.face, [1, 0], 'the square under the cliff edge is the face');
  assert.equal(r.up.bad, 0, 'never climbed the cliff or stood on its face: ' + JSON.stringify(r.up));
  assert.equal(r.down.bad, 0, 'never went over the edge: ' + JSON.stringify(r.down));
  assert.deepEqual(r.level, { bad: 0, end: [20, 14] }, 'on flat ground it gets there');
  assert.deepEqual(problems, []);
  await context.close();
});

test('Show frame rate (debug) puts the meter on the table and on the TV, and is remembered', async () => {
  const { context, page, problems } = await openTable(browser, server.url);
  assert.equal(await page.locator('#fpsMeter').count(), 0);
  await page.evaluate(() => { document.getElementById('fpsChk').click(); });
  await page.waitForTimeout(700);
  assert.match(await page.locator('#fpsMeter').textContent(), /fps · limit 60/); // TM1.19.1: 60 is the default
  const tv = await context.newPage();
  await tv.goto(server.url + 'tv.html');
  await tv.waitForSelector('body[data-table="ready"]');
  await tv.waitForTimeout(700);
  assert.equal(await tv.locator('#fpsMeter').count(), 1, 'the TV shows it too');
  await page.evaluate(() => { document.getElementById('fpsChk').click(); });
  await tv.waitForTimeout(300);
  assert.equal(await page.locator('#fpsMeter').count(), 0);
  assert.equal(await tv.locator('#fpsMeter').count(), 0, 'and hides it with the DM\'s');
  assert.deepEqual(problems, []);
  await context.close();
});
