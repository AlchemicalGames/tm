// TM1.25.3 (tm-maps project-docs/tm1/tm1.25.3-plan.md): the DM's Screen settings button (no menu), Controls as a tab of
// Settings, Your dice in both screens' Settings, Adv. / Dis. on the dice bar for any dice on both screens, the Action
// bar without "N left" or the "m" letter, and the Add Creatures sidebar's stat preview.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { run, startRig, until, sleep } from '../helpers/remote-rig.mjs';
import { RANGER } from '../helpers/tm1180-sheet.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
let R;
before(async () => {
  assert.ok(existsSync(REPO + 'dist/version.json'), 'dist/ is missing: run "npm run build" first');
  R = await startRig();
});
after(async () => R?.stop());

/** Adv. on, then 2d6 from the dice bar: the last roll's breakdown shows the dropped set. */
async function advRoll(page, dm = false) {
  await page.click('#plAdv [data-adv="1"]');
  assert.equal(await page.getAttribute('#plAdv [data-adv="1"]', 'aria-pressed'), 'true');
  assert.ok(await page.isVisible('#plAdv [data-adv="1"] svg'), 'Adv. has its die icon');
  const was = await page.getAttribute('#plLast', 'title');
  await page.click('#plDice .plDie[data-n="6"]');
  await page.click('#plDice .plDie[data-n="6"]');
  await page.click('#plRoll');
  if (dm) {
    // the DM's roll is private first: Show players
    await page.waitForSelector('#plReveal .plConfirm');
    await page.click('#plReveal .plConfirm:last-child [data-go="show"]');
  }
  assert.ok(await until(async () => ((await page.getAttribute('#plLast', 'title')) || '') !== (was || ''), 15000), 'the roll landed');
  const t = await page.getAttribute('#plLast', 'title');
  assert.equal((t.match(/\(dropped\)/g) || []).length, 2, `the other set of two d6 is dropped: ${t}`);
  assert.equal(await page.getAttribute('#plAdv [data-adv="1"]', 'aria-pressed'), 'false', 'Adv. is for one roll');
}

test('the DM: Screen settings opens the players’ screen, Controls is a Settings tab, Your dice, Adv. on any dice', async () => {
  const { dm } = await R.host();
  assert.equal(await dm.getAttribute('#screenMenuBtn', 'aria-label'), 'Screen settings');
  assert.equal(await dm.getAttribute('#screenMenuBtn', 'aria-haspopup'), null, 'not a menu');
  assert.equal(await dm.isVisible('#gridSetBtn'), false);
  assert.equal(await dm.isVisible('#helpBtn'), false);
  await dm.click('#screenMenuBtn');
  assert.ok(await until(() => dm.isVisible('#tvPanel')), 'Screen settings opens the players’ screen sidebar');
  assert.equal(await dm.isVisible('#screenMenu'), false);
  // Controls: a tab at the end of Settings; H opens it there
  await dm.keyboard.press('Escape');
  await dm.click('#hudBtns [data-p="set"]');
  assert.ok(await until(() => dm.isVisible('#gridPanel')));
  const tabs = await dm.$$eval('#gridPanel .sTabs [data-gt]', (L) => L.map((b) => b.textContent.trim()));
  assert.deepEqual(tabs, ['Look', 'World', 'Sound', 'Speed', 'Rules', 'Controls']);
  // Your dice under Theme colour, and a colour picked is kept on this screen
  assert.ok(await until(() => dm.isVisible('#dmDice [data-dc]')), 'Your dice in Settings → Look');
  await dm.click('#dmDice [data-dc="#5fa8f0"]');
  await dm.click('#dmDice [data-dp="stars"]');
  const saved = await dm.evaluate(() => Object.keys(localStorage).filter((k) => /dmDice/.test(k)).map((k) => localStorage.getItem(k))[0] || '');
  assert.match(saved, /#5fa8f0/);
  assert.match(saved, /stars/);
  await dm.click('.sideP[data-for="gridPanel"] .sideX');
  await dm.keyboard.press('h');
  assert.ok(await until(() => dm.isVisible('#gridPanel [data-gs="help"] .keys')), 'H opens Settings on Controls');
  assert.match(await dm.textContent('#gridPanel [data-gs="help"]'), /Doors and rooms/);
  assert.equal(await dm.isVisible('#helpClose'), false, 'no Close button in the tab');
  await dm.keyboard.press('h');
  assert.ok(await until(async () => !(await dm.isVisible('#gridPanel'))), 'H again closes it');
  // the dice bar's Adv. works on the DM's own dice, with no d20
  await advRoll(dm, true);
  // Add Creatures: a smaller top and the picked monster's stats at the bottom
  await dm.click('#hudBtns [data-p="tools"]');
  await dm.click('#hudTools .tl[data-k="tokens"]');
  assert.ok(await until(() => dm.isVisible('#tokPanel .ctPv')), 'the stat preview');
  await dm.click('#tokPanel .ctTab[data-ct="best"]').catch(() => {});
  await dm.fill('#tokPanel input[aria-label="Name"]', 'Adult Blue Dragon');
  assert.ok(await until(async () => /Bite/.test((await dm.textContent('#tokPanel .ctPv')) || '')), 'its attacks are in the preview');
  const pv = await dm.textContent('#tokPanel .ctPv');
  assert.match(pv, /AC\s*19/);
  assert.match(pv, /\+12 · reach 10 ft · 2d10\+7 piercing/);
  assert.equal(await dm.isVisible('#tokPanel .mInfo'), false, 'the one-line summary left the top');
  const mids = await dm.$$eval('#tokPanel .ctOpts > *', (L) => L.filter((e) => e.getClientRects().length).map((e) => { const r = e.getBoundingClientRect(); return Math.round(r.top + r.height / 2); }));
  assert.ok(Math.max(...mids) - Math.min(...mids) <= 4, `kind, sizes, HP, Hidden and Roll HP on one row: ${mids}`);
});

test('a player: Your dice colour and pattern in Settings reach the DM, Adv. on any dice, the Action bar', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Ilsa', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', RANGER);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  // Resources: no "N left"; slots with no mechanic have a dot, not an "m"
  assert.doesNotMatch(await page.textContent('#dnRes .hd'), /left/);
  assert.deepEqual(await page.$$eval('#dnSlots .mm', (L) => [...new Set(L.map((e) => e.textContent))]).then((l) => l.filter(Boolean)), []);
  // Settings → Your dice
  await page.click('#hudBtns [data-p="set"]');
  assert.ok(await until(() => page.isVisible('#hudSet [data-dp="stars"]')), 'dice patterns in Settings');
  await page.click('#hudSet [data-dp="stars"]');
  assert.ok(await until(async () => (await run(dm, 'return (t.tokById(arg) || {}).pd', tok)) === 'stars'), 'the DM’s table has the new pattern');
  const free = await page.$$eval('#hudSet [data-dc]:not([disabled]):not(.on)', (L) => L.map((b) => b.dataset.dc)[0]);
  await page.click(`#hudSet [data-dc="${free}"]`);
  assert.ok(await until(async () => (await run(dm, 'return (t.tokById(arg) || {}).pc', tok)) === free), 'and the new colour');
  await page.keyboard.press('Escape');
  await sleep(200);
  await advRoll(page);
});
