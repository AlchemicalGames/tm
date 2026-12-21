// TM1.11.0: the Lab upgrade, part 1. The Slots tab plays on the real DM table (table.html?lab in a frame) with the
// table's own action bar: sample bars for the party, any slot used by whoever acts, nothing to click (attacks hit,
// saves fail, damage rolls and lands), a list of every step, Reset. The library's book slots are listed at once (read
// only); the Lab's table saves nothing. The home page has no Slots card. GitHub is faked; made-up data only.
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

const BOOKS = { file: 'books', made: 'test', slots: [{ id: 'book.test-strike', name: 'Test Strike', src: 'Test', kind: 'feat', when: 'action', for: 'feature', cast: 'A', target: 'one', cost: '-', does: 'A made-up test feature.' }] };
/** A fake GitHub repo: the book slots file, readable and listed; every write is recorded (the Lab must make none). */
function fakeGithub() {
  const gh = { writes: [] };
  const text = JSON.stringify(BOOKS);
  gh.route = (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (req.method() !== 'GET') {
      gh.writes.push(req.method() + ' ' + url.pathname);
      return route.fulfill({ status: 403, json: { message: 'no writes in this test' } });
    }
    if (url.pathname === '/repos/o/r') return route.fulfill({ json: { full_name: 'o/r', private: true, permissions: { push: true } } });
    if (url.pathname === '/repos/o/r/contents/slots') return route.fulfill({ json: [{ name: 'books.slots.json', path: 'slots/books.slots.json', type: 'file', sha: 's1' }] });
    if (url.pathname === '/repos/o/r/contents/slots/books.slots.json') {
      if (/raw/.test(req.headers().accept || '')) return route.fulfill({ body: text, contentType: 'text/plain' });
      return route.fulfill({ json: { sha: 's1', content: Buffer.from(text).toString('base64'), encoding: 'base64' } });
    }
    return route.fulfill({ status: 404, json: { message: 'Not Found' } });
  };
  return gh;
}
async function openPage(gh, path) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://api.github.com/**', gh.route);
  await page.addInitScript(() => { localStorage.setItem('tm1:gh', JSON.stringify({ owner: 'o', repo: 'r', token: 'test-token' })); localStorage.setItem('tm1:store', '"github"'); });
  await page.goto(server.url + path);
  return { page, errors };
}
const tableFrame = (page) => page.frames().find((f) => /table\.html\?lab/.test(f.url()));
/** A token's spot on the screen (the frame's map position plus where the frame sits). */
async function onScreen(page, id) {
  const box = await page.locator('#lab iframe').boundingBox();
  const [x, y] = await tableFrame(page).evaluate((k) => {
    const T = window.tmTableNow.table;
    const t = T.tokById(k);
    const r = T.view.getBoundingClientRect();
    return [r.left + t.x * T.cam.zoom + T.cam.panX, r.top + t.y * T.cam.zoom + T.cam.panY];
  }, id);
  return [box.x + x, box.y + y];
}
const tok = (page, id) => tableFrame(page).evaluate((k) => {
  const t = window.tmTableNow.table.tokById(k);
  return { hp: t.hp, hpMax: t.hpMax, cond: t.cond.slice() };
}, id);
const waiting = (page) => tableFrame(page).evaluate(() => document.querySelectorAll('#plReveal .plConfirm, #dnConfirm .plConfirm, #dnNext').length);

test('TM1.11.0: no Slots card on the home page; the Lab lists the book slots at once, read only', async () => {
  const gh = fakeGithub();
  const { page, errors } = await openPage(gh, 'index.html');
  await page.waitForTimeout(1500);
  assert.equal(await page.locator('[data-page="slots"]').count(), 0, 'the Slots card is gone, even with a key that can write');
  await page.click('[data-page="lab"]');
  await page.waitForFunction(() => document.body.dataset.books === '1', null, { timeout: 20000 });
  assert.notEqual(await page.evaluate(() => document.body.dataset.editing), '1', 'without opening Edit');
  await page.fill('#lab input[type="search"]', 'test strike');
  const row = page.locator('#list .it:has(span:text-is("Test Strike"))');
  assert.ok(await row.isVisible(), 'the book slot is listed');
  assert.match(await row.textContent(), /Your library/);
  assert.deepEqual(gh.writes, []);
  assert.deepEqual(errors, []);
  await page.close();
});

test('TM1.11.0: the Lab plays on the real table: sample bars, any slot, nothing to click, the steps, Reset, nothing saved', async () => {
  const gh = fakeGithub();
  const { page, errors } = await openPage(gh, 'lab.html');
  await page.waitForFunction(() => document.body.dataset.table === 'ready', null, { timeout: 40000 });
  await tableFrame(page).waitForFunction(() => !!window.tmTableNow); // set just after the Lab says it is ready
  const was = await page.evaluate(() => JSON.stringify(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)])));
  const F = tableFrame(page);
  // the sample party: each has a character sheet, so a bar of its own; the Wizard acts first
  assert.ok(await F.isVisible('#dnBar'), 'the table’s own action bar');
  const bar = () => F.evaluate(() => [...document.querySelectorAll('#dnSlots .aslot')].map((t) => t.getAttribute('aria-label')));
  assert.ok((await bar()).includes('Fire Bolt'), `the Wizard’s sample bar: ${await bar()}`);
  // Fire Bolt from the list: aimed as at the table; it hits and its damage lands with no click
  await page.fill('#lab input[type="search"]', 'fire bolt');
  await page.click('#list .it:has(span:text-is("Fire Bolt"))');
  await F.locator('body.dnAiming').waitFor({ timeout: 10000 }); // TM1.17.0: no banner
  const orc = await tok(page, 'O');
  await page.mouse.click(...(await onScreen(page, 'O')));
  await F.waitForFunction((hp) => window.tmTableNow.table.tokById('O').hp < hp, orc.hp, { timeout: 15000 });
  assert.ok((await tok(page, 'O')).hp < orc.hp, 'the Orc took the damage');
  await page.waitForTimeout(800);
  assert.equal(await waiting(page), 0, 'nothing left to decide');
  const steps = (await page.evaluate(() => window.tmLab.steps())).at(-1).map((s) => s.text + (s.roll ? ' [' + s.roll + ']' : ''));
  assert.ok(steps.some((s) => /Fire Bolt/.test(s) && /\[.*=/.test(s)), `the attack roll is listed: ${steps.join(' | ')}`);
  assert.ok(steps.some((s) => /Orc took \d+ damage/.test(s)), `the damage is listed: ${steps.join(' | ')}`);
  assert.ok(await page.isVisible('#lab .steps li'), 'the steps show beside the bar');
  // Hold Person on the Gnoll: the save is rolled, it fails (its die too), the condition lands
  await page.fill('#lab input[type="search"]', 'hold person');
  await page.click('#list .it:has(span:text-is("Hold Person"))');
  await F.locator('body.dnAiming').waitFor({ timeout: 10000 });
  await page.mouse.click(...(await onScreen(page, 'G')));
  await F.waitForFunction(() => window.tmTableNow.table.tokById('G').cond.includes('paralyzed'), null, { timeout: 15000 });
  const save = (await page.evaluate(() => window.tmLab.steps())).at(-1).find((s) => /Gnoll rolled Wisdom save/.test(s.text));
  assert.ok(save && +save.roll.split('= ')[1] < 14, `the save’s total is under the DC: ${JSON.stringify(save)}`);
  // a monster acts too: the Orc's own actions are on its bar
  await F.evaluate(() => window.tmLab.actAs('O'));
  await page.waitForTimeout(600);
  assert.ok((await bar()).includes('Greataxe'), `the Orc’s bar: ${await bar()}`);
  // a slot that isn't on its bar goes on it, then plays
  await F.evaluate(() => window.tmLab.actAs('F'));
  await page.fill('#lab input[type="search"]', 'test strike');
  await page.click('#list .it:has(span:text-is("Test Strike"))');
  await F.waitForFunction(() => [...document.querySelectorAll('#dnSlots .aslot')].some((t) => t.getAttribute('aria-label') === 'Test Strike'), null, { timeout: 10000 });
  // Reset: everyone back to full, conditions off, spell slots back
  await page.click('#lab header button:has-text("Reset")');
  await page.waitForTimeout(400);
  assert.deepEqual(await tok(page, 'O'), { ...orc, cond: [] });
  assert.deepEqual((await tok(page, 'G')).cond, []);
  assert.equal(await F.evaluate(() => JSON.stringify((window.tmTableNow.table.tokById('W').sh || {}).sl || {})), '{}', 'the Wizard’s spell slots are back');
  // nothing was saved: this browser's settings are as they were, and nothing went to the library
  const now = await page.evaluate(() => JSON.stringify(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)])));
  assert.equal(now, was, 'the Lab’s table wrote no settings');
  assert.deepEqual(gh.writes, []);
  await page.screenshot({ path: REPO + 'test-results/tm1110-lab.png' }).catch(() => {});
  assert.deepEqual(errors, []);
  await page.close();
});
