// TM1.15.0: in the browser: the Lab's training dummy takes real damage and adds it up on its Damage taken effect, whose
// popup opens on hover over its badge; the effect row above the bar; the Bestiary page; the DM table's monster picker.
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

const tableFrame = (page) => page.frames().find((f) => /table\.html\?lab/.test(f.url()));
async function onScreen(page, id, dx = 0, dy = 0) {
  const box = await page.locator('#lab iframe').boundingBox();
  const [x, y] = await tableFrame(page).evaluate(([k, ox, oy]) => {
    const T = window.tmTableNow.table;
    const t = T.tokById(k);
    const r = T.view.getBoundingClientRect();
    return [r.left + (t.x + ox) * T.cam.zoom + T.cam.panX, r.top + (t.y + oy) * T.cam.zoom + T.cam.panY];
  }, [id, dx, dy]);
  return [box.x + x, box.y + y];
}

test('TM1.15.0: the Lab dummy adds up damage, and its effect badge opens a popup', async () => {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(server.url + 'lab.html');
  await page.waitForFunction(() => document.body.dataset.table === 'ready', null, { timeout: 40000 });
  await tableFrame(page).waitForFunction(() => !!window.tmTableNow); // set just after the Lab says it is ready
  const F = tableFrame(page);
  const D = await F.evaluate(() => { const t = window.tmTableNow.table.tokById('D'); return t && { nm: t.nm, mon: t.mon, hp: t.hpMax }; });
  assert.deepEqual(D, { nm: 'Training Dummy', mon: 'dummy', hp: undefined }, 'a dummy on the grid from the start');
  // two Fire Bolts at it (the Lab: every attack hits, damage rolls itself)
  for (let i = 1; i <= 2; i++) {
    assert.ok(await F.evaluate(() => window.tmLab.use('spell.fire-bolt')));
    await page.waitForTimeout(400);
    await page.mouse.click(...(await onScreen(page, 'D')));
    await F.waitForFunction((n) => { const t = window.tmTableNow.table.tokById('D'); return (t.dmgT || 0) > 0 && t.dmgL && (n === 1 || t.dmgT > t.dmgL); }, i, { timeout: 15000 });
  }
  const t = await F.evaluate(() => { const x = window.tmTableNow.table.tokById('D'); return { T: x.dmgT, L: x.dmgL, cond: x.cond }; });
  assert.ok(t.cond.includes('dmgtaken') && !t.cond.includes('dead'), 'never falls: ' + t.cond);
  // hover its badge (above the token) and the popup tells the total
  const R = await F.evaluate(() => { const T = window.tmTableNow.table; return T.tokById('D').sz * 50 * 0.44 * 1.04; });
  await page.mouse.move(...(await onScreen(page, 'D', 0, -R)));
  await F.waitForFunction(() => { const p = document.getElementById('tmFxPop'); return p && !p.hidden; }, null, { timeout: 5000 });
  const text = await F.evaluate(() => document.getElementById('tmFxPop').textContent);
  assert.match(text, new RegExp(`Damage taken: ${t.T} in all \\(last hit ${t.L}\\)`));
  // the Dummy button adds another; Reset starts the count again
  await page.click('button:has-text("Dummy")');
  await F.waitForFunction(() => !!window.tmTableNow.table.tokById('D2'));
  await page.click('button:has-text("Reset")');
  await F.waitForFunction(() => !window.tmTableNow.table.tokById('D').dmgT);
  await F.waitForFunction(() => { const p = document.getElementById('tmFxPop'); return !p || p.hidden; }, null, { timeout: 3000 });
  assert.deepEqual(errors, []);
  await page.close();
});

test('TM1.15.0: the effect row above the bar shows the acting creature\'s effects', async () => {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  await page.goto(server.url + 'lab.html');
  await page.waitForFunction(() => document.body.dataset.table === 'ready', null, { timeout: 40000 });
  await tableFrame(page).waitForFunction(() => !!window.tmTableNow); // set just after the Lab says it is ready
  const F = tableFrame(page);
  await F.evaluate(() => {
    const T = window.tmTableNow.table;
    const w = T.tokById('W');
    w.cond = ['prone', 'sfaith'];
    T.tokChanged();
  });
  await F.waitForFunction(() => document.querySelectorAll('#dnFx:not([hidden]) .fx[data-c]').length === 2, null, { timeout: 5000 });
  const chips = await F.evaluate(() => [...document.querySelectorAll('#dnFx .fx')].map((b) => [b.dataset.c, !!b.querySelector('svg'), b.textContent]));
  assert.deepEqual(chips, [['prone', true, ''], ['sfaith', false, 'SF']], 'an icon for Prone, letters for Shield of Faith');
  await F.hover('#dnFx .fx[data-c="prone"]');
  await F.waitForFunction(() => /crawl/.test(document.getElementById('tmFxPop')?.textContent || ''), null, { timeout: 5000 });
  await page.close();
});

test('TM1.15.0: the Bestiary page lists every monster and shows a stat block', async () => {
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem('tm1:store', '"browser"')); // TM1.16.0: a place to save already chosen (no first-run card)
  await page.goto(server.url);
  await page.click('[data-page="bestiary"]');
  await page.waitForFunction(() => +document.body.dataset.monsters > 300, null, { timeout: 20000 });
  await page.fill('.mlF input[type=search]', 'owlbear');
  await page.click('.mlR[data-k="owlbear"]');
  await page.waitForFunction(() => document.body.dataset.shown === 'owlbear');
  const sb = await page.textContent('.sbk');
  assert.match(sb, /Owlbear/);
  assert.match(sb, /Armor Class/);
  assert.match(sb, /Actions/);
  // the CR filter and the dummy first
  await page.fill('.mlF input[type=search]', '');
  await page.selectOption('select[data-f="lo"]', '20');
  const crs = await page.evaluate(() => [...document.querySelectorAll('.mlR[data-k] .cr')].map((e) => e.textContent));
  assert.ok(crs.length > 3 && crs.every((c) => +c >= 20), crs.join());
  assert.deepEqual(errors, []);
  await page.close();
});

test('TM1.15.0: the DM table\'s Browse fills the Creatures panel', async () => {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(server.url + 'lab.html');
  await page.waitForFunction(() => document.body.dataset.table === 'ready', null, { timeout: 40000 });
  await tableFrame(page).waitForFunction(() => !!window.tmTableNow); // set just after the Lab says it is ready
  const F = tableFrame(page);
  // the Creatures panel on its Monsters & NPCs tab (the Lab hides its button)
  await F.evaluate(() => {
    const T = window.tmTableNow.table;
    const P = document.getElementById('tokPanel');
    P.hidden = false;
    P.style.cssText = 'display:block!important;position:fixed;left:10px;top:60px;width:360px;z-index:50';
    T.renderTokPanel.tab = 'mon';
    T.renderTokPanel.ctab = 'best'; // TM1.21.0 (G): the Bestiary tab (the Lab's grid may have a dummy on it)
    T.renderTokPanel();
  });
  // TM1.21.0 (G, on purpose): the picker is the Creatures panel's Bestiary tab (it opens there with no monsters on the board)
  await F.waitForSelector('#tokPanel .ctBest .mlR[data-k="dummy"]', { timeout: 10000 });
  assert.equal(await F.getAttribute('#tokPanel .ctBest .mlR[data-k]', 'data-k'), 'dummy', 'the dummy is first');
  await F.selectOption('#tokPanel .ctBest select[data-f="ty"]', 'dragon');
  await F.selectOption('#tokPanel .ctBest select[data-f="lo"]', '10');
  await F.$eval('#tokPanel .ctBest .mlR[data-k="adult-red-dragon"]', (b) => b.click()); // (Playwright's click waits forever on CSS zoom)
  assert.equal(await F.inputValue('#tokPanel input[aria-label="Name"]'), 'Adult Red Dragon');
  assert.match(await F.textContent('#tokPanel .mInfo'), /Huge dragon · CR 17/);
  assert.match(await F.textContent('#ctPlace'), /Place an adult red dragon/);
  assert.deepEqual(errors, []);
  await page.close();
});
