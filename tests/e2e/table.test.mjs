// Browser tests of the DM table and the players' screen (run `npm run build` first). The side-by-side checks
// against v63 are in table-parity.test.mjs; these cover what the pages do around them: loading, the hand-over
// from and to the editor, the session kept in this browser, files, the map library, and the TV page.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serveFolder } from '../../tools/serve.mjs';
import { openEditor } from '../helpers/editor-page.mjs';
import { createFakeGitHub } from '../helpers/fake-github.mjs';
import { TEST_MAP_TEXT, openTable, tableSettled, barClick } from '../helpers/table-page.mjs';
import { TABLE_INIT } from '../helpers/table-sessions.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const CELL = 60;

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

/** Page position of a map position given in grid squares. */
async function at(page, x, y) {
  return page.evaluate(async ([cx, cy]) => {
    const { cam } = (await window.tmTable).table;
    const box = document.getElementById('view').getBoundingClientRect();
    return [box.left + cam.panX + cx * 60 * cam.zoom, box.top + cam.panY + cy * 60 * cam.zoom];
  }, [x, y]);
}
const viewer = (page, expression) => page.evaluate(async (code) => {
  const { table } = await window.tmTable;
  return new Function('T', 'V', 'return ' + code)(table, table.V);
}, expression);
/** Animations, wildlife, wind and weather off, so pictures can be compared (they follow the clock). */
const calm = (page) => page.evaluate(() => {
  for (const id of ['animChk', 'wlChk', 'windChk', 'wxChk']) if (document.getElementById(id).checked) document.getElementById(id).click();
});
/** A fingerprint of the main canvas, and how much of it is lit. */
const canvasPrint = (page) => page.evaluate(() => {
  const canvas = window.tmTableNow.table.screenPicture(); // TM0.7.2: the screen's three canvases together
  const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  let sum = 0;
  let lit = 0;
  for (let i = 0; i < data.length; i += 4) {
    sum = (sum + data[i] * 3 + data[i + 1] * 5 + data[i + 2] * 7) % 1000000007;
    if (data[i] + data[i + 1] + data[i + 2] > 120) lit++;
  }
  return { sum, lit: lit / (data.length / 4) };
});

test('first visit: the table offers to open a map; the sample map opens with its own fonts and nothing from other sites', async () => {
  const { context, page, problems } = await openTable(browser, server.url);
  assert.equal(await page.isVisible('#startCard'), true);
  assert.equal(await page.title(), 'Tabletop Map Viewer');
  await page.click('#startSample');
  await tableSettled(page);
  assert.equal(await page.isVisible('#startCard'), false);
  assert.equal(await page.textContent('#mapName'), 'Sample map');
  assert.equal(await viewer(page, 'V.loaded'), true);
  assert.ok((await canvasPrint(page)).lit > 0.5, 'the map fills the canvas');
  assert.equal(await page.evaluate(() => document.fonts.check('600 15px Cinzel') && getComputedStyle(document.body).fontFamily.includes('Segoe UI')), true);
  const requests = await page.evaluate(() => performance.getEntriesByType('resource').map((entry) => new URL(entry.name).origin));
  assert.deepEqual([...new Set(requests)], [new URL(server.url).origin], 'nothing is fetched from another site');
  assert.deepEqual(problems, []);
  await context.close();
});

test('while the table loads, its toolbar and panels stay out of sight (no flash of half-set-up panels)', async () => {
  const context = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await context.route(/\/assets\/shared-.*\.js$/, async (route) => {
    if ((await (await route.fetch()).text()).includes('Secret door found.')) await held;
    await route.continue();
  });
  const page = await context.newPage();
  await page.goto(server.url + 'table.html');
  await page.waitForSelector('#bar', { state: 'attached' });
  await page.waitForTimeout(300);
  assert.equal(await page.getAttribute('body', 'data-table'), null, 'still loading');
  for (const id of ['#bar', '#startCard', '#tvCard', '#tokPanel']) assert.equal(await page.locator(id).isVisible(), false, id);
  release();
  await page.waitForSelector('body[data-table="ready"]');
  assert.equal(await page.locator('#bar').isVisible(), true);
  assert.equal(await page.locator('#startCard').isVisible(), true);
  await context.close();
});

test('the editor\'s Play opens the map on the table; the table\'s Edit takes it back to the editor', async () => {
  const { context, page, problems, app } = await openEditor(browser, server.url, { setup: TABLE_INIT });
  await page.evaluate(async (text) => (await window.tmEditor).session.openMapText(text), TEST_MAP_TEXT);
  const sent = await app.mapText();
  await page.click('#toViewer');
  await page.waitForSelector('body[data-table="ready"]');
  await tableSettled(page);
  assert.equal(await viewer(page, 'V.loaded'), true);
  assert.equal(await page.textContent('#mapName'), 'Map');
  assert.equal(await viewer(page, 'T.scr.libId'), null);
  assert.equal(await page.evaluate(() => sessionStorage.getItem('tm1:handoff')), null, 'the hand-over is read once');
  // the table opened the editor's map: the Party start room is lit and the doors are counted
  assert.match(await page.evaluate(() => window.__toasts.join(' | ')), /3 doors · 2 dark rooms · 2 hidden trap triggers/);
  await page.click('#mapMenuBtn'); // TM1.0.4: the Map menu
  await page.click('#editBtn');
  await page.waitForSelector('body[data-editor="ready"]');
  const back = await page.evaluate(async () => (await window.tmEditor).session.mapJson());
  assert.equal(back, sent, 'the editor has the same map again');
  assert.deepEqual(problems.filter((p) => !/404/.test(p)), []);
  await context.close();
});

test('the session is kept in this browser (tm1 keys and database only) and comes back after a reload', async () => {
  const v63Data = { 'tme-viewer-session': '{"name":"old"}', 'tme-dtag': '0' };
  const { context, page, problems, app } = await openTable(browser, server.url, {
    setup: `if (!localStorage.getItem('tme-dtag')) { const d = ${JSON.stringify(v63Data)}; for (const k in d) localStorage.setItem(k, d[k]); }`,
  });
  assert.equal(await page.isVisible('#startCard'), true, 'v63\'s session is not read');
  await app.open();
  await tableSettled(page);
  await page.mouse.click(...await at(page, 9, 7.5)); // the inner door
  await page.keyboard.press('ArrowRight');
  await tableSettled(page);
  await page.waitForTimeout(600); // the session is written 0.4 s after the last change
  const saved = JSON.parse(await app.state());
  assert.equal(saved.open.length, 1);
  await page.reload();
  await page.waitForSelector('body[data-table="ready"]');
  await tableSettled(page);
  const restored = JSON.parse(await app.state());
  for (const key of ['open', 'manual', 'seen', 'vis', 'zoom', 'panX', 'panY', 'name']) assert.deepEqual(restored[key], saved[key], key);
  const keys = await page.evaluate(() => Object.keys(localStorage).sort());
  assert.deepEqual(keys.filter((key) => key.startsWith('tme-')), Object.keys(v63Data).sort(), 'v63\'s keys are untouched');
  assert.ok(keys.includes('tm1:viewer-session'));
  assert.equal(await page.evaluate(() => localStorage.getItem('tme-dtag')), '0');
  const stored = await page.evaluate(() => new Promise((resolve) => {
    const request = indexedDB.open('tm1');
    request.onsuccess = () => {
      const get = request.result.transaction('state').objectStore('state').get('table:viewer-session-map');
      get.onsuccess = () => resolve(typeof get.result === 'string' ? get.result.length : 0);
    };
  }));
  assert.ok(stored > 1000, 'the session\'s map is kept in the database, not in the small settings');
  assert.deepEqual(problems, []);
  await context.close();
});

test('maps open from a file on the computer; a file that is not a map is refused', async () => {
  const { context, page, problems } = await openTable(browser, server.url);
  const folder = tmpdir();
  await writeFile(join(folder, 'not-a-map.json'), '{"hello":1}');
  await writeFile(join(folder, 'table-test.json'), TEST_MAP_TEXT);
  await page.setInputFiles('#fileIn', join(folder, 'not-a-map.json'));
  await page.waitForFunction(() => window.__toasts.some((text) => /isn’t a map/.test(text)));
  assert.equal(await viewer(page, 'V.loaded'), false);
  await page.setInputFiles('#fileIn', join(folder, 'table-test.json'));
  await page.waitForFunction(() => window.tmTableNow && window.tmTableNow.table.V.loaded);
  assert.equal(await page.textContent('#mapName'), 'table-test');
  assert.deepEqual(problems, []);
  await context.close();
});

test('the map library opens maps on the table with the editor\'s settings', async () => {
  const github = createFakeGitHub();
  github.files.set('maps/table-test-abc123.json', TEST_MAP_TEXT);
  github.files.set('maps/index.json', JSON.stringify([{ id: 'table-test-abc123', name: 'Table test', file: 'table-test-abc123.json', updated: 1 }]));
  const { context, page, problems } = await openTable(browser, server.url, {
    setup: `localStorage.setItem('tm1:gh', ${JSON.stringify(JSON.stringify({ owner: github.owner, repo: github.repo, branch: 'main', token: github.token }))}); localStorage.setItem('tm1:store', '"github"');`,
  });
  await context.route('https://api.github.com/**', (route) => github.fulfil(route));
  await page.click('#startOpen');
  await page.click('#libCard >> text=Table test');
  await page.waitForFunction(() => window.tmTableNow && window.tmTableNow.table.V.loaded);
  assert.equal(await page.textContent('#mapName'), 'Table test');
  assert.equal(await viewer(page, 'T.scr.libId'), 'table-test-abc123');
  assert.deepEqual(problems, []);
  await context.close();
});

test('the players\' screen: its own page, follows the DM table, never shows DM-only things, and survives a reload', async () => {
  const { context, page, problems, app } = await openTable(browser, server.url);
  await calm(page);
  await app.open();
  await tableSettled(page);
  await barClick(page, '#tvBtn');
  await page.click('#scrTwo'); // TM1.17.0 (on purpose): the TV rows show for Laptop + TV (the new default is Your screen)
  const opened = context.waitForEvent('page');
  await page.click('#tvOpen');
  const tv = await opened;
  await tv.waitForSelector('body[data-table="ready"]');
  assert.ok(tv.url().endsWith('/tm/tv.html'), 'the TV is its own page, not a copy written into a blank window');
  await tv.waitForFunction(() => window.tmTableNow && window.tmTableNow.table.V.loaded, null, { timeout: 30000 });
  await tableSettled(tv);
  assert.equal(await viewer(tv, 'T.scr.ROLE'), 'tv');
  assert.equal(await viewer(page, 'V.screens'), 'two', 'opening the TV window makes this screen the DM\'s own');
  assert.equal(await page.textContent('#tvStat'), 'TV window connected');
  // a door opened on the table opens on the TV
  await page.keyboard.press('Escape');
  await page.mouse.click(...await at(page, 9, 7.5));
  await tv.waitForFunction(() => window.tmTableNow && window.tmTableNow.table.V.open.size === 1);
  await tableSettled(tv);
  // with two screens, trap triggers, the secret door and the hidden barrel show on the DM's screen and never on the TV:
  // the TV shows the same picture as the players' view of a single (mirrored) screen
  assert.equal(await viewer(page, 'T.dmOn()'), true);
  assert.equal(await viewer(tv, 'T.dmOn()'), false);
  await tv.waitForTimeout(2500); // the glint over the chest the door brought out of the dark
  const twoScreens = await canvasPrint(tv);
  await page.mouse.move(800, 40); // the toolbar hides itself after a moment of no use
  await barClick(page, '#tvBtn');
  await page.click('#scrOne');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  await tableSettled(tv);
  await tv.waitForTimeout(500);
  assert.equal(await viewer(page, 'T.dmOn()'), false);
  assert.deepEqual(await canvasPrint(tv), twoScreens, 'the TV picture is the players\' view either way');
  // the TV page reloads and picks the map up again from the DM window
  await tv.reload();
  await tv.waitForSelector('body[data-table="ready"]');
  await tv.waitForFunction(() => window.tmTableNow && window.tmTableNow.table.V.loaded, null, { timeout: 30000 });
  await tableSettled(tv);
  assert.equal(await viewer(tv, 'V.open.size'), 1);
  assert.equal(await tv.isVisible('#tvCard'), false);
  assert.deepEqual(problems, []);
  await context.close();
});

test('a tv.html opened on its own waits for the DM window, then shows its map', async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const { page: tv } = await openTable(browser, server.url, { page: 'tv', context });
  assert.equal(await tv.isVisible('#tvCard'), true);
  assert.match(await tv.textContent('#tvMsg'), /Waiting for the DM window/);
  const { page, app } = await openTable(browser, server.url, { context });
  await app.open();
  await tv.waitForFunction(() => window.tmTableNow && window.tmTableNow.table.V.loaded, null, { timeout: 30000 });
  assert.equal(await tv.isVisible('#tvCard'), false);
  assert.equal(CELL, 60);
  await page.close();
  await context.close();
});

test('speed (TM0.4.1): creatures under mood lighting look as v63 drew them, without its full-screen layer', async () => {
  const { context, page, problems } = await openTable(browser, server.url);
  const result = await page.evaluate(() => {
    const T = window.tmTableNow.fx.wildlife;
    const tint = 'rgba(14,20,52,0.55)';
    const kinds = [...Object.keys(T.WL_ART), 'bird', 'owl', 'bat', 'snake'];
    const canvas = () => Object.assign(document.createElement('canvas'), { width: 900, height: 600 });
    const creatures = (g) => {
      g.setTransform(1.5, 0, 0, 1.5, 0, 0);
      kinds.forEach((k, i) => T.wlArt(g, { k, sp: 'sparrow', x: 40 + (i % 10) * 55, y: 40 + Math.floor(i / 10) * 70, a: 0.3, z: 0, sc: 1, ph: 0.3, act: 0, v: 0, vr: 0 }, 1000));
      g.setTransform(1, 0, 0, 1, 0, 0);
    };
    const ground = (g) => {
      g.fillStyle = '#5a7a3a';
      g.fillRect(0, 0, 900, 600);
    };
    // v63: creatures on a layer, the tint laid over them (source-atop), the layer copied onto the screen
    const layer = canvas();
    const lg = layer.getContext('2d');
    creatures(lg);
    lg.globalCompositeOperation = 'source-atop';
    lg.fillStyle = tint;
    lg.fillRect(0, 0, 900, 600);
    const old = canvas().getContext('2d');
    ground(old);
    old.drawImage(layer, 0, 0);
    // TM1: straight onto the screen with the tint mixed into the colours
    const now = canvas().getContext('2d');
    ground(now);
    creatures(T.tintCtx(now, tint));
    const plain = canvas().getContext('2d');
    ground(plain);
    creatures(plain);
    const a = old.getImageData(0, 0, 900, 600).data;
    const b = now.getImageData(0, 0, 900, 600).data;
    const c = plain.getImageData(0, 0, 900, 600).data;
    let drawn = 0;
    let off = 0;
    let far = 0;
    for (let i = 0; i < a.length; i += 4) {
      if (a[i] !== c[i] || a[i + 1] !== c[i + 1] || a[i + 2] !== c[i + 2]) drawn++;
      const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]));
      if (d > 2) off++;
      if (d > 24) far++;
    }
    return { drawn, off, far };
  });
  assert.ok(result.drawn > 3000, 'the creatures were drawn and tinted');
  assert.equal(result.far, 0, 'no pixel is far from v63\'s');
  assert.ok(result.off < result.drawn * 0.05, `only edge pixels differ slightly (${result.off} of ${result.drawn})`);
  assert.deepEqual(problems, []);
  await context.close();
});

test('speed (TM0.4.1, TM1.19.1): the table draws up to 60 frames a second, or at most 30 with "Smoother motion" unticked', async () => {
  const { context, page, problems, app } = await openTable(browser, server.url);
  await app.open();
  await tableSettled(page);
  // scenery asking for a frame every 5 ms, as wildlife, trees and water do together on a big map
  const count = () => page.evaluate(async () => {
    const { table, frame } = window.tmTableNow;
    const start = frame.drawnFrames(); // TM0.6: frames drawn (a refresh that comes too soon is skipped, not drawn)
    const asking = setInterval(() => table.draw(), 5);
    await new Promise((resolve) => setTimeout(resolve, 2000));
    clearInterval(asking);
    return frame.drawnFrames() - start;
  });
  // TM1.19.1 (Hugh): 60 is the default; unticking goes back to at most 30
  assert.equal(await page.isChecked('#fps60Chk'), true, '60 is the default');
  const sixty = await count();
  assert.ok(sixty > 64 && sixty <= 2 * 60 + 6, `${sixty} frames in 2 s`);
  await page.mouse.move(800, 40);
  await barClick(page, '#gridSetBtn');
  await page.click('#gridPanel [data-gt="speed"]'); // TM1.0.4: Settings → Speed
  await page.uncheck('#fps60Chk');
  const thirty = await count();
  assert.ok(thirty > 30 && thirty <= 2 * 30 + 4 && sixty > thirty + 20, `${thirty} frames in 2 s with 60 unticked`);
  assert.equal(await page.evaluate(() => localStorage.getItem('tm1:fps60')), '0', 'remembered (and shared with the TV)');
  assert.deepEqual(problems, []);
  await context.close();
});

test('speed (TM0.4.1): animals move only when they can be seen, by size as the view zooms in', async () => {
  const { context, page, problems, app } = await openTable(browser, server.url);
  await app.open();
  await tableSettled(page);
  const result = await page.evaluate(() => {
    const T = window.tmTableNow.table;
    const { cam } = T;
    const kinds = {
      overhead: { k: 'bird', sp: 'sparrow', st: 'pass' }, cloud: { k: 'cloud', L: 'c' }, bigfish: { k: 'bigfish' },
      deer: { k: 'deer' }, chicken: { k: 'chicken' }, crow: { k: 'bird', sp: 'crow', st: 'idle' },
      sparrow: { k: 'bird', sp: 'sparrow', st: 'idle' }, fish: { k: 'fish' }, crab: { k: 'crab' }, butterfly: { k: 'butterfly' },
    };
    const zoom0 = cam.zoom;
    const moving = (cellPx) => {
      cam.zoom = cellPx / 60;
      const view = T.viewRect();
      const active = window.tmTableNow.fx.wildlife.wlActiveTest();
      const centre = { x: view.x + view.w / 2, y: view.y + view.h / 2 };
      return Object.keys(kinds).filter((name) => active({ ...kinds[name], ...centre }));
    };
    const out = { far: moving(12), mid: moving(30), near: moving(60) };
    cam.zoom = 0.5;
    out.offScreen = Object.keys(kinds).filter((name) => window.tmTableNow.fx.wildlife.wlActiveTest()({ ...kinds[name], x: -5000, y: -5000 }));
    cam.zoom = zoom0;
    return out;
  });
  assert.deepEqual(result.far, ['overhead', 'cloud', 'bigfish'], 'zoomed right out: only overhead birds, clouds and big fish');
  assert.deepEqual(result.mid, ['overhead', 'cloud', 'bigfish', 'deer', 'chicken', 'crow'], 'half way: the larger animals too');
  assert.deepEqual(result.near, ['overhead', 'cloud', 'bigfish', 'deer', 'chicken', 'crow', 'sparrow', 'fish', 'crab', 'butterfly']);
  assert.deepEqual(result.offScreen, ['overhead', 'cloud', 'bigfish'], 'off screen only the overhead ones keep moving');
  assert.deepEqual(problems, []);
  await context.close();
});
