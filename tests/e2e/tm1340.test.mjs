// TM1.34.0: the viewer core (src/viewer/) draws the map on the DM table and the TV. The camera has one home that the
// table's own code shares, and what the table draws over the map (here a ping) comes in through the viewer's link.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serveFolder } from '../../tools/serve.mjs';
import { until } from '../helpers/remote-rig.mjs';
import { openTable, tableSettled } from '../helpers/table-page.mjs';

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

/** The screen drawn now, as a data URL, and how many of a grid of points on it are not black. */
const picture = (page) => page.evaluate(() => {
  const { table } = window.tmTableNow;
  table.drawNow();
  const c = table.screenPicture();
  const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let lit = 0;
  for (let y = 0; y < c.height; y += 37) for (let x = 0; x < c.width; x += 37) {
    const i = (y * c.width + x) * 4;
    if (data[i] + data[i + 1] + data[i + 2] > 30) lit++;
  }
  return { url: c.toDataURL(), lit };
});

/** A ping in the middle of the screen, as the DM's click would make it (on the TV too). */
const ping = (page) => page.evaluate(() => {
  const { table } = window.tmTableNow;
  const box = table.view.getBoundingClientRect();
  table.doPing(table.toWorldPt({ clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 }));
});

test('the DM table: the viewer draws the map, the camera has one home, and the table draws over it through the link', async () => {
  const { page, problems, app, context } = await openTable(browser, server.url);
  await app.open();
  await app.settled();
  const camera = await page.evaluate(() => {
    const { table } = window.tmTableNow;
    const { cam, board } = table;
    const was = { x: cam.panX, z: cam.zoom };
    cam.panX = 123;
    cam.zoom = 0.75;
    const seen = { camX: cam.panX, zoom: cam.zoom, rooms: board.rooms === table.board.rooms && !!board.rooms };
    cam.panX = was.x;
    cam.zoom = was.z;
    return seen;
  });
  assert.deepEqual(camera, { camX: 123, zoom: 0.75, rooms: true });
  const first = await picture(page);
  assert.ok(first.lit > 20, `the map is on screen (${first.lit} points lit)`);
  await ping(page);
  assert.notEqual((await picture(page)).url, first.url, 'the ping is drawn over the map');
  assert.deepEqual(problems, []);
  await context.close();
});

test('the TV: the same viewer draws the map, and the DM table’s ping is drawn over it', async () => {
  const dm = await openTable(browser, server.url);
  await dm.app.open();
  await dm.app.settled();
  const tv = await openTable(browser, server.url, { page: 'tv', context: dm.context });
  assert.ok(await until(() => tv.page.evaluate(() => window.tmTableNow?.table.V.loaded)), 'the TV shows the map');
  await tableSettled(tv.page);
  const first = await picture(tv.page);
  assert.ok(first.lit > 20, `the map is on the TV (${first.lit} points lit)`);
  await ping(dm.page);
  assert.ok(await until(async () => (await picture(tv.page)).url !== first.url), 'the ping reaches the TV and is drawn there');
  assert.deepEqual(dm.problems, []);
  assert.deepEqual(tv.problems, []);
  await dm.context.close();
});
