// TM1.39.1, life and death, on the DM's table with a player beside it: a save nobody rolls while paralyzed (and Roll
// anyway), a spell that ends with its caster at 0 HP, the dead staying dead, exhaustion's levels from the token menu to
// the player's bar, and an attack whose advantage and disadvantage cancel out.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startRig, run, until, myTurn } from '../helpers/remote-rig.mjs';
import { cleanCharacter } from '../../src/rules/character.js';

let R;
before(async () => { R = await startRig(); });
after(async () => { await R?.stop(); });

const FIGHTER = cleanCharacter({ nm: 'Brakk', cls: 'Fighter 2', lvl: 2, hp: 20, speed: 30, ab: { str: 16, dex: 14 }, atk: [{ n: 'Longsword', hit: 5, dmg: '1d8+3 slashing' }] });
const tokenOf = (page, id) => run(page, 'return JSON.parse(JSON.stringify(t.tokById(arg)))', id);
const setCond = (dm, id, c, on = 1) => run(dm, 'const m = await T.fx.dnd.dmPlayNow(); m.setCond(t.tokById(arg[0]), arg[1], arg[2], null)', [id, c, on]);
const hurt = (dm, id, n) => run(dm, 'const D = await T.fx.dnd.loadDm(); D.damage(t.tokById(arg[0]), arg[1], { who: { id: "dm", nm: "DM" }, label: "Test: damage" })', [id, n]);
const rounds = (dm) => run(dm, 'const m = await T.fx.dnd.dmPlayNow(); return JSON.parse(JSON.stringify(m.saveRounds().map((r) => ({ why: r.why, rows: r.rows }))))');

async function table() {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Brakk', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', FIGHTER);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  assert.ok(await until(() => run(dm, 'return !!(await T.fx.dnd.dmPlayNow())')));
  await run(dm, `const me = t.tokById(arg); V.tokens.push({ id: 'g1', k: 'm', nm: 'Goblin 3', mon: 'goblin', sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x + 60, y: me.y, hp: 40, hpMax: 40 }); t.tokChanged(); await t.srdLoad()`, tok);
  return { dm, page, tok };
}

test('paralyzed: the save fails with no roll, and the DM can let it roll', async () => {
  const { dm, page, tok } = await table();
  await setCond(dm, 'g1', 'paralyzed');
  await run(dm, 'const m = await T.fx.dnd.dmPlayNow(); m.startSave({ targets: ["g1"], a: "dex", dc: 5, why: "Test: slippery", cond: "prone" })');
  assert.ok(await until(async () => (await tokenOf(dm, 'g1')).cond.includes('prone')), 'the failure lands');
  assert.match(await dm.textContent('#dnSaves .sr'), /paralyzed.*failed/);
  await dm.click('#dnSaves [data-do="anyway"]');
  assert.equal((await tokenOf(dm, 'g1')).cond.includes('prone'), false, 'taken back');
  await dm.click('#dnSaves [data-do="roll"]');
  assert.ok(await until(async () => (await rounds(dm)).some((r) => r.rows[0].total !== null)), 'it rolls after all');

  // a player who is stunned gets no pop-up for a Dexterity save, but does for a Wisdom one
  await setCond(dm, tok, 'stunned');
  await run(dm, 'const m = await T.fx.dnd.dmPlayNow(); m.startSave({ targets: [arg], a: "dex", dc: 12, why: "Test: dodge it" }); m.startSave({ targets: [arg], a: "wis", dc: 12, why: "Test: resist it" })', tok);
  await page.locator('.dnSaveP:has-text("Test: resist it")').waitFor();
  assert.equal(await page.locator('.dnSaveP:has-text("Test: dodge it")').count(), 0);
  assert.deepEqual(R.problems, []);
  await page.close();
  await dm.close();
});

test('0 HP ends the spell with no save; a stable character falls again; the dead stay dead until the DM says so', async () => {
  const { dm, page, tok } = await table();
  await run(dm, 'const m = await T.fx.dnd.dmPlayNow(); m.concStart(t.tokById(arg), "Bless")', tok);
  await hurt(dm, tok, 5);
  assert.ok(await until(async () => (await rounds(dm)).some((r) => /concentration/.test(r.why))), 'a wound asks for the save');
  assert.ok((await tokenOf(dm, tok)).cond.includes('concentrating'));
  const asked = (await rounds(dm)).length;
  await hurt(dm, tok, 16);
  let me = await tokenOf(dm, tok);
  assert.deepEqual([me.hp, me.cond.includes('concentrating'), me.cond.includes('prone'), 'ccId' in me], [0, false, true, false]);
  assert.equal((await rounds(dm)).length, asked, 'no save when it drops');

  await run(dm, 'const D = await T.fx.dnd.loadDm(); const q = t.tokById(arg); D.applySheet(q, { ...q.sh, ds: [3, 0] })', tok);
  await hurt(dm, tok, 1);
  assert.deepEqual((await tokenOf(dm, tok)).sh.ds, [0, 1]);

  await setCond(dm, tok, 'dead');
  await run(dm, 'const m = await T.fx.dnd.dmPlayNow(); m.healTok(t.tokById(arg), 8, null)', tok);
  me = await tokenOf(dm, tok);
  assert.deepEqual([me.hp, me.cond.includes('dead')], [0, true], 'healing the dead does nothing');
  await run(dm, 't.showTokMenu(t.tokById(arg), 400, 200)', tok);
  await dm.click('#tokMenu .chips button:text-is("Dead")');
  me = await tokenOf(dm, tok);
  assert.deepEqual([me.cond.includes('dead'), me.cond.includes('unconscious'), me.sh.ds], [false, true, [0, 0]]);
  await run(dm, 'const m = await T.fx.dnd.dmPlayNow(); m.healTok(t.tokById(arg), 8, null)', tok);
  assert.equal((await tokenOf(dm, tok)).hp, 8);
  assert.deepEqual(R.problems, []);
  await page.close();
  await dm.close();
});

test('exhaustion: levels from the token menu reach the player’s bar; a poisoned attacker against Faerie Fire rolls straight', async () => {
  const { dm, page, tok } = await table();
  await run(dm, 't.showTokMenu(t.tokById(arg), 400, 120)', tok);
  await dm.click('#tokMenu .chips button:text-is("Exhaustion")');
  await dm.click('#tokMenu .chips button:text-is("Exhaustion 1")');
  assert.ok(await until(() => page.isVisible('#dnFx [aria-label="Exhaustion 2"]')), 'the player sees the level');
  assert.ok(await until(async () => /15 ft/.test(await page.textContent('#dnBar .mv'))), 'half the speed');
  for (const n of [2, 3]) await dm.click(`#tokMenu .chips button:text-is("Exhaustion ${n}")`);
  let me = await tokenOf(dm, tok);
  assert.deepEqual([me.exh, me.hpMax, me.hp], [4, 10, 10]);
  assert.equal((await tokenOf(page, tok)).exHp, undefined, 'what the DM’s table keeps for itself');
  await dm.click('#tokMenu .chips .exLess');
  me = await tokenOf(dm, tok);
  assert.deepEqual([me.exh, me.hpMax], [3, 20]);
  await run(dm, 't.hideTokMenu()');
  await setCond(dm, tok, 'exhaustion', 0);
  await setCond(dm, tok, 'exhaustion', 0);
  await setCond(dm, tok, 'exhaustion', 0);
  assert.equal((await tokenOf(dm, tok)).exh, undefined);

  await setCond(dm, tok, 'poisoned');
  await setCond(dm, 'g1', 'outlined');
  await run(dm, 't.cbStart(); for (const id of [...t.CB.need.keys()]) t.cbInit(id, id === arg ? 20 : 5)', tok);
  assert.ok(await until(() => run(dm, 'if (t.CB.started && t.CB.ord[t.CB.pos].id !== arg) t.cbNext(); return t.CB.started && t.CB.ord[t.CB.pos].id === arg', tok)));
  assert.ok(await myTurn(page));
  assert.ok(await until(async () => (await tokenOf(page, 'g1')).cond.includes('outlined') && (await tokenOf(page, tok)).cond.includes('poisoned')));
  await page.click('#dnBar .tab[data-k="a"]');
  await page.click('#dnSlots .aslot[aria-label="Longsword"]');
  assert.ok(await until(() => page.evaluate(() => document.body.classList.contains('dnAiming'))), 'aiming');
  const [x, y] = await run(page, 'const q = t.tokById("g1"); const r = t.view.getBoundingClientRect(); return [r.left + q.x * t.cam.zoom + t.cam.panX, r.top + q.y * t.cam.zoom + t.cam.panY]');
  await page.mouse.move(x, y);
  await page.mouse.click(x, y);
  assert.ok(await until(() => dm.isVisible('#dnConfirm [data-v="hit"]')));
  assert.doesNotMatch(await dm.textContent('#dnConfirm'), /· (dis)?advantage/, 'one of each: a straight roll');
  assert.deepEqual(R.problems, []);
  await page.close();
  await dm.close();
});
