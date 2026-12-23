// The Armoury list and preview show arrows, a quiver, a crossbow and a scroll with their own drawings, and a ranger's
// bow on the action bar has an arrow through it. Made-up data only.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { serveFolder } from '../../tools/serve.mjs';

let server;
let browser;
before(async () => {
  server = await serveFolder(fileURLToPath(new URL('../../dist', import.meta.url)), { basePath: '/tm/' });
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  await server?.close();
});

// a piece of each drawing, to tell them apart
const DRAWN = { ammo: 'M5 19 19 5M5 19 11.5 3', quiver: 'M8.5 9h7v11a2', crossbow: 'M4 20L18 6M9 3c6 0 12 6 12 12', scroll: 'M7 4h11a2 2 0 0 1 0 4h-2v10', sickle: 'M9.5 14.5c5 .5' };

test('the Armoury shows ammunition, a quiver, crossbows, scrolls and the sickle as themselves', async () => {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(server.url + 'armoury.html');
  await page.waitForFunction(() => +document.body.dataset.armoury > 500, null, { timeout: 30000 });
  const cases = [['Arrows (20)', 'ammo'], ['Quiver', 'quiver'], ['Crossbow, light', 'crossbow'], ['Spell Scroll (1st level)', 'scroll'], ['Sickle', 'sickle']];
  for (const [name, k] of cases) {
    await page.fill('input[type=search]', name);
    const row = page.locator('.arRow').filter({ has: page.locator(`.n:text-matches("^${name.replace(/[()]/g, '\\\\$&')}")`) }).first();
    await row.waitFor();
    assert.ok((await row.locator('i').first().innerHTML()).includes(DRAWN[k]), `${name}: the ${k} drawing in the list`);
    await row.click();
    await page.waitForFunction(([n, d]) => [...document.querySelectorAll('.arTile')].some((t) => t.textContent.includes(n) && t.innerHTML.includes(d)), [name, DRAWN[k]], { timeout: 10000 });
  }
  if (process.env.SHOT) {
    await page.fill('input[type=search]', 'arrow');
    await page.waitForTimeout(500);
    await page.screenshot({ path: process.env.SHOT + '-armoury.png' });
  }
  assert.deepEqual(errors, []);
  await page.close();
});

test('a ranger on the action bar: a bow with an arrow through it', async () => {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  await page.goto(server.url + 'lab.html');
  await page.waitForFunction(() => document.body.dataset.table === 'ready', null, { timeout: 40000 });
  const F = page.frames().find((f) => /table\.html\?lab/.test(f.url()));
  await F.waitForFunction(() => !!window.tmTableNow && !!window.tmLab);
  await F.evaluate(async () => {
    const T = await window.tmTable;
    const dm = await T.fx.dnd.loadDm();
    delete T.table.tokById('F').sh;
    dm.fromPlayer({ tok: 'F' }, { t: 'char', c: { nm: 'Test Ranger', cls: 'Ranger 2', lvl: 2, race: 'Human', ab: { str: 10, dex: 16, con: 14, int: 10, wis: 14, cha: 8 }, svp: ['str', 'dex'], ac: 14, hp: 20, hdie: 10, speed: 30, atk: [], spells: [], slots: {}, gear: [], src: 'sheet' } });
    window.tmLab.actAs('F');
    T.table.tokChanged();
  });
  await F.waitForFunction(() => (document.querySelector('#dnBar') || document.body).innerHTML.includes('M3 21 21.5 2.5'), null, { timeout: 15000 });
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-ranger.png' });
  await page.close();
});
