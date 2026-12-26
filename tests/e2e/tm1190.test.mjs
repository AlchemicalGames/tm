// TM1.19.0: the DM table's Speed test (and the work it counts, which must stay under a recorded baseline: the test browser
// draws in software, so times mean nothing here), deaths by creature type with the remains as the token, a character
// knocked down and back up, the Dash trail, the grapple rope's let-go, the common items row and ammunition shown as ∞.
// Made-up data only.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serveFolder } from '../../tools/serve.mjs';
import { openTable } from '../helpers/table-page.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
// TM1.19.0 baseline for the scripted 20 s run on the test map at 1280 × 800 (layers and tile worker forced): what one run
// did, with room. A change that makes panning or zooming do more work than this fails here before it ships.
// Measured 2026-12-11: 41 tiles, 6–9 whole redraws, 8–12 pan margins (it varies a little with timing).
const WORK_MAX = { tiles: 80, full: 20, margins: 30 };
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
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 120))) {
    try {
      if (await f()) return true;
    } catch {
      // still loading
    }
  }
  return false;
};
const run = (page, body, arg) => page.evaluate(async ([src, a]) => {
  const T = await window.tmTable;
  const dm = await T.fx.dnd.loadDm();
  return new (async () => {}).constructor('T', 't', 'V', 'S', 'dm', 'arg', src)(T, T.table, T.table.V, T.scene.mapScene, dm, a);
}, [body, arg]);
const played = (page) => run(page, 'const f = await T.fx.play.fx(); return (await f.animState()).played.map((p) => p.recipe)');

test('TM1.19.0 (B): Settings → Speed test runs the 20 s pan and zoom and shows the frame times and the work done', async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, bypassCSP: true });
  await context.addInitScript("try{localStorage.setItem('tm1:layers','1');localStorage.setItem('tm1:tileWorker','1');}catch(e){}");
  const { page, problems, app } = await openTable(browser, server.url, { context });
  await app.open();
  await app.settled();
  await page.evaluate(() => document.getElementById('speedRun').click());
  assert.ok(await until(() => page.evaluate(() => /frames in the 20 s run/.test(document.getElementById('speedOut').textContent)), 60000), 'the result shows: ' + await page.evaluate(() => document.getElementById('speedProg').textContent));
  const text = await page.evaluate(() => document.getElementById('speedOut').textContent);
  for (const words of ['Median frame', '95th percentile', 'Worst frame', 'Over budget at 30 fps', 'Over budget at 60 fps', 'Slowest frames']) assert.ok(text.includes(words), words);
  const [tiles, full, margins] = /(\d+) tiles started · (\d+) whole redraws · (\d+) pan margins/.exec(text).slice(1).map(Number);
  console.log(`speed test work: ${tiles} tiles, ${full} whole redraws, ${margins} pan margins`);
  assert.ok(tiles <= WORK_MAX.tiles && full <= WORK_MAX.full && margins <= WORK_MAX.margins, `more work than the baseline: ${text}`);
  assert.ok(full > 0, 'the camera did move');
  assert.equal(await run(page, 'return T.parts.FP.rec'), null, 'nothing kept afterwards');
  assert.deepEqual(problems, []);
  await context.close();
});

test('TM1.19.0 (C, A1, A2): deaths by kind, the remains stay the token, down and up, the Dash trail and letting go', async () => {
  const own = await browser.newContext({ viewport: { width: 1280, height: 800 }, bypassCSP: true });
  const { context, page, problems, app } = await openTable(browser, server.url, { context: own });
  await app.open();
  await app.settled();
  assert.ok(await until(() => run(page, 'return !!t.MONSTERS.data')), 'the monster data');
  await run(page, `for (const [id, nm, x] of [['m1', 'Skeleton', 225], ['m2', 'Wolf', 275], ['m3', 'Gray Ooze', 325]]) V.tokens.push({ id, k: 'm', nm, hp: 5, hpMax: 10, sz: 1, cond: [], lv: S.cur, x, y: 225 });
    V.tokens.push({ id: 'p1', k: 'p', nm: 'Test Fighter', hp: 12, hpMax: 12, sz: 1, cond: [], lv: S.cur, x: 175, y: 275 }); t.tokChanged(); t.draw();`);
  await page.waitForTimeout(400);
  await run(page, "for (const id of ['m1', 'm2', 'm3']) t.tokSetHp0(t.tokById(id), 0); t.draw();");
  const kinds = await run(page, "return ['m1', 'm2', 'm3'].map((id) => t.tokById(id).dk)");
  assert.equal(kinds[0], 'undead');
  assert.equal(kinds[1], 'flesh');
  assert.equal(kinds[2], 'ooze');
  assert.ok(await until(async () => (await played(page)).includes('death.undead')), 'the skeleton crumbles: ' + JSON.stringify(await played(page)));
  assert.ok((await played(page)).includes('death.flesh'), 'the wolf collapses');
  // the remains are the token: healed above 0 it rises
  await run(page, "t.tokSetHp0(t.tokById('m1'), 6); t.draw();");
  assert.ok(await until(async () => (await played(page)).includes('death.rise')), 'it rises');
  assert.equal(await run(page, "return (t.tokById('m1').cond || []).includes('dead')"), false);
  // a character at 0 HP is knocked down, then gets back up
  await run(page, "dm.setCharHp(t.tokById('p1'), 0); t.tokChanged(); t.draw();");
  assert.equal(await run(page, "return t.tokById('p1').dn"), 1);
  assert.ok(await until(async () => (await played(page)).includes('death.down')), 'down');
  await run(page, "dm.setCharHp(t.tokById('p1'), 5); t.tokChanged(); t.draw();");
  assert.ok(await until(async () => (await played(page)).includes('death.up')), 'up again');
  // Dash: the trail plays on a move while the marker is on
  await run(page, "const p = t.tokById('p1'); p.cond = [...p.cond, 'dashing']; t.draw();");
  await page.waitForTimeout(200);
  await run(page, "const p = t.tokById('p1'); p.x += 100; t.tokChanged(); t.draw();");
  assert.ok(await until(async () => (await played(page)).includes('move.dash')), 'the dash trail');
  // a grapple: letting go ends it and puts the held creature back
  await run(page, "V.tokens.push({ id: 'g1', k: 'm', nm: 'Goblin', hp: 7, hpMax: 7, sz: 1, cond: ['grappled'], gb: 'p1', lv: S.cur, x: t.tokById('p1').x + 50, y: t.tokById('p1').y }); t.tokChanged(); t.draw();");
  const was = await run(page, "return t.tokById('g1').x");
  await run(page, 'await T.fx.dnd.startDmPlay()'); // the DM's play part (remote play starts it)
  await run(page, "const p = t.tokById('p1'); const w = { x: p.x, y: p.y, lv: p.lv }; p.x += 50; for (const h of dm.hooks.moved) h(p, w, T.lent.board.wayOf(p, w));");
  assert.ok(await until(() => page.evaluate(() => /is holding Goblin/.test(document.body.textContent))), 'the DM is asked: drag or let go ' + JSON.stringify(await run(page, "const g = t.tokById('g1'); return [g.x, g.gb, g.cond, t.tokById('p1').x, !!document.getElementById('dnActs'), (document.getElementById('dnActs') || {}).outerHTML]")));
  await page.evaluate(() => [...document.querySelectorAll('[data-g="go"]')].at(-1).click());
  assert.ok(await until(() => run(page, "const g = t.tokById('g1'); return !g.gb && !(g.cond || []).includes('grappled')")), 'let go: the grapple ends');
  assert.equal(await run(page, "return t.tokById('g1').x"), was, 'and the goblin stays where it was');
  assert.deepEqual(problems, []);
  await context.close();
});
