// TM0.7: download budgets, measured in the browser: everything a page fetched from the site to get going (gzip, as GitHub
// Pages sends it). The build's own count (tools/build.mjs) only sees the small entry script each page loads up front.
// The remote player's page is measured in remote.test.mjs (it needs a table to join).
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serveFolder } from '../../tools/serve.mjs';
import { DOWNLOADS_INIT, downloaded, isMonsterData } from '../helpers/downloads.mjs';
import { TEST_MAP_TEXT, tableSettled } from '../helpers/table-page.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
// gzip KB; the table's 600 is the build plan's. The others are what TM0.7 needs plus a little room, so growth is noticed.
// TM1.0.4 (on purpose): the table 600 → 604 for the reviewed toolbar, the Settings tabs and the quick tooltips on every
// page (the Controls card's words now load when it first opens, which paid for most of it).
// TM1.10.1 (on purpose, the DM's call): the table 604 → 620, so a release isn't held up by a few bytes; the DM table's own
// code should still load lazily where it can.
// TM1.18.1 (on purpose): the TV 410 → 415 for the six graveyard stamps (the stamp art loads on every page that draws a map).
// TM1.19.0 (on purpose): the table 620 → 625 (measured 622.3) for the death drawing, the new recipes, common items and ammo
// (the Speed test itself loads only when clicked), and the TV 415 → 420 (measured 417.8; it shares the table's token drawing).
// TM1.22.0 (on purpose): the table 628 → 630 (measured 628.4): the campaign name in the top bar, Finish map, the finisher switch.
// TM1.20.0 (on purpose): the table 625 → 628 (measured 624.6) and the TV 420 → 423 (measured 419.9) for the Home button,
// "Saved … ago", the first-save question and the store's move from this browser (the join gate and the Armoury load later).
// TM1.23.0 (on purpose): the home page 15 → 16 (measured 15.6) for the new layout and its stylesheet.
// TM1.25.0 (on purpose): the TV 423 → 428 (measured 426.6): the shared play look, the class icons on tokens and the
// stylesheet's named colours (the TV keeps IBM Plex Sans; the DM and player screens now use Segoe UI and skip it).
// TM1.25.3 (on purpose): the TV 428 → 430 (measured 428.5): theme-coloured measure lines, the shared play look's new
// rules and the table page's Screen settings button and Controls tab (the TV shares the table's page and drawing).
// TM1.38.1 (on purpose): the table 630 → 750 (Hugh: raise the DM table's budget freely, never ask again): the join setting,
// the coin on the Resources header, the attack and item icon pickers, and room for what comes next.
// TM1.39.0 (raised ahead): index 16 → 20, editor 310 → 330; both were within a few KB, and CI reads a little more.
const BUDGET = { 'index.html': 20, 'editor.html': 330, 'table.html': 750, 'tv.html': 430 };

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

async function measure(file, ready, setup = "localStorage.setItem('tm1:store','\"browser\"');") {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  // TM1.16.0: a returning visitor (a place to save already chosen); the first visit is measured on its own below
  await context.addInitScript(DOWNLOADS_INIT + "try{localStorage.setItem('tm1:welcomed','1');" + setup + "}catch(e){}");
  const page = await context.newPage();
  await page.goto(server.url + file);
  await ready(page);
  await page.waitForTimeout(500);
  const result = await downloaded(page);
  await context.close();
  return result;
}

test('each page downloads no more than its budget', async () => {
  const pages = {
    'index.html': (page) => page.waitForLoadState('load'),
    'editor.html': (page) => page.waitForSelector('body[data-editor="ready"]'),
    'table.html': async (page) => {
      await page.waitForSelector('body[data-table="ready"]');
      await page.evaluate((text) => window.tmTableNow.table.openMap(text, 'table-test.json'), TEST_MAP_TEXT);
      await tableSettled(page);
    },
    'tv.html': (page) => page.waitForSelector('body[data-table="ready"]'),
  };
  const report = [];
  for (const [file, ready] of Object.entries(pages)) {
    const { kb, files } = await measure(file, ready);
    report.push(`${file} ${kb.toFixed(1)} KB (budget ${BUDGET[file]})`);
    assert.ok(kb <= BUDGET[file], `${file} downloads ${kb.toFixed(1)} KB, budget ${BUDGET[file]} KB: ${JSON.stringify(files)}`);
    const monsters = Object.keys(files).some(isMonsterData);
    assert.equal(monsters, file === 'table.html', `${file}: the monster data is ${monsters ? '' : 'not '}downloaded`);
  }
  console.log(report.join('\n'));
});

// TM1.16.0: the very first visit to the start page stays small. TM1.20.0 (on purpose): the "where should your things be
// saved?" card no longer opens by itself (the first save asks), so this measures the page with its store line
test('the first visit to the start page stays small', async () => {
  const { kb, files } = await measure('index.html', async (page) => {
    await page.waitForSelector('.store-line');
    await page.waitForTimeout(500);
  }, '');
  assert.ok(kb <= 30, `the first visit downloads ${kb.toFixed(1)} KB, budget 30 KB: ${JSON.stringify(files)}`);
});
