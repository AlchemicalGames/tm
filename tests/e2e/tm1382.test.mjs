// Animals on players' pages (their own since TM1.42.9), only where the party can see on every screen, a player's own
// Animals switch in Settings, and no W shortcut. Made-up data only.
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

// Two birds flying over: one over cell 2,2, one over cell 6,6. With fog on and only 2,2 revealed, only the first is seen.
const SEEN = `
  const W = T.fx.wildlife, SV = T.scene.sceneVars, C = T.art.CELL;
  const bird = (id, cx, cy) => ({ id, k: 'bird', sp: 'sparrow', st: 'pass', L: 'h', x: (cx + 0.5) * C, y: (cy + 0.5) * C, a: 0, z: 3, ph: 0, vr: 0, sc: 1 });
  const fogWas = S.fogOn, revWas = SV.fogRev;
  S.fogOn = !!arg; SV.fogRev = new Set(['2,2']);
  const seen = [bird(9001, 2, 2), bird(9002, 6, 6)].map((c) => W.wlSeen(c));
  S.fogOn = fogWas; SV.fogRev = revWas;
  return seen;
`;
const count = (page) => run(page, 'const W = T.fx.wildlife; return W ? W.WL.list.length : -1');

test("a player's page has animals; none shown where the party can't see, on the DM's screen or a player's", async () => {
  const { dm, link } = await R.host();
  const { page } = await R.join('Aria', link);
  assert.ok(await until(async () => (await count(page)) > 0), 'the wildlife plug-in loaded on the player page and made its animals');
  for (const p of [dm, page]) {
    assert.deepEqual(await run(p, SEEN, false), [true, true], 'no fog: both birds can be seen');
    assert.deepEqual(await run(p, SEEN, true), [true, false], 'the bird in the fog is hidden');
  }
  assert.deepEqual(R.problems, []);
});

test("Settings → Animals Off hides them on that player's screen only, and is remembered", async () => {
  const { dm, link } = await R.host();
  const { page } = await R.join('Bram', link);
  assert.ok(await until(async () => (await count(page)) > 0));
  await page.click('#hudBtns [data-p="set"]');
  await page.click('[data-anim="0"]');
  assert.equal(await page.evaluate(() => localStorage.getItem('tm1:animalsHere')), '0');
  assert.ok(await page.$eval('[data-anim="0"]', (b) => b.classList.contains('on')), 'Off is shown as chosen');
  assert.ok(await until(async () => (await count(page)) === 0), 'none on this screen');
  assert.equal(await run(dm, 'return T.fx.wildlife.WL.on'), true, "the DM's are untouched");
  await page.click('[data-anim="1"]');
  assert.equal(await page.evaluate(() => localStorage.getItem('tm1:animalsHere')), '1');
  assert.ok(await until(async () => (await count(page)) > 0), 'back on: they show again');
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
