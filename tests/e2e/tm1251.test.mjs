// TM1.25.1: fixes after playing TM1.25.0 (tm-maps project-docs/tm1/tm1.25.1-plan.md): Dark rooms and Roofs apart, no
// Tools menu on the DM's bar, a ping never moves the camera, Measure / Ping lit in Tools and stopped by closing it or a
// right-click, the Spell areas panel stops placing when it closes, Custom abilities as a sidebar, a player's Tools and
// Settings, Adv. / Dis. on the dice bar, the theme colour from Settings, equipped items outlined, the aim label still.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { run, startRig, until, sleep } from '../helpers/remote-rig.mjs';
import { barClick } from '../helpers/table-page.mjs';
import { RANGER } from '../helpers/tm1180-sheet.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
let R;
before(async () => {
  assert.ok(existsSync(REPO + 'dist/version.json'), 'dist/ is missing: run "npm run build" first');
  R = await startRig();
});
after(async () => R?.stop());

test('the DM: Roofs apart from Dark rooms, no Tools menu, ping stays put, tools lit and stopped, Custom abilities sidebar', async () => {
  const { dm } = await R.host();
  // Dark rooms and Roofs are two switches; Roofs is saved with the session
  assert.equal(await run(dm, 'return V.dark'), true);
  await barClick(dm, '#roofBtn');
  assert.equal(await run(dm, 'return V.roofs'), false, 'roofs off');
  assert.equal(await run(dm, 'return V.dark'), true, 'dark rooms still on');
  assert.equal(await dm.getAttribute('#roofBtn', 'aria-pressed'), 'false');
  await dm.keyboard.press('Escape');
  await dm.keyboard.press('Shift+D');
  assert.equal(await run(dm, 'return V.roofs'), true, 'Shift+D puts them back');
  assert.equal(await dm.isVisible('#toolMenuBtn'), false, 'no Tools menu on the bar');
  // two quick pings on one spot don't move the camera
  const cam = () => run(dm, 'return [Math.round(t.cam.panX), Math.round(t.cam.panY)]');
  const was = await cam();
  await run(dm, 't.setTool("ping")');
  const box = await dm.locator('#view').boundingBox();
  for (let i = 0; i < 2; i++) await dm.mouse.click(box.x + 200, box.y + 200);
  await sleep(300);
  assert.deepEqual(await cam(), was, 'the view stayed where it was');
  // a right-click stops pinging
  await dm.mouse.click(box.x + 260, box.y + 260, { button: 'right' });
  assert.equal(await run(dm, 'return t.scr.vTool'), null, 'right-click stopped Ping');
  // Measure from the Tools sidebar is lit there; closing the sidebar stops it
  await dm.click('#hudBtns [data-p="tools"]');
  await dm.click('#hudTools .tl[data-k="measure"]');
  assert.equal(await run(dm, 'return t.scr.vTool'), 'ruler');
  assert.ok(await until(() => dm.isVisible('#hudTools .tl[data-k="measure"].on')), 'Measure is lit');
  await dm.click('#hudBtns [data-p="tools"]');
  assert.equal(await run(dm, 'return t.scr.vTool'), null, 'closing Tools stopped Measure');
  // closing the Spell areas panel stops placing them
  await run(dm, 't.setTool("tpl")');
  assert.equal(await dm.isVisible('#tplPanel'), true);
  await run(dm, 'document.getElementById("tplPanel").hidden = true');
  assert.ok(await until(() => run(dm, 'return t.scr.vTool === null')), 'closing Spell areas stopped them');
  // the DM's Settings button opens the table's Settings, with the table switches that were in Tools
  await dm.click('#hudBtns [data-p="set"]');
  assert.ok(await until(() => dm.isVisible('#gridPanel #dmTable')), 'Settings → Look → Table');
  assert.match(await dm.textContent('#dmTable'), /Full screen.*Put all windows back.*Clear blood, ash and prints.*Animations/);
  await dm.keyboard.press('Escape');
  // Custom abilities is a right sidebar, solid
  await barClick(dm, '#customBtn');
  assert.ok(await until(() => dm.isVisible('#dnCustomP #dnCustom')), 'the Custom abilities sidebar');
  assert.match(await dm.textContent('#dnCustom'), /Lab’s Custom mode/);
});

test('a player: Tools and Settings, Adv. / Dis. on the dice bar, theme from Settings, gear boxes, equipped outlined, aim label still', async () => {
  const { dm, link } = await R.host();
  const { page } = await R.join('Ilsa', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', RANGER);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  // five buttons: Sheet · Rules · Tools · Settings · Log
  assert.deepEqual(await page.$$eval('#hudBtns [data-p]', (L) => L.map((b) => b.dataset.p)), ['sheet', 'rules', 'tools', 'set', 'log']);
  await page.click('#hudBtns [data-p="tools"]');
  assert.deepEqual(await page.$$eval('#hudTools .tl', (L) => L.map((b) => b.textContent.replace(/[A-Z+−-]$/, '').trim())), ['Measure', 'Ping', 'Find me', 'Go to DM’s view']);
  assert.equal(await page.isVisible('#hudTools [data-nx]'), false, 'no Next d20 in a player’s Tools');
  await page.click('#hudTools .tl[data-k="ping"]');
  assert.ok(await until(() => page.isVisible('#hudTools .tl[data-k="ping"].on')), 'Ping is lit');
  await page.click('#hudBtns [data-p="set"]');
  assert.equal(await run(page, 'return L.RPS.mode'), 'move', 'leaving Tools stopped Ping');
  // Settings: size, motion, picture, speed, then Your dice and Theme colour; a colour recolours the screen and the DM keeps it
  for (const sel of ['#hudUi', '#hudSet [data-fps="60"]', '#hudSet [data-rq="auto"]', '#hudSpeed', '#hudSet [data-pic="up"]', '#hudSet [data-th="teal"]']) assert.ok(await page.isVisible(sel), sel);
  await page.click('#hudSet [data-th="teal"]');
  const tok = await run(page, 'return L.RPS.tok');
  assert.ok(await until(() => run(dm, 'return (t.tokById(arg).lk || {}).th === "teal"', tok)), 'the DM table keeps it');
  // once a second the page takes its colour from its token, so it is settled once the DM's copy is back
  assert.ok(await until(() => run(page, 'return (t.tokById(arg).lk || {}).th === "teal"', tok)), 'and it comes back to the player');
  assert.ok(await until(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() === '#36bfae')), 'the screen is teal');
  // the Sheet's Gear tab has no dice or theme rows now; its equip boxes are filled squares when ticked
  await page.click('#hudBtns [data-p="sheet"]');
  await page.click('#dnSheetP [data-tab="gear"]');
  assert.equal(await page.isVisible('#dnSheetP [data-th]'), false);
  const box = await page.evaluate(() => { const i = document.querySelector('#dnSheetP .gi input[type=checkbox]:checked'); const c = getComputedStyle(i); return [c.borderRadius, c.backgroundColor]; });
  assert.deepEqual(box, ['4px', 'rgb(54, 191, 174)'], 'a ticked square in the theme colour');
  // Adv. / Dis.: pressing the lit one again turns it off
  await page.click('#plAdv [data-adv="1"]');
  assert.equal(await page.evaluate(() => document.body.dataset.nextAdv), '1');
  await page.click('#plAdv [data-adv="-1"]');
  assert.equal(await page.evaluate(() => document.body.dataset.nextAdv), '-1');
  await page.click('#plAdv [data-adv="-1"]');
  assert.equal(await page.evaluate(() => document.body.dataset.nextAdv), undefined);
  // Items: equipped ones outlined (no "on" tag); the coin pouch is the stack of coins; the common rows show no letters
  await page.evaluate(() => [...document.querySelectorAll('#dnBar .tab')].find((x) => /Items/.test(x.textContent)).click());
  assert.ok(await until(() => page.isVisible('#dnSlots .aslot.it.eq')), 'an equipped item is outlined');
  assert.equal(await page.locator('#dnSlots .aslot.it .iq', { hasText: /^on$/ }).count(), 0);
  assert.match(await page.innerHTML('#dnSlots .itCommon [data-cm="coin"]'), /ellipse cx="12" cy="7"/);
  // the aim label sits above the Action bar, not by the cursor
  await page.evaluate(() => [...document.querySelectorAll('#dnBar .tab')].find((x) => /Action/.test(x.textContent)).click());
  await page.click('#dnSlots .aslot >> nth=0');
  await page.mouse.move(300, 200);
  await sleep(300);
  const [l, b] = await page.evaluate(() => [document.getElementById('dnAimLbl').getBoundingClientRect(), document.getElementById('dnBar').getBoundingClientRect()].map((r) => r.toJSON()));
  assert.ok(l.bottom <= b.top + 1 && Math.abs(l.left + l.width / 2 - (b.left + b.width / 2)) < 3, `above the bar's middle: ${JSON.stringify([l, b])}`);
  assert.ok(await page.isVisible('#dnSlots .aslot.aiming'), 'the slot in use is outlined');
  assert.deepEqual(R.problems, []);
});
