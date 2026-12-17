// HP, conditions and turns change in one place on the DM's table (apps/table/game-coordinator.js): with a real joined
// player, a message delivered twice is carried out once, and what changed reaches their page.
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

// the player's page sends, and the "network" delivers every message twice
const TWICE = `const c = L.RPS.conn; const send = c.send.bind(c); window.sentIds = [];
  c.send = (m) => { if (m.cid) window.sentIds.push(m.cid); send(m); send(m); };`;

test('a message delivered twice is carried out once: healing, damage from a roll, ending a turn', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Aria', link);
  assert.ok(await until(() => run(dm, 'return !!(await T.fx.dnd.dmPlayNow()) && !!(await t.srdLoad(), t.MONSTERS.data)')), 'the DM’s part is loaded');
  await run(dm, `const D = await T.fx.dnd.loadDm(); window.rolls = []; D.hooks.roll.push((r) => (window.rolls.push(r.label), false));
    const me = t.tokById(arg); T.game.dispatch({ type: 'setStats', tokenId: arg, stats: { hp: 5, hpMax: 30 } });
    V.tokens.push({ id: 'g1', k: 'm', nm: 'Goblin', mon: 'goblin', sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x + 60, y: me.y, hp: 20, hpMax: 20 }); t.tokChanged();`, tok);
  await run(page, TWICE);

  await run(page, 'L.rpSend({ t: "act", k: "heal", id: arg, n: 7 })', tok);
  assert.ok(await until(() => run(dm, 'return t.tokById(arg).hp > 5', tok)), 'healed');
  await run(page, 'L.rpSend({ t: "act", k: "cond", id: "g1", c: "prone", on: 1 })');
  assert.ok(await until(() => run(dm, 'return t.tokById("g1").cond.includes("prone")')), 'a later message came through, so the copies did too');
  assert.equal(await run(dm, 'return t.tokById(arg).hp', tok), 12, 'healed once');
  assert.ok(await until(() => run(page, 'return (V.tokens.find((x) => x.id === "g1").cond || []).includes("prone")')), 'the player sees the goblin prone');

  await run(page, 'L.rpSend({ t: "roll", rid: "r1", dice: [6], label: "Mace: damage", to: "g1" })');
  await run(page, 'L.rpSend({ t: "roll", rid: "r2", dice: [20], label: "Perception check" })');
  assert.ok(await until(() => run(dm, 'return window.rolls.includes("Perception check")')), 'both rolls arrived');
  assert.deepEqual(await run(dm, 'return window.rolls'), ['Mace: damage', 'Perception check'], 'each roll counts once, so its damage is offered once');

  // two of the player's turns in a row would both end if the copy counted
  await run(dm, 't.cbStart(); t.cbInit(arg, 60); t.cbInsert({ id: arg, init: 60, tb: -1 }); T.game.dispatch({ type: "nextTurn" }); for (let i = 0; i < 3 && t.CB.pos; i++) t.cbNext()', tok);
  const at = () => run(dm, 'return { pos: t.CB.pos, round: t.CB.round, ord: t.CB.ord.map((e) => e.id) }');
  const first = await at();
  assert.deepEqual([first.pos, first.ord], [0, [tok, tok, 'g1']]);
  await run(page, 'L.rpSend({ t: "endturn" })');
  assert.ok(await until(async () => (await at()).pos !== 0), 'the turn ended');
  await run(page, 'L.rpSend({ t: "act", k: "cond", id: "g1", c: "prone", on: 0 })');
  assert.ok(await until(() => run(dm, 'return !t.tokById("g1").cond.includes("prone")')));
  assert.equal((await at()).pos, 1, 'one turn ended, not two');
  const ids = await run(page, 'return window.sentIds');
  assert.ok(ids.length >= 6 && new Set(ids).size === ids.length, 'every request has its own id');
  assert.deepEqual(R.problems, []);
  await dm.context().close();
  await page.context().close();
});

test('damage, healing and the token menu on the DM’s table: blood, death, rising, conditions and max HP', async () => {
  const { dm } = await R.host();
  assert.ok(await until(() => run(dm, 'return !!(await T.fx.dnd.dmPlayNow()) && !!(await t.srdLoad(), t.MONSTERS.data)')));
  await run(dm, `V.tokens.push({ id: 'g1', k: 'm', nm: 'Goblin', mon: 'goblin', sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: 125, y: 125, hp: 20, hpMax: 20 }); t.tokChanged();
    const D = await T.fx.dnd.loadDm(); D.damage(t.tokById('g1'), 12);`);
  const g = () => run(dm, 'const x = t.tokById("g1"); return { hp: x.hp, hpMax: x.hpMax, cond: x.cond, dk: x.dk, gore: JSON.stringify(V.gore || []).length }');
  const hurt = await g();
  assert.equal(hurt.hp, 8);
  await run(dm, '(await T.fx.dnd.loadDm()).damage(t.tokById("g1"), 12)');
  const dead = await g();
  assert.deepEqual([dead.hp, dead.cond, dead.dk], [0, ['dead'], 'flesh']);
  assert.match(await dm.textContent('#toast'), /Goblin is dead/);
  await run(dm, 't.showTokMenu(t.tokById("g1"), 300, 300)');
  await dm.click('#tokMenu .hpHeal[title="Heal 5"]');
  assert.deepEqual([(await g()).hp, (await g()).cond], [5, []], 'healed above 0 it rises');
  await dm.click('#tokMenu .chips button:has-text("Prone")');
  assert.deepEqual((await g()).cond, ['prone']);
  await dm.click('#tokMenu .chips button:has-text("Prone")');
  assert.deepEqual((await g()).cond, []);
  await dm.fill('#tokMenu input[aria-label="Max HP"]', '3');
  await dm.press('#tokMenu input[aria-label="Max HP"]', 'Enter');
  assert.deepEqual([(await g()).hp, (await g()).hpMax], [3, 3]);
  assert.deepEqual(R.problems, []);
  await dm.context().close();
});
