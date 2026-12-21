// TM1.23.0 (A–C): the home page's "Hero and list" (Join a table first, Host as DM, campaign cards with their map's
// picture, Start a campaign with none; the right-hand list lined up with the left side), map previews (made on every
// editor save, shown in the Open map list; the public maps' own) and the DM table's Map menu (the campaign, the save
// state, the gold dot). Made-up data only.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { startRig, run, until } from '../helpers/remote-rig.mjs';
import { TEST_MAP_TEXT, barClick, tableSettled } from '../helpers/table-page.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
let R;
before(async () => {
  assert.ok(existsSync(REPO + 'dist/version.json'), 'dist/ is missing: run "npm run build" first');
  R = await startRig();
});
after(async () => R?.stop());

const BROWSER = "localStorage.setItem('tm1:store', '\"browser\"'); localStorage.setItem('tm1:remote-ask', '0'); localStorage.setItem('tm1:remote-nameonly', '1');";
async function home(page) {
  await page.goto(R.server.url);
  await page.waitForSelector('body[data-ready="start"]');
}
const box = (page, sel) => page.evaluate((s) => {
  const r = document.querySelector(s).getBoundingClientRect();
  return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width };
}, sel);

test('TM1.23.0 (A): Join a table first, Host as DM, Start a campaign with none; the list on the right lines up', async () => {
  for (const viewport of [{ width: 1920, height: 1080 }, { width: 3840, height: 2160 }]) {
    const p = await R.newPage('home', { viewport, init: BROWSER });
    await home(p);
    assert.deepEqual(await p.$$eval('.homeHero [data-page]', (L) => L.map((x) => x.dataset.page)), ['join', 'table', 'tv']);
    assert.ok(await p.isVisible('.campStart'), 'no campaigns: Start a campaign');
    assert.deepEqual(await p.$$eval('.homeList a b', (L) => L.map((x) => x.textContent)), ['Map builder', 'Rules', 'Armoury', 'Bestiary', 'The Lab', 'Custom abilities']);
    const h1 = await box(p, '.homeHero h1');
    const first = await box(p, '.homeList a:first-child');
    const last = await box(p, '.homeList a:last-child');
    const card = await box(p, '.homeCards > :last-child');
    assert.ok(Math.abs(first.top - h1.top) < 3, `Map builder level with the title: ${first.top} / ${h1.top}`);
    assert.ok(Math.abs(last.bottom - card.bottom) < 3, `Custom abilities level with the last card: ${last.bottom} / ${card.bottom}`);
    const hero = await box(p, '.homeHero');
    const list = await box(p, '.homeList');
    assert.ok(Math.abs(hero.width - list.width) < 2, 'both columns the same width');
    assert.ok(Math.abs(hero.left - (viewport.width - list.right)) < 2, 'the same margin on each side');
    assert.ok(Math.abs((list.left - hero.right) / viewport.width - 0.24) < 0.01, 'a wide gap in the middle');
    await p.click('.campStart');
    await p.waitForURL(/campaigns\.html#new/);
    await p.close();
  }
});

test('TM1.23.0 (A, B): campaign cards: the last 3 played, the map’s picture, session and map, Continue', async () => {
  const dm = await R.newPage('dm', { init: BROWSER + "localStorage.setItem('tm1:has-campaigns', '1');" });
  await dm.goto(R.server.url + 'table.html');
  await dm.waitForSelector('body[data-table="ready"]');
  const now = Date.now();
  const index = [
    { id: 'camp-a', nm: 'Ashfall Road', ic: 'swords', played: now - 7 * 864e5, made: now - 9e9, map: 'Goblin Cave', party: [] }, // no id: found by name
    { id: 'camp-b', nm: 'The Sunken Crown', ic: 'skull', played: now - 2 * 864e5, made: now - 9e9, map: 'Camp', mid: 'public:camp', ns: 7, party: [] },
    { id: 'camp-c', nm: 'One-shots', ic: 'book', played: now - 21 * 864e5, made: now - 9e9, map: 'Somewhere', mid: 'nowhere-1', party: [] },
    { id: 'camp-d', nm: 'Old one', ic: 'book', played: now - 60 * 864e5, made: now - 9e9, map: '', party: [] },
  ];
  await run(dm, 'await T.files.github.saveDoc("campaigns/index.json", arg)', JSON.stringify(index));
  await home(dm);
  await dm.waitForSelector('.homeCards .campCard[data-camp]');
  assert.deepEqual(await dm.$$eval('.homeCards .campCard', (L) => L.map((c) => c.dataset.camp)), ['camp-b', 'camp-a', 'camp-c'], 'the last 3 played');
  assert.match(await dm.textContent('.campCard.first'), /Carry on.*The Sunken Crown.*Session 7 · Camp · 2 days ago/);
  assert.ok(await until(() => dm.evaluate(() => ['camp-b', 'camp-a'].every((id) => document.querySelector(`.campCard[data-camp="${id}"] .mapThumb[data-preview]`)))), 'the maps’ pictures (by id, and by name for older campaigns)');
  assert.equal(await dm.locator('.campCard[data-camp="camp-c"] .mapThumb[data-preview]').count(), 0, 'no picture yet: the map icon');
  const sizes = await dm.$$eval('.homeCards .campCard', (L) => L.map((c) => Math.round(c.getBoundingClientRect().height)));
  assert.equal(new Set(sizes).size, 1, 'all three the same size: ' + sizes);
  // Host as DM's picker shows the pictures too
  await dm.click('[data-page="table"]');
  await dm.waitForSelector('.campPick .cpLine[data-camp="camp-b"]');
  assert.ok(await until(() => dm.evaluate(() => !!document.querySelector('.campPick .cpLine[data-camp="camp-b"] .mapThumb[data-preview]'))));
  await dm.close();
});

test('TM1.23.0 (B): a save in the editor makes the map’s picture; the Open map list shows it', async () => {
  const p = await R.newPage('editor', { init: BROWSER + "localStorage.setItem('tm1:welcomed','1');" });
  await p.goto(R.server.url + 'editor.html');
  await p.waitForSelector('body[data-editor="ready"]');
  await p.click('#saveBtn');
  await p.fill('#libCard input[aria-label="Name for the new map"]', 'Preview test');
  await p.click('#libCard >> text=Save as new map');
  await p.waitForFunction(() => document.getElementById('toast').textContent === 'Saved “Preview test” to the map library');
  const id = await p.evaluate(() => JSON.parse(localStorage.getItem('tm1:lib-cur')).id);
  const kept = () => p.evaluate(async (mapId) => {
    return new Promise((resolve) => {
      const open = indexedDB.open('tm1');
      open.onsuccess = () => {
        try {
          const get = open.result.transaction('state').objectStore('state').get('lib:file:maps/previews/' + mapId + '.webp');
          get.onsuccess = () => resolve(get.result instanceof Blob ? { type: get.result.type, size: get.result.size } : null);
          get.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      };
      open.onerror = () => resolve(null);
    });
  }, id);
  assert.ok(await until(async () => !!(await kept())), 'the picture is kept beside the map');
  const pic = await kept();
  assert.match(pic.type, /^image\/(webp|jpeg)$/);
  assert.ok(pic.size > 200 && pic.size < 60000, 'a small picture: ' + pic.size);
  await p.keyboard.press('Control+o');
  await p.waitForSelector(`#libCard .lib-mine .lib-row`);
  assert.ok(await until(() => p.evaluate(() => !!document.querySelector('#libCard .lib-mine .lib-th[data-preview]'))), 'your map’s picture');
  assert.ok(await until(() => p.evaluate(() => document.querySelectorAll('#libCard .lib-pub .lib-th[data-preview]').length === 4)), 'the public maps’ pictures');
  await p.close();
});

test('TM1.23.0 (C): the Map menu has the campaign (or No campaign) and the save state; a gold dot while unsaved', async () => {
  const dm = await R.newPage('dm', { init: BROWSER });
  await dm.goto(R.server.url + 'table.html');
  await dm.waitForSelector('body[data-table="ready"]');
  await run(dm, 'return t.openMap(arg, "table-test.json")', TEST_MAP_TEXT);
  await tableSettled(dm);
  await run(dm, 'V.hideUi = false; clearTimeout(t.scr.idleT); document.body.classList.remove("idle")');
  assert.equal(await dm.evaluate(() => document.getElementById('campLbl').closest('#mapMenu') !== null && document.getElementById('savedLbl').closest('#mapMenu') !== null), true, 'both in the Map menu');
  assert.ok(await until(() => dm.evaluate(() => /No campaign/.test(document.getElementById('campLbl').textContent))), 'No campaign');
  await run(dm, 't.scr.changedAt = Date.now() + 5000');
  assert.ok(await until(() => dm.evaluate(() => document.getElementById('mapMenuBtn').classList.contains('dirty'))), 'the gold dot');
  await barClick(dm, '#openBtn');
  await dm.keyboard.press('Escape');
  assert.equal(await dm.textContent('#savedLbl'), 'Unsaved changes'); // TM1.25.0 (S1): was 'Not saved'
  const order = await dm.$$eval('#mapMenu > *', (L) => L.slice(0, 3).map((e) => e.id));
  assert.deepEqual(order, ['campLbl', 'savedLbl', 'mapName'], 'campaign, save state, then the map name');
  await dm.close();
});
