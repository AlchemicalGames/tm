// The DM's card and what the players hear: each damage type by itself, a target that changes while its card is open, bodies
// under a target, a Multiattack left early; and never a hidden creature's name, a private total, an area that may still be
// countered, or secret death saves. One line in the log for each condition.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startRig, run, until } from '../helpers/remote-rig.mjs';
import { cleanCharacter } from '../../src/rules/character.js';

let R;
before(async () => { R = await startRig(); });
after(async () => { await R?.stop(); });

const MAGE = cleanCharacter({ nm: 'Sela', cls: 'Wizard 9', lvl: 9, hdn: 9, hp: 60, ac: 14, speed: 30, prof: 4, ab: { str: 10, dex: 14, con: 14, int: 18, wis: 10, cha: 10 }, sc: { atk: 8, dc: 16, ab: 'INT' }, slots: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 1, 6: 1 },
  spells: [['Fire Bolt', 0], ['Shield', 1], ['Counterspell', 3], ['Cure Wounds', 1], ['Guiding Bolt', 1]].map(([n, lvl]) => ({ n, lvl })) });
// every message the player's page gets, kept as text
const HEARD = `window.heard = []; (async () => { let T; setInterval(async () => { T ||= await window.tmTable; const c = T && T.link && T.link.RPS && T.link.RPS.conn; if (c && !c.kept) { c.kept = 1; c.on('data', (m) => window.heard.push(JSON.stringify(m))); } }, 30); })();`;
const heard = (page, re) => page.evaluate((s) => window.heard.filter((x) => new RegExp(s).test(x)), re.source);
const tokenOf = (page, id) => run(page, 'return JSON.parse(JSON.stringify(t.tokById(arg) || null))', id);
const table = (dm, body, arg) => run(dm, `const m = await T.fx.dnd.dmPlayNow(); const D = await T.fx.dnd.loadDm(); const live = await T.fx.play.loadLive(); const me = V.tokens.find((x) => x.k === 'p'); ${body}`, arg);
const said = (page) => run(page, 'const P = { ...T.fx.play, ...(await T.fx.play.loadLive()) }; return P.PL.log.map((x) => x.text.map((q) => q[0]).join(""))');
const at = (dm, id) => run(dm, 'const q = t.tokById(arg); const r = t.view.getBoundingClientRect(); return [r.left + q.x * t.cam.zoom + t.cam.panX, r.top + q.y * t.cam.zoom + t.cam.panY]', id);
const box = (dm) => dm.locator('#plReveal .plConfirm').first();

async function start(mon, o = {}) {
  const { dm, link } = await R.host();
  dm.setDefaultTimeout(9000);
  const { page, tok } = await R.join('Sela', link, { init: HEARD });
  page.setDefaultTimeout(9000);
  await run(page, 'L.rpSend({ t: "char", c: arg })', MAGE);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  assert.ok(await until(() => run(dm, 'return !!(await T.fx.dnd.dmPlayNow())')));
  await run(dm, `await t.srdLoad(); const me = t.tokById(arg[0]); const mk = (id, nm, mon, dx, o) => V.tokens.push({ id, k: 'm', nm, mon, sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x + dx * 60, y: me.y, hp: 300, hpMax: 300, ...o });
    mk('m1', 'Zorblax', arg[1], 1, arg[2]); mk('g1', 'Grub', 'ogre', 2, {}); t.tokChanged()`, [tok, mon, o]);
  assert.ok(await until(() => run(page, 'return !!t.tokById("g1")')));
  return { dm, page, tok };
}
const done = async (...pages) => {
  assert.deepEqual(R.problems, []);
  for (const p of pages) await p.close();
};
const roll = (dm, req) => table(dm, 'live.dm.dmRoll(arg)', { bonus: [], pend: 1, ...req });

test('damage of two types on a creature immune to one: “By type”, and the card follows what happens to its target', async () => {
  const { dm, page } = await start('fire-elemental');
  await roll(dm, { dice: [6, 6], bonus: [{ v: 5, k: 'Strength' }, { v: 30, k: 'Fire', t: 1 }], types: ['cold', 'fire'], dt: [0, 1], how: 'm', label: 'Brand: damage', who: 'g1', to: 'm1' });
  await box(dm).locator('[data-v="each"].sug').waitFor();
  const n = +/By type \((\d+)\)/.exec(await box(dm).textContent())[1];
  assert.ok(n >= 6 && n <= 11, 'the cold alone: ' + n);
  await box(dm).locator('[data-v="each"]').click();
  assert.ok(await until(async () => (await tokenOf(dm, 'm1')).hp === 300 - n));

  // an attack that hits, until the target's armour class goes up; the card shows the other target when that is picked
  await run(dm, 'window.r0 = Math.random; Math.random = () => 0.45');
  await roll(dm, { dice: [20], bonus: [{ v: 5, k: 'to hit' }], adv: -1, fx: 'm', label: 'Club attack', who: 'g1', to: 'm1' }); // two 10s: 15 against 13
  await run(dm, 'Math.random = window.r0');
  await box(dm).locator('[data-v="hit"].sug').waitFor();
  await table(dm, 'm.setCond(t.tokById("m1"), "shielded", 1, null)');
  await box(dm).locator('[data-v="miss"].sug').waitFor();
  assert.match(await box(dm).textContent(), /AC 18/);
  await box(dm).locator('[data-v="miss"]').click();
  await done(page, dm);
});

test('flat damage lands; a damage roll the table applied by itself isn’t offered again', async () => {
  const { dm, page } = await start('ogre');
  await roll(dm, { dice: [], bonus: [{ v: 20, k: 'Radiant' }], types: ['radiant'], how: 's', label: 'Glory: damage', who: 'g1', to: 'm1' });
  await box(dm).locator('[data-v="apply"]').click();
  assert.ok(await until(async () => (await tokenOf(dm, 'm1')).hp === 280));
  await table(dm, 'live.dm.dmRoll({ dice: [6], label: "Aura: damage", who: "g1", secret: true })');
  // the round is over before its roll's own card is looked at
  const sid = await table(dm, 'return m.startSave({ targets: ["g1"], a: "con", dc: 30, why: "Zorblax: Reek", from: "m1", spec: { dice: [6], bonus: 0, type: "poison" } })');
  await dm.locator('#dnSaves [data-do="roll"]').click();
  await dm.locator('#dnSaves [data-do="rolldmg"]').click();
  assert.ok(await until(async () => (await tokenOf(dm, 'g1')).hp < 300));
  await box(dm).waitFor();
  await dm.locator('#dnSaves [data-do="close"]').click();
  await table(dm, 'm.setCond(t.tokById("g1"), "prone", 1, null)'); // the open cards are looked at again
  await dm.waitForTimeout(700);
  assert.equal(await box(dm).locator('[data-v="apply"]').count(), 0);
  assert.ok(!(await dm.isVisible('#dnApply').catch(() => false)), 'nor on the bar for loose damage');
  assert.ok(sid);
  await done(page, dm);
});

test('a player’s spell in a higher slot, a fist with no dice, and what counts as an enemy or an ally beside them', async () => {
  const { dm, page } = await start('ogre', { hp: 900, hpMax: 900 });
  const slot = async (tab, n) => {
    assert.ok(await until(() => page.click(`#dnBar .tab[data-k="${tab}"]`).then(() => page.isVisible(`#dnSlots .aslot[aria-label="${n}"]`))), n + ' on the bar');
    await page.click(`#dnSlots .aslot[aria-label="${n}"]`);
  };
  const aim = async (id) => {
    assert.ok(await until(() => page.evaluate(() => document.body.classList.contains('dnAiming'))), 'aiming');
    await page.mouse.click(...(await at(page, id)));
  };
  const asked = dm.locator('#dnConfirm .plConfirm').last();
  const last = () => run(page, 'const P = { ...T.fx.play, ...(await T.fx.play.loadLive()) }; const e = P.PL.log.filter((x) => x.roll).pop(); return e && e.roll');
  // the slot question: every level there is, and its dice are the ones rolled
  await slot('a', 'Guiding Bolt');
  await page.locator('#dnNext button', { hasText: '6th' }).waitFor();
  const text = await page.locator('#dnNext button', { hasText: '6th' }).textContent();
  assert.match(text, /9d6/);
  await page.locator('#dnNext button', { hasText: '6th' }).click();
  await aim('m1');
  await asked.locator('[data-v="hit"]').click();
  await page.locator('#dnNext button', { hasText: 'Roll damage' }).click();
  await asked.locator('[data-v="apply"]').click();
  assert.ok(await until(async () => (await tokenOf(dm, 'm1')).hp < 900));
  const bolt = await last();
  assert.ok(bolt.dice.length === 9 || bolt.dice.length === 18, 'nine dice (or twice nine): ' + bolt.dice);
  // a fist: 1 + Strength, and no dice
  const hp = (await tokenOf(dm, 'm1')).hp;
  await run(page, 'window.r0 = Math.random; Math.random = () => 0.45');
  await run(dm, 'window.r0 = Math.random; Math.random = () => 0.45');
  await slot('a', 'Unarmed Strike');
  await aim('m1');
  await asked.locator('[data-v="hit"]').click();
  await page.locator('#dnNext button', { hasText: 'Roll damage' }).click();
  await asked.locator('[data-v="apply"]').click();
  assert.ok(await until(async () => (await tokenOf(dm, 'm1')).hp === hp - 1), String((await tokenOf(dm, 'm1')).hp));
  for (const p of [page, dm]) await run(p, 'Math.random = window.r0');
  // an ogre knocked out beside them doesn't spoil a shot at the other; awake, it does
  for (const [cond, dice] of [[['unconscious', 'prone'], 1], [[], 2]]) {
    await run(dm, 't.tokById("m1").cond = arg; t.tokChanged()', cond);
    assert.ok(await until(async () => ((await tokenOf(page, 'm1')).cond || []).length === cond.length));
    await slot('a', 'Fire Bolt');
    await aim('g1');
    await asked.locator('[data-v="miss"]').click();
    assert.equal((await last()).dice.length, dice);
    await page.waitForTimeout(500); // the bar is ready for the next one
  }
  await done(page, dm);
});

test('Pack Tactics counts the wolf’s own side, not somebody’s friend', async () => {
  const { dm, page, tok } = await start('wolf');
  await run(dm, 'const me = t.tokById(arg); t.tokById("g1").x += 300; V.tokens.push({ ...t.tokById("g1"), id: "npc", k: "n", nm: "Friend", mon: "commoner", x: me.x, y: me.y + 60 }); t.tokChanged()', tok);
  await dm.mouse.click(...(await at(dm, 'm1')));
  const bite = async () => {
    await dm.locator('#dnSlots .aslot[aria-label="Bite"]').click();
    assert.ok(await until(() => dm.evaluate(() => document.body.classList.contains('dnAiming'))));
    await dm.mouse.click(...(await at(dm, tok)));
    await box(dm).locator('[data-v="miss"]').click();
    return run(dm, 'const P = { ...T.fx.play, ...(await T.fx.play.loadLive()) }; return P.PL.log.filter((x) => x.roll).pop().roll.dice.length');
  };
  assert.equal(await bite(), 1);
  await run(dm, 't.tokById("npc").k = "m"; t.tokChanged()');
  await dm.waitForTimeout(500); // the bar is ready for the next one
  assert.equal(await bite(), 2);
  await done(page, dm);
});

test('the one standing on a body is the target; Escape ends a Multiattack', async () => {
  const { dm, page } = await start('owlbear');
  await run(dm, 'const a = t.tokById("g1"); V.tokens.push({ ...a, id: "body", nm: "Body", hp: 0, cond: ["dead"] }); t.tokChanged()');
  assert.equal(await run(dm, 'const a = t.tokById("g1"); return t.tokAt({ x: a.x, y: a.y }).id'), 'g1');
  await dm.mouse.click(...(await at(dm, 'm1')));
  const slot = (n) => dm.locator(`#dnSlots .aslot[aria-label="${n}"]`);
  await slot('Multiattack').click();
  const aiming = () => dm.evaluate(() => document.body.classList.contains('dnAiming'));
  assert.ok(await until(aiming));
  assert.ok((await run(dm, 'return T.fx.dnd.barState ? T.fx.dnd.barState().queue.length : 1')) > 0);
  await dm.keyboard.press('Escape');
  assert.ok(await until(async () => !(await aiming())));
  await slot('Beak').click();
  assert.ok(await until(aiming));
  await dm.mouse.click(...(await at(dm, 'g1')));
  await box(dm).locator('[data-v="miss"]').click();
  await dm.waitForTimeout(900);
  assert.equal(await aiming(), false, 'nothing follows');
  await done(page, dm);
});

test('a hidden creature’s name reaches no player, whatever it does', async () => {
  const { dm, page, tok } = await start('ghast', { hide: true });
  await table(dm, `m.startSave({ targets: [arg], a: 'con', dc: 30, why: 'Zorblax: Stench', cond: 'poisoned', from: 'm1' }); D.damage(t.tokById(arg), 3, { who: { id: 'm1', nm: 'Zorblax' }, label: 'Zorblax: Bite' });
    m.setCond(t.tokById(arg), 'frightened', 1, t.tokById('m1')); m.healTok(t.tokById(arg), 2, t.tokById('m1')); m.placeTpl(t.tokById('m1'), { sh: 'sphere', ft: 5, nm: 'Zorblax’s ring', x: t.tokById(arg).x, y: t.tokById(arg).y })`, tok);
  const save = page.locator('.dnSaveP', { hasText: 'A creature: Stench' });
  await save.waitFor();
  await save.locator('button').first().click();
  assert.ok(await until(async () => (await said(page)).some((x) => /is now Poisoned \(from a creature\)/.test(x))), JSON.stringify(await said(page)));
  assert.ok(await until(async () => (await run(page, 'return V.tpls.length')) > 0));
  assert.deepEqual(await heard(page, /Zorblax/), []);
  // the DM reads the real name, and each condition once
  const log = await said(dm);
  assert.equal(log.filter((x) => /Frightened/i.test(x)).length, 1, JSON.stringify(log));
  assert.ok(log.includes('Sela is now Frightened (from Zorblax)'));
  // in sight, it is called by its name
  await run(dm, 't.tokById("m1").hide = false; t.tokChanged()');
  await table(dm, 'm.setCond(t.tokById(arg), "prone", 1, t.tokById("m1"))', tok);
  assert.ok(await until(async () => (await said(page)).includes('Sela is now Prone (from Zorblax)')));
  assert.ok(!(await said(page)).some((x) => /Zorblax/.test(x) && /Frightened/.test(x)), 'what was said before stays as it was');
  await done(page, dm);
});

test('Shield’s question gives no total; an area waits for a Counterspell; secret death saves stay the DM’s', async () => {
  const { dm, page, tok } = await start('mage');
  await run(dm, 'window.r0 = Math.random; Math.random = () => 0.45');
  await roll(dm, { dice: [20], bonus: [{ v: 7, k: 'to hit' }], fx: 'm', label: 'Dagger attack', who: 'm1', to: tok }); // 17 against 14
  await run(dm, 'Math.random = window.r0');
  const ask = page.locator('.dnPrompt', { hasText: 'Shield' });
  await ask.waitFor();
  assert.match(await ask.textContent(), /it would then miss/);
  assert.ok(!/17/.test(await ask.textContent()));
  assert.ok(!(await heard(page, /"prompt"/)).some((x) => /17/.test(x)));
  await ask.locator('button').last().click();
  await box(dm).locator('[data-v="miss"]').click();

  // the DM puts a spell's area down: unseen until nobody counters it
  await table(dm, 'window.ball = m.placeTpl(t.tokById("m1"), { sh: "sphere", ft: 20, nm: "Fireball", dmg: "fire", x: t.tokById("m1").x, y: t.tokById("m1").y }, true).id; t.tokChanged()');
  await table(dm, 'm.setCond(me, "prone", 1, null)'); // the next state has come
  assert.ok(await until(async () => (await tokenOf(page, tok)).cond.includes('prone')));
  assert.equal(await run(page, 'return V.tpls.length'), 0);
  assert.ok(!(await said(dm)).some((x) => /Fireball/.test(x)), 'not in the log yet either');
  await table(dm, 'm.areasUp([window.ball])');
  assert.ok(await until(async () => (await run(page, 'return V.tpls.length')) === 1));

  // marks the DM keeps: not in the player's sheet, not in the scene, and not lost when their page sends its own back
  await run(dm, 'const q = t.tokById(arg); q.sh = { ...q.sh, ds: [1, 2] }; T.game.dispatch({ type: "setHp", tokenId: arg, hp: 0, rule: "character" }); q.sh = { ...q.sh, ds: [1, 2] }; t.tokChanged()', tok);
  assert.ok(await until(async () => (await tokenOf(page, tok)).cond.includes('unconscious')));
  await run(page, 'L.rpSend({ t: "chset", ch: { set: { ds: [0, 0], b: 1 } } })');
  assert.ok(await until(async () => (await tokenOf(dm, tok)).sh.b === 1));
  assert.deepEqual((await tokenOf(dm, tok)).sh.ds, [1, 2]);
  assert.deepEqual(await heard(page, /"ds":\[1,2\]/), []);
  await done(page, dm);
});
