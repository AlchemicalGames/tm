// TM1.42.9: a remote player's page makes its own animals, so they are there and moving with the DM's window frozen (as when
// it is minimised), zoomed right out or on another level. The DM's Wildlife switch still reaches every player.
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

const count = (page) => run(page, 'const W = T.fx.wildlife; return W ? W.WL.list.length : -1');
const where = (page) => run(page, 'return JSON.stringify(T.fx.wildlife.WL.list.map((c) => [c.id, Math.round(c.x), Math.round(c.y)]))');
/** Its animals go on moving: overhead ones always do, wherever this screen looks. */
const moving = async (page) => {
  const was = await where(page);
  return until(async () => (await count(page)) > 0 && (await where(page)) !== was);
};

test("a player's animals are their own: frozen, zoomed out or on another level, the DM's window makes no difference", async () => {
  const { dm, link } = await R.host();
  const { page } = await R.join('Aria', link);
  assert.ok(await until(async () => (await count(page)) > 0), 'the player page made animals');
  assert.ok(await moving(page), 'and they move');
  await run(dm, 't.cam.zoom = 0.1; t.draw()');
  assert.ok(await moving(page), 'the DM zoomed right out');
  // the DM goes down to the cellar; the player stays upstairs, animals and all
  assert.ok(await until(async () => { await run(dm, 't.vStep(-1)'); return (await run(dm, 'return S.cur')) === -1; }), 'the DM is in the cellar');
  assert.ok(await moving(page), 'the DM on another level');
  assert.equal(await run(page, 'return S.cur'), 0);
  // frozen: no frames, no timers, no messages (what a browser does to a minimised window, and more)
  const cdp = await dm.context().newCDPSession(dm);
  await cdp.send('Page.setWebLifecycleState', { state: 'frozen' });
  assert.ok(await moving(page), "the DM's window frozen");
  await cdp.send('Page.setWebLifecycleState', { state: 'active' });
  assert.deepEqual(R.problems, []);
});

test("the DM's Wildlife switch and How many reach players; one who joins while it is off gets none", async () => {
  const { dm, link } = await R.host();
  const { page } = await R.join('Bram', link);
  assert.ok(await until(async () => (await count(page)) > 0));
  await run(dm, 'T.fx.wildlife.wlToggle()');
  assert.ok(await until(async () => (await count(page)) === 0), 'off: gone from the player page');
  const { page: late } = await R.join('Cora', link);
  assert.equal(await count(late), -1, 'off: the wildlife code is not even fetched');
  await run(dm, 'T.fx.wildlife.wlToggle()');
  for (const p of [page, late]) assert.ok(await until(async () => (await count(p)) > 0), 'on again');
  await run(dm, 'const e = document.getElementById("wlAmt"); e.value = e.options[e.options.length - 1].value; e.onchange({ target: e })');
  const amt = await run(dm, 'return T.fx.wildlife.WL.amt');
  assert.ok(await until(async () => (await run(page, 'return T.fx.wildlife.WL.amt')) === amt), 'How many');
  assert.deepEqual(R.problems, []);
});
