// TM1.26.0 (tm-maps project-docs/tm1/refactor-plan.md, smoother play 1): no glass blur on the play screens, the
// Speed test's Run benchmark button, and the warm-up that readies the effects and the roll stage after a map opens.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { startRig, until } from '../helpers/remote-rig.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
let R;
before(async () => {
  assert.ok(existsSync(REPO + 'dist/version.json'), 'dist/ is missing: run "npm run build" first');
  R = await startRig();
});
after(async () => R?.stop());

/** Every element on the page whose computed backdrop-filter isn't "none". */
const blurred = (page) => page.evaluate(() => [...document.querySelectorAll('*')].filter((e) => getComputedStyle(e).backdropFilter !== 'none').map((e) => e.id || e.className));

test('the DM table and a player: no glass blur; the effects and the roll stage are ready soon after the map opens', async () => {
  const { dm, link } = await R.host();
  const { page } = await R.join('Ana', link);
  assert.deepEqual(await blurred(dm), [], 'the DM table');
  assert.deepEqual(await blurred(page), [], 'the player page');
  for (const [who, p] of [['DM', dm], ['player', page]]) {
    assert.ok(await until(() => p.evaluate(() => !!document.getElementById('plStage') && !!document.getElementById('plAnim')), 12000), `${who}: warmed up`);
  }
  assert.deepEqual(R.problems, []);
});

test('Settings → Speed has Run benchmark; Copy report stays hidden until there is a report', async () => {
  const { dm } = await R.host();
  assert.equal(await dm.getAttribute('#benchRun', 'title').then((t) => /Goblin Cave/.test(t) && /Redcliff/.test(t)), true);
  assert.equal(await dm.isHidden('#benchCopy'), true, 'nothing to copy yet');
  assert.deepEqual(R.problems, []);
});
