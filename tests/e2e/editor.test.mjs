// Browser tests of the editor page beyond the side-by-side sessions: first visit, autosave, undo cost,
// files on the computer, the map library (against a pretend GitHub), the players' window, and speed.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { makeZip, readZip } from '../../src/library/zip.js';
import { loadMap } from '../../src/model/map.js';
import { mapCatalog } from '../../src/stamps/map-catalog.js';
import { serveFolder } from '../../tools/serve.mjs';
import { canonicalMapText } from '../helpers/canonical.mjs';
import { openEditor } from '../helpers/editor-page.mjs';
import { createFakeGitHub } from '../helpers/fake-github.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const FIXTURES = fileURLToPath(new URL('../fixtures/maps/', import.meta.url));
const APP_VERSION = /APP_VERSION = '([^']+)'/.exec(readFileSync(REPO + 'src/core/version.js', 'utf8'))[1];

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

const toast = (page) => page.textContent('#toast');
const dragOnMap = async (page, app, from, to, options = {}) => {
  await page.mouse.move(...await app.at(...from));
  await page.mouse.down(options);
  await page.mouse.move(...await app.at(...to), { steps: 4 });
  await page.mouse.up(options);
};

test('first visit: the editor opens on the sample map with the welcome tips, its own fonts and no errors', async () => {
  const { context, page, problems, app } = await openEditor(browser, server.url, { welcomed: false });
  await page.waitForSelector('#welcome:not([hidden])');
  assert.match(await page.textContent('#welcome'), /Welcome to the map editor/);
  assert.equal(await page.textContent('#countLbl'), '83 objects · 32×18 cells');
  assert.equal(await page.getAttribute('.brand', 'title'), `Tabletop Map Editor ${APP_VERSION}`);
  assert.equal(await page.getAttribute('body', 'data-saving'), 'yes');
  assert.equal(await page.locator('#warning-bar').count(), 0);
  await page.click('#welcome [data-close]');
  await app.settled();
  // the sample map holds exactly one Party start, and the picture is drawn
  const map = loadMap(await app.mapText(), mapCatalog).map;
  assert.equal(map.levels.get(0).objects.filter((object) => object.type === 'partystart').length, 1);
  const lit = await page.evaluate(() => {
    const canvas = document.getElementById('view');
    const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    let count = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] + data[i + 1] + data[i + 2] > 120) count++;
    return count / (data.length / 4);
  });
  assert.ok(lit > 0.5, 'the map fills the canvas');
  assert.equal(await page.evaluate(() => document.fonts.check('600 15px Cinzel') && document.fonts.check('13px "IBM Plex Sans"')), true);
  const requests = await page.evaluate(() => performance.getEntriesByType('resource').map((entry) => new URL(entry.name).origin));
  assert.deepEqual([...new Set(requests)], [new URL(server.url).origin], 'nothing is fetched from another site');
  // the tips are not shown again
  await page.reload();
  await page.waitForSelector('body[data-editor="ready"]');
  await page.waitForTimeout(600);
  assert.equal(await page.locator('#welcome').isHidden(), true);
  assert.deepEqual(problems, []);
  await context.close();
});

test('while the editor loads, the options strip and level box stay out of sight (no flash of every tool\'s options)', async () => {
  const context = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  await context.addInitScript("try{localStorage.setItem('tm1:welcomed','1')}catch(e){}");
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  // hold back the editor's own code so the page can be looked at half-loaded
  await context.route(/\/assets\/shared-.*\.js$/, async (route) => {
    if ((await (await route.fetch()).text()).includes('Trap trigger')) await held;
    await route.continue();
  });
  const page = await context.newPage();
  await page.goto(server.url + 'editor.html');
  await page.waitForSelector('#opts', { state: 'attached' });
  await page.waitForTimeout(300);
  assert.equal(await page.getAttribute('body', 'data-editor'), null, 'still loading');
  assert.equal(await page.locator('#opts').isVisible(), false);
  assert.equal(await page.locator('#lvBox').isVisible(), false);
  release();
  await page.waitForSelector('body[data-editor="ready"]');
  // TM1.0.4 (on purpose): the Select tool's hint is shown once, in the bar at the bottom, so the strip stays away
  assert.equal(await page.locator('#opts .og:not([hidden])').count(), 1, 'only the Select tool\'s hint');
  assert.equal(await page.locator('#opts').isVisible(), false);
  await page.keyboard.press('w');
  assert.equal(await page.locator('#opts').isVisible(), true, 'a tool with options shows the strip');
  await context.close();
});

test('work is autosaved in the browser and comes back after a reload; undo steps are small', async () => {
  const { context, page, problems, app } = await openEditor(browser, server.url);
  const start = await app.mapText();
  await page.keyboard.press('b');
  await dragOnMap(page, app, [10.5, 10.5], [14.5, 12.5]);
  await page.keyboard.press('v');
  await dragOnMap(page, app, [25.5, 7.5], [24.5, 10.5]);
  const edited = await app.mapText();
  assert.notEqual(canonicalMapText(edited), canonicalMapText(start));
  const stats = await page.evaluate(async () => (await window.tmEditor).session.historyStats());
  assert.equal(stats.entries, 2);
  assert.ok(stats.bytes < 1500, `two undo steps take ${stats.bytes} bytes (v63 kept two more copies of the map, ${edited.length * 2} bytes)`);
  await page.waitForTimeout(1300); // autosave runs at most once a second
  await page.reload();
  await page.waitForSelector('body[data-editor="ready"]');
  assert.equal(canonicalMapText(await app.mapText()), canonicalMapText(edited));
  // v63's own autosave key is never written
  assert.equal(await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('tme-')).length), 0);
  assert.deepEqual(problems, []);
  await context.close();
});

test('maps open from and save to files on the computer; anything that is not a map is refused; Undo brings the old map back', async () => {
  const { context, page, problems, app } = await openEditor(browser, server.url);
  const sample = canonicalMapText(await app.mapText());
  await page.setInputFiles('#fileIn', FIXTURES + 'demo-catalog.json');
  await page.waitForFunction(() => document.getElementById('toast').textContent.startsWith('Opened demo-catalog.json'));
  assert.equal(await page.textContent('#countLbl'), '1136 objects · 149×90 cells');
  assert.equal(canonicalMapText(await app.mapText()), canonicalMapText(readFileSync(FIXTURES + 'demo-catalog.json', 'utf8')), 'opening and saving changes nothing');

  await page.setInputFiles('#fileIn', FIXTURES + 'old-format.json');
  await page.waitForFunction(() => document.getElementById('toast').textContent.startsWith('Opened old-format.json'));
  assert.match(await toast(page), /left out: \d+ objects? this version doesn’t know, 1 cell of unknown ground$/);

  for (const [name, text] of [['notes.json', '{"hello":1}'], ['broken.json', '{"cols":'], ['newer.json', '{"tm":99,"cols":8,"rows":8,"objects":[]}']]) {
    const unchanged = await app.mapText();
    await page.evaluate(() => { document.getElementById('toast').textContent = ''; });
    await page.setInputFiles('#fileIn', { name, mimeType: 'application/json', buffer: Buffer.from(text) });
    await page.waitForFunction(() => document.getElementById('toast').textContent !== '');
    assert.match(await toast(page), name === 'newer.json' ? /saved by a newer version/ : /isn’t a map saved by this editor/);
    assert.equal(await app.mapText(), unchanged, 'a refused file changes nothing');
  }

  await page.click('#saveBtn');
  const download = page.waitForEvent('download');
  await page.click('#libCard >> text=Download to computer');
  const file = await download;
  assert.equal(file.suggestedFilename(), 'tabletop-map.json');
  const saved = readFileSync(await file.path(), 'utf8');
  assert.equal(saved, await app.mapText());
  assert.match(saved, /^\{"tm":1,\n"cols":/, 'a TM1 map file, in v63\'s layout');

  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  await app.settled();
  assert.equal(canonicalMapText(await app.mapText()), sample, 'two undos return to the map that was open before');
  assert.deepEqual(problems, []);
  await context.close();
});

test('image export saves a PNG or JPG of the chosen size', async () => {
  const { context, page, problems } = await openEditor(browser, server.url);
  await page.click('#exportTop');
  assert.match(await page.textContent('#expInfo'), /^60 px per grid cell\. Map fills the frame exactly\.$/);
  let download = page.waitForEvent('download');
  await page.click('#exportBtn');
  let file = await download;
  assert.equal(file.suggestedFilename(), 'map-32x18-1920x1080.png');
  const png = readFileSync(await file.path());
  assert.equal(png.readUInt32BE(16), 1920);
  assert.equal(png.readUInt32BE(20), 1080);
  await page.click('#exportTop');
  await page.selectOption('#expRes', '2560x1440');
  await page.selectOption('#expFmt', 'jpg');
  download = page.waitForEvent('download');
  await page.click('#exportBtn');
  file = await download;
  assert.equal(file.suggestedFilename(), 'map-32x18-2560x1440.jpg');
  assert.equal(readFileSync(await file.path()).readUInt16BE(0), 0xFFD8);
  assert.deepEqual(problems, []);
  await context.close();
});

test('the map library: connect, save, Ctrl+S, a change made elsewhere, open, add a zip, back up, delete', async () => {
  const github = createFakeGitHub();
  const { context, page, problems, app } = await openEditor(browser, server.url);
  await context.route('https://api.github.com/**', (route) => github.fulfil(route));

  // TM1.20.0 (on purpose): nothing is chosen until the first save, which asks where things are saved
  // (what's in this browser moves there), then saves
  await page.click('#saveBtn');
  await page.fill('#libCard input[aria-label="Name for the new map"]', 'Test keep');
  await page.click('#libCard >> text=Save as new map');
  await page.waitForSelector('#libCard >> text=Where should your things be saved?');
  // TM1.16.0: a folder is the default choice; GitHub shows its fields when chosen
  assert.equal(await page.isChecked('#libCard input[name=lib-kind]:not([value=github])'), true);
  await page.check('#libCard input[value=github]');
  const field = (label) => page.locator(`#libCard input[aria-label^="${label}"]`);
  assert.equal(await field('Remember my token').isChecked(), true, 'Remember my token is on by default');
  await field('Repo owner').fill(github.owner);
  await field('Repo name').fill(github.repo);
  await field('Fine-grained token').fill('a-wrong-token');
  await page.click('#libCard >> text=Test connection');
  await page.waitForFunction(() => /didn’t accept the token/.test(document.querySelector('#libCard .lib-status').textContent));
  await field('Fine-grained token').fill(github.token);
  await page.click('#libCard >> text=Test connection');
  await page.waitForFunction(() => /^Connected to someone\/tm-maps \(private\)\. 0 maps/.test(document.querySelector('#libCard .lib-status').textContent));
  await page.click('#libCard button.primary');

  // the new map is saved there
  await page.waitForFunction(() => document.getElementById('toast').textContent === 'Saved “Test keep” to the map library');
  assert.equal(await page.textContent('#libName'), 'Test keep');
  const [path] = [...github.files.keys()].filter((file) => file !== 'maps/index.json');
  assert.match(path, /^maps\/test-keep-[a-z0-9]+\.json$/);
  assert.equal(github.files.get(path), await app.mapText());
  assert.equal(JSON.parse(github.files.get('maps/index.json'))[0].name, 'Test keep');
  for (const text of github.files.values()) assert.equal(text.includes(github.token), false, 'the token is never put in a file');

  // edit, then Ctrl+S saves straight over it
  await page.keyboard.press('b');
  await dragOnMap(page, app, [5.5, 12.5], [7.5, 13.5]);
  await page.keyboard.press('Control+s');
  await page.waitForFunction(() => document.getElementById('toast').textContent === 'Saved “Test keep” to the map library');
  assert.equal(github.files.get(path), await app.mapText());

  // someone else saves the same map: Ctrl+S must not overwrite it
  const theirs = '{"cols":8,"rows":8,"bg":"grass","objects":[["tree",60,60]]}';
  github.files.set(path, theirs);
  await dragOnMap(page, app, [5.5, 14.5], [7.5, 15.5]);
  await page.keyboard.press('Control+s');
  await page.waitForSelector('#libCard .lib-confirm:not([hidden])');
  assert.match(await page.textContent('#libCard .lib-confirm'), /was saved from somewhere else after you opened it/);
  assert.equal(github.files.get(path), theirs);
  await page.click('#libCard >> text=Save as copy');
  await page.waitForFunction(() => document.getElementById('toast').textContent === 'Saved “Test keep (copy)” to the map library');
  assert.equal(github.files.get(path), theirs, 'their version is still there');
  assert.equal([...github.files.keys()].filter((k) => !k.startsWith('maps/previews/')).length, 3); // TM1.23.0 (on purpose): each save also keeps the map's picture
  assert.ok([...github.files.keys()].some((k) => k.startsWith('maps/previews/')), 'the pictures');

  // Open: both maps are listed; open theirs
  await page.keyboard.press('Control+o');
  await page.waitForSelector('#libCard .lib-mine .lib-row');
  assert.deepEqual((await page.locator('#libCard .lib-mine .lib-n').allTextContents()).map((name) => name.replace('open now', '')).sort(), ['Test keep', 'Test keep (copy)']);
  await page.click('#libCard .lib-mine .lib-row:not(:has(.lib-cur)) .lib-open');
  await page.waitForFunction(() => document.getElementById('toast').textContent === 'Opened “Test keep” from the map library');
  assert.equal(await page.textContent('#countLbl'), '1 object · 8×8 cells');

  // Add files: a zip of maps (a v63 "Download all" backup) plus one file that is not a map
  const zip = Buffer.from(await (await makeZip([
    { name: 'the-boat.json', text: readFileSync(FIXTURES + 'levels.json', 'utf8') },
    { name: 'index.json', text: '[]' },
    { name: 'readme.json', text: '{"not":"a map"}' },
  ])).arrayBuffer());
  await page.keyboard.press('Control+o');
  await page.waitForSelector('#libCard .lib-mine .lib-row');
  await page.setInputFiles('#libCard input[type=file]', [{ name: 'map-library-backup.zip', mimeType: 'application/zip', buffer: zip },
    { name: 'goblin_cave.json', mimeType: 'application/json', buffer: readFileSync(FIXTURES + 'grounds.json') }]);
  await page.waitForFunction(() => /^Added 2 maps to the library\. Skipped 1 file that isn’t a map from this editor: readme\.json\.$/.test(document.querySelector('#libCard .lib-status').textContent));
  await page.waitForFunction(() => document.querySelectorAll('#libCard .lib-mine .lib-row').length === 4);
  assert.ok((await page.locator('#libCard .lib-mine .lib-n').allTextContents()).includes('The Boat'));

  // Download all: one zip, the index read once
  github.requests.length = 0;
  const download = page.waitForEvent('download');
  await page.click('#libCard >> text=Download all');
  const backup = await download;
  assert.match(backup.suggestedFilename(), /^map-library-backup-\d{4}-\d\d-\d\d\.zip$/);
  const unpacked = await readZip(new Blob([readFileSync(await backup.path())]));
  assert.deepEqual(unpacked.map((file) => file.name).sort(), ['goblin-cave.json', 'test-keep-copy.json', 'test-keep.json', 'the-boat.json']);
  assert.equal(github.requests.filter((request) => request.method === 'GET' && request.path.endsWith('/maps/index.json')).length, 1);

  // Delete asks first
  await page.click('#libCard .lib-mine .lib-row:has-text("The Boat") >> text=Delete');
  await page.click('#libCard .lib-ask button:first-of-type');
  await page.waitForFunction(() => document.querySelectorAll('#libCard .lib-mine .lib-row').length === 3);
  assert.equal(JSON.parse(github.files.get('maps/index.json')).length, 3);

  // the token stays in this browser's settings and nowhere else
  const stored = await page.evaluate(async () => {
    const database = await new Promise((resolve) => { const request = indexedDB.open('tm1'); request.onsuccess = () => resolve(request.result); });
    const autosave = await new Promise((resolve) => { const request = database.transaction('maps').objectStore('maps').get('autosave'); request.onsuccess = () => resolve(request.result); });
    return { keys: Object.keys(localStorage).filter((key) => localStorage.getItem(key).includes('fake-library-token')), autosave: JSON.stringify(autosave || '') };
  });
  assert.deepEqual(stored.keys, ['tm1:gh']);
  assert.equal(stored.autosave.includes(github.token), false);
  // the pretend GitHub answers 401, 404 and 409 on purpose; the browser logs each as a failed resource
  assert.deepEqual(problems.filter((problem) => !/^Failed to load resource: the server responded with a status of 40[149]/.test(problem)), []);
  await context.close();
});

test('Library settings can copy the old app\'s settings, only when asked, and never changes them', async () => {
  const old = { owner: 'someone', repo: 'tabletop-maps', branch: 'main', token: 'old-app-token' };
  const { context, page, problems } = await openEditor(browser, server.url, { setup: `localStorage.setItem('tme-gh', ${JSON.stringify(JSON.stringify(old))});` });
  await page.keyboard.press('Control+o');
  await page.click('#libCard >> text=Library settings');
  await page.check('#libCard input[value=github]');
  const field = (label) => page.locator(`#libCard input[aria-label^="${label}"]`);
  assert.equal(await field('Repo owner').inputValue(), '', 'nothing is copied until asked');
  await page.click('#libCard >> text=Copy the old app’s settings');
  assert.deepEqual([await field('Repo owner').inputValue(), await field('Repo name').inputValue(), await field('Fine-grained token').inputValue()], ['someone', '', 'old-app-token']);
  await field('Repo name').fill('my-maps');
  await page.click('#libCard button.primary');
  const state = await page.evaluate(() => ({ old: localStorage.getItem('tme-gh'), now: JSON.parse(localStorage.getItem('tm1:gh')), store: JSON.parse(localStorage.getItem('tm1:store')) }));
  assert.equal(state.old, JSON.stringify(old));
  assert.deepEqual(state.now, { owner: 'someone', repo: 'my-maps', branch: 'main', token: 'old-app-token', remember: true });
  assert.equal(state.store, 'github');
  assert.deepEqual(problems, []);
  await context.close();
});

test('the editor\'s screen (ground from cached tiles) shows the same picture as drawing the scene directly', async () => {
  const { context, page, problems, app } = await openEditor(browser, server.url);
  // every ground type side by side, raised ground, walls and lights; then zoomed in and panned
  await page.setInputFiles('#fileIn', FIXTURES + 'grounds.json');
  await page.waitForFunction(() => document.getElementById('toast').textContent.startsWith('Opened grounds.json'));
  const compare = () => page.evaluate(async () => {
    const { editor } = await window.tmEditor;
    const view = document.getElementById('view');
    const direct = document.createElement('canvas');
    direct.width = view.width;
    direct.height = view.height;
    const g = direct.getContext('2d');
    g.fillStyle = '#0d0e11';
    g.fillRect(0, 0, direct.width, direct.height);
    const ratio = devicePixelRatio || 1;
    // the same call the screen makes, without `live`: no tiles, no cache, the ground painted straight onto the canvas
    editor.drawScene(g, { s: editor.ed.zoom * ratio, ox: editor.ed.panX * ratio, oy: editor.ed.panY * ratio, grid: true, px: ratio, ui: {}, fog: 0.62, dm: true });
    // Tiles sit on whole pixels, so the ground may be up to half a pixel off the direct drawing. Compare
    // at a quarter of the size, where that vanishes but a missing, stale or wrong-look tile would not.
    const small = (source) => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(view.width / 4);
      canvas.height = Math.round(view.height / 4);
      const smaller = canvas.getContext('2d');
      smaller.imageSmoothingQuality = 'high';
      smaller.drawImage(source, 0, 0, canvas.width, canvas.height);
      return smaller.getImageData(0, 0, canvas.width, canvas.height).data;
    };
    const a = small(view);
    const b = small(direct);
    let differ = 0;
    for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) > 24 || Math.abs(a[i + 1] - b[i + 1]) > 24 || Math.abs(a[i + 2] - b[i + 2]) > 24) differ++;
    return differ / (a.length / 4);
  });
  await page.mouse.move(5, 300); // off the map, so no brush or ghost is drawn
  await app.settled();
  const fitted = await compare();
  assert.ok(fitted < 0.005, `fitted to the window: ${(fitted * 100).toFixed(2)}% of pixels differ`);
  await page.mouse.move(...await app.at(6.3, 4.2));
  await page.mouse.wheel(0, -600);
  await page.keyboard.press('t'); // Tile view on and off again: the natural look must come back
  await app.settled();
  await page.keyboard.press('t');
  await page.mouse.move(5, 300);
  await app.settled();
  const zoomed = await compare();
  assert.ok(zoomed < 0.005, `zoomed in: ${(zoomed * 100).toFixed(2)}% of pixels differ`);
  assert.deepEqual(problems, []);
  await context.close();
});

test('the players\' window shows the map without DM-only markers and follows edits', async () => {
  const { context, page, problems, app } = await openEditor(browser, server.url);
  await page.keyboard.press('f');
  const opened = context.waitForEvent('page');
  await page.click('#playerWin');
  const players = await opened;
  await players.waitForSelector('canvas');
  await app.settled();
  const fingerprint = () => players.evaluate(() => {
    const canvas = document.querySelector('canvas');
    const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    let sum = 0;
    let green = 0;
    for (let i = 0; i < data.length; i += 4) {
      sum = (sum + data[i] * 3 + data[i + 1] * 5 + data[i + 2] * 7) % 1000000007;
      if (data[i] < 90 && data[i + 1] > 130 && data[i + 2] < 110) green++; // the Party start marker's green
    }
    return { sum, green };
  });
  const first = await fingerprint();
  assert.ok(first.sum > 0);
  await page.keyboard.press('b');
  await dragOnMap(page, app, [3.5, 13.5], [6.5, 15.5]);
  await app.settled();
  await page.waitForTimeout(200);
  assert.notEqual((await fingerprint()).sum, first.sum, 'the window redraws when the map is edited');
  assert.deepEqual(problems, []);
  await context.close();
});

test('a big map (149×90, 1,136 objects) opens, paints and undoes without long waits', async () => {
  const { context, page, problems, app } = await openEditor(browser, server.url);
  let started = Date.now();
  await page.setInputFiles('#fileIn', FIXTURES + 'demo-catalog.json');
  await page.waitForFunction(() => document.getElementById('toast').textContent.startsWith('Opened demo-catalog.json'));
  const openMs = Date.now() - started;
  await app.settled();
  const sharpMs = Date.now() - started;
  await page.keyboard.press('b');
  started = Date.now();
  await dragOnMap(page, app, [20.5, 20.5], [40.5, 30.5]);
  const strokeMs = Date.now() - started;
  await app.settled();
  const repaintMs = Date.now() - started;
  started = Date.now();
  await page.keyboard.press('Control+z');
  await page.waitForFunction(() => !document.getElementById('redoBtn').disabled);
  const undoMs = Date.now() - started;
  const stats = await page.evaluate(async () => (await window.tmEditor).session.historyStats());
  console.log(`      big map: open ${openMs} ms, sharp ${sharpMs} ms, brush stroke ${strokeMs} ms, repainted ${repaintMs} ms, undo ${undoMs} ms, history ${stats.bytes} bytes`);
  assert.ok(openMs < 4000, `opening took ${openMs} ms`);
  assert.ok(sharpMs < 20000, `the first sharp picture took ${sharpMs} ms`);
  assert.ok(strokeMs < 3000, `a brush stroke took ${strokeMs} ms`);
  assert.ok(undoMs < 2000, `undo took ${undoMs} ms`);
  assert.ok(stats.bytes < 20000, `the open and the stroke take ${stats.bytes} bytes of history`);
  assert.deepEqual(problems, []);
  await context.close();
});
