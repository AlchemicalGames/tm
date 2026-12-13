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
  // TM1.25.2 (changed on purpose): the title is the right-hand shell's header
  assert.ok(await until(() => page.isVisible('.sideP[data-for="tokPanel"] .sideH b')), 'Add Creatures opens');
  assert.ok(await until(async () => /Add Creatures/.test(await page.textContent('.sideP[data-for="tokPanel"] .sideH b'))), 'titled Add Creatures');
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
  await page.click('#dnNpc [data-tab="saved"]'); // TM1.21.0 (F): a sidebar with On the board and Saved NPCs tabs
  assert.equal(await page.locator('#npcTab [data-put]').count(), 1);
  // TM1.21.0 (F, on purpose): Add NPC is a right sidebar now (the one width, dragged wider from its left edge), not a moving window
  assert.ok(await page.evaluate(() => document.getElementById('dnNpc').classList.contains('sideP')), 'a sidebar');
  await page.keyboard.press('Escape');
  assert.equal(await page.isVisible('#dnNpc'), false, 'Esc closes it');
  // the Rules tab of Settings: Shove off takes Shove off the bar
  assert.equal(await page.locator('[data-gs="dnd"] #hrShove').count(), 1, 'the Rules section');
  assert.equal(await page.locator('[data-gs="dnd"] #hrContest').count(), 1);
  assert.equal(await page.locator('[data-gs="dnd"] #hrPotion').count(), 1);
  assert.deepEqual(problems, []);
  await context.close();
});
