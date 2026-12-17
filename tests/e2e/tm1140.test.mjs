// TM1.14.0: book features on the real table (through the Lab) with made-up features (tests/fixtures/tm1140-books.mjs):
// a feature acts only when the sheet names it (the Lab's Feats picker names them), a pool of dice from two features,
// reactions on the Reaction tab, and a reduction that spends a die and rolls it. GitHub is not used.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serveFolder } from '../../tools/serve.mjs';
import { BOOK, NAMES } from '../fixtures/tm1140-books.mjs';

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
const allTabs = (page) => tableFrame(page).evaluate(async () => {
  const out = [];
  for (const k of ['a', 'b', 'r']) {
    const b = document.querySelector(`#dnBar .tabs [data-k="${k}"]`);
    if (b) b.click();
    await new Promise((r) => setTimeout(r, 150));
    out.push(...[...document.querySelectorAll('#dnSlots .aslot')].map((t) => t.getAttribute('aria-label')));
  }
  return out;
});

test('TM1.14.0: made-up book features in the Lab — named on the sheet, a pool of dice, reactions, a reduction', async () => {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(server.url + 'lab.html');
  await page.waitForFunction(() => document.body.dataset.table === 'ready', null, { timeout: 40000 });
  await tableFrame(page).waitForFunction(() => !!window.tmTableNow); // set just after the Lab says it is ready
  const F = tableFrame(page);
  assert.equal(await page.evaluate((b) => window.tmLab.table().books(b), BOOK), BOOK.length);
  // without the feats picked, none of them is on the bar
  assert.equal(await page.evaluate(() => window.tmLab.table().party('fighter', 5)), 'Fighter 5');
  await page.waitForTimeout(800);
  assert.ok(!(await allTabs(page)).includes('Counter Cut'), 'not named: not there');
  // picked (named on the made-up sheet): reactions, a bonus action, an action
  assert.equal(await page.evaluate((n) => window.tmLab.table().party('fighter', 5, '', n), NAMES), 'Fighter 5');
  await page.waitForTimeout(800);
  const bar = await allTabs(page);
  for (const n of ['Counter Cut', 'Brace Up', 'Hold Fast', 'Rally Cry', 'Order Strike']) assert.ok(bar.includes(n), n + ' in ' + bar);
  // the pool: two d8 at fighter 5 from one feature, a d6 from another
  const sup = await F.evaluate(() => document.querySelector('#dnRes .rr[data-r="sup"]')?.textContent || '');
  assert.match(sup, /Test dice/, 'the pool in the Resources column: ' + sup);
  // Brace Up: spends a die and rolls it with Dexterity
  await F.evaluate(() => window.tmLab.actAs('F'));
  assert.ok(await F.evaluate(() => window.tmLab.use('book.brace-up')), 'Brace Up is used');
  await F.waitForFunction(() => (window.tmTableNow.table.tokById('F').sh.rs || {}).sup === 1, null, { timeout: 10000 });
  const steps = ((await page.evaluate(() => window.tmLab.steps())).at(-1) || []).map((s) => s.text + (s.roll ? ' [' + s.roll + ']' : ''));
  assert.ok(steps.some((s) => /Brace Up/.test(s)), 'its roll: ' + steps.join(' | '));
  await page.evaluate(() => window.tmLab.table().party(''));
  assert.deepEqual(errors, []);
});
