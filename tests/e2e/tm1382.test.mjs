// Players see the DM's animals (drawn as the TV draws them, never a simulation of their own), only where the party can
// see on every screen, a player's own Animals switch in Settings, and no W shortcut. Made-up data only.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { startRig, run, until } from '../helpers/remote-rig.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
let R;
before(async () => {
  assert.ok(existsSync(REPO + 'dist/version.json'), 'dist/ is missing: run "npm run build" first');
  R = await startRig();
});
after(async () => {
  await R?.stop();
});

// Two birds flying over (always "moving", so always sent): one over cell 2,2, one over cell 6,6. With fog on and only
// 2,2 revealed, only the first may leave the DM's window. The DM's own animals are stopped so only these are sent.
const SEND = `
  const W = T.fx.wildlife, SV = T.scene.sceneVars, C = T.art.CELL;
  W.WL.on = false; W.WL.sig = ''; // stopped, with nothing left to clear (that would send an empty list)
  const bird = (id, cx, cy) => ({ id, k: 'bird', sp: 'sparrow', st: 'pass', L: 'h', x: (cx + 0.5) * C, y: (cy + 0.5) * C, a: 0, z: 3, ph: 0, vr: 0, sc: 1 });
  const fogWas = S.fogOn, revWas = SV.fogRev;
  S.fogOn = !!arg; SV.fogRev = new Set(['2,2']);
  W.WL.list = [bird(9001, 2, 2), bird(9002, 6, 6)];
  const seen = W.WL.list.map((c) => W.wlSeen(c));
  W.wlSendTv(performance.now(), true);
  S.fogOn = fogWas; SV.fogRev = revWas; W.WL.list = [];
  return seen;
`;
const rxIds = (page) => run(page, 'const W = T.fx.wildlife; return W ? [...W.WL.rx.keys()].sort() : []');

test("a player's page draws the DM's animals and runs none of its own; none where the party can't see", async () => {
  const { dm, link } = await R.host();
  const { page } = await R.join('Aria', link);
  assert.deepEqual(await run(dm, SEND, false), [true, true], 'no fog: both birds can be seen');
  assert.ok(await until(async () => (await rxIds(page)).length === 2), 'the wildlife plug-in loaded on the player page and got both');
  const own = await run(page, 'const W = T.fx.wildlife; return { list: W.WL.list.length, drawn: W.wlTvList(performance.now()).length }');
  assert.equal(own.list, 0, 'the player page runs no animals of its own');
  assert.equal(own.drawn, 2, 'it draws the two it was sent');
  // fog on, only cell 2,2 revealed: the bird over 6,6 is hidden on the DM's screen too, and never sent
  assert.deepEqual(await run(dm, SEND, true), [true, false], 'the DM screen hides the bird in the fog');
  assert.ok(await until(async () => JSON.stringify(await rxIds(page)) === '[9001]'), `only the visible bird reaches the player: ${await rxIds(page)}`);
  assert.deepEqual(R.problems, []);
});

test("Settings → Animals Off hides them on that player's screen only, and is remembered", async () => {
  const { dm, link } = await R.host();
  const { page } = await R.join('Bram', link);
  await run(dm, SEND, false);
  assert.ok(await until(async () => (await rxIds(page)).length === 2));
  await page.click('#hudBtns [data-p="set"]');
  await page.click('[data-anim="0"]');
  assert.equal(await page.evaluate(() => localStorage.getItem('tm1:animalsHere')), '0');
  assert.ok(await page.$eval('[data-anim="0"]', (b) => b.classList.contains('on')), 'Off is shown as chosen');
  await run(dm, SEND, false);
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await run(page, 'V.loaded && t.draw()');
  assert.ok(await until(async () => (await rxIds(page)).length === 0), 'nothing kept to draw on this screen');
  await page.click('[data-anim="1"]');
  assert.equal(await page.evaluate(() => localStorage.getItem('tm1:animalsHere')), '1');
  await run(dm, SEND, false);
  assert.ok(await until(async () => (await rxIds(page)).length === 2), 'back on: they show again');
  assert.deepEqual(R.problems, []);
});

test('W no longer turns the wildlife on or off; the switch is in Settings → World', async () => {
  const { dm } = await R.host();
  const was = await run(dm, 'return T.fx.wildlife.WL.on');
  await dm.mouse.move(400, 400);
  await dm.keyboard.press('w');
  assert.equal(await run(dm, 'return T.fx.wildlife.WL.on'), was);
  assert.equal(await dm.evaluate(() => /\bW\b/.test(document.querySelector('#gridPanel [data-gs="world"] h2').textContent)), false);
});
