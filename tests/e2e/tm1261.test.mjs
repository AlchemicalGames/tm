// TM1.26.1 (tm-maps project-docs/tm1/refactor-plan.md, smoother play 2): preparing the map before play. The loading bar
// on the DM table, the TV and a player's page; every tile of the level drawn before play; the zoom steps round it drawn
// while the camera is still and taken up by a zoom without new tiles; the setting, off by default in this test browser.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { startRig, until, run } from '../helpers/remote-rig.mjs';
import { openTable } from '../helpers/table-page.mjs';
import { TABLE_INIT } from '../helpers/table-sessions.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
// prepare on, and every step the bar shows kept in order (the bar may come and go between two checks)
const PREP_ON = `localStorage.setItem('tm1:prepare', '1');
window.__prep = []; setInterval(() => { const s = document.body && document.body.dataset.prep; if (s && window.__prep.at(-1) !== s) window.__prep.push(s); }, 10);`;
let R;
before(async () => {
  assert.ok(existsSync(REPO + 'dist/version.json'), 'dist/ is missing: run "npm run build" first');
  R = await startRig();
});
after(async () => R?.stop());

const barDone = (page) => until(() => page.evaluate(() => !!window.tmPrep && (window.__prep || []).length > 0 && (!document.getElementById('prep') || document.getElementById('prep').hidden)), 60000);
const wheel = (page, notches) => page.evaluate((n) => {
  const v = document.getElementById('view');
  for (let i = 0; i < Math.abs(n); i++) v.dispatchEvent(new WheelEvent('wheel', { deltaY: n < 0 ? -120 : 120, clientX: 640, clientY: 400, bubbles: true, cancelable: true }));
}, notches);

test('the DM table and a player: the loading bar shows the steps; the zoom steps are drawn while still and a zoom uses them', async () => {
  const { dm, link } = await R.host({ init: PREP_ON });
  assert.ok(await barDone(dm), 'the DM bar ran and closed');
  assert.ok((await dm.evaluate(() => window.__prep)).includes('Drawing the overview'));
  // zoom in until the map needs tiles: the whole level is drawn, then a zoom step either side
  await wheel(dm, -4);
  assert.ok(await until(() => run(dm, `const all = [...t.VC.tiles.values()]; return t.useTiles() && all.length > 0 && all.every((x) => x.stage >= 3)`), 60000), 'the level at this zoom');
  assert.ok(await until(() => dm.evaluate(() => window.tmPrep.prepStats().stored.some((s) => s.tiles > 0)), 90000), 'a zoom step was prepared');
  const stats = await dm.evaluate(() => window.tmPrep.prepStats());
  assert.ok(stats.bytes <= stats.budget, 'within the memory budget');
  // back out four notches: the zoom finds the overview or a stored step, so it starts no tile of its own
  const made = await run(dm, 'return t.VC.made');
  await wheel(dm, 4);
  await until(() => run(dm, 'return !t.VC.job'), 5000);
  await new Promise((done) => setTimeout(done, 600));
  assert.equal(await run(dm, 'return t.VC.made'), made, 'no new tiles for a prepared zoom');

  const { page } = await R.join('Ana', link, { init: PREP_ON });
  assert.ok(await barDone(page), 'the player bar ran and closed');
  assert.ok((await page.evaluate(() => window.__prep)).includes('Drawing the overview'));
  assert.deepEqual(R.problems, []);
});

test('off by default in a test browser; Settings → Speed has the tick box and a player has the Prepare row', async () => {
  const { dm, link } = await R.host();
  assert.equal(await dm.evaluate(() => window.tmPrep), undefined, 'nothing loads with it off');
  assert.equal(await dm.isChecked('#prepChk'), false);
  await dm.evaluate(() => {
    const box = document.getElementById('prepChk');
    box.checked = true;
    box.dispatchEvent(new Event('change'));
  });
  assert.equal(await dm.evaluate(() => localStorage.getItem('tm1:prepare')), '1');
  const { page } = await R.join('Bo', link);
  await page.click('#hudBtns [data-p="set"]');
  await page.click('[data-prep="1"]');
  assert.equal(await page.evaluate(() => localStorage.getItem('tm1:prepare')), '1');
  assert.equal(await page.evaluate(() => document.querySelector('[data-prep="1"]').classList.contains('on')), true);
  assert.deepEqual(R.problems, []);
});

test('the TV shows the loading bar too, without a Skip button', async () => {
  const context = await R.browser.newContext({ viewport: { width: 1280, height: 720 } });
  await context.addInitScript(TABLE_INIT + PREP_ON);
  const { page: tv } = await openTable(R.browser, R.server.url, { page: 'tv', context });
  const { app } = await openTable(R.browser, R.server.url, { context });
  await app.open();
  assert.ok(await barDone(tv), 'the TV bar ran and closed');
  assert.equal(await tv.evaluate(() => !!document.getElementById('prepSkip')), false);
  await context.close();
});
