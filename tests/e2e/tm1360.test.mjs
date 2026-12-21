// The DM table without v63: the Creatures panel, the toolbar's menus and the host for remote screens live in
// src/apps/table/dm/, handed in by the DM table's start; the old `vs` object is gone, and every screen reads the camera,
// the screen state, the sound and the rooms from their owners (cam, scr, snd, board).
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { run, startRig, until } from '../helpers/remote-rig.mjs';
import { barClick } from '../helpers/table-page.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
let R;
before(async () => {
  assert.ok(existsSync(REPO + 'dist/version.json'), 'dist/ is missing: run "npm run build" first');
  R = await startRig();
});
after(async () => {
  await R?.stop();
});

test('no vs anywhere; the DM’s panels and the host still work, and a player’s page has no way to them', async () => {
  const { dm, link } = await R.host();
  const { page } = await R.join('Aria', link);

  // the old shared object is gone on both screens; the owners are there instead
  const owners = 'return { vs: "vs" in t, cam: typeof t.cam.zoom, scr: typeof t.scr.ROLE, snd: typeof t.snd.SFX_ON, rooms: !!t.board.rooms }';
  const expected = { vs: false, cam: 'number', scr: 'string', snd: 'boolean', rooms: true };
  assert.deepEqual(await run(dm, owners), expected);
  assert.deepEqual(await run(page, owners), expected);

  // the host (dm/host.js) lets the player in and lists them
  assert.ok(await until(() => run(dm, 'return [...L.RS.pl.values()].some((p) => p.on && p.name === "Aria")')), 'the DM table sees Aria');

  // the Creatures panel and the toolbar's menus load from dm/ on first use
  await barClick(dm, '#tokBtn');
  await dm.waitForSelector('#tokPanel .ctTab');
  await dm.click('#mapMenuBtn');
  assert.ok(await until(() => dm.evaluate(() => [...document.querySelectorAll('#bar .mapM [role="menu"]')].some((m) => !m.hidden))), 'a toolbar menu opened');
  await dm.keyboard.press('Escape');

  // a player's page: opening the Creatures panel's renderer does nothing (it was never handed in)
  assert.equal(await run(page, 't.renderTokPanel(); return !!document.querySelector("#tokPanel .ctTab")'), false);

  // the Speed test's update counter lives on the screen state
  assert.ok(await until(() => run(page, 'return t.scr.netRx > 0')), 'the player’s page counts the updates it receives');

  assert.deepEqual(R.problems, []);
});
