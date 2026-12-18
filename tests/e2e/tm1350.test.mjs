// A remote player's page runs its own app (src/apps/player/). Its connection drops in the middle of the player's turn:
// it reconnects by itself, takes a fresh snapshot, and carries on. Nothing sent before the drop is sent again, a request
// made while it is down is not sent (and the player is told), and nothing is carried out twice.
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

// every request the player's page puts on the wire, by its id
const COUNT = `window.sentIds = []; const wrap = (c) => { if (!c || c.counted) return; c.counted = true; const send = c.send.bind(c);
  c.send = (m) => { if (m && m.cid) window.sentIds.push(m.cid); send(m); }; };
  wrap(L.RPS.conn); window.wrapTimer = setInterval(() => wrap(L.RPS.conn), 50);`;

test('a player dropped and restored mid-turn carries on without duplicate actions', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Aria', link);
  assert.ok(await until(() => run(page, 'return typeof T.remote.rpBoot === "function" && !document.querySelector("script[src*=\'apps/table/main\']")')), 'the player’s own app');
  await run(dm, `const me = t.tokById(arg); T.game.dispatch({ type: 'setStats', tokenId: arg, stats: { hp: 5, hpMax: 30 } });
    V.tokens.push({ id: 'g1', k: 'm', nm: 'Goblin', mon: 'goblin', sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x + 60, y: me.y, hp: 20, hpMax: 20 }); t.tokChanged();
    t.cbStart(); t.cbInit(arg, 60); t.cbInsert({ id: arg, init: 60, tb: -1 }); T.game.dispatch({ type: "nextTurn" }); for (let i = 0; i < 3 && t.CB.pos; i++) t.cbNext()`, tok);
  const at = () => run(dm, 'return { pos: t.CB.pos, round: t.CB.round }');
  const start = await at();
  assert.equal(start.pos, 0, 'Aria’s turn');
  await run(page, COUNT);

  // a request before the drop is carried out once
  await run(page, 'L.rpSend({ t: "act", k: "heal", id: arg, n: 7 })', tok);
  assert.ok(await until(() => run(dm, 'return t.tokById(arg).hp === 12', tok)), 'healed before the drop');

  // the connection drops
  await run(page, 'L.RPS.conn.close()');
  assert.ok(await until(() => run(page, 'return L.RPS.dropped === true')), 'the page knows it dropped');
  const sentWhileDown = await run(page, 'return L.rpSend({ t: "endturn" })');
  assert.equal(sentWhileDown, false, 'a request made while down is not sent');
  assert.match(await page.textContent('#toast'), /Not sent/);
  // the DM's table changes something while the player is away
  await run(dm, 'T.game.dispatch({ type: "addCondition", tokenId: "g1", cond: "prone" })');

  // it comes back by itself, with a fresh snapshot
  assert.ok(await until(() => run(page, 'return L.RPS.dropped === false && !!(L.RPS.conn && L.RPS.conn.open)'), 30000), 'reconnected');
  assert.ok(await until(() => run(page, 'return (V.tokens.find((x) => x.id === "g1").cond || []).includes("prone")')), 'the fresh snapshot shows what changed while away');
  assert.ok(await until(() => run(page, 'return /Back at the table/.test(document.getElementById("toast").textContent)')), 'the player is told');
  assert.deepEqual(await at(), start, 'still Aria’s turn: the end-turn tried while down never happened');
  assert.equal(await run(dm, 'return t.tokById(arg).hp', tok), 12, 'the heal sent before the drop was not carried out again');

  // carries on: one end-turn ends one turn
  await run(page, 'L.rpSend({ t: "endturn" })');
  assert.ok(await until(async () => (await at()).pos !== 0), 'the turn ended');
  await run(page, 'L.rpSend({ t: "act", k: "cond", id: "g1", c: "prone", on: 0 })');
  assert.ok(await until(() => run(dm, 'return !t.tokById("g1").cond.includes("prone")')), 'a later request came through');
  assert.equal((await at()).pos, 1, 'one turn ended, not two');
  const ids = await run(page, 'clearInterval(window.wrapTimer); return window.sentIds');
  assert.ok(ids.length >= 3 && new Set(ids).size === ids.length, 'no request went out twice');
  assert.deepEqual(R.problems, []);
  await dm.context().close();
  await page.context().close();
});
