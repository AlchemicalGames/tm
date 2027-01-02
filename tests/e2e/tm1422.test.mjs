// Nothing lost, turns right: the DM's page and a player's page can be refreshed in the middle of a fight; changing
// device leaves no second character; a sheet changed on two screens keeps both changes; the turn order, dying and what
// ends with a fight.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startRig, run, until, myTurn } from '../helpers/remote-rig.mjs';
import { cleanCharacter } from '../../src/rules/character.js';

let R;
before(async () => { R = await startRig(); });
after(async () => { await R?.stop(); });

const HERO = cleanCharacter({ nm: 'Sela', cls: 'Cleric 9', lvl: 9, hdn: 9, hp: 60, ac: 14, speed: 30, prof: 4, ab: { str: 14, dex: 14, con: 14, int: 10, wis: 18, cha: 10 }, sc: { atk: 8, dc: 16, ab: 'WIS' }, slots: { 1: 4, 2: 3, 3: 3 },
  atk: [{ n: 'Rapier', hit: 6, dmg: '1d8+2 Piercing', notes: 'Finesse' }], spells: [['Spiritual Weapon', 2], ['Hold Person', 2], ['Bless', 1], ['Power Word Kill', 9]].map(([n, lvl]) => ({ n, lvl })) });
const table = (dm, body, arg) => run(dm, `const m = await T.fx.dnd.dmPlayNow(); const D = await T.fx.dnd.loadDm(); const live = await T.fx.play.loadLive(); const me = V.tokens.find((x) => x.k === 'p'); ${body}`, arg);
const tokenOf = (page, id) => run(page, 'return JSON.parse(JSON.stringify(t.tokById(arg) || null))', id);
const at = (page, id) => run(page, 'const q = t.tokById(arg); const r = t.view.getBoundingClientRect(); return [r.left + q.x * t.cam.zoom + t.cam.panX, r.top + q.y * t.cam.zoom + t.cam.panY]', id);
const move = (dm, id, dx, dy = 0) => run(dm, 'const q = t.tokById(arg[0]); q.x += arg[1] * 60; q.y += arg[2] * 60; t.tokChanged()', [id, dx, dy]);
const sheet = (dm, sh) => table(dm, 'D.applySheet(me, { ...me.sh, ...arg })', sh);
const verdict = (dm) => dm.locator('#dnConfirm .plConfirm');
const next = (page, text) => page.locator('#dnNext button', { hasText: text });
const fight = (dm) => run(dm, 'const { on, started, round, pos, ord } = t.CB; return { on, started, round, cur: (ord[pos] || {}).id, ord: ord.map((e) => [e.id, e.init]) }');

async function start(mons = [['m1', 'Zorblax', 'ogre', 1, 0]], hero = HERO) {
  const { dm, link } = await R.host();
  dm.setDefaultTimeout(9000);
  const { page, tok } = await R.join(hero.nm, link);
  page.setDefaultTimeout(9000);
  await run(page, 'L.rpSend({ t: "char", c: arg })', hero);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  assert.ok(await until(() => run(dm, 'return !!(await T.fx.dnd.dmPlayNow())')));
  await run(dm, `await t.srdLoad(); const me = t.tokById(arg[0]); for (const [id, nm, mon, dx, dy] of arg[1]) V.tokens.push({ id, k: 'm', nm, mon, sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x + dx * 60, y: me.y + dy * 60, hp: 300, hpMax: 300 }); t.tokChanged()`, [tok, mons]);
  assert.ok(await until(() => run(page, 'return arg.every((id) => !!t.tokById(id))', mons.map((m) => m[0]))));
  return { dm, page, tok, link };
}
const looked = (dm) => dm.evaluate(() => new Promise((r) => setTimeout(r, 600))); // the bar and the table look at the turn every 400 ms
const turnOf = async (dm, id) => {
  await run(dm, 'if (!t.CB.started) { t.cbStart(); for (const x of [...t.CB.need.keys()]) t.cbInit(x, 10); } while (t.CB.ord[t.CB.pos].id !== arg) t.cbNext()', id);
  await looked(dm);
};
const back = async (page) => {
  await page.reload();
  assert.ok(await until(() => run(page, 'return V.loaded && V.tokens.length > 0')), 'the page is back');
};
const dmBack = async (dm) => {
  await back(dm);
  assert.ok(await until(() => run(dm, 'return !!(await T.fx.dnd.dmPlayNow()) && [...L.RS.pl.values()].some((p) => p.on)'), 30000), 'the player is back at the table');
};
const done = async (...pages) => {
  assert.deepEqual(R.problems.splice(0), []);
  for (const p of pages) await p.close();
};
const strike = async (page, id) => {
  assert.ok(await until(() => page.click('#dnBar .tab[data-k="a"]').then(() => page.isVisible('#dnSlots .aslot[aria-label="Rapier"]'))));
  await page.click('#dnSlots .aslot[aria-label="Rapier"]');
  assert.ok(await until(() => page.evaluate(() => document.body.classList.contains('dnAiming'))));
  await page.mouse.click(...(await at(page, id)));
};

test('the DM’s page refreshed: the fight, an open save and a waiting attack are all still there (DP1)', async () => {
  const { dm, page, tok } = await start();
  await turnOf(dm, tok);
  await run(dm, 't.cbNext(); t.cbNext()');
  await turnOf(dm, tok);
  await myTurn(page);
  await strike(page, 'm1');
  await verdict(dm).waitFor();
  await sheet(dm, { ft: 15, b: 1 });
  await table(dm, 'm.castFor(me, { sp: "Hold Person", tgts: [me.id], a: "wis", slot: 2 })');
  await page.locator('.dnSaveP', { hasText: 'Hold Person' }).waitFor();
  const was = await fight(dm);
  await dmBack(dm);
  assert.deepEqual(await fight(dm), was, 'the same round, turn and order');
  await page.locator('.dnSaveP', { hasText: 'Hold Person' }).waitFor();
  await looked(dm);
  const { sh } = await tokenOf(dm, tok);
  assert.deepEqual([sh.ft, sh.b], [15, 1], 'the turn under way didn’t begin again');
  await run(dm, 'window.__r = Math.random; Math.random = () => 0.01'); // the table rolls the die: a 1 fails
  await page.locator('.dnSaveP [data-s="1"]').click();
  assert.ok(await until(async () => ((await tokenOf(dm, tok)).cond || []).includes('paralyzed')), 'the save counts');
  await run(dm, 'Math.random = window.__r');
  await verdict(dm).locator('[data-v="hit"]').click();
  await next(page, 'Roll damage').click();
  await verdict(dm).locator('[data-v="apply"]').click();
  assert.ok(await until(async () => (await tokenOf(dm, 'm1')).hp < 300), 'the damage lands');
  await done(page, dm);
});

test('a player’s page refreshed while the DM decides, and again with Roll damage up, keeps the hit (DP3)', async () => {
  const { dm, page, tok } = await start();
  await turnOf(dm, tok);
  await myTurn(page);
  await strike(page, 'm1');
  await verdict(dm).waitFor();
  await page.locator('#dnNext', { hasText: 'waiting on the DM' }).waitFor(); // its page knows the roll too
  await back(page);
  await page.locator('#dnNext', { hasText: 'waiting on the DM' }).waitFor();
  await verdict(dm).locator('[data-v="hit"]').click();
  await next(page, 'Roll damage').waitFor();
  await back(page);
  await next(page, 'Roll damage').click();
  await verdict(dm).locator('[data-v="apply"]').click();
  assert.ok(await until(async () => (await tokenOf(dm, 'm1')).hp < 300));
  await done(page, dm);
});

test('a verdict given while the player’s page is away reaches it when it is back (DP3)', async () => {
  const { dm, page, tok } = await start();
  await turnOf(dm, tok);
  await myTurn(page);
  await strike(page, 'm1');
  await verdict(dm).waitFor();
  await page.locator('#dnNext', { hasText: 'waiting on the DM' }).waitFor(); // its page knows the roll too
  const url = page.url();
  await page.goto('about:blank');
  await verdict(dm).locator('[data-v="hit"]').click();
  await page.goto(url);
  await next(page, 'Roll damage').waitFor();
  await done(page, dm);
});

test('the DM’s own undecided attack and rolled hit outlast a refresh (DP1)', async () => {
  const { dm, page, tok } = await start();
  await turnOf(dm, 'm1');
  await dm.click('#dnSlots .aslot[aria-label="Greatclub"]');
  assert.ok(await until(() => dm.evaluate(() => document.body.classList.contains('dnAiming'))));
  await dm.mouse.click(...(await at(dm, tok)));
  const card = dm.locator('#plReveal .plConfirm');
  await card.locator('[data-v="hit"]').waitFor();
  await dmBack(dm);
  await card.locator('[data-v="hit"]').click();
  await next(dm, 'Roll damage').waitFor();
  await dmBack(dm);
  await next(dm, 'Roll damage').click();
  await card.locator('[data-v="apply"]').click();
  assert.ok(await until(async () => (await tokenOf(dm, tok)).hp < 60));
  await done(page, dm);
});

test('the phone that slept while its player moved to a laptop is told, and makes no second character (DP7)', async () => {
  const { dm, page, tok, link } = await start();
  const party = () => run(dm, 'return V.tokens.filter((x) => x.k === "p").length');
  const n = await party();
  // asleep: its connection is gone and it can't try again yet
  await run(page, 'window.sleepT = setInterval(() => { clearTimeout(L.RPS.rt); }, 20); L.RPS.conn.close()');
  assert.ok(await until(() => run(dm, 'return L.RS.away.has(arg)', tok)));
  const laptop = await R.join('Sela', link);
  assert.equal(laptop.tok, tok);
  await run(page, 'clearInterval(window.sleepT)');
  await page.reload();
  assert.ok(await until(async () => /moved to another device/.test(await page.locator('#rpStat').textContent())), await page.locator('#rpStat').textContent());
  assert.equal(await party(), n);
  assert.ok(await run(dm, 'return [...L.RS.pl.values()].filter((p) => p.on).length === 1'));
  await done(page, laptop.page, dm);
});

test('joining on a second device while the first is connected asks first, then moves the character (DP8)', async () => {
  const { dm, page, tok, link } = await start();
  const second = await R.newPage('second');
  await second.goto(link);
  const join = async () => {
    await second.click('#rpWho [data-who="name"]');
    await second.fill('#rpName', 'Sela');
    await second.click('#rpJoin');
  };
  await join();
  await second.locator('#rpStat', { hasText: 'already playing from another device' }).waitFor();
  assert.equal(await run(dm, 'return V.tokens.filter((x) => x.k === "p" && x.nm === "Sela").length'), 1);
  await second.click('text=Another name');
  await second.locator('#rpWho').waitFor();
  await join();
  await second.click('text=Take over here');
  assert.ok(await until(() => run(second, 'return L.RPS.tok === arg && V.loaded', tok)), 'the same character');
  assert.ok(await until(async () => /moved to another device/.test(await page.locator('#rpStat').textContent())), 'the first is told');
  assert.ok((await tokenOf(dm, tok)).ch, 'with its sheet');
  await done(page, second, dm);
});

const RAGER = cleanCharacter({ nm: 'Grog', cls: 'Barbarian 9', lvl: 9, hdn: 9, hp: 80, ac: 15, speed: 30, prof: 4, ab: { str: 18, dex: 14, con: 16, int: 8, wis: 10, cha: 10 }, slots: {}, atk: [{ n: 'Greataxe', hit: 8, dmg: '1d12+4 Slashing' }], spells: [] });
const conds = async (dm, id) => (await tokenOf(dm, id)).cond || [];
const spent = (page, L) => run(page, 'return (T.fx.dnd.DN.sheet.st.sh.sl || {})[arg] || 0', L);

test('a sheet changed on both screens: a slot given back at once, a change of coins and a gift, two edits (DP16, R2T4, R2T5)', async () => {
  const { dm, page, tok } = await start();
  await sheet(dm, { sl: { 1: 2 }, coins: { gp: 10 } });
  assert.ok(await until(async () => (await spent(page, 1)) === 2));
  await page.keyboard.press('Escape');
  await page.click('#hudBtns [data-p="sheet"], #dnBtn');
  await page.locator('#dnSheetP .dnSheet').waitFor();
  // the player gives a slot back just after the DM touched the sheet: by message, as the bar sends it
  await run(page, 'L.rpSend({ t: "chset", ch: { add: { sl: { 1: -1 } } } })');
  assert.ok(await until(async () => (await tokenOf(dm, tok)).sh.sl[1] === 1), 'the slot is back');
  // 5 gp into 50 sp, while 7 gp is on its way to them
  await sheet(dm, { coins: { gp: 17 } });
  await run(page, 'L.rpSend({ t: "chset", ch: { coins: { gp: -5, sp: 50 } } })');
  assert.ok(await until(async () => { const { coins } = (await tokenOf(dm, tok)).sh; return coins.gp === 12 && coins.sp === 50; }), 'both');
  await run(page, 'L.rpSend({ t: "chset", ch: { coins: { gp: -40, sp: 400 } } })');
  await page.locator('text=Those coins aren’t there any more').waitFor();
  // the player has the editor open while the DM edits the same sheet
  await page.click('.sheetPen');
  await page.locator('#dnSheetP [data-f="edit"]').click();
  await page.fill('#dnEdit [data-k="race"]', 'Elf');
  await table(dm, 'D.tokenSheet(me)');
  await dm.locator('#dnSh .hdr>[data-f=menu]').click();
  await dm.locator('#dnSh [data-f="edit"]').click();
  await dm.fill('#dnBody [data-k="ac"]', '19');
  await dm.locator('#dnBody [data-f="save"]').click();
  assert.ok(await until(() => table(dm, 'return D.charOf(me).ac === 19')));
  await page.locator('#dnEdit [data-f="save"]').click();
  assert.ok(await until(() => table(dm, 'const c = D.charOf(me); return c.race === "Elf" && c.ac === 19')), 'both edits are there');
  await done(page, dm);
});

test('End combat ends what lasts until a turn: dodging, reckless, dashing, disengaged, shielded (FF5)', async () => {
  const { dm, page, tok } = await start();
  await turnOf(dm, tok);
  await table(dm, 'for (const c of ["dodging", "reckless", "dashing", "disengaged", "shielded", "prone"]) m.setCond(me, c, 1, me)');
  assert.equal((await conds(dm, tok)).length, 6);
  await run(dm, 't.cbEndCombat()');
  assert.ok(await until(async () => (await conds(dm, tok)).join() === 'prone'), String(await conds(dm, tok)));
  await done(page, dm);
});

test('a rage ends at 0 HP, and the DM is asked after an idle turn (R2F6, CF17)', async () => {
  const { dm, page, tok } = await start(undefined, RAGER);
  await turnOf(dm, tok);
  await table(dm, 'm.setCond(me, "raging", 1, me)');
  await table(dm, 'D.damage(me, 3)');
  await turnOf(dm, 'm1');
  assert.equal(await dm.locator('.dnRage').count(), 0, 'hurt this round');
  await turnOf(dm, tok);
  await turnOf(dm, 'm1');
  await dm.locator('.dnRage [data-g="0"]').click();
  assert.ok((await conds(dm, tok)).includes('raging'));
  await turnOf(dm, tok);
  await turnOf(dm, 'm1');
  await dm.locator('.dnRage [data-g="1"]').click();
  assert.ok(!(await conds(dm, tok)).includes('raging'));
  await table(dm, 'm.setCond(me, "raging", 1, me)');
  await table(dm, 'D.damage(me, 90)');
  assert.ok(await until(async () => { const c = await conds(dm, tok); return c.includes('unconscious') && !c.includes('raging'); }));
  await done(page, dm);
});

test('three failures by being hit, and Power Word Kill, ask the DM "dead?"; stable has no death save to roll (FF6, R2F5, FF12)', async () => {
  const { dm, page, tok } = await start();
  const card = dm.locator('.dnMassive');
  await table(dm, 'D.damage(me, 65)');
  for (let i = 0; i < 3; i++) await table(dm, 'D.damage(me, 2)');
  await card.waitFor();
  assert.match(await card.textContent(), /Three failed death saves/);
  await card.locator('[data-m="0"]').click();
  await table(dm, 'D.applySheet(me, { ...me.sh, ds: [3, 0] })');
  await page.locator('#dnSlots .wait', { hasText: 'stable' }).waitFor();
  assert.equal(await page.locator('.dsRoll').count(), 0);
  await table(dm, 'm.castFor(me, { sp: "Power Word Kill", tgts: [me.id], slot: 9, byDm: 1 })');
  await card.waitFor();
  assert.match(await card.textContent(), /Power Word Kill/);
  await card.locator('[data-m="1"]').click();
  assert.ok((await conds(dm, tok)).includes('dead'));
  await done(page, dm);
});

test('a new "dead?" card stays when the one about death saves is taken back (TM1.43.5)', async () => {
  const { dm, page } = await start();
  const card = dm.locator('.dnMassive');
  await table(dm, 'D.damage(me, 65)');
  for (let i = 0; i < 3; i++) await table(dm, 'D.damage(me, 2)');
  await card.filter({ hasText: 'Three failed death saves' }).waitFor();
  // in one go, before the table's once-a-second look: no longer dying, and a spell that kills
  await table(dm, 'D.applySheet(me, { ...me.sh, ds: [3, 0] }); m.castFor(me, { sp: "Power Word Kill", tgts: [me.id], slot: 9, byDm: 1 })');
  await card.filter({ hasText: 'Power Word Kill' }).waitFor();
  await dm.waitForTimeout(2500);
  assert.equal(await card.filter({ hasText: 'Power Word Kill' }).count(), 1, 'the DM can still answer');
  await done(page, dm);
});

test('a spiritual weapon is a marker: a free square, no turn, no conditions or attacks, gone with its caster (R2F1, R2F8, FF11)', async () => {
  const { dm, page, tok } = await start([['m1', 'Zorblax', 'ogre', 1, 0], ['m2', 'Grub', 'ogre', 2, 0]]);
  await turnOf(dm, tok);
  await table(dm, 'm.castFor(me, { sp: "Spiritual Weapon", tgts: ["m1"], slot: 2 })');
  assert.ok(await until(() => run(dm, 'return V.tokens.some((x) => x.sw)')));
  const w = await run(dm, 'const w = V.tokens.find((x) => x.sw); return { id: w.id, shared: V.tokens.filter((o) => o !== w && Math.hypot(o.x - w.x, o.y - w.y) < 30).length }');
  assert.equal(w.shared, 0, 'on a square of its own');
  assert.equal(await table(dm, 'return m.setCond(t.tokById(arg), "poisoned", 1, me, 60)', w.id), false);
  await turnOf(dm, 'm1');
  assert.ok(!(await fight(dm)).ord.some(([id]) => id === w.id), 'not in the turn order');
  await move(dm, 'm1', 4);
  await looked(dm);
  assert.ok(!(await table(dm, 'return m.openOffers()')).some((o) => o.tok === w.id));
  await table(dm, 'me.cond = ["dead"]; t.tokChanged()');
  assert.ok(await until(() => run(dm, 'return !V.tokens.some((x) => x.sw)')), 'gone with its caster');
  await done(page, dm);
});

test('the turn order on the page: the dead and the hidden are passed by, a number is corrected by hand (FF7, DP17, coreM19)', async () => {
  const { dm, page } = await start([['m1', 'Zorblax', 'ogre', 1, 0], ['m2', 'Grub', 'ogre', 2, 0]]);
  await turnOf(dm, 'm1');
  await run(dm, 't.tokById("m2").hide = true; t.tokChanged()');
  assert.ok(await until(async () => !(await fight(dm)).ord.some(([id]) => id === 'm2')));
  await table(dm, 'me.cond = ["dead"]; me.hp = 0; t.tokChanged()');
  const { round } = await fight(dm);
  await run(dm, 't.cbNext()');
  assert.deepEqual([(await fight(dm)).cur, (await fight(dm)).round], ['m1', round + 1]);
  await table(dm, 'me.cond = []; me.hp = 5; t.tokChanged()');
  await dm.locator('.cbN').first().click();
  await dm.fill('.cbEd', '3');
  await dm.press('.cbEd', 'Enter');
  assert.ok(await until(async () => (await fight(dm)).ord.some(([, n]) => n === 3)));
  await done(page, dm);
});

test('a thrown flask outlasts a refresh before the DM’s Hit: the target burns (G12)', async () => {
  const { dm, page, tok } = await start(undefined, cleanCharacter({ ...HERO, gear: [{ n: 'Alchemist’s fire (flask)', q: 2 }] }));
  await turnOf(dm, tok);
  await myTurn(page);
  const flask = page.locator('#dnSlots .aslot[aria-label^="Alchemist"]');
  assert.ok(await until(() => page.click('#dnBar .tab[data-k="i"]').then(() => flask.isVisible())));
  await flask.click();
  assert.ok(await until(() => page.evaluate(() => document.body.classList.contains('dnAiming'))));
  await page.mouse.click(...(await at(page, 'm1')));
  await verdict(dm).waitFor();
  await page.locator('#dnNext', { hasText: 'waiting on the DM' }).waitFor(); // its page knows the roll too
  await back(page);
  await page.locator('#dnNext', { hasText: 'waiting on the DM' }).waitFor();
  await verdict(dm).locator('[data-v="hit"]').click();
  assert.ok(await until(async () => ((await tokenOf(dm, 'm1')).og || []).some((o) => o.type === 'fire')), 'burning each turn');
  await done(page, dm);
});
