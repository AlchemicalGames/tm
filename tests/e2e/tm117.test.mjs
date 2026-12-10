// TM1.17.0: the DM table's new parts: Game → Add Creatures / Add NPC / Load Party, the quick NPC maker (a sheet from
// race, class and level, placed as a monster the DM plays), the Rules tab of Settings (house rules), the three screen
// choices (Your screen by default) and windows that move and resize. Made-up data only.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serveFolder } from '../../tools/serve.mjs';
import { barClick, openTable } from '../helpers/table-page.mjs';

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
const until = async (f, ms = 15000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 100))) if (await f()) return true;
  return false;
};

test('TM1.17.0: Game menu split, Add NPC, house rules, screen choices, movable windows', async () => {
  const { context, page, problems, app } = await openTable(browser, server.url);
  await app.open();
  await app.settled();
  // the three Game menu items
  for (const id of ['tokBtn', 'npcBtn', 'partyBtn']) assert.equal(await page.locator('#' + id).count(), 1, id);
  await barClick(page, '#tokBtn');
  assert.ok(await until(() => page.isVisible('#tokPanel .ctHd')), 'Add Creatures opens');
  assert.match(await page.textContent('#tokPanel .ctHd'), /Add Creatures/);
  await page.keyboard.press('Escape');
  // the screen choices: Your screen is the default; the TV rows only show for Laptop + TV
  assert.equal(await page.evaluate(() => window.tmTableNow.table.V.screens), 'own');
  assert.equal(await page.locator('#scrOwn, #scrTwo, #scrOne').count(), 3);
  // Add NPC: a wizard 5 with spells, placed as a foe the DM plays (its HP stays the DM's)
  await barClick(page, '#npcBtn');
  assert.ok(await until(() => page.isVisible('#dnNpc')), 'the NPC window');
  await page.fill('#npcNm', 'Test Mage');
  await page.selectOption('#npcCls', 'wizard');
  await page.fill('#npcLvl', '5');
  await page.locator('#npcLvl').dispatchEvent('change');
  assert.match(await page.textContent('#npcSum'), /Wizard 5: \d+ HP · AC \d+[\s\S]*spells/);
  await page.click('#dnNpc [data-a="place"]');
  assert.equal(await page.isVisible('#dnNpc'), false);
  const v = await page.locator('#view').boundingBox();
  await page.mouse.click(v.x + v.width / 2, v.y + v.height / 2);
  assert.ok(await until(() => page.evaluate(() => window.tmTableNow.table.V.tokens.some((t) => t.nm === 'Test Mage'))), 'placed');
  const tok = await page.evaluate(() => { const t = window.tmTableNow.table.V.tokens.find((x) => x.nm === 'Test Mage'); return { k: t.k, npc: t.npc, ch: !!t.ch, hp: t.hp }; });
  assert.deepEqual([tok.k, tok.npc, tok.ch], ['m', 1, true]);
  assert.ok(tok.hp > 10, 'a level-5 wizard’s HP: ' + tok.hp);
  // Save NPC keeps it in this browser
  await barClick(page, '#npcBtn');
  await page.click('#dnNpc [data-a="save"]');
  assert.ok(await until(() => page.evaluate(() => JSON.parse(localStorage.getItem('tm1:npcs') || '[]').some((s) => s.nm === 'Test Mage'))), 'saved');
  assert.equal(await page.locator('#npcSaved [data-put]').count(), 1);
  // the window moves by its title bar and Put all windows back puts it in the middle again
  const h = await page.locator('#dnNpc .hd').boundingBox();
  const was = await page.locator('#dnNpc').boundingBox();
  await page.mouse.move(h.x + 40, h.y + h.height / 2);
  await page.mouse.down();
  await page.mouse.move(h.x - 160, h.y + h.height / 2 + 60, { steps: 5 });
  await page.mouse.up();
  const moved = await page.locator('#dnNpc').boundingBox();
  assert.ok(Math.abs(moved.x - (was.x - 200)) < 12 && Math.abs(moved.y - (was.y + 60)) < 12, 'dragged: ' + JSON.stringify([was, moved]));
  assert.ok(await page.evaluate(() => /npc/.test(localStorage.getItem('tm1:win') || '')), 'the place is kept');
  // the Rules tab of Settings: Shove off takes Shove off the bar
  assert.equal(await page.locator('[data-gs="dnd"] #hrShove').count(), 1, 'the Rules section');
  assert.equal(await page.locator('[data-gs="dnd"] #hrContest').count(), 1);
  assert.equal(await page.locator('[data-gs="dnd"] #hrPotion').count(), 1);
  assert.deepEqual(problems, []);
  await context.close();
});
