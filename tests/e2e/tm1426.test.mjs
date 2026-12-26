// Monsters' own mechanics on the DM's table, part two: engulfed and carried along, heads that die and grow back, a save a kind
// of creature needn't make, damage that heals, Rampage, a legendary cantrip, a save repeated only at the end of the next
// turn, and what a monster carries being used up.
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
/** On to this one's turn, one at a time: each is seen by the table (the bar has started it) before the next. */
const turnOf = async (dm, id) => {
  for (let i = 0; i < 5; i++) {
    if (await run(dm, 'return t.CB.ord[t.CB.pos].id === arg', id)) return true;
    await run(dm, 't.cbNext()');
    await dm.waitForTimeout(700);
  }
  return false;
};
/** A fight with this one’s turn on (monsters roll their own initiative). */
const fight = async (dm, first = 'm1') => {
  await run(dm, 't.cbStart(); for (const id of [...t.CB.need.keys()]) t.cbInit(id, 5)');
  assert.ok(await until(() => run(dm, 'return t.CB.started')));
  assert.ok(await turnOf(dm, first));
  await dm.waitForTimeout(1200); // the table has seen the turn start
};
const card = (dm, text) => dm.locator('.dnRd, .dnGuard', { hasText: text }).last();
const cond = (dm, id, c, on) => table(dm, 'm.setCond(t.tokById(arg[0]), arg[1], arg[2], null)', [id, c, on]);

const put = (dm, id, o) => run(dm, 'Object.assign(t.tokById(arg[0]), arg[1]); t.tokChanged()', [id, o]);
const beside = (dm) => run(dm, 't.tokById("g2").x = t.tokById("m1").x - 60; t.tokChanged()');
const hurt = (dm, id, n, by, types) => table(dm, 'D.damage(t.tokById(arg[0]), arg[1], { who: { id: arg[2], nm: arg[2] }, label: "Test: damage", types: arg[3] })', [id, n, by, types]);

test('engulfed by a gelatinous cube: restrained, carried along, out when it breaks free (monM2, R2M9)', async () => {
  const dm = await start('gelatinous-cube', { sz: 2 });
  await slot(dm, 'a', 'Engulf');
  await aim(dm, 'g1');
  await rollAll(dm, false);
  assert.ok(await until(() => has(dm, 'g1', 'engulfed')));
  assert.ok(await has(dm, 'g1', 'restrained'));
  await close(dm);
  await run(dm, 't.tokById("m1").y += 60; t.tokChanged()');
  assert.ok(await until(async () => { const [a, b] = [await tokenOf(dm, 'm1'), await tokenOf(dm, 'g1')]; return a.x === b.x && a.y === b.y; }), 'it comes along');
  assert.equal(await dm.locator('.dnRd', { hasText: /drag/i }).count(), 0, 'nobody asks to drag it');
  await cond(dm, 'g1', 'restrained', 0);
  await cond(dm, 'g1', 'engulfed', 0);
  assert.ok(await until(async () => { const g = await tokenOf(dm, 'g1'); return !g.swb && !g.cond.includes('prone'); }), 'out, on its feet');
  await run(dm, 'const b = t.tokById("m1"); Object.assign(t.tokById("g2"), { x: b.x - 90, y: b.y - 30 }); t.tokChanged()');
  await slot(dm, 'a', 'Engulf');
  await aim(dm, 'g2');
  await rollAll(dm, false);
  assert.ok(await until(() => has(dm, 'g2', 'engulfed')));
  await hurt(dm, 'm1', 500, 'g1', ['slashing']);
  assert.ok(await until(async () => !(await has(dm, 'g2', 'engulfed')) && !(await has(dm, 'g2', 'restrained'))), 'free when the cube dies');
  await done(dm);
});

test('a hydra loses a head to 25 damage in a turn, and two grow back unless it was burnt (R2M13)', async () => {
  const dm = await start('hydra');
  const heads = () => dm.locator('#dnRes .rr[data-r="heads"], #dnResL .rr[data-r="heads"]').first().locator('.orb:not(.e)').count();
  assert.ok(await until(async () => (await heads()) === 5));
  await fight(dm, 'g1');
  await hurt(dm, 'm1', 15, 'g1', ['slashing']);
  assert.equal(await card(dm, 'a head dies').count(), 0);
  await hurt(dm, 'm1', 12, 'g1', ['slashing']);
  await card(dm, 'a head dies').locator('button').first().click();
  assert.ok(await until(async () => (await heads()) === 4), String(await heads()));
  await turnOf(dm, 'm1');
  await turnOf(dm, 'g1');
  const grow = card(dm, 'heads grow back');
  await grow.waitFor();
  const hp = (await tokenOf(dm, 'm1')).hp;
  await grow.locator('button.primary').click();
  assert.ok(await until(async () => (await heads()) === 6), String(await heads()));
  assert.equal((await tokenOf(dm, 'm1')).hp, Math.min(100, hp + 20));
  await hurt(dm, 'm1', 25, 'g1', ['fire']);
  await card(dm, 'a head dies').locator('button').first().click();
  await turnOf(dm, 'm1');
  await turnOf(dm, 'g1');
  await card(dm, 'none grow').waitFor();
  assert.match(await card(dm, 'none grow').locator('button.primary').textContent(), /None/);
  await done(dm);
});

test('a ghoul’s claws ask no save of an elf (monM13)', async () => {
  const dm = await start('ghoul');
  await put(dm, 'g1', { mon: 'drow' });
  await beside(dm);
  await strike(dm, 'Claws');
  assert.ok(await until(async () => (await tokenOf(dm, 'g1')).hp < 400));
  await dm.waitForTimeout(500);
  assert.equal(await dm.locator('#dnSaves [data-do="roll"]').count(), 0);
  await strike(dm, 'Claws', 'g2');
  await dm.locator('#dnSaves [data-do="roll"]').first().waitFor();
  await done(dm);
});

test('fire heals an iron golem instead of hurting it (monM14)', async () => {
  const dm = await start('iron-golem', { hp: 60 });
  await run(dm, 'const live = await T.fx.play.loadLive(); window.__r = Math.random; Math.random = () => 0.5; live.dm.dmRoll({ dice: [10, 10], bonus: [{ v: 6, k: "fire" }], label: "Torch: damage", who: "g1", to: "m1", pend: 1, fx: "m", parts: [{ d: 2, b: 6, k: "fire" }], ty: "fire" }); Math.random = window.__r');
  const box = dm.locator('#plReveal .plConfirm').last();
  await box.waitFor();
  await box.locator('[data-v="none"]').click();
  const c = card(dm, 'absorbs fire');
  await c.waitFor();
  await c.locator('button.primary').click();
  assert.ok(await until(async () => (await tokenOf(dm, 'm1')).hp > 60));
  await done(dm);
});

test('a gnoll that brings somebody down is offered Rampage, and its bite is on the bonus tab (R2M16)', async () => {
  const dm = await start('gnoll');
  await put(dm, 'g1', { hp: 1 });
  await beside(dm);
  await fight(dm);
  await strike(dm, 'Spear');
  await card(dm, 'Rampage').locator('button.primary').click();
  await slot(dm, 'b', 'Rampage');
  await aim(dm, 'g2');
  await dm.locator('#plReveal .plConfirm:last-child [data-v="hit"]').waitFor();
  await done(dm);
});

test('a lich picks its legendary cantrip from its own (monM17)', async () => {
  const dm = await start('lich');
  await slot(dm, 'l', 'Cantrip');
  const next = dm.locator('#dnNext');
  assert.ok(await until(async () => /Ray of Frost/.test(await next.textContent())));
  await next.locator('button', { hasText: 'Ray of Frost' }).click();
  await aim(dm, 'g1');
  await dm.locator('#plReveal .plConfirm:last-child [data-v="hit"]').waitFor();
  await done(dm);
});

test('a save failed on its own turn for “the end of its next turn” isn’t asked again on the same one (monM7)', async () => {
  const dm = await start('orc');
  await fight(dm, 'g1');
  await table(dm, 'm.startSave({ targets: ["g1"], a: "con", dc: 30, why: "Test gaze", cond: "restrained", dur: 60, repeat: { when: "end", n: 1 }, from: "m1" })');
  await rollAll(dm, false);
  await close(dm);
  assert.ok(await has(dm, 'g1', 'restrained'));
  await turnOf(dm, 'g2');
  await dm.waitForTimeout(600);
  assert.equal(await dm.locator('#dnSaves [data-do="roll"]').count(), 0, 'not yet');
  await turnOf(dm, 'g1');
  await turnOf(dm, 'g2');
  await dm.locator('#dnSaves [data-do="roll"]').first().waitFor();
  await done(dm);
});

test('a potion a monster carries is used up (G11)', async () => {
  const dm = await start('orc', { hp: 10, gx: ['Potion of Healing', 'Potion of Healing'] });
  const row = dm.locator('#dnSlots [data-it]', { hasText: /Potion of Healing/ }).first();
  const byName = dm.locator('#dnSlots [aria-label^="Potion of Healing"]').first();
  await dm.click('#dnBar .tab[data-k="i"]');
  const potion = (await byName.count()) ? byName : row;
  await potion.waitFor();
  await potion.click();
  const drink = dm.locator('#dnNext button', { hasText: 'Drink it' });
  await dm.waitForTimeout(400);
  if (await drink.count()) await drink.click();
  assert.ok(await until(async () => (await tokenOf(dm, 'm1')).gx.length === 1), JSON.stringify((await tokenOf(dm, 'm1')).gx));
  assert.ok(await until(async () => (await tokenOf(dm, 'm1')).hp > 10));
  await done(dm);
});

test('a hobgoblin with a friend by its target is offered Martial Advantage, once a turn (R2M16)', async () => {
  const dm = await start('hobgoblin');
  await fight(dm);
  await slot(dm, 'a', 'Longsword');
  await aim(dm, 'g1');
  await dm.click('#plReveal .plConfirm:last-child [data-v="hit"]');
  const go = dm.locator('#dnNext button.primary');
  await go.waitFor();
  assert.match(await go.textContent(), /Martial Advantage \+2d6/);
  await go.click();
  await dm.click('#plReveal .plConfirm:last-child [data-v="apply"]');
  assert.ok(await until(async () => (await tokenOf(dm, 'g1')).hp <= 396));
  await done(dm);
});

test('one held stays held when it is stunned; one that got free isn’t swallowed (monM2, R2M25)', async () => {
  const dm = await start('kraken', { sz: 4 });
  await run(dm, 'const b = t.tokById("m1"); const g = t.tokById("g1"); b.x = g.x - 60 * 2.5; b.y = g.y; t.tokChanged()');
  await table(dm, 'const g = t.tokById("g1"); m.setCond(g, "grappled", 1, t.tokById("m1")); g.gb = "m1"; m.setCond(g, "stunned", 1, null)');
  await dm.waitForTimeout(600);
  assert.ok((await has(dm, 'g1', 'grappled')) && (await has(dm, 'g1', 'stunned')), 'both stay');
  await cond(dm, 'g1', 'grappled', 0);
  await strike(dm, 'Bite');
  assert.ok(await until(async () => (await tokenOf(dm, 'g1')).hp < 400));
  await dm.waitForTimeout(500);
  assert.ok(!(await has(dm, 'g1', 'swallowed')), 'only bitten');
  await table(dm, 'const g = t.tokById("g1"); m.setCond(g, "grappled", 1, t.tokById("m1")); g.gb = "m1"');
  await strike(dm, 'Bite');
  assert.ok(await until(() => has(dm, 'g1', 'swallowed')), 'swallowed when it is held');
  await done(dm);
});

test('a longsword handed to an orc is swung with its own strength (R2I-24)', async () => {
  const dm = await start('orc');
  await put(dm, 'm1', { ax: ['weapon.longsword'] });
  await dm.click('#dnBar .tab[data-k="a"]');
  const b = dm.locator('#dnSlots .aslot[aria-label="Longsword"]').first();
  await b.waitFor();
  await b.hover();
  assert.ok(await until(async () => /\+5/.test(await dm.textContent('#dnTip')) && /1d8 ?\+ ?3/.test(await dm.textContent('#dnTip'))), await dm.textContent('#dnTip'));
  await done(dm);
});

test('a boar hit for a little stays at 1 hit point once; a vampire’s mist and “exhausted” are said (R2M20, R2M24)', async () => {
  const dm = await start('boar', { hp: 5 });
  await hurt(dm, 'm1', 6, 'g1', ['slashing']);
  await card(dm, 'Relentless').locator('button.primary').click();
  assert.ok(await until(async () => (await tokenOf(dm, 'm1')).hp === 1));
  await hurt(dm, 'm1', 6, 'g1', ['slashing']);
  await dm.waitForTimeout(500);
  assert.equal(await dm.locator('.dnRd', { hasText: 'Relentless' }).count(), 0, 'once');
  await put(dm, 'g1', { mon: 'vampire-vampire', hp: 5 });
  await hurt(dm, 'g1', 20, 'g2', ['slashing']);
  await card(dm, 'Misty Escape').waitFor();
  await put(dm, 'g2', { mon: 'wight' });
  await put(dm, 'g2', { mon: 'specter' });
  await run(dm, 'const live = await T.fx.play.loadLive(); live.dm.dmRoll({ dice: [20], bonus: [{ v: 5, k: "to hit" }], label: "Club attack", who: "m1", to: "g2", pend: 1, fx: "m" })');
  const box = dm.locator('#plReveal .plConfirm').last();
  await box.waitFor();
  assert.match(await box.textContent(), /exhausted/);
  assert.doesNotMatch(await box.textContent(), /exhaustion/);
  await done(dm);
});
