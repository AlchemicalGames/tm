// TM1.0.7: the Lab — every slot on a test grid, played with any ending; tokens aim, act and drag. Its own page from the
// home page, for everyone.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serveFolder } from '../../tools/serve.mjs';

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

test('TM1.0.7: the Lab lists every slot and plays them on the test grid; tokens aim, act and drag', async () => {
  const page = await browser.newPage({ viewport: { width: 1400, height: 860 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.addInitScript(() => localStorage.setItem('tm1:store', '"browser"')); // TM1.16.0: a place to save already chosen (no first-run card)
  await page.goto(server.url + 'index.html');
  await page.click('.card[data-page="lab"]');
  await page.waitForFunction(() => +document.body.dataset.slots > 1000, null, { timeout: 20000 });
  // the list: search, pick, play
  await page.fill('#lab input[type="search"]', 'fireball');
  assert.ok(await page.isVisible('#list .it:has(span:text-is("Fireball"))'));
  // TM1.11.0: a slot picked in the list goes on the test table's bar (the real DM table, in a frame), ready to aim
  await page.waitForFunction(() => document.body.dataset.table === 'ready', null, { timeout: 30000 });
  await page.click('#list .it:has(span:text-is("Fireball"))');
  const frame = page.frameLocator('#lab iframe');
  await frame.locator('body.dnAiming').waitFor({ timeout: 10000 }); // TM1.17.0: no banner; Esc backs out
  await frame.locator('body').evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
  await frame.locator('body:not(.dnAiming)').waitFor({ timeout: 5000 });
  // the old grid still plays every slot's animation with each ending (the Animations tab's canvas)
  for (const [slot, recipe] of [['Fire Bolt', 'firebolt'], ['Cure Wounds', 'curewounds'], ['Scimitar', 'melee'], ['Shortbow', 'shot'], ['Burning Hands', 'burninghands']]) {
    assert.ok(await page.evaluate((n) => window.tmLab.pick(n), slot), slot + ' is listed');
    for (const end of ['hit', 'crit', 'dodged', 'blocked', 'kill']) await page.evaluate((e) => window.tmLab.play(e), end);
    const mine = (await page.evaluate(() => window.tmLab.played())).filter((p) => p.name === slot);
    assert.ok(mine.length === 5 && mine.every((p) => p.recipe === recipe), `${slot}: ${JSON.stringify(mine)}`);
    assert.ok(mine.find((p) => p.end === 'hit').ok, slot + ' plays');
  }
  // an ending its animation doesn't have says so instead of breaking
  await page.evaluate(() => window.tmLab.pick('Fire Bolt') && window.tmLab.play('save'));
  assert.match(await page.textContent('#lab .msg'), /no “save” ending|^$/);
  // the Animations tab: every recipe from the demo
  await page.click('#lab .tabs button[data-tab="anims"]');
  await page.fill('#lab input[type="search"]', '');
  assert.ok((await page.$$('#list .it')).length > 60, 'the demo’s animations are listed');
  await page.click('#list .it >> nth=0');
  // tokens: right-click acts as one, a click aims at another, a drag moves one
  const box = await page.locator('#lab canvas').boundingBox();
  const on = async (id) => {
    const [x, y] = await page.evaluate((k) => window.tmLab.where(k), id);
    return [box.x + x, box.y + y];
  };
  assert.match(await page.textContent('#lab .who'), /From Wizard at Orc/);
  const [cx, cy] = await on('C');
  await page.mouse.click(cx, cy, { button: 'right' });
  const [gx, gy] = await on('G');
  await page.mouse.click(gx, gy);
  assert.match(await page.textContent('#lab .who'), /From Cleric at Gnoll/, 'a right-click acts, a click aims');
  const was = await page.evaluate(() => window.tmLab.token('K'));
  const [kx, ky] = await on('K');
  await page.mouse.move(kx, ky);
  await page.mouse.down();
  await page.mouse.move(kx - 60, ky + 10, { steps: 6 });
  await page.mouse.move(kx - 110, ky, { steps: 6 });
  await page.mouse.up();
  const now = await page.evaluate(() => window.tmLab.token('K'));
  assert.ok(now.x < was.x && Number.isInteger(now.x), `dragged and snapped: ${JSON.stringify([was, now])}`);
  assert.match(await page.textContent('#lab .who'), /at Gnoll/, 'a drag doesn’t aim');
  assert.deepEqual(errors, []);
  await page.close();
});
