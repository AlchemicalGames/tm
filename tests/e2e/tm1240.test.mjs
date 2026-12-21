// TM1.24.0 (A–F): the Rules, Armoury, Bestiary, The Lab and Custom abilities pages in the home page's look: the picture,
// the top bar on each, the Rules reader beside the list with Start here cards, How a turn works and the table's own
// rule, the Bestiary's stat block and Training dummy, the Armoury's kind tiles, groups and stat boxes, the Lab's three
// columns with coloured steps, and Custom abilities with your abilities first and the editor in numbered parts.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { startRig, until } from '../helpers/remote-rig.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
let R;
before(async () => {
  assert.ok(existsSync(REPO + 'dist/version.json'), 'dist/ is missing: run "npm run build" first');
  R = await startRig();
});
after(async () => R?.stop());

const BROWSER = "localStorage.setItem('tm1:store', '\"browser\"'); localStorage.setItem('tm1:remote-ask', '0'); localStorage.setItem('tm1:remote-nameonly', '1');";
async function open(name, url, viewport = { width: 1600, height: 900 }) {
  const p = await R.newPage(name, { viewport, init: BROWSER });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(R.server.url + url);
  return { p, errors };
}
/** The page has the look: the camp picture, the top bar with its six links, this page's in gold. */
async function looks(p, active) {
  await p.waitForSelector('.lkTop');
  const pic = await p.evaluate(() => getComputedStyle(document.documentElement).backgroundImage);
  assert.match(pic, /camp-bg-[A-Z0-9]+\.webp/, 'the home page picture behind the page');
  assert.deepEqual(await p.$$eval('.lkNav a', (L) => L.map((a) => a.dataset.nav)), ['editor', 'rules', 'armoury', 'bestiary', 'lab', 'custom']);
  assert.equal(await p.getAttribute('.lkNav a.on', 'data-nav'), active);
  assert.ok(await p.isVisible('#homeBtn'), 'Home');
}

test('TM1.24.0 (A, B): the Rules page: Start here, How a turn works, results by kind and the reader beside them', async () => {
  const { p, errors } = await open('rules', 'rules.html');
  await looks(p, 'rules');
  await p.waitForFunction(() => document.body.dataset.rules === 'ready');
  assert.equal(await p.locator('.rlStart').count(), 6, 'six Start here cards');
  await p.click('.rlStart[data-start="How a turn works"]');
  assert.ok(await until(() => p.evaluate(() => /How a turn works/.test(document.querySelector('.rlRead').textContent))), 'New to D&D? opens How a turn works in the reader');
  assert.match(await p.textContent('.rlRead'), /bonus action/);
  // a search hides the cards and groups the results; the entry opens beside the list, with the table's own rule
  await p.fill('.lkSearch .dnSearch', 'grap');
  assert.equal(await p.isVisible('.rlStarts'), false, 'the cards hide while searching');
  const groups = await p.$$eval('.rlList .dnGrp', (L) => L.map((x) => x.textContent));
  assert.ok(groups.includes('Conditions') && groups.includes('Rules'), groups.join());
  await p.click('.rlList .dnHit:has(span:text-is("Grappled"))');
  assert.ok(await until(() => p.evaluate(() => /At this table/.test(document.querySelector('.rlRead').textContent))), 'the table\'s own rule');
  assert.ok(await p.isVisible('.rlList .dnHit.on'), 'the picked row is marked and the list stays');
  // a kind chip, and Conditions from its card
  await p.fill('.lkSearch .dnSearch', '');
  await p.click('.rlStart[data-start="cond"]');
  assert.ok(await until(() => p.evaluate(() => document.querySelector('.dnCats [data-cat="cond"]').classList.contains('on'))), 'Conditions picks the chip');
  assert.deepEqual(errors, []);
  await p.close();
});

test('TM1.24.0 (D): the Bestiary\'s stat block in the look, and the Training dummy button', async () => {
  const { p, errors } = await open('bestiary', 'bestiary.html');
  await looks(p, 'bestiary');
  await p.waitForFunction(() => +document.body.dataset.monsters > 300, null, { timeout: 20000 });
  await p.click('.lkHead [data-a="dummy"]');
  await p.waitForFunction(() => document.body.dataset.shown === 'dummy');
  await p.fill('.mlF input[type=search]', 'goblin');
  await p.click('.mlR[data-k="goblin"]');
  await p.waitForFunction(() => document.body.dataset.shown === 'goblin');
  assert.deepEqual(await p.$$eval('.lkSb .sbStat small', (L) => L.map((x) => x.textContent)), ['Armor Class', 'Hit Points', 'Speed', 'Challenge']);
  assert.equal(await p.locator('.lkSb .sbAbs > div').count(), 6, 'the six abilities as tiles');
  assert.match(await p.textContent('.lkSb'), /Scimitar/);
  assert.deepEqual(errors, []);
  await p.close();
});

test('TM1.24.0 (C): the Armoury\'s kind tiles, groups, stat boxes and buttons beside the title', async () => {
  const { p, errors } = await open('armoury', 'armoury.html');
  await looks(p, 'armoury');
  assert.ok(await until(() => p.evaluate(() => +document.body.dataset.armoury > 500)), 'the SRD Armoury');
  assert.equal(await p.locator('.arTabs button').count(), 6);
  assert.match(await p.textContent('.arTabs button[data-tab="weapon"] .arCount'), /^\d+ items$/);
  assert.ok((await p.textContent('.lkHead .lkActs')).includes('New item'), 'New item beside the title');
  const groups = await p.$$eval('.arGrp', (L) => L.map((x) => x.textContent));
  assert.ok(groups.includes('martial melee') && groups.includes('simple melee'), groups.join());
  await p.click('.arRow:has-text("Longsword")');
  assert.deepEqual(await p.$$eval('.arStat small', (L) => L.map((x) => x.textContent)), ['Damage', 'Two hands', 'Price', 'Rarity']);
  assert.match(await p.textContent('.arStats'), /1d8/);
  await p.click('.arTabs button[data-tab="armour"]');
  await p.click('.arRow:has-text("Chain mail")');
  assert.match(await p.textContent('.arStats'), /Armor Class\s*16/);
  assert.deepEqual(errors, []);
  await p.close();
});

test('TM1.24.0 (E, F): the Lab in three columns with coloured steps; Custom abilities with yours first and numbered parts', async () => {
  const { p, errors } = await open('lab', 'lab.html');
  await looks(p, 'lab');
  await p.waitForFunction(() => +document.body.dataset.slots > 1000, null, { timeout: 20000 });
  const cols = await p.evaluate(() => ['#lab > aside', '#lab > main', '#lab > .steps'].map((s) => Math.round(document.querySelector(s).getBoundingClientRect().left)));
  assert.ok(cols[0] < cols[1] && cols[1] < cols[2], 'list, board, steps from left to right: ' + cols);
  assert.ok(await p.isVisible('#lab header.labTools button:has-text("Reset board")'), 'Reset above the board');
  await p.waitForFunction(() => document.body.dataset.table === 'ready', null, { timeout: 30000 });
  await p.frames().find((f) => /table\.html\?lab/.test(f.url())).waitForFunction(() => !!window.tmTableNow); // set just after the Lab says it is ready
  await p.fill('#lab input[type="search"]', 'fire bolt');
  await p.click('#list .it:has(span:text-is("Fire Bolt"))');
  await p.frameLocator('#lab iframe').locator('body.dnAiming').waitFor({ timeout: 10000 });
  await p.close();
  const c = await open('custom', 'lab.html?custom=1');
  await looks(c.p, 'custom');
  await c.p.waitForFunction(() => document.body.dataset.editing === '1', null, { timeout: 20000 });
  assert.equal(await c.p.title(), 'Custom abilities · Tabletop Map Editor');
  const heads = await c.p.$$eval('#list .labGrp', (L) => L.map((x) => x.firstChild.textContent));
  assert.deepEqual(heads, ['Your abilities', 'Start from a slot']);
  const cols2 = await c.p.evaluate(() => ['#lab > aside', '#edit', '#lab > main'].map((s) => Math.round(document.querySelector(s).getBoundingClientRect().left)));
  assert.ok(cols2[0] < cols2[1] && cols2[1] < cols2[2], 'list, editor, board: ' + cols2);
  await c.p.fill('#lab input[type="search"]', 'fire bolt');
  await c.p.click('#list .it:has(span:text-is("Fire Bolt"))');
  assert.deepEqual(await c.p.$$eval('#edit h3.sec', (L) => L.map((x) => x.textContent)), ['Who it is', 'What it does', 'Animation']);
  assert.deepEqual([...errors, ...c.errors], []);
  await c.p.close();
});
