// Monsters' own mechanics on the DM's table: a hit point maximum lowered by a touch, a save failed by 5 or more, a second
// failure that turns to stone, Parry, swallowed whole, a wound that grows, a charge, a burst at death, a stench, a body that
// burns, being slowed, a healing touch and turning invisible.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startRig, run, until } from '../helpers/remote-rig.mjs';

let R;
before(async () => { R = await startRig(); });
after(async () => { await R?.stop(); });

const tokenOf = (dm, id) => run(dm, 'return JSON.parse(JSON.stringify(t.tokById(arg)))', id);
const has = async (dm, id, c) => ((await tokenOf(dm, id)).cond || []).includes(c);
const table = (dm, body, arg) => run(dm, `const m = await T.fx.dnd.dmPlayNow(); const D = await T.fx.dnd.loadDm(); ${body}`, arg);
const at = (dm, id) => run(dm, 'const q = t.tokById(arg); const r = t.view.getBoundingClientRect(); return [r.left + q.x * t.cam.zoom + t.cam.panX, r.top + q.y * t.cam.zoom + t.cam.panY]', id);
/** A table with one monster of the DM's (m1, picked on the bar) and two ogres beside it. */
async function start(mon, o = {}) {
  const { dm } = await R.host();
  await run(dm, `await t.srdLoad(); const c = T.art.CELL; const r = t.view.getBoundingClientRect(); const s = { x: (Math.floor((r.width / 2 - t.cam.panX) / t.cam.zoom / c) + 0.5) * c, y: (Math.floor((r.height / 2 - t.cam.panY) / t.cam.zoom / c) - 2.5) * c };
    const mk = (id, mon, dx, hp) => V.tokens.push({ id, k: 'm', nm: id === 'm1' ? 'Boss' : id, mon, sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: s.x + dx * c, y: s.y + c * 2, hp, hpMax: hp });
    mk('m1', arg[0], 0, 100); mk('g1', 'ogre', 1, 400); mk('g2', 'ogre', 2, 400); Object.assign(t.tokById('m1'), arg[1]); t.tokChanged()`, [mon, o]);
  const acting = async () => /Acting as: Boss/.test((await dm.textContent('#dnActAs').catch(() => '')) || '');
  dm.setDefaultTimeout(8000);
  for (let i = 0; i < 3 && !(await acting()); i++) { // a busy test machine can miss the first click
    await dm.mouse.click(...(await at(dm, 'm1')));
    await until(acting, 4000);
  }
  assert.ok(await acting(), 'acting as the monster');
  return dm;
}
const slot = async (dm, tab, name) => {
  const b = `#dnSlots .aslot[aria-label="${name}"]`;
  assert.ok(await until(() => dm.click(`#dnBar .tab[data-k="${tab}"]`).then(() => dm.isVisible(b))), `${name} is on the bar`);
  await dm.click(b);
};
async function aim(dm, id) {
  assert.ok(await until(() => dm.evaluate(() => document.body.classList.contains('dnAiming') || document.body.classList.contains('dnAreaAim'))), 'aiming');
  const [x, y] = await at(dm, id);
  await dm.mouse.move(x, y);
  await dm.mouse.click(x, y);
}
/** Rolls the newest save round, every die at its best or its worst. */
async function rollAll(dm, best) {
  const round = dm.locator('#dnSaves .round').last();
  await round.locator('[data-do="roll"]').waitFor();
  await run(dm, 'window.__r = Math.random; Math.random = () => arg', best ? 0.99 : 0.01);
  await round.locator('[data-do="roll"]').click();
  assert.ok(await until(async () => (best ? /saved/ : /failed/).test(await round.textContent())), await round.textContent());
  await run(dm, 'Math.random = window.__r');
}
const close = (dm) => run(dm, 'document.querySelectorAll("#dnSaves [data-do=close]").forEach((b) => b.click())');
const done = async (dm) => {
  assert.deepEqual(R.problems, []);
  await dm.close();
};
/** The monster's attack lands: the DM calls it a hit, rolls (`which` button) and applies the damage. */
async function strike(dm, name, id = 'g1', which = 'Roll damage') {
  await slot(dm, 'a', name);
  await aim(dm, id);
  await dm.click('#plReveal .plConfirm:last-child [data-v="hit"]');
  await dm.locator('#dnNext button', { hasText: which }).first().click();
  await dm.click('#plReveal .plConfirm:last-child [data-v="apply"]');
}
const turnOf = (dm, id) => until(() => run(dm, 'if (t.CB.ord[t.CB.pos].id !== arg) t.cbNext(); return t.CB.ord[t.CB.pos].id === arg', id));
/** A fight with this one’s turn on (monsters roll their own initiative). */
const fight = async (dm, first = 'm1') => {
  await run(dm, 't.cbStart(); for (const id of [...t.CB.need.keys()]) t.cbInit(id, 5)');
  assert.ok(await until(() => run(dm, 'return t.CB.started')));
  assert.ok(await turnOf(dm, first));
  await dm.waitForTimeout(1200); // the table has seen the turn start
};
const card = (dm, text) => dm.locator('.dnRd, .dnGuard', { hasText: text }).last();
const cond = (dm, id, c, on) => table(dm, 'm.setCond(t.tokById(arg[0]), arg[1], arg[2], null)', [id, c, on]);

test('a wraith’s touch lowers the hit point maximum by the damage, until it is lifted', async () => {
  const dm = await start('wraith');
  await strike(dm, 'Life Drain');
  await rollAll(dm, false);
  assert.ok(await until(async () => (await tokenOf(dm, 'g1')).mxd > 0), 'lowered');
  const g = await tokenOf(dm, 'g1');
  assert.equal(g.hpMax, 400 - g.mxd);
  assert.equal(g.hp, 400 - g.mxd, 'by just the damage dealt');
  assert.ok(g.cond.includes('lifedrain'));
  await cond(dm, 'g1', 'lifedrain', 0);
  const b = await tokenOf(dm, 'g1');
  assert.deepEqual([b.hpMax, b.hp, b.mxd], [400, g.hp, undefined]);
  await run(dm, 'T.game.dispatch({ type: "lowerMaxHp", tokenId: "g2", amount: 400, death: t.deathOf(t.tokById("g2")) })');
  assert.ok(await has(dm, 'g2', 'dead'), 'none left: it dies');
  await done(dm);
});

test('failed by 5 or more: asleep too, and awake when the poison goes; a second failure turns to stone', async () => {
  const dm = await start('homunculus');
  await slot(dm, 'a', 'Bite');
  await aim(dm, 'g1');
  await dm.click('#plReveal .plConfirm:last-child [data-v="hit"]');
  await dm.locator('#dnNext button', { hasText: 'Roll damage' }).click();
  await rollAll(dm, false);
  assert.ok(await until(() => has(dm, 'g1', 'unconscious')));
  assert.ok(await has(dm, 'g1', 'poisoned'));
  if (process.env.SHOT) await dm.screenshot({ path: process.env.SHOT + '-bad.png' });
  await cond(dm, 'g1', 'poisoned', 0);
  assert.equal(await has(dm, 'g1', 'unconscious'), false);
  await close(dm);
  // a save of its own, failed by less, then again at the end of its turn
  await table(dm, `const r = await m.ridersNow(); m.startSave({ ...r.riderSave(t.tokById('m1'), { n: 'Gaze' }, { a: 'con', dc: 12, cond: 'restrained', dmg: [], fx: [{ b: 'worse', instead: true, with: [{ b: 'condition', cond: 'petrified' }] }], rep: { when: 'end', n: 1, then: 'petrified' } }), targets: ['g1', 'g2'], why: 'Boss: Gaze' })`);
  await run(dm, 'window.__r = Math.random; Math.random = () => 0.36'); // an 8, +3: 11
  await dm.locator('#dnSaves .round [data-do="roll"]').last().click();
  assert.ok(await until(() => has(dm, 'g1', 'restrained')));
  assert.equal(await has(dm, 'g1', 'petrified'), false);
  await run(dm, 'Math.random = window.__r');
  await close(dm);
  await fight(dm, 'g1');
  await run(dm, 't.cbNext()');
  await rollAll(dm, false);
  assert.ok(await until(() => has(dm, 'g1', 'petrified')));
  assert.equal(await has(dm, 'g1', 'restrained'), false);
  await done(dm);
});

test('a knight’s Parry is asked on the card, turns the hit into a miss and spends the reaction', async () => {
  const dm = await start('knight');
  const hit = (fx, bonus) => run(dm, 'const live = await T.fx.play.loadLive(); window.__r = Math.random; Math.random = () => 0.45; live.dm.dmRoll({ dice: [20], bonus: [{ v: arg[1], k: "to hit" }], label: "Sword attack", who: "g1", to: "m1", pend: 1, fx: arg[0] }); Math.random = window.__r', [fx, bonus]);
  const box = dm.locator('#plReveal .plConfirm').last();
  await hit('r', 9); // a 10: 19 against AC 18
  await box.locator('[data-v="hit"].sug').waitFor();
  assert.equal(await box.locator('[data-parry]').count(), 0, 'not against an arrow');
  await box.locator('[data-v="miss"]').click();
  await hit('m', 9);
  await box.locator('[data-parry]').waitFor();
  assert.match(await box.textContent(), /Parry with its reaction: \+2 AC \(it would miss\)/);
  await box.locator('[data-parry]').check();
  await box.locator('[data-v="miss"].sug').waitFor();
  if (process.env.SHOT) await dm.screenshot({ path: process.env.SHOT + '-parry.png' });
  await box.locator('[data-v="miss"]').click();
  await hit('m', 9);
  await box.locator('[data-v="hit"].sug').waitFor();
  assert.equal(await box.locator('[data-parry]').count(), 0, 'the reaction is spent');
  await done(dm);
});

test('swallowed whole: it moves along, has total cover, and enough damage from inside lets it out', async () => {
  const dm = await start('behir', { sz: 4 });
  await run(dm, 'const b = t.tokById("m1"); const g = t.tokById("g1"); b.x = g.x - 60 * 2.5; b.y = g.y; t.tokChanged()');
  await strike(dm, 'Swallow');
  assert.ok(await until(() => has(dm, 'g1', 'swallowed')));
  let g = await tokenOf(dm, 'g1');
  const b = await tokenOf(dm, 'm1');
  assert.deepEqual([g.x, g.y, g.swb.by, g.swb.n], [b.x, b.y, 'm1', 30]);
  assert.ok(g.cond.includes('blinded') && g.cond.includes('restrained'));
  await run(dm, 'live = await T.fx.play.loadLive(); live.dm.dmRoll({ dice: [20], bonus: [{ v: 40, k: "to hit" }], label: "Club attack", who: "g2", to: "g1", pend: 1, fx: "m" })'.replace('live =', 'const live ='));
  const box = dm.locator('#plReveal .plConfirm').last();
  assert.ok(await until(async () => /total cover/.test(await box.textContent())), await box.textContent());
  await box.locator('[data-v="miss"]').click();
  await table(dm, 'D.damage(t.tokById("m1"), 31, { who: { id: "g1", nm: "g1" }, label: "Dagger: damage" })');
  await rollAll(dm, false);
  assert.ok(await until(async () => !(await has(dm, 'g1', 'swallowed'))));
  g = await tokenOf(dm, 'g1');
  assert.deepEqual([g.cond.includes('prone'), g.cond.includes('restrained'), g.swb], [true, false, undefined]);
  assert.ok(Math.max(Math.abs(g.x - b.x), Math.abs(g.y - b.y)) >= 149, 'beside it');
  assert.equal((g.og || []).length === 0 || !g.cond.includes('swallowed'), true);
  await done(dm);
});

test('an infernal wound grows with each hit and closes with healing', async () => {
  const dm = await start('bearded-devil');
  await strike(dm, 'Glaive');
  await rollAll(dm, false);
  assert.ok(await until(async () => ((await tokenOf(dm, 'g1')).og || []).length === 1));
  await close(dm);
  await strike(dm, 'Glaive');
  assert.ok(await until(async () => (await tokenOf(dm, 'g1')).og[0].dice === '1d10+1d10'), JSON.stringify((await tokenOf(dm, 'g1')).og));
  assert.equal(await dm.locator('#dnSaves [data-do="roll"]').count(), 0, 'no new save');
  await table(dm, 'm.healTok(t.tokById("g1"), 5, t.tokById("g2"))');
  assert.ok(await until(async () => !(await tokenOf(dm, 'g1')).og));
  await done(dm);
});

test('a charge after a run: the extra damage is suggested, then its save', async () => {
  const dm = await start('minotaur');
  await run(dm, 'const b = t.tokById("m1"); b.x -= 180; t.tokChanged()');
  await fight(dm);
  await run(dm, 'const b = t.tokById("m1"); b.x += 180; t.tokChanged()');
  await slot(dm, 'a', 'Gore');
  await aim(dm, 'g1');
  await dm.click('#plReveal .plConfirm:last-child [data-v="hit"]');
  const go = dm.locator('#dnNext button.primary');
  await go.waitFor();
  assert.match(await dm.locator('#dnNext').textContent() + ' / ' + (await go.textContent()), /\/ Charge \+2d8 piercing/);
  const was = await tokenOf(dm, 'g1');
  await go.click();
  await dm.click('#plReveal .plConfirm:last-child [data-v="apply"]');
  await rollAll(dm, false);
  assert.ok(await until(() => has(dm, 'g1', 'prone')));
  assert.ok((await tokenOf(dm, 'g1')).x > was.x, 'pushed');
  assert.ok(was.hp - (await tokenOf(dm, 'g1')).hp >= 8, 'four dice and 4');
  await done(dm);
});

test('traits that act by themselves: a burst at death, a stench, a body that burns', async () => {
  const dm = await start('magma-mephit', { hp: 5 });
  await run(dm, 't.tokById("g2").mon = "ghast"; t.tokById("g2").nm = "Ghast"; t.tokChanged()');
  await fight(dm, 'g1'); // it starts next to the ghast
  await dm.locator('#dnSaves .round', { hasText: 'Stench' }).waitFor();
  await rollAll(dm, true);
  await close(dm);
  await run(dm, 't.cbNext()');
  await turnOf(dm, 'g1');
  assert.equal(await dm.locator('#dnSaves .round', { hasText: 'Stench' }).count(), 0, 'immune for a day');
  await table(dm, 'D.damage(t.tokById("m1"), 9, { who: { id: "g1", nm: "g1" }, label: "Club: damage" })');
  const c = card(dm, 'Death Burst');
  await c.waitFor();
  if (process.env.SHOT) await dm.screenshot({ path: process.env.SHOT + '-burst.png' });
  await c.locator('button.primary').click();
  await rollAll(dm, false);
  assert.ok(await until(async () => (await tokenOf(dm, 'g1')).hp < 400), 'burnt');
  await close(dm);
  await run(dm, 't.tokById("g2").mon = "azer"; t.tokChanged(); const live = await T.fx.play.loadLive(); live.dm.dmRoll({ dice: [20], bonus: [{ v: 40, k: "to hit" }], label: "Club attack", who: "g1", to: "g2", pend: 1, fx: "m" })');
  await dm.click('#plReveal .plConfirm:last-child [data-v="hit"]');
  const hot = card(dm, 'Heated Body');
  const hp = (await tokenOf(dm, 'g1')).hp;
  await hot.locator('button.primary').click();
  assert.ok(await until(async () => (await tokenOf(dm, 'g1')).hp < hp));
  await done(dm);
});

test('slowed, healed by a touch that also cures, and invisible until it strikes', async () => {
  const dm = await start('stone-golem');
  await slot(dm, 'a', 'Slow (Recharge 5–6)');
  await aim(dm, 'g1');
  await rollAll(dm, false);
  assert.ok(await until(() => has(dm, 'g1', 'sluggish')));
  assert.equal((await tokenOf(dm, 'g1')).rsv.a, 'wis', 'saves again');
  await done(dm);
  const d2 = await start('unicorn');
  await run(d2, 'const g = t.tokById("g1"); g.hp = 10; t.tokChanged()');
  await cond(d2, 'g1', 'poisoned', 1);
  await slot(d2, 'a', 'Healing Touch (3/Day)');
  await aim(d2, 'g1');
  assert.ok(await until(async () => (await tokenOf(d2, 'g1')).hp >= 14 && !(await has(d2, 'g1', 'poisoned'))), JSON.stringify(await tokenOf(d2, 'g1')));
  await done(d2);
  const d3 = await start('imp');
  await slot(d3, 'a', 'Invisibility');
  assert.ok(await until(async () => (await has(d3, 'm1', 'invisible')) && (await has(d3, 'm1', 'concentrating'))));
  await slot(d3, 'a', 'Sting (Bite in Beast Form)');
  await aim(d3, 'g1');
  assert.ok(await until(async () => !(await has(d3, 'm1', 'invisible')) && !(await has(d3, 'm1', 'concentrating'))));
  await done(d3);
});
