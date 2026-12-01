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
    assert.equal(await page.textContent('#app-version'), 'TM0.1');
    assert.equal(await page.textContent('#storage-status'), 'Saving works in this browser');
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
  assert.deepEqual(state.local, v63Data, 'v63 keys unchanged and nothing else written');
  assert.deepEqual(state.databases, ['tm1']);
  assert.deepEqual(state.stores, ['games', 'maps', 'pictures', 'state']);
  assert.equal(state.bootCheck, 'TM0.1');
  assert.deepEqual(problems, []);
  await context.close();
});

test('a storage failure is shown to the user, not hidden', async () => {
  const { context, page } = await openPage('editor.html', {
    setup: 'Object.defineProperty(window, "indexedDB", { value: { open() { throw new Error("blocked"); } } });',
  });
  assert.equal(await page.getAttribute('body', 'data-saving'), 'no');
  assert.equal(await page.textContent('#storage-status'), 'Saving is not working in this browser');
  const warning = page.locator('#warning-bar');
  assert.equal(await warning.getAttribute('role'), 'alert');
  assert.ok(await warning.isVisible());
  assert.match(await warning.textContent(), /Saving isn’t working in this browser/);
  await context.close();
});

test('the start page links to the editor and DM table, and they link back', async () => {
  const { context, page, problems } = await openPage('');
  assert.equal(await page.getAttribute('body', 'data-ready'), 'start');
  for (const [name, role] of [['editor', 'editor'], ['table', 'dm']]) {
    await page.click(`a[data-page="${name}"]`);
    await page.waitForSelector(`body[data-ready="${role}"]`);
    assert.ok(page.url().endsWith(`/tm/${name}.html`));
    await page.click('text=Start page');
    await page.waitForSelector('body[data-ready="start"]');
    assert.ok(page.url().endsWith('/tm/'));
  }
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

test('the player page fits a phone screen without sideways scrolling', async () => {
  const { context, page, problems } = await openPage('play.html', { viewport: { width: 360, height: 740 } });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.equal(overflow, 0);
  assert.deepEqual(problems, []);
  await context.close();
});

test('version.json lists every file with its hash, and no page is over its download budget', () => {
  const version = JSON.parse(readFileSync(REPO + 'dist/version.json', 'utf8'));
  assert.equal(version.version, 'TM0.1');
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
  await page.waitForSelector('body[data-ready="editor"]');
  await page.evaluate(() => { location.hash = 'play'; });
  await page.waitForSelector('body[data-ready="player"]');
  assert.deepEqual(problems, []);
  await context.close();
  await single.close();
});
