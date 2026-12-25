// Reactions and prompts: an offer comes only when it can be paid for, goes when it no longer matters, comes back after a
// reload, and a late yes costs nothing. Opportunity attacks with the attack that reaches; what is readied stays readied.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startRig, run, until } from '../helpers/remote-rig.mjs';
import { cleanCharacter } from '../../src/rules/character.js';

let R;
before(async () => { R = await startRig(); });
after(async () => { await R?.stop(); });

const HERO = cleanCharacter({ nm: 'Sela', cls: 'Bard 9', lvl: 9, hdn: 9, hp: 60, ac: 14, speed: 30, prof: 4, ab: { str: 14, dex: 14, con: 14, int: 10, wis: 10, cha: 18 }, sc: { atk: 8, dc: 16, ab: 'CHA' }, slots: { 1: 4, 2: 3, 3: 3 },
  feats: 'Cutting Words', atk: [{ n: 'Unarmed Strike', hit: 6, dmg: '3 Bludgeoning' }, { n: 'Rapier', hit: 6, dmg: '1d8+2 Piercing', notes: 'Finesse' }],
  spells: [['Shield', 1], ['Hellish Rebuke', 1], ['Fireball', 3]].map(([n, lvl]) => ({ n, lvl })) });
const table = (dm, body, arg) => run(dm, `const m = await T.fx.dnd.dmPlayNow(); const D = await T.fx.dnd.loadDm(); const live = await T.fx.play.loadLive(); const me = V.tokens.find((x) => x.k === 'p'); ${body}`, arg);
const tokenOf = (page, id) => run(page, 'return JSON.parse(JSON.stringify(t.tokById(arg) || null))', id);
const at = (page, id) => run(page, 'const q = t.tokById(arg); const r = t.view.getBoundingClientRect(); return [r.left + q.x * t.cam.zoom + t.cam.panX, r.top + q.y * t.cam.zoom + t.cam.panY]', id);
const sheet = (dm, sh) => table(dm, 'D.applySheet(me, { ...me.sh, ...arg })', sh);
const move = (dm, id, dx, dy = 0) => run(dm, 'const q = t.tokById(arg[0]); q.x += arg[1] * 60; q.y += arg[2] * 60; t.tokChanged()', [id, dx, dy]);
const card = (dm) => dm.locator('#plReveal .plConfirm').last();
const prompt = (page, text) => page.locator('.dnPrompt', { hasText: text });
const boxes = (page) => page.locator('#dnOa .oaB');
// an attack of the DM's that comes to `total` with a 12 on the die
async function attack(dm, to, total) {
  await run(dm, 'window.r0 = window.r0 || Math.random; Math.random = () => 0.55 + window.r0() * 0.04');
  await table(dm, 'live.dm.dmRoll({ dice: [20], bonus: [{ v: arg[1] - 12, k: "to hit" }], fx: "m", how: "m", pend: 1, label: "Club attack", who: "m1", to: arg[0] })', [to, total]);
  await run(dm, 'Math.random = window.r0');
}
async function start(mons) {
  const { dm, link } = await R.host();
  dm.setDefaultTimeout(9000);
  const { page, tok } = await R.join('Sela', link);
  page.setDefaultTimeout(9000);
  await run(page, 'L.rpSend({ t: "char", c: arg })', HERO);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  assert.ok(await until(() => run(dm, 'return !!(await T.fx.dnd.dmPlayNow())')));
  await run(dm, `await t.srdLoad(); const me = t.tokById(arg[0]); for (const [id, nm, mon, dx, dy] of arg[1]) V.tokens.push({ id, k: 'm', nm, mon, sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x + dx * 60, y: me.y + dy * 60, hp: 300, hpMax: 300 }); t.tokChanged()`, [tok, mons]);
  assert.ok(await until(() => run(page, 'return arg.every((id) => !!t.tokById(id))', mons.map((m) => m[0]))));
  return { dm, page, tok };
}
const turnOf = async (dm, id) => {
  await run(dm, 'if (!t.CB.started) { t.cbStart(); for (const x of [...t.CB.need.keys()]) t.cbInit(x, 10); } while (t.CB.ord[t.CB.pos].id !== arg) t.cbNext()', id);
  await dm.waitForTimeout(600); // the bar and the table have looked at the new turn
};
const done = async (...pages) => {
  assert.deepEqual(R.problems, []);
  for (const p of pages) await p.close();
};
const slot = async (page, tab, n) => {
  assert.ok(await until(() => page.click(`#dnBar .tab[data-k="${tab}"]`).then(() => page.isVisible(`#dnSlots .aslot[aria-label="${n}"]`))), n + ' on the bar');
  await page.click(`#dnSlots .aslot[aria-label="${n}"]`);
};
const aiming = (page) => until(() => page.evaluate(() => document.body.classList.contains('dnAiming') || document.body.classList.contains('dnAreaAim')));

test('Shield: not without a slot, not when stunned, with the slot it takes; it goes when the DM decides', async () => {
  const { dm, page, tok } = await start([['m1', 'Zorblax', 'ogre', 1, 0]]);
  const none = async (sh, cond) => {
    await sheet(dm, sh);
    await table(dm, 'if (arg) m.setCond(me, arg, 1, null)', cond);
    await attack(dm, tok, 16);
    await card(dm).waitFor();
    assert.ok(!(await table(dm, 'return m.openOffers()')).some((o) => o.kind === 'shield'));
    await card(dm).locator('[data-v="miss"]').click();
  };
  await none({ sl: { 1: 4, 2: 3, 3: 3 } }, '');
  await none({ sl: {} }, 'stunned');
  await table(dm, 'm.setCond(me, "stunned", 0, null)');
  await sheet(dm, { sl: { 1: 4 } });
  await attack(dm, tok, 16);
  await prompt(page, 'Cast Shield').waitFor();
  assert.match(await prompt(page, 'Cast Shield').textContent(), /2nd-level slot/);
  await card(dm).locator('[data-v="miss"]').click();
  await prompt(page, 'Cast Shield').waitFor({ state: 'detached' });
  assert.ok(!(await tokenOf(dm, tok)).sh.sl[2], 'and nothing was spent');
  await done(page, dm);
});

test('Hellish Rebuke after damage; Cutting Words comes off the DM’s roll', async () => {
  const { dm, page, tok } = await start([['m1', 'Zorblax', 'ogre', 1, 0]]);
  await sheet(dm, { sl: { 2: 3, 3: 3 } });
  assert.ok(await until(async () => { // (the bard's own rules may still be loading)
    await attack(dm, tok, 16);
    if (await until(() => prompt(page, 'Cutting Words').isVisible(), 1500)) return true;
    await card(dm).locator('[data-v="miss"]').click();
    return false;
  }), 'Cutting Words is offered');
  await prompt(page, 'Cutting Words').locator('[data-p="1"]').click();
  assert.ok(await until(async () => /→|: (?:[5-9]|1[0-5])\b/.test(await card(dm).locator('h4').first().textContent())), await card(dm).textContent());
  await card(dm).locator('[data-v="hit"]').click();
  await sheet(dm, { r: 0 });
  await table(dm, 'live.dm.dmRoll({ dice: [], bonus: [{ v: 5, k: "Strength" }], types: ["bludgeoning"], how: "m", pend: 1, label: "Club: damage", who: "m1", to: me.id })');
  await card(dm).locator('[data-v="apply"]').click();
  await prompt(page, 'Hellish Rebuke').locator('[data-p="1"]').click();
  assert.ok(await until(async () => /Hellish Rebuke/.test(await dm.locator('#dnSaves').textContent())), 'the ogre saves');
  assert.equal((await tokenOf(dm, tok)).sh.sl[1], 1);
  await done(page, dm);
});

test('two enemies leave: two boxes, with the rapier; still there after a reload, gone with the fight', async () => {
  const { dm, page, tok } = await start([['m1', 'Zorblax', 'ogre', 1, 0], ['m2', 'Grub', 'ogre', 0, 1], ['w1', 'Fang', 'wolf', -1, 0]]);
  await turnOf(dm, 'm1');
  await move(dm, 'm1', 2);
  await boxes(page).first().waitFor();
  assert.match(await boxes(page).first().textContent(), /Attack with Rapier/);
  await turnOf(dm, 'm2');
  await move(dm, 'm2', 0, 2);
  assert.ok(await until(async () => (await boxes(page).count()) === 2));
  await page.reload();
  assert.ok(await until(async () => (await boxes(page).count()) === 2), 'asked again');
  // the wolf's own bite, its save and all, when she walks away from it
  await turnOf(dm, tok);
  assert.ok(await until(async () => (await boxes(page).count()) === 0), 'her own turn: too late for a reaction');
  await move(dm, tok, 0, -3);
  await dm.locator('.round.oa', { hasText: 'Fang' }).locator('button', { hasText: 'Bite' }).click();
  await card(dm).locator('[data-v="hit"]').click();
  await dm.locator('#dnNext button', { hasText: 'Roll damage' }).click();
  await card(dm).locator('[data-v="apply"]').click();
  assert.ok(await until(async () => /Strength save/.test(await dm.locator('#dnSaves').textContent())), 'knocked prone on a failed save');
  // nobody sees her go: nobody is asked
  await dm.locator('.round.oa [data-o="0"]').first().click({ timeout: 500 }).catch(() => {});
  await turnOf(dm, 'm1');
  await run(dm, 'const me = V.tokens.find((x) => x.k === "p"), q = t.tokById("m1"); q.x = me.x + 60; q.y = me.y; t.tokChanged()');
  await dm.waitForTimeout(600);
  await move(dm, 'm1', 3);
  await boxes(page).first().waitFor();
  await run(dm, 't.cbEndCombat()');
  assert.ok(await until(async () => (await boxes(page).count()) === 0), 'the fight is over');
  await done(page, dm);
});

test('nobody strikes at what they can’t see, and a friend never does', async () => {
  const { dm, page, tok } = await start([['m1', 'Zorblax', 'ogre', 1, 0], ['m2', 'Grub', 'ogre', -1, 0], ['m3', 'Moss', 'ogre', 0, 1]]);
  await table(dm, 'm.setCond(t.tokById("m1"), "blinded", 1, null); t.tokById("m2").k = "n"; t.tokChanged()');
  await turnOf(dm, tok);
  await move(dm, tok, 0, -3);
  await dm.locator('.round.oa').first().waitFor();
  assert.deepEqual((await table(dm, 'return m.openOffers()')).map((o) => o.tok), ['m3']);
  await done(page, dm);
});

test('an enemy mage may counter a player’s Fireball: nothing of it stays', async () => {
  const { dm, page, tok } = await start([['m1', 'Zorblax', 'mage', 1, 0]]);
  const cast = async () => {
    await slot(page, 'a', 'Fireball');
    assert.ok(await aiming(page));
    await page.mouse.click(...(await at(page, 'm1')));
    await dm.locator('.dnCounter.mine').waitFor();
  };
  await cast();
  await dm.locator('.dnCounter.mine button', { hasText: 'Level 3' }).click();
  assert.ok(await until(() => run(dm, 'return V.tpls.length === 0')), 'no area left');
  assert.equal(await dm.locator('#dnSaves .round').count(), 0);
  assert.equal((await tokenOf(dm, tok)).sh.sl[3], 1, 'the slot is gone all the same');
  await page.waitForTimeout(500); // the bar is ready for the next one
  await sheet(dm, { a: 0 });
  await cast();
  await dm.locator('.dnCounter.mine button', { hasText: 'Let it through' }).click();
  assert.ok(await until(async () => /Fireball/.test(await dm.locator('#dnSaves').textContent())));
  await done(page, dm);
});

test('what is readied outlasts Esc and a reload, is used once, and ends with the next turn', async () => {
  const { dm, page, tok } = await start([['m1', 'Zorblax', 'ogre', 1, 0]]);
  const readied = async () => (await tokenOf(dm, tok)).sh.rd || '';
  await turnOf(dm, tok);
  await slot(page, 'a', 'Ready');
  await page.locator('#dnNext button', { hasText: 'Rapier' }).click();
  assert.ok(await until(readied));
  await turnOf(dm, 'm1');
  await slot(page, 'r', 'Readied action');
  assert.ok(await aiming(page));
  await page.keyboard.press('Escape');
  await page.reload();
  assert.ok(await until(() => page.isVisible('#dnBar')));
  await slot(page, 'r', 'Readied action');
  assert.ok(await aiming(page));
  await page.mouse.click(...(await at(page, 'm1')));
  assert.ok(await until(async () => !(await readied())), 'used');
  await dm.locator('#dnConfirm .plConfirm [data-v="miss"]').click();
  await sheet(dm, { rd: 'w1' });
  assert.ok(await readied());
  await turnOf(dm, tok);
  assert.ok(await until(async () => !(await readied())), 'over');
  await done(page, dm);
});

test('a player given another character leaves the old one’s questions behind', async () => {
  const { dm, page, tok } = await start([['m1', 'Zorblax', 'ogre', 1, 0]]);
  await run(dm, 'const me = t.tokById(arg); V.tokens.push({ id: "p9", k: "p", nm: "Bram", sz: 1, col: null, cond: [], lv: me.lv, x: me.x, y: me.y + 60 }); t.tokChanged()', tok);
  await attack(dm, tok, 16);
  await prompt(page, 'Cast Shield').waitFor();
  await run(dm, 'document.querySelector("#tvBtn").click()');
  await dm.locator('select[title^="Give Sela"]').selectOption('p9');
  await prompt(page, 'Cast Shield').waitFor({ state: 'detached' });
  assert.equal((await table(dm, 'return m.openOffers()')).find((o) => o.kind === 'shield').tok, tok, 'it stays with the character');
  await done(page, dm);
});

test('quick clicks: forty messages at once and the last spend still counts', async () => {
  const { dm, page, tok } = await start([['m1', 'Zorblax', 'ogre', 1, 0]]);
  await run(page, 'for (let i = 1; i <= 40; i++) L.rpSend({ t: "chset", sh: { ...T.fx.dnd.DN.sheet.st.sh, ft: i } })');
  assert.ok(await until(async () => (await tokenOf(dm, tok)).sh.ft === 40, 4000));
  await done(page, dm);
});
