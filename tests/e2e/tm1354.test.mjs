// The map session, doors, zoom, levels, the pointer, keys, the TV link and the sidebars left v63 for owned modules
// (src/apps/table/screen/, tokens/party.js, tokens/menu.js), and a player's page loads no v63 at all. On the DM table and
// a player's page they work as before: a door opened by the DM opens for the player, zoom and fit, the tool keys, the
// token menu, the Creatures panel and the toolbar's menus (loaded on first use, the DM's alone), a level change, and the
// player's own saved view key.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { run, startRig, until } from '../helpers/remote-rig.mjs';
import { barClick } from '../helpers/table-page.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const LEVELS = readFileSync(REPO + 'tests/fixtures/maps/levels.json', 'utf8');
let R;
before(async () => {
  assert.ok(existsSync(REPO + 'dist/version.json'), 'dist/ is missing: run "npm run build" first');
  R = await startRig();
});
after(async () => {
  await R?.stop();
});

test('doors, zoom, keys, panels and the TV link on the DM table and a player’s page', async () => {
  const { dm, link } = await R.host();
  const { page } = await R.join('Aria', link);

  // each screen knows its role
  assert.equal(await run(dm, 'return t.scr.ROLE'), 'dm');
  assert.equal(await run(page, 'return t.scr.ROLE'), 'tv');
  assert.equal(await run(page, 'return t.VKEY'), 'remote-player');

  // a door the DM opens opens on the player's page too
  const door = await run(dm, 'const i = S.objects.findIndex((o, k) => o.type === "door" && !V.open.has(k) && !t.secretHid(k)); t.toggleDoor(i); return i');
  assert.ok(door >= 0, 'the test map has a door');
  assert.ok(await until(() => run(page, 'return V.open.has(arg)', door)), 'the player sees it open');

  // zoom and fit on both screens
  const zoom = await run(dm, 'const z = t.cam.zoom; t.setZoom(z * 1.25); const after = t.cam.zoom; t.fit(true); return { grew: after > z, fit: t.cam.zoom > 0 }');
  assert.deepEqual(zoom, { grew: true, fit: true });
  assert.equal(await run(page, 'const z = t.cam.zoom; t.setZoom(z / 1.25); return t.cam.zoom < z'), true);

  // the tool keys on the DM table: M takes the ruler, Escape puts it down
  await run(dm, 'document.activeElement?.blur()');
  await dm.keyboard.press('m');
  assert.equal(await run(dm, 'return t.scr.vTool'), 'ruler');
  await dm.keyboard.press('Escape');
  await dm.keyboard.press('Escape');
  assert.equal(await run(dm, 'return t.scr.vTool'), null);

  // the token menu opens and closes
  const menu = await run(dm, 'const me = V.tokens.find((q) => q.k === "p"); t.showTokMenu(me, 200, 200); const open = !document.getElementById("tokMenu").hidden && t.scr.menuTok === me; t.hideTokMenu(); return { open, shut: document.getElementById("tokMenu").hidden }');
  assert.deepEqual(menu, { open: true, shut: true });

  // the Creatures panel and the toolbar's menus load on first use on the DM table
  await barClick(dm, '#tokBtn');
  await dm.waitForSelector('#tokPanel .ctTab');
  await dm.click('#mapMenuBtn');
  assert.ok(await until(() => dm.evaluate(() => document.querySelector('#editBtn') && document.querySelector('#editBtn').offsetParent !== null)), 'the Map menu opened');
  await dm.keyboard.press('Escape');

  // the spell areas panel draws its rows
  await barClick(dm, '#tplBtn');
  assert.ok(await until(() => run(dm, 'return document.querySelectorAll("#tplPanel .row").length > 0 && t.scr.vTool === "tpl"')), 'the Spell areas panel');

  // the session is saved with the door open
  assert.equal(await run(dm, 't.saveSession(); return t.sessObj().open.includes(arg)', door), true);

  assert.deepEqual(R.problems, []);
});

test('levels: going to another level and back on the DM table', async () => {
  const page = await R.newPage('dm-levels');
  await page.goto(R.server.url + 'table.html');
  await page.waitForSelector('body[data-table="ready"]');
  await run(page, 'return t.openMap(arg, "levels.json")', LEVELS);
  assert.ok(await until(() => run(page, 'return V.loaded')), 'the map is up');
  const [from, to] = await run(page, 'return [S.cur, T.session.lvList().find((k) => k !== S.cur)]');
  await run(page, 'await t.vGo(arg)', to);
  assert.ok(await until(() => run(page, 'return S.cur === arg', to)), 'on the other level');
  await run(page, 'await t.vGo(arg)', from);
  assert.ok(await until(() => run(page, 'return S.cur === arg', from)), 'back again');
  await page.close();
  assert.deepEqual(R.problems, []);
});
