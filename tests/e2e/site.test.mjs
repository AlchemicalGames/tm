// Browser tests of the built site (run `npm run build` first). The site is served under /tm/,
// the way GitHub Pages serves it.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serveFolder } from '../../tools/serve.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const FIXTURES = fileURLToPath(new URL('../fixtures/maps/', import.meta.url));
const APP_VERSION = /APP_VERSION = '([^']+)'/.exec(readFileSync(REPO + 'src/core/version.js', 'utf8'))[1];
const PAGES = { 'index.html': 'start', 'editor.html': 'editor', 'table.html': 'dm', 'tv.html': 'tv', 'play.html': 'player' };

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

/** A fresh browser profile and a page that records anything that goes wrong. */
async function openPage(path, { setup, viewport } = {}) {
  const context = await browser.newContext(viewport ? { viewport } : {});
  const page = await context.newPage();
  const problems = [];
  page.on('console', (message) => { if (message.type() === 'error') problems.push(message.text()); });
  page.on('pageerror', (error) => problems.push(String(error)));
  page.on('requestfailed', (request) => problems.push('request failed: ' + request.url()));
  page.on('response', (response) => { if (response.status() >= 400) problems.push(`${response.status()} ${response.url()}`); });
  if (setup) await context.addInitScript(setup);
  await page.goto(server.url + path);
  await page.waitForSelector('body[data-ready]');
  return { context, page, problems };
}

for (const [file, role] of Object.entries(PAGES)) {
  test(`${file} loads cleanly, shows the version and can save`, async () => {
    const { context, page, problems } = await openPage(file);
    assert.equal(await page.getAttribute('body', 'data-ready'), role);
    assert.equal(await page.getAttribute('body', 'data-saving'), 'yes');
    if (file === 'editor.html') { // the editor has v63's own page; the version is in the title's tooltip
      await page.waitForSelector('body[data-editor="ready"]');
      assert.equal(await page.getAttribute('.brand', 'title'), `Tabletop Map Editor ${APP_VERSION}`);
    } else if (file === 'table.html' || file === 'tv.html' || file === 'play.html') { // v63's viewer page (play.html: a remote player's); the version is in the map name's tooltip
      await page.waitForSelector('body[data-table="ready"]');
      assert.equal(await page.getAttribute('#mapName', 'title'), `Tabletop Map Viewer ${APP_VERSION}`);
    } else {
      assert.equal(await page.textContent('#app-version'), APP_VERSION);
      assert.equal(await page.textContent('#storage-status'), 'Saving works in this browser');
    }
    assert.equal(await page.locator('#warning-bar').count(), 0);
    const scripts = await page.$$eval('script[src]', (tags) => tags.map((tag) => tag.getAttribute('src')));
    assert.ok(scripts.every((src) => /^\.\/assets\/[a-z]+-[A-Z0-9]{8}\.js$/.test(src)), 'script names carry a content hash');
    assert.deepEqual(problems, []);
    await context.close();
  });
}

test('browser data is kept apart from v63: database "tm1", and tme-* keys are never touched', async () => {
  const v63Data = { 'tme-map': '{"cols":32,"rows":18,"objects":[]}', 'tme-gh': '{"owner":"someone","token":"not-a-real-token"}', 'tme-monpics': '{}' };
  const { context, page, problems } = await openPage('index.html', {
    setup: `if (!localStorage.getItem('tme-map')) { const d = ${JSON.stringify(v63Data)}; for (const k in d) localStorage.setItem(k, d[k]); }`,
  });
  for (const file of Object.keys(PAGES)) {
    await page.goto(server.url + file);
    await page.waitForSelector('body[data-ready]');
  }
  const state = await page.evaluate(async () => {
    const local = {};
    for (let i = 0; i < localStorage.length; i++) local[localStorage.key(i)] = localStorage.getItem(localStorage.key(i));
    const databases = (await indexedDB.databases()).map((database) => database.name);
    const database = await new Promise((resolve, reject) => {
      const request = indexedDB.open('tm1');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const stores = [...database.objectStoreNames];
    const bootCheck = await new Promise((resolve) => {
      const request = database.transaction('state').objectStore('state').get('boot-check');
      request.onsuccess = () => resolve(request.result);
    });
    database.close();
    return { local, databases, stores, bootCheck };
  });
  // v63's keys unchanged; anything else is a tm1: setting (the editor notes its library pin as it starts, if it gets that far)
  const v63Now = Object.fromEntries(Object.entries(state.local).filter(([key]) => !key.startsWith('tm1:')));
  assert.deepEqual(v63Now, v63Data, 'v63 keys unchanged and nothing outside tm1: written');
  assert.deepEqual(state.databases, ['tm1']);
  assert.deepEqual(state.stores, ['games', 'maps', 'pictures', 'state']);
  assert.equal(state.bootCheck, APP_VERSION);
  assert.deepEqual(problems, []);
  await context.close();
});

test('a storage failure is shown to the user, not hidden', async () => {
  const blocked = 'Object.defineProperty(window, "indexedDB", { value: { open() { throw new Error("blocked"); } } });';
  for (const file of ['table.html', 'editor.html']) {
    const { context, page } = await openPage(file, { setup: blocked });
    assert.equal(await page.getAttribute('body', 'data-saving'), 'no');
    // both pages still open and work, with the warning on top
    await page.waitForSelector(file === 'table.html' ? 'body[data-table="ready"]' : 'body[data-editor="ready"]');
    const warning = page.locator('#warning-bar');
    assert.equal(await warning.getAttribute('role'), 'alert');
    assert.ok(await warning.isVisible());
    assert.match(await warning.textContent(), /Saving isn’t working in this browser/);
    await context.close();
  }
});

test('the start page links to the editor and DM table, and they link back', async () => {
  const { context, page, problems } = await openPage('');
  assert.equal(await page.getAttribute('body', 'data-ready'), 'start');
  await page.click('a[data-page="table"]');
  await page.waitForSelector('body[data-table="ready"]');
  assert.ok(page.url().endsWith('/tm/table.html'));
  assert.ok(await page.isVisible('#startCard'), 'a first visit offers to open a map');
  await page.goBack(); // the table is v63's viewer page, which has no link to the start page
  await page.waitForSelector('body[data-ready="start"]');
  assert.ok(page.url().endsWith('/tm/'));
  // the editor is v63's own page, with no link out of it except Play
  await page.click('a[data-page="editor"]');
  await page.waitForSelector('body[data-editor="ready"]');
  assert.ok(page.url().endsWith('/tm/editor.html'));
  await page.click('#welcome [data-close]'); // the first-visit tips
  await page.click('#toViewer');
  await page.waitForSelector('body[data-table="ready"]');
  assert.equal(await page.textContent('#mapName'), 'Map', 'Play hands the map to the DM table, which opens it');
  assert.equal(await page.evaluate(() => sessionStorage.getItem('tm1:handoff')), null, 'the hand-over is read once');
  await page.click('#editBtn'); // and back to the editor
  await page.waitForSelector('body[data-editor="ready"]');
  assert.deepEqual(problems, []);
  await context.close();
});

test('the map file check opens a real v63 map and reports that it saves back unchanged', async () => {
  const { context, page, problems } = await openPage('index.html');
  await page.setInputFiles('#map-check-file', FIXTURES + 'demo-catalog.json');
  await page.waitForSelector('#map-check-result[data-ok="yes"]');
  const report = await page.textContent('#map-check-result');
  assert.match(report, /Opened: 149×90 squares, 1,136 objects, one level\./);
  assert.match(report, /Nothing was left out\./);
  assert.match(report, /exactly the same file/);
  assert.match(report, /saving again changes nothing/);

  await page.setInputFiles('#map-check-file', FIXTURES + 'old-format.json');
  await page.waitForFunction(() => document.querySelector('#map-check-result').textContent.includes('old-format.json'));
  const oldReport = await page.textContent('#map-check-result');
  assert.match(oldReport, /Left out, unknown objects: dragon-that-does-not-exist ×1/);
  assert.match(oldReport, /Left out, unknown ground: made-up ×1/);
  assert.match(oldReport, /size was outside 4 to 200/);

  await page.setInputFiles('#map-check-file', { name: 'notes.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') });
  await page.waitForSelector('#map-check-result[data-ok="no"]');
  assert.match(await page.textContent('#map-check-result'), /That map couldn’t be read\./);
  assert.deepEqual(problems, []);
  await context.close();
});

test('a checked map is drawn by the engine: tiles fill in, levels switch, zoom and pan work, a picture can be saved', async () => {
  const { context, page, problems } = await openPage('index.html', { viewport: { width: 1000, height: 900 } });
  const started = Date.now();
  await page.setInputFiles('#map-check-file', FIXTURES + 'levels.json');
  await page.waitForSelector('#map-preview-holder[data-preview="ready"]');
  assert.ok(Date.now() - started < 10000, 'the map is on screen within seconds');
  const holder = page.locator('#map-preview-holder');
  assert.equal(await holder.getAttribute('data-level'), '-1', 'opens on the level the map was saved on');
  assert.ok(+await holder.getAttribute('data-tiles') >= 1);

  // the canvas is not blank, and what it shows changes with the level
  const fingerprint = () => page.evaluate(() => {
    const canvas = document.querySelector('#map-preview');
    const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    let sum = 0;
    let lit = 0;
    for (let i = 0; i < data.length; i += 4) { sum = (sum + data[i] * 3 + data[i + 1] * 5 + data[i + 2] * 7) % 1000000007; if (data[i] + data[i + 1] + data[i + 2] > 60) lit++; }
    return { sum, lit: lit / (data.length / 4) };
  });
  const cellar = await fingerprint();
  assert.ok(cellar.lit > 0.05, 'the map is drawn');
  await page.click('#preview-up');
  await page.waitForFunction(() => document.querySelector('#map-preview-holder').dataset.level === '0');
  await page.waitForSelector('#map-preview-holder[data-preview="ready"]');
  await page.waitForTimeout(100);
  const ground = await fingerprint();
  assert.notEqual(ground.sum, cellar.sum);
  assert.equal(await page.textContent('#preview-level'), 'Level 0');

  // zoom in with the wheel, then drag: more tiles are built and the picture moves
  const tilesBefore = +await holder.getAttribute('data-tiles');
  await page.locator('#map-preview').scrollIntoViewIfNeeded();
  const box = await page.locator('#map-preview').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -500);
  await page.waitForTimeout(400);
  await page.waitForSelector('#map-preview-holder[data-preview="ready"]');
  assert.ok(+await holder.getAttribute('data-tiles') > tilesBefore, 'sharp tiles were built for the new zoom');
  const zoomed = await fingerprint();
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2 + 60, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(150);
  assert.notEqual((await fingerprint()).sum, zoomed.sum);

  const download = page.waitForEvent('download');
  await page.click('#preview-save');
  assert.equal((await download).suggestedFilename(), 'levels-12x8.png');
  assert.deepEqual(problems, []);
  await context.close();
});

test('the start page does not download the stamp art until a map is chosen', async () => {
  const { context, page } = await openPage('index.html');
  const loaded = async () => (await page.evaluate(() => performance.getEntriesByType('resource').map((entry) => entry.name))).filter((name) => name.endsWith('.js')).length;
  const scriptsAtStart = await loaded();
  await page.setInputFiles('#map-check-file', FIXTURES + 'old-format.json');
  await page.waitForSelector('#map-preview-holder[data-preview="ready"]');
  assert.ok(await loaded() > scriptsAtStart, 'the engine arrives on demand');
  await context.close();
});

test('the player page fits a phone screen without sideways scrolling', async () => {
  const { context, page, problems } = await openPage('play.html', { viewport: { width: 360, height: 740 } });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.equal(overflow, 0);
  assert.deepEqual(problems, []);
  await context.close();
});

test('version.json lists every file with its hash, and no page is over its download budget', () => {
  const version = JSON.parse(readFileSync(REPO + 'dist/version.json', 'utf8'));
  assert.equal(version.version, APP_VERSION);
  for (const [file, hash] of Object.entries(version.files)) {
    assert.equal(createHash('sha256').update(readFileSync(REPO + 'dist/' + file)).digest('hex'), hash, file);
  }
  for (const file of Object.keys(PAGES)) assert.ok(version.files[file], file);
  assert.ok(version.sizes.every((size) => size.ok));
  const player = version.sizes.find((size) => size.page === 'play.html');
  assert.ok(player.budgetKB === 350 && player.gzipBytes < 350 * 1024);
});

test('the single-file backup build holds every page in one file', async () => {
  execFileSync(process.execPath, ['tools/build.mjs', '--single'], { cwd: REPO });
  const single = await serveFolder(REPO + 'dist-single');
  const context = await browser.newContext();
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', (error) => problems.push(String(error)));
  page.on('request', (request) => { if (!request.url().startsWith(single.url)) problems.push('outside request: ' + request.url()); });
  await page.goto(single.url);
  await page.waitForSelector('body[data-ready="start"]');
  assert.equal(await page.locator('script[src], link[rel="stylesheet"]').count(), 0, 'nothing loaded from other files');
  await page.click('a[data-page="editor"]');
  await page.waitForSelector('body[data-editor="ready"]');
  assert.equal(await page.textContent('#countLbl'), '83 objects · 32×18 cells', 'the editor works from the one file');
  assert.equal(await page.evaluate(() => document.fonts.check('600 15px Cinzel')), true, 'its fonts are inside the file');
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).fontSize), '13px', 'only the editor\'s own stylesheet applies');
  await page.evaluate(() => { location.hash = 'play'; });
  await page.waitForSelector('body[data-ready="player"]');
  assert.deepEqual(problems, []);
  await context.close();
  await single.close();
});
