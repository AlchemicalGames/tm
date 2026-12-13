// TM1.0.8.1: the Lab lists every slot with same-name variants grouped, greys Not implemented slots (they play
// nothing), and its grid stays square when the Edit panel opens; the DM bar is five menus; one side window at a time,
// each closed again by its own button and ending above the corner buttons.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serveFolder } from '../../tools/serve.mjs';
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

test('TM1.0.8.1: the Lab lists every slot, groups the variants, greys Not implemented, and keeps its grid square', async () => {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // a library token that can write (GitHub faked), so the Edit panel can open
  await page.route('https://api.github.com/**', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/repos/o/r') return route.fulfill({ json: { full_name: 'o/r', private: true, permissions: { push: true } } });
    return route.fulfill({ status: 404, json: { message: 'Not Found' } });
  });
  await page.addInitScript(() => { localStorage.setItem('tm1:gh', JSON.stringify({ owner: 'o', repo: 'r', token: 'test-token' })); localStorage.setItem('tm1:store', '"github"'); });
  await page.goto(server.url + 'lab.html');
  await page.waitForFunction(() => +document.body.dataset.slots > 1000, null, { timeout: 20000 });
  // every slot is there: the last ones alphabetically too (the list used to stop at 300)
  const names = await page.$$eval('#list .it > span', (l) => l.map((s) => s.textContent));
  assert.ok(names.includes('Zone of Truth'), 'the end of the list is there');
  // Bite: one row with its variants under it, each named by its creature
  const bite = page.locator('#list .grp:has(span:text-is("Bite"))');
  assert.match(await bite.textContent(), /\d+ variants/);
  await bite.click();
  assert.ok(await page.locator('#list .it.var').count() > 20, 'the variants open');
  assert.ok(await page.isVisible('#list .it.var:has(span:text-is("Adult Red Dragon"))'));
  // a slot that's only a DM note is greyed, and clicking it plays nothing
  const ni = page.locator('#list .it.ni:has(span:text-is("Beacon of Hope"))');
  assert.ok(await ni.count(), 'Beacon of Hope is greyed');
  const before1 = (await page.evaluate(() => window.tmLab.played())).length;
  await ni.click();
  await page.waitForTimeout(400);
  assert.equal((await page.evaluate(() => window.tmLab.played())).length, before1, 'nothing plays');
  assert.match(await page.textContent('#lab .msg'), /isn’t implemented yet/);
  // TM1.11.0: the test table fills its room beside the Edit panel; TM1.24.0 (E, F, on purpose): list | editor | the table
  await page.click('#lab header button:has-text("Edit")');
  await page.waitForFunction(() => document.body.dataset.editing === '1');
  await page.waitForTimeout(300);
  const fits = await page.evaluate(() => {
    const f = document.querySelector('#lab iframe').getBoundingClientRect();
    const s = document.querySelector('#lab .stage').getBoundingClientRect();
    const e = document.querySelector('#edit').getBoundingClientRect();
    return Math.abs(f.width - s.width) < 2 && Math.abs(f.height - s.height) < 2 && f.left >= e.right - 1;
  });
  assert.ok(fits, 'the table sits to the right of the editor and fills its room');
  // the editor's tickbox: Beacon of Hope starts ticked; unticking it stores ni: false
  await page.fill('#lab input[type="search"]', 'beacon of hope');
  await page.click('#list .it:has(span:text-is("Beacon of Hope"))');
  const box = page.locator('#edit input[aria-label="Not implemented"]');
  assert.equal(await box.isChecked(), true);
  await box.uncheck();
  await page.waitForFunction(() => window.tmLab.selected() && window.tmLab.selected().ni === false);
  assert.equal(await page.locator('#list .it.ni:has(span:text-is("Beacon of Hope"))').count(), 0, 'no longer greyed');
  assert.deepEqual(errors, []);
  await page.close();
});

test('TM1.0.8.1: the DM bar is five menus; one side window at a time, each ending above the corner buttons', async () => {
  const { context, page, problems, app } = await openTable(browser, server.url, { viewport: { width: 1600, height: 900 } });
  await app.open();
  await tableSettled(page);
  await page.evaluate(async () => {
    (await window.tmTable).link.RS.on = true; // remote play on: the corner buttons show
  });
  await page.waitForFunction(() => document.body.classList.contains('hudOn'), null, { timeout: 10000 });
  // five group buttons, no loose icon buttons
  assert.deepEqual(await page.$$eval('#bar > .mapM > button', (l) => l.map((b) => b.getAttribute('aria-label'))), ['Map menu', 'View', 'Game', 'Tools']); // TM1.25.3 (changed on purpose): DM options became the Screen settings button
  assert.equal(await page.getAttribute('#screenMenuBtn', 'aria-label'), 'Screen settings');
  assert.equal(await page.locator('#bar > button').count(), 0);
  // View → Grid: the grid toggles, the menu closes, and View is lit while the grid is on
  const was = await page.evaluate(() => document.getElementById('gridBtn').classList.contains('on'));
  await page.click('#viewMenuBtn');
  await page.waitForSelector('#viewMenu', { state: 'visible' }); // the menus load at the first click
  await page.click('#gridBtn');
  await page.waitForFunction((w) => document.getElementById('gridBtn').classList.contains('on') === w, !was, { timeout: 5000 });
  assert.equal(await page.isVisible('#viewMenu'), false);
  // View is lit while anything in it is on (the grid, or Traps, which the DM screen starts with)
  assert.equal(await page.evaluate(() => document.getElementById('viewMenuBtn').classList.contains('has')), await page.evaluate(() => !!document.querySelector('#viewMenu .mi.on, #viewMenu .mi[aria-pressed="true"]')));
  // the key still works without the menu
  await page.keyboard.press('g');
  await page.waitForFunction((w) => document.getElementById('gridBtn').classList.contains('on') === w, was, { timeout: 5000 });
  // Rules from the Tools menu: it starts below the buttons (TM1.17.0, changed on purpose: they are at the top right now)
  const st = () => page.evaluate(() => ({ rules: !document.getElementById('rulesPanel').hidden, log: !!document.getElementById('plLog'), help: !document.getElementById('gridPanel').hidden && !document.querySelector('#gridPanel [data-gs="help"]').hidden }));
  await page.click('#hudBtns [data-p="rules"]'); // TM1.25.1, changed on purpose: the Tools menu is gone; Rules is the corner button
  await page.waitForFunction(() => !document.getElementById('rulesPanel').hidden);
  const [panel, dock] = await page.evaluate(() => ['rulesPanel', 'hudBtns'].map((id) => document.getElementById(id).getBoundingClientRect().toJSON()));
  assert.ok(panel.top >= dock.bottom, `Rules starts below the buttons: ${panel.top} vs ${dock.bottom}`);
  // the Game log from the corner closes Rules; the corner's Rules opens it again and closes the log; again closes it
  await page.click('#hudBtns [data-p="log"]');
  await page.waitForTimeout(600);
  assert.deepEqual(await st(), { rules: false, log: true, help: false });
  await page.click('#hudBtns [data-p="rules"]');
  await page.waitForTimeout(600);
  assert.deepEqual(await st(), { rules: true, log: false, help: false });
  await page.click('#hudBtns [data-p="rules"]');
  await page.waitForTimeout(600);
  assert.deepEqual(await st(), { rules: false, log: false, help: false });
  // Controls is a side window too, and closes the others
  await page.click('#hudBtns [data-p="log"]');
  await page.waitForTimeout(600);
  await page.keyboard.press('h'); // TM1.25.3 (changed on purpose): Controls is a tab of Settings
  await page.waitForTimeout(800);
  assert.deepEqual(await st(), { rules: false, log: false, help: true });
  const help = await page.evaluate(() => document.querySelector('.sideP[data-for="gridPanel"]').getBoundingClientRect().toJSON());
  assert.ok(help.width < 420 && help.top >= dock.bottom, `Controls is a side window under the buttons: ${JSON.stringify(help)}`);
  assert.deepEqual(problems, []);
  await context.close();
});
