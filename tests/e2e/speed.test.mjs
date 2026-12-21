// TM0.7 speed: a quick wheel zoom (and a pan straight after it) shows the last finished picture moved and scaled, and is
// drawn exactly once the camera rests; reopening a map reuses its ground caches.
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

test('quick wheel zooms and a pan straight after move the last picture; it is drawn exactly once the camera rests', async () => {
  const { context, page, problems, app } = await openTable(browser, server.url);
  await app.open();
  await app.settled();
  const start = await page.evaluate(() => ({ zoom: window.tmTableNow.table.cam.zoom, drawn: window.tmTableNow.camera.CAM.lz }));
  assert.equal(start.drawn, start.zoom, 'the screen was drawn exactly at the camera');
  // four wheel steps 30 ms apart, then a drag pan straight away (scripted in the page, at real speed)
  const during = await page.evaluate(() => new Promise((done) => {
    const view = document.getElementById('view'), r = view.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const { camera, table } = window.tmTableNow, seen = [];
    const wheel = () => view.dispatchEvent(new WheelEvent('wheel', { deltaY: -120, clientX: x, clientY: y, bubbles: true, cancelable: true }));
    const pointer = (type, dx) => view.dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: x - dx, clientY: y, bubbles: true }));
    let step = 0;
    const tick = () => {
      if (step < 4) wheel();
      else if (step === 4) pointer('pointerdown', 0);
      else if (step < 14) pointer('pointermove', (step - 4) * 15);
      else { pointer('pointerup', 150); return done(seen); }
      seen.push({ moving: camera.camMoving(), drawnAt: camera.CAM.lz, zoom: table.cam.zoom });
      step++;
      setTimeout(tick, 30);
    };
    tick();
  }));
  assert.ok(during.every((s) => s.moving), 'the camera hold lasts through the zooms and the pan: ' + JSON.stringify(during));
  assert.ok(during.every((s) => s.drawnAt === start.zoom), 'nothing drawn exactly while the camera moves');
  assert.ok(during.at(-1).zoom > start.zoom * 1.5, 'zoomed in');
  await page.waitForTimeout(700);
  await app.settled();
  const rest = await page.evaluate(() => ({ moving: window.tmTableNow.camera.camMoving(), drawn: window.tmTableNow.camera.CAM.lz, zoom: window.tmTableNow.table.cam.zoom }));
  assert.equal(rest.moving, false);
  assert.equal(rest.drawn, rest.zoom, 'drawn exactly at the new camera once it rests');
  assert.deepEqual(problems, []);
  await context.close();
});

test('reopening the same map reuses its ground caches (blend masks and the rest)', async () => {
  const { context, page, problems, app } = await openTable(browser, server.url);
  await app.open();
  await app.settled();
  const first = await page.evaluate(() => window.tmTableNow.scene.sceneVars.terrVer);
  await app.open();
  await app.settled();
  assert.equal(await page.evaluate(() => window.tmTableNow.scene.sceneVars.terrVer), first, 'the same ground caches');
  // a different map does not
  await page.evaluate(() => {
    const m = JSON.parse(window.tmTableNow.table.V.raw);
    m.terrain = Object.fromEntries(Object.entries(m.terrain || {}).slice(1));
    return window.tmTableNow.table.openMap(JSON.stringify(m), 'changed.json');
  });
  await app.settled();
  assert.notEqual(await page.evaluate(() => window.tmTableNow.scene.sceneVars.terrVer), first, 'changed ground gets its own');
  assert.deepEqual(problems, []);
  await context.close();
});
