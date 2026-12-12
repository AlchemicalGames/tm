// TM1.16.0: the home page asks where things are saved the first time (a folder by default, or GitHub with "Remember
// my token"); "this browser" keeps maps in the browser's database; the Open dialog lists the public maps above your
// own, and a public map is never saved over (Save makes your own copy).
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serveFolder } from '../../tools/serve.mjs';
import { openEditor } from '../helpers/editor-page.mjs';
import { createFakeGitHub } from '../helpers/fake-github.mjs';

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

// TM1.20.0 (on purpose): the card no longer opens by itself on the first visit; the start page's Choose opens it
test('TM1.16.0: Choose asks where to save; GitHub with Remember my token off keeps the token in this tab only', async () => {
  const github = createFakeGitHub();
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.route('https://api.github.com/**', (route) => github.fulfil(route));
  // an old GitHub setting is there, but the choice is still asked and nothing is filled in
  await context.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('tm1:welcomed', '1');
      localStorage.setItem('tm1:gh', JSON.stringify({ owner: 'old', repo: 'old', token: 'old-token' }));
    }
  });
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(String(e)));
  await page.goto(server.url);
  await page.click('.store-btn');
  await page.waitForSelector('#libCard');
  assert.equal(await page.textContent('#libCard h3'), 'Where should your things be saved?');
  assert.equal(await page.isChecked('#libCard input[value=folder]'), true, 'a folder is the default (Chromium has the folder picker)');
  assert.equal(await page.locator('#libCard >> text=Back').count(), 0, 'no Back until something is chosen');
  // Save with a folder but none picked yet: asks for one
  await page.click('#libCard button.primary');
  assert.equal(await page.textContent('#libCard .lib-status'), 'Choose a folder first.');
  // GitHub, with the token kept for this tab only
  await page.check('#libCard input[value=github]');
  const field = (label) => page.locator(`#libCard input[aria-label^="${label}"]`);
  assert.equal(await field('Repo owner').inputValue(), '', 'the old settings are not filled in');
  assert.equal(await field('Repo name').getAttribute('placeholder'), 'e.g. my-maps');
  assert.equal(await field('Remember my token').isChecked(), true);
  await field('Repo owner').fill(github.owner);
  await field('Repo name').fill(github.repo);
  await field('Fine-grained token').fill(github.token);
  await field('Remember my token').uncheck();
  await page.click('#libCard button.primary');
  await page.waitForSelector('#libCard', { state: 'detached' });
  assert.match(await page.textContent('.store-line'), /saved in a GitHub repo/);
  const kept = await page.evaluate(() => ({ store: localStorage.getItem('tm1:store'), gh: JSON.parse(localStorage.getItem('tm1:gh')), tab: sessionStorage.getItem('tm1:gh-token'),
    anywhere: Object.keys(localStorage).filter((k) => localStorage.getItem(k).includes('fake-library-token')) }));
  assert.equal(kept.store, '"github"');
  assert.deepEqual(kept.gh, { owner: github.owner, repo: github.repo, branch: 'main', remember: false });
  assert.equal(kept.tab, github.token);
  assert.deepEqual(kept.anywhere, [], 'the token is not kept in the browser');
  // the editor in the same tab saves to the repo with it
  await page.goto(server.url + 'editor.html');
  await page.waitForSelector('body[data-editor="ready"]');
  await page.click('#saveBtn');
  await page.fill('#libCard input[aria-label="Name for the new map"]', 'Tab token');
  await page.click('#libCard >> text=Save as new map');
  await page.waitForFunction(() => document.getElementById('toast').textContent === 'Saved “Tab token” to the map library');
  assert.ok([...github.files.keys()].some((p) => /^maps\/tab-token-/.test(p)));
  // the home page again: no first-run card, and Change opens the same choice with GitHub picked
  await page.goto(server.url);
  await page.waitForSelector('.store-line button');
  assert.equal(await page.locator('#libCard').count(), 0);
  await page.click('.store-line button');
  await page.waitForSelector('#libCard');
  assert.equal(await page.textContent('#libCard h3'), 'Where your things are saved');
  assert.equal(await page.isChecked('#libCard input[value=github]'), true);
  assert.equal(await field('Remember my token').isChecked(), false);
  assert.deepEqual(problems, []);
  await context.close();
});

test('TM1.16.0: this browser as the place, the public maps above your own, and a public map is saved as your own copy', async () => {
  const { context, page, problems } = await openEditor(browser, server.url, { setup: "localStorage.setItem('tm1:store', '\"browser\"');" });
  // Open: the four public maps, then your maps (none yet)
  await page.keyboard.press('Control+o');
  await page.waitForSelector('#libCard .lib-pub .lib-row');
  assert.deepEqual(await page.locator('#libCard .lib-pub .lib-n').allTextContents(), ['Camp', 'Goblin Cave', 'The Wizard’s Tower', 'Thieves’ Hideout']);
  assert.deepEqual(await page.$$eval('#libCard h4', (h) => h.map((x) => x.textContent)), ['Public Maps', 'Your Maps']);
  assert.equal(await page.locator('#libCard .lib-pub .lib-del').count(), 0, 'public maps can\'t be deleted');
  await page.waitForSelector('#libCard .lib-mine .lib-empty');
  assert.match(await page.textContent('#libCard .lib-where'), /this browser/);
  // open Goblin Cave
  await page.click('#libCard .lib-pub .lib-row:has-text("Goblin Cave") .lib-open');
  await page.waitForFunction(() => /^Opened “Goblin Cave” \(a public map/.test(document.getElementById('toast').textContent));
  // Ctrl+S never saves over it: the Save dialog, with no "Save over", offering a new map
  await page.keyboard.press('Control+s');
  await page.waitForSelector('#libCard');
  assert.equal(await page.locator('#libCard >> text=Save over').count(), 0);
  assert.match(await page.textContent('#libCard'), /is a public map, so it can’t be changed/);
  assert.equal(await page.inputValue('#libCard input[aria-label="Name for the new map"]'), 'Goblin Cave');
  await page.click('#libCard >> text=Save as new map');
  await page.waitForFunction(() => document.getElementById('toast').textContent === 'Saved “Goblin Cave” to the map library');
  // it is in this browser's database, and listed under Your Maps
  const keys = await page.evaluate(async () => {
    const db = await new Promise((resolve) => { const r = indexedDB.open('tm1'); r.onsuccess = () => resolve(r.result); });
    return new Promise((resolve) => { const r = db.transaction('state').objectStore('state').getAllKeys(); r.onsuccess = () => resolve(r.result.filter((k) => String(k).startsWith('lib:file:'))); });
  });
  assert.ok(keys.includes('lib:file:maps/index.json'));
  assert.ok(keys.some((k) => /^lib:file:maps\/goblin-cave-[a-z0-9]+\.json$/.test(k)));
  await page.keyboard.press('Control+o');
  await page.waitForSelector('#libCard .lib-mine .lib-row');
  assert.deepEqual((await page.locator('#libCard .lib-mine .lib-n').allTextContents()).map((n) => n.replace('open now', '')), ['Goblin Cave']);
  // now Ctrl+S saves over your own copy
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+s');
  await page.waitForFunction(() => document.getElementById('toast').textContent === 'Saved “Goblin Cave” to the map library');
  assert.equal(await page.locator('#libCard').count(), 0);
  assert.deepEqual(problems, []);
  await context.close();
});
