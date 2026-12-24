// TM1.0.4: the UI/UX review (tm1/ui-ux-review-2026-12-04.md and its mockups) — the DM toolbar with the Map menu and the
// combat and save buttons, Settings in tabs, the quick tooltips and hold-? key hints, the Action bar's strip of small
// actions, the sheet's tabs and roll buttons, the editor's Stamps button and chips, the start page and play.html with no link.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serveFolder } from '../../tools/serve.mjs';
import { openTable, tableSettled, barClick } from '../helpers/table-page.mjs';
import { openEditor } from '../helpers/editor-page.mjs';
import { startRig, run, until } from '../helpers/remote-rig.mjs';
import { readPdfFields } from '../../src/library/pdf-fields.js';
import { fromDdbFields } from '../../src/rules/character.js';
import { makePdf, BATTLE_MASTER } from '../helpers/ddb-pdf.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
let server;
let browser;
let R;
let BRAKK;
before(async () => {
  assert.ok(existsSync(REPO + 'dist/version.json'), 'dist/ is missing: run "npm run build" first');
  server = await serveFolder(REPO + 'dist', { basePath: '/tm/' });
  browser = await chromium.launch();
  R = await startRig();
  BRAKK = fromDdbFields(await readPdfFields(makePdf(BATTLE_MASTER)));
});
after(async () => {
  await browser?.close();
  await server?.close();
  await R?.stop();
});

test('the DM toolbar: the Map menu, combat and save on the bar, Settings in four tabs', async () => {
  // TM1.22.0: Save session saves to the save place only for a campaign being hosted (without one it downloads the game)
  const { context, page, problems, app } = await openTable(browser, server.url, { setup: "localStorage.setItem('tm1:campaign', '\"t-camp\"');" });
  await app.open();
  await tableSettled(page);
  await page.mouse.move(700, 300);
  // the Map menu holds the once-a-session buttons
  assert.equal(await page.isVisible('#openBtn'), false);
  await page.click('#mapMenuBtn');
  await page.waitForSelector('#mapMenu', { state: 'visible' }); // the menus load at the first click
  for (const id of ['openBtn', 'editBtn', 'loadGameBtn', 'fitBtn', 'fsBtn', 'resetBtn']) assert.ok(await page.isVisible('#' + id), id + ' in the menu');
  await page.keyboard.press('Escape');
  assert.equal(await page.isVisible('#mapMenu'), false, 'Esc closes it');
  // reset asks twice and the menu stays open for the second click
  await page.click('#mapMenuBtn');
  await page.click('#resetBtn');
  assert.ok(await page.isVisible('#resetBtn.armed'));
  await page.mouse.click(700, 300);
  // Start / End combat on the toolbar, and its key
  assert.equal(await page.getAttribute('#cbBtn', 'aria-pressed'), 'false');
  await barClick(page, '#cbBtn');
  assert.ok(await until(() => page.evaluate(async () => (await window.tmTable).table.CB.on)), 'combat started');
  assert.equal(await page.getAttribute('#cbBtn', 'aria-label'), 'End combat');
  await page.keyboard.press('i');
  assert.ok(await until(async () => !(await page.evaluate(async () => (await window.tmTable).table.CB.on))), 'I ends it');
  assert.equal(await page.getAttribute('#cbBtn', 'aria-pressed'), 'false');
  // Save session on the toolbar and Ctrl+S. TM1.20.0 (on purpose): with nothing chosen it asks where once; Not now keeps
  // the session in this browser (it used to download a game file)
  await page.keyboard.press('Control+s');
  await page.waitForFunction(() => /Where should your things be saved/.test((document.getElementById('libModal') || {}).textContent || ''), null, { timeout: 15000 });
  await page.evaluate(() => [...document.querySelectorAll('#libModal button')].find((b) => b.textContent === 'Not now').click());
  assert.ok(await until(() => page.evaluate(async () => !!(await window.tmTable).table.scr.savedAt)), 'saved in this browser');
  // the Tokens panel's Save / Load and combat rows are out of sight
  await barClick(page, '#tokBtn');
  assert.equal(await page.isVisible('#tokPanel button:text("Save game")'), false);
  await page.keyboard.press('Escape');
  // Settings: Look first, then World, Sound (the sound panel) and Speed
  await barClick(page, '#gridSetBtn');
  assert.ok(await page.isVisible('#gDark'));
  assert.equal(await page.isVisible('#wlChk'), false);
  await page.click('#gridPanel [data-gt="world"]');
  assert.ok(await page.isVisible('#wlChk') && await page.isVisible('#windChk') && await page.isVisible('#wxChk'));
  assert.equal(await page.isVisible('#gDark'), false);
  await page.click('#gridPanel [data-gt="snd"]');
  assert.ok(await page.isVisible('#sndPanel') && !(await page.isVisible('#gridPanel')), 'Sound is the sound panel');
  await page.click('#sndPanel [data-gt="speed"]');
  assert.ok(await page.isVisible('#fps60Chk') && await page.isVisible('#rqSel'));
  await barClick(page, '#gridSetBtn');
  assert.equal(await page.isVisible('#gridPanel'), false, 'the gear closes it');
  await barClick(page, '#gridSetBtn');
  assert.ok(await page.isVisible('#fps60Chk'), 'and opens the tab used last');
  await page.keyboard.press('Escape');
  assert.deepEqual(problems, []);
  await context.close();
});

test('quick tooltips with the key; hold ? for every key, a tap still opens Controls', async () => {
  const { context, page, problems, app } = await openTable(browser, server.url);
  await app.open();
  await tableSettled(page);
  await page.hover('#viewMenuBtn'); // TM1.25.1, changed on purpose: the Tools menu is gone from the bar
  assert.ok(await until(() => page.isVisible('#tmTip'), 1500), 'shown in well under a second');
  assert.match(await page.textContent('#tmTip'), /^View/); // TM1.0.8.1: the bar's groups are menus
  assert.equal(await page.getAttribute('#viewMenuBtn', 'title'), null, 'the browser’s own tip is held back while ours shows');
  await page.mouse.move(700, 400);
  assert.equal(await page.isVisible('#tmTip'), false);
  assert.match(await page.getAttribute('#viewMenuBtn', 'title'), /View/, 'the title comes back');
  // hold ?
  await page.keyboard.down('Shift');
  await page.keyboard.down('?');
  assert.ok(await until(() => page.isVisible('#tmKeys'), 2000));
  const keys = await page.evaluate(() => [...document.querySelectorAll('#tmKeys .kb, #tmKeys .g b')].map((k) => k.textContent)); // TM1.0.8.1: menu items' keys are in the card
  for (const k of ['G', 'D', 'T', 'M', 'A', 'P', 'I', 'Ctrl+S']) assert.ok(keys.includes(k), k + ' shown: ' + keys.join(' '));
  await page.keyboard.up('?');
  await page.keyboard.up('Shift');
  assert.equal(await page.isVisible('#tmKeys'), false);
  assert.equal(await page.isVisible('#gridPanel [data-gs="help"]'), false, 'holding is not a tap');
  // a tap opens Controls; its words load the first time
  await page.keyboard.press('?');
  // TM1.25.3 (changed on purpose): Controls is a tab of Settings; the shell's × closes it
  assert.ok(await until(() => page.isVisible('#gridPanel [data-gs="help"] .keys')));
  assert.match(await page.textContent('#gridPanel [data-gs="help"]'), /Doors and rooms/);
  await page.click('.sideP[data-for="gridPanel"] .sideX');
  assert.equal(await page.isVisible('#gridPanel [data-gs="help"]'), false);
  assert.deepEqual(problems, []);
  await context.close();
});

test('the Action bar: the actions everyone has are small icons on its bottom row; the sheet has tabs and a roll on every skill', async () => {
  const { dm, link } = await R.host();
  const { page } = await R.join('Brakk', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', BRAKK);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  const strip = await page.evaluate(() => [...document.querySelectorAll('#dnSlots .std .aslot')].map((t) => t.getAttribute('aria-label')));
  for (const n of ['Dash', 'Disengage', 'Dodge', 'Grapple', 'Shove', 'Escape a grapple', 'Ready', 'Help', 'Hide', 'Search', 'Take Cover', 'Object Interaction']) assert.ok(strip.includes(n), n + ' in the strip');
  const ownNow = () => page.evaluate(() => [...document.querySelectorAll('#dnSlots .own .aslot')].map((t) => t.getAttribute('aria-label')));
  await until(async () => (await ownNow()).includes('Longsword')); // TM1.0.5: the character's own slots can come a beat after the strip
  const own = await ownNow();
  assert.ok(own.includes('Longsword') && !own.includes('Dash'), own.join());
  assert.equal(await page.isVisible('#dnSlots .std .rl'), false, 'no label in front of them');
  // the strip is inside the bar and the bar is level with the dice bar (TM1.17.0: the buttons are at the top)
  const box = (s) => page.evaluate((x) => { const r = document.querySelector(x).getBoundingClientRect(); return [r.top, r.bottom]; }, s);
  const [bar, strp, tray, btns] = [await box('#dnBar'), await box('#dnSlots .std'), await box('#plTray'), await box('#hudBtns')];
  assert.ok(strp[1] <= bar[1] + 0.5 && strp[0] >= bar[0], 'the strip is inside the bar');
  assert.ok(Math.abs(bar[0] - tray[0]) < 1.5 && Math.abs(bar[1] - tray[1]) < 1.5 && btns[1] < bar[0], 'level with the dice bar; the buttons above');
  assert.equal(await page.isVisible('#hudBtns [data-p="sheet"] span'), false, 'Sheet · Rules · Tools · Log are icons');
  // the sheet: Stats first; a roll button on every skill; Check and Save roll
  await page.click('#hudBtns [data-p="sheet"]');
  assert.ok(await until(() => page.isVisible('#dnSheetP [data-tab="stats"].cur')));
  assert.equal(await page.locator('#dnSheetP .skills [data-r="skill"]').count(), 18, 'one list, a roll on every row');
  await page.click('#dnSheetP .skills [data-s="athletics"]');
  const logged = (re) => until(() => run(dm, 'const P = { ...T.fx.play, ...(await T.fx.play.loadLive()) }; return P.PL.log.some((e) => e.roll && ' + re + '.test(e.text.map((x) => x[0]).join("")))'));
  assert.ok(await logged('/Athletics check/'), 'the skill rolled');
  await page.click('#dnSheetP .sv[data-a="con"]');
  assert.ok(await logged('/Constitution saving throw/'), 'the save rolled');
  for (const t of ['combat', 'spells', 'gear', 'feat']) {
    await page.click(`#dnSheetP [data-tab="${t}"]`);
    assert.ok(await page.isVisible(`#dnSheetP [data-tab="${t}"].cur`));
  }
  assert.match(await page.textContent('#dnSheetP .pane'), /Trip Attack[\s\S]*Action tab/, 'Features say where each one is on the bar');
  assert.ok(await page.isVisible('#dnSheetP .hpNum'), 'the top stays');
  await page.context().close();
  await dm.context().close();
});

test('the editor: one Stamps button and the kinds as chips; icon file buttons', async () => {
  const { context, page, problems } = await openEditor(browser, server.url);
  // the seven kind buttons are out of sight (a pixel each, still pressed by keys 1–7 and the chips)
  assert.ok(await page.evaluate(() => [...document.querySelectorAll('#tools button[data-set]')].every((b) => b.getBoundingClientRect().width <= 1 && getComputedStyle(b).opacity === '0')));
  await page.click('#stampRail');
  assert.ok(await page.isVisible('#setChips'));
  await page.click('#setChips [data-setchip="trap"]');
  assert.ok(await until(() => page.evaluate(() => document.querySelector('#setChips [data-setchip="trap"]').classList.contains('cur'))));
  assert.ok(await page.evaluate(() => document.getElementById('stampRail').classList.contains('cur')));
  assert.equal((await page.textContent('#saveBtn')).trim(), '', 'Save is an icon');
  assert.equal(await page.getAttribute('#saveBtn', 'aria-label'), 'Save');
  assert.deepEqual(problems, []);
  await context.close();
});

test('the start page: a short tagline, Continue for the table’s last map, and (TM1.21.0) a join card', async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(server.url);
  await page.waitForSelector('body[data-ready="start"]');
  assert.equal(await page.textContent('.homeTag'), 'Build battle maps. Run them at the table.'); // TM1.23.0 (A)
  assert.equal(await page.locator('.continue').count(), 0, 'nothing to continue yet');
  assert.equal(await page.locator('.join-card input').count(), 1, 'TM1.21.0 (K): a join code box on the home page');
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.homeList a')].map((a) => a.dataset.page)), ['editor', 'rules', 'armoury', 'bestiary', 'lab', 'custom']); // TM1.23.0 (A, on purpose): one list on the right, top to bottom // TM1.21.0: rows Play / Explore / Editors, and the Rules page; TM1.20.0: the Armoury; TM1.0.7: the Lab; TM1.9.0: Custom abilities; TM1.15.0: the Bestiary
  // TM1.22.0 (on purpose): the Your campaigns cards replaced the Continue card (tests/e2e/tm1220-campaigns.test.mjs)
  await page.evaluate(() => localStorage.setItem('tm1:viewer-session', JSON.stringify(JSON.stringify({ name: 'goblin-cave.json' }))));
  await page.reload();
  await page.waitForSelector('body[data-ready="start"]');
  assert.equal(await page.locator('.continue').count(), 0, 'no Continue card');
  await context.close();
});
