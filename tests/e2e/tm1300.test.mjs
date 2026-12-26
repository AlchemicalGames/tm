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
  assert.deepEqual(await run(page, MISSING), ['board.solidFor', 'board.tentOver', 'board.trapsUnder', 'board.wayOf', 'net.rsTo'], 'only what the DM’s table alone works out or sends is missing on a player’s page');
  assert.deepEqual(await run(dm, 'return [T.lent.net.role, typeof T.lent.game.dispatch, T.lent.net.RS === L.RS]'), ['dm', 'function', true]);
  assert.deepEqual(await run(page, 'return [T.lent.net.role === t.scr.ROLE, T.lent.game.dispatch, T.lent.net.RPS === L.RPS]'), [true, null, true]);
  assert.equal(await run(dm, 'const was = t.cam.panX; try { T.lent.camera.panX = was + 5; } catch { /* refused */ } return t.cam.panX === was'), true, 'a plug-in can’t move the camera by writing to it');

  // the clock and the turn ring reach the table through the contract, on both screens
  assert.ok(await until(() => run(dm, 'return t.scr.clockS !== undefined')), 'the game clock runs');
  assert.ok(await until(() => run(page, 'return t.scr.clockS !== undefined')), 'and on the player’s page');
  await run(dm, 't.cbStart(); t.cbInit(arg, 40); T.game.dispatch({ type: "beginTurns" })', tok);
  assert.ok(await until(() => run(dm, 'return t.scr.turnRing === arg', tok)), 'the ring is round whose turn it is');
  assert.ok(await until(() => run(page, 'return t.scr.turnRing === arg', tok)), 'and on the player’s page');

  // what the plug-ins offer: the Creatures panel's Act as, the sheet, Save session
  assert.deepEqual(await run(dm, 'return ["actAs", "fxClock", "npcSheet", "sessionSave"].filter((k) => typeof T.offered[k] !== "function")'), []);
  assert.equal(await run(dm, 'return T.offered.fxClock().combat'), true, 'an effect’s pop-up knows there is combat');
  await run(dm, 'await T.offered.actAs(arg)', tok);
  assert.ok(await until(() => dm.isVisible('#dnBar')), 'Act as opens the Action bar');
  assert.deepEqual(R.problems, []);
  await dm.context().close();
  await page.context().close();
});

test('a push on the DM’s table stops at solid rock, and the log says how far it went', async () => {
  const { dm } = await R.host();
  assert.ok(await until(() => run(dm, 'return !!(await T.fx.dnd.dmPlayNow())')), 'the DM’s part is loaded');
  const r = await run(dm, `const C = T.art.CELL; const [x, y] = [4, 4]; for (let i = 0; i < 6; i++) delete S.terrain[(x + i) + ',' + y]; S.terrain[(x + 2) + ',' + y] = 'solid';
    const at = (i) => ({ x: (x + i + 0.5) * C, y: (y + 0.5) * C });
    V.tokens.push({ id: 'a1', k: 'n', nm: 'Pusher', sz: 1, cond: [], lv: S.cur, ...at(0) }, { id: 'g1', k: 'm', nm: 'Goblin', mon: 'goblin', sz: 1, cond: [], lv: S.cur, ...at(1) });
    const M = await T.fx.dnd.dmPlayNow();
    M.startSave({ targets: ['g1'], a: 'con', dc: 99, why: 'Test push', from: 'a1', push: { from: 'a1', sq: 2 } });
    return { want: at(1).x, next: at(2).x };`);
  assert.ok(await until(() => dm.isVisible('#dnSaves [data-do="roll"]')), 'the save panel');
  await dm.click('#dnSaves [data-do="roll"]');
  assert.ok(await until(async () => /can’t be pushed that way/.test(await dm.textContent('#toast'))), 'right against the rock it stays');
  assert.equal(await run(dm, 'return t.tokById("g1").x'), r.want);
  // the rock one square further off: pushed 10 ft it goes 5
  await run(dm, `delete S.terrain['6,4']; S.terrain['7,4'] = 'solid'; const M = await T.fx.dnd.dmPlayNow();
    M.startSave({ targets: ['g1'], a: 'con', dc: 99, why: 'Test push again', from: 'a1', push: { from: 'a1', sq: 2 } });`);
  assert.ok(await until(() => dm.isVisible('#dnSaves [data-do="roll"]')));
  await dm.click('#dnSaves [data-do="roll"]');
  assert.ok(await until(() => run(dm, 'return t.tokById("g1").x !== arg', r.want)), 'pushed');
  assert.equal(await run(dm, 'return t.tokById("g1").x'), r.next, 'one square, then the rock');
  assert.ok(await until(() => run(dm, 'return T.fx.play.PL.log.some((e) => /pushed 5 ft/.test(JSON.stringify(e.text)))')), 'the log says 5 ft');
  assert.deepEqual(R.problems, []);
  await dm.context().close();
});
