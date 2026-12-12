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

// TM1.16.0: a place to save already chosen, so the home page's first-run card stays shut
const STORE_CHOSEN = "localStorage.setItem('tm1:store', '\"browser\"');";

test('the start page links to the editor and DM table, and they link back', async () => {
  const { context, page, problems } = await openPage('', { setup: STORE_CHOSEN });
  assert.equal(await page.getAttribute('body', 'data-ready'), 'start');
  // TM1.22.0 (on purpose): Host as DM picks a campaign first; with none yet, the Campaigns page's new-campaign form
  await page.click('[data-page="table"]');
  await page.waitForSelector('#cpName');
  assert.ok(page.url().endsWith('/tm/campaigns.html#new'));
  await page.goto(page.url().replace(/campaigns\.html#new$/, 'table.html'));
  await page.waitForSelector('body[data-table="ready"]');
  assert.ok(await page.isVisible('#startCard'), 'a first visit offers to open a map');
  await page.goto(page.url().replace(/table\.html$/, ''));
  await page.waitForSelector('body[data-ready="start"]');
  assert.ok(page.url().endsWith('/tm/'));
  // the editor is v63's own page, with no link out of it except Play
  await page.click('a[data-page="editor"]');
  await page.waitForSelector('body[data-editor="ready"]');
  assert.ok(page.url().endsWith('/tm/editor.html'));
  // TM1.0.5 (on purpose, item 1): the plain Map editor card opens with no map, on the New / Open prompt
  await page.click('#newDlg [data-close]');
  await page.click('#toViewer');
  await page.waitForSelector('body[data-table="ready"]');
  assert.equal(await page.textContent('#mapName'), 'Map', 'Play hands the map to the DM table, which opens it');
  assert.equal(await page.evaluate(() => sessionStorage.getItem('tm1:handoff')), null, 'the hand-over is read once');
  await page.click('#mapMenuBtn'); // TM1.0.4: the Map menu
  await page.click('#editBtn'); // and back to the editor
  await page.waitForSelector('body[data-editor="ready"]');
  assert.deepEqual(problems, []);
  await context.close();
});

test('TM0.9: the start page sits on a fixed picture of the camp map under a dimmed overlay, with no map check', async () => {
  const { context, page, problems } = await openPage('index.html');
  const picture = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundImage);
  assert.match(picture, /camp-bg-[A-Z0-9]+\.webp/, 'the picture is its own file in the build, not a map');
  // TM1.23.0 (A, on purpose): shade on both sides, lighter in the middle so the camp shows
  const shade = await page.evaluate(() => getComputedStyle(document.querySelector('.homePage'), '::before').backgroundImage);
  assert.match(shade, /linear-gradient\(90deg, rgba\(6, 7, 9, 0\.93\)/, 'darker at the sides');
  assert.equal(await page.locator('#map-check-file').count(), 0, 'the map file check is gone');
  assert.equal(await page.locator('.homeList a').count(), 6); // TM1.23.0: the right-hand list (Host as DM and Join as TV are on the left)
  const sizes = await page.evaluate(async () => {
    const entry = performance.getEntriesByType('resource').find((e) => e.name.includes('camp-bg-'));
    return entry ? entry.transferSize || entry.encodedBodySize : 0;
  });
  assert.ok(sizes > 0 && sizes < 300 * 1024, `the picture downloads and stays small (${sizes} bytes)`);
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
  await context.addInitScript(STORE_CHOSEN);
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', (error) => problems.push(String(error)));
  page.on('request', (request) => { if (!request.url().startsWith(single.url)) problems.push('outside request: ' + request.url()); });
  await page.goto(single.url);
  await page.waitForSelector('body[data-ready="start"]');
  assert.equal(await page.locator('script[src], link[rel="stylesheet"]').count(), 0, 'nothing loaded from other files');
  await page.click('a[data-page="editor"]');
  await page.waitForSelector('body[data-editor="ready"]');
  // TM1.0.5 (on purpose, item 1): the plain card opens the editor empty (the party start only), on its New / Open prompt
  assert.match(await page.textContent('#countLbl'), /^1 object.* · 32×18 cells$/, 'the editor works from the one file');
  assert.ok(await page.isVisible('#newDlg'), 'the New / Open prompt');
  assert.equal(await page.evaluate(() => document.fonts.check('600 15px Cinzel')), true, 'its fonts are inside the file');
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).fontSize), '13px', 'only the editor\'s own stylesheet applies');
  await page.evaluate(() => { location.hash = 'play'; });
  await page.waitForSelector('body[data-ready="player"]');
  assert.deepEqual(problems, []);
  await context.close();
  await single.close();
});
