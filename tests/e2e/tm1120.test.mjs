// TM1.12.0: migration A on the real table (through the Lab): the slot files with a filter, the actions everyone has
// acting from their slots (Dodge), a weapon's choice while aiming (two hands), Use an object with the character's own
// items counted down, and a Lab test slot's lasting effect. GitHub is faked; made-up data only.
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


const bar = (page) => tableFrame(page).evaluate(() => [...document.querySelectorAll('#dnSlots .aslot')].map((t) => t.getAttribute('aria-label')));
const sheet = (page, id) => tableFrame(page).evaluate((k) => JSON.parse(JSON.stringify(window.tmTableNow.table.tokById(k).sh || {})), id);

test('TM1.12.0: the Lab lists every slot file with a filter; weapons, items, actions and the test slots play on the table', async () => {
  const gh = fakeGithub();
  const { page, errors } = await openPage(gh, 'lab.html');
  await page.waitForFunction(() => document.body.dataset.table === 'ready' && +document.body.dataset.slots > 0, null, { timeout: 40000 });
  await tableFrame(page).waitForFunction(() => !!window.tmTableNow); // set just after the Lab says it is ready
  const F = tableFrame(page);
  const listed = () => page.locator('#list .it').count();
  for (const [v, n] of [['weapon', 37], ['item', 67], ['lab', 6]]) { // TM1.17.0 (on purpose): 34 more items (packs, tools, ammunition…)
    await page.selectOption('#labFile', v);
    assert.equal(await listed(), n, v + ' slots listed');
  }
  await page.selectOption('#labFile', 'action');
  assert.ok((await page.locator('#list .it span:text-is("Dodge")').count()) === 1, 'the actions everyone has are listed (moves and interactions too)');
  await page.selectOption('#labFile', '');
  // the Fighter: the Longsword from the sheet with its properties, and an unarmed strike for everyone
  await F.evaluate(() => window.tmLab.actAs('F'));
  await page.waitForTimeout(800);
  const b = await bar(page);
  assert.ok(b.includes('Longsword') && b.some((n) => /unarmed/i.test(n)), 'the Fighter’s bar: ' + b);
  // Dodge acts from its slot: its marker on the Fighter
  await F.evaluate(() => window.tmLab.use('action.dodge'));
  await F.waitForFunction(() => window.tmTableNow.table.tokById('F').cond.includes('dodging'), null, { timeout: 10000 });
  // the Longsword: the "Two hands" choice while aiming, then the hit and its damage with no click
  await page.click('#lab header button:has-text("Reset")');
  await page.waitForTimeout(400);
  await page.selectOption('#labFile', 'weapon'); // (monsters' longswords are listed with it otherwise)
  await page.fill('#lab input[type="search"]', 'longsword');
  await page.click('#list .it:has(span:text-is("Longsword"))');
  // TM1.17.0 (changed on purpose): the slot's choices are in the right-click pop-up over the target
  await F.locator('body.dnAiming').waitFor({ timeout: 10000 });
  await page.mouse.click(...(await onScreen(page, 'O')), { button: 'right' });
  await F.locator('#dnAimPop [data-tg]:has-text("Two hands")').waitFor({ timeout: 10000 });
  await F.click('#dnAimPop [data-tg]:has-text("Two hands")');
  assert.ok(await F.locator('#dnAimPop [data-tg].on').count(), 'the choice is on');
  const orc = await tok(page, 'O');
  await page.mouse.click(...(await onScreen(page, 'O')));
  await F.waitForFunction((hp) => window.tmTableNow.table.tokById('O').hp < hp, orc.hp, { timeout: 15000 });
  const steps = (await page.evaluate(() => window.tmLab.steps())).at(-1).map((s) => s.text + (s.roll ? ' [' + s.roll + ']' : ''));
  assert.ok(steps.some((s) => /Two hands/.test(s)) || steps.some((s) => /d10/.test(s)), 'two-handed damage: ' + steps.join(' | '));
  // Use an object: the Fighter’s own potions with how many are left
  await page.selectOption('#labFile', 'action');
  await page.fill('#lab input[type="search"]', 'use an object');
  await page.click('#list .it:has(span:text-is("Use an object"))');
  const potion = F.locator('#dnNext button:has-text("Potion of Healing")');
  await potion.waitFor({ timeout: 10000 });
  assert.match(await potion.textContent(), /×2/);
  await potion.click();
  // TM1.18.0 (changed on purpose, H4): drinking it no longer counts it down; the player sets counts by hand on the Items tab
  await page.waitForFunction(() => window.tmLab.steps().flat().some((x) => /Potion of Healing/.test(x.text)), null, { timeout: 10000 });
  assert.equal(await F.evaluate(() => ((window.tmTableNow.table.tokById('F').sh || {}).iu || {})['item.potion-of-healing']), undefined, 'not counted by itself');
  // a Lab test slot: a lasting effect with its own marker
  await page.click('#lab header button:has-text("Reset")');
  await page.waitForTimeout(400);
  await page.selectOption('#labFile', 'lab');
  await page.fill('#lab input[type="search"]', 'test: guard');
  await page.click('#list .it:has(span:text-is("Test: guard"))');
  await F.waitForFunction(() => window.tmTableNow.table.tokById('F').cond.includes('lab-guard'), null, { timeout: 10000 });
  assert.ok((await sheet(page, 'F')) !== null);
  assert.deepEqual(gh.writes, []);
  await page.screenshot({ path: REPO + 'test-results/tm1120-lab.png' }).catch(() => {});
  assert.deepEqual(errors, []);
  await page.close();
});
