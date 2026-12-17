// The plug-in contract in the real pages: the DM's table, a joined player's page and the TV lend the plug-ins everything
// the contract promises, and what the plug-ins offer works from the table's own buttons.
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

// every name a capability has that is undefined on this page
const MISSING = 'return Object.entries(T.lent).flatMap(([cap, o]) => Object.keys(o).filter((k) => o[k] === undefined).map((k) => cap + "." + k)).sort()';

test('the DM’s table and a player’s page lend what the contract says; a plug-in can’t write what it may only read', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Aria', link);
  assert.deepEqual(await run(dm, MISSING), ['camera.rpCentre', 'camera.rpGlide', 'ui.rpMode'], 'only a player’s own tools are missing on the DM’s table');
  assert.deepEqual(await run(page, MISSING), ['net.rsTo'], 'only the DM’s sending is missing on a player’s page');
  assert.deepEqual(await run(dm, 'return [T.lent.net.role, typeof T.lent.game.dispatch, T.lent.net.RS === L.RS]'), ['dm', 'function', true]);
  assert.deepEqual(await run(page, 'return [T.lent.net.role === t.vs.ROLE, T.lent.game.dispatch, T.lent.net.RPS === L.RPS]'), [true, null, true]);
  assert.equal(await run(dm, 'const was = t.vs.panX; try { T.lent.camera.panX = was + 5; } catch { /* refused */ } return t.vs.panX === was'), true, 'a plug-in can’t move the camera by writing to it');

  // the clock and the turn ring reach the table through the contract, on both screens
  assert.ok(await until(() => run(dm, 'return t.vs.clockS !== undefined')), 'the game clock runs');
  assert.ok(await until(() => run(page, 'return t.vs.clockS !== undefined')), 'and on the player’s page');
  await run(dm, 't.cbStart(); t.cbInit(arg, 20); T.game.dispatch({ type: "beginTurns" })', tok);
  assert.ok(await until(() => run(dm, 'return t.vs.turnRing === arg', tok)), 'the ring is round whose turn it is');
  assert.ok(await until(() => run(page, 'return t.vs.turnRing === arg', tok)), 'and on the player’s page');

  // what the plug-ins offer: the Creatures panel's Act as, the sheet, Save session
  assert.deepEqual(await run(dm, 'return ["actAs", "fxClock", "npcSheet", "sessionSave"].filter((k) => typeof T.offered[k] !== "function")'), []);
  assert.equal(await run(dm, 'return T.offered.fxClock().combat'), true, 'an effect’s pop-up knows there is combat');
  await run(dm, 'await T.offered.actAs(arg)', tok);
  assert.ok(await until(() => dm.isVisible('#dnBar')), 'Act as opens the Action bar');
  assert.deepEqual(R.problems, []);
  await dm.context().close();
  await page.context().close();
});
