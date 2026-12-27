// Items and rests, on a player's page with the DM's table beside it: what the DM gives is ready to use, a thrown weapon is
// grey until it is picked up, charges are asked for and come back by their own rules, magic arrows, and what each rest puts right.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startRig, run, until, myTurn } from '../helpers/remote-rig.mjs';
import { cleanCharacter } from '../../src/rules/character.js';

let R;
before(async () => { R = await startRig(); });
after(async () => { await R?.stop(); });

const FIGHTER = cleanCharacter({ nm: 'Brakk', cls: 'Fighter 5', lvl: 5, hp: 44, ac: 12, ab: { str: 16, dex: 14 }, prof: 3,
  atk: [{ n: 'Dagger', hit: 6, dmg: '1d4+3 piercing', notes: 'finesse, light, thrown, range (20/60)' }, { n: 'Shortbow', hit: 5, dmg: '1d6+2 piercing', notes: 'ammunition, range (80/320)' }],
  gear: [{ n: 'Dagger', q: 2 }, { n: 'Shortbow', q: 1 }, { n: 'Arrows', q: 20 }, { n: 'Alchemist’s fire (flask)', q: 2 }, { n: 'Chain Mail', q: 1 }] });
const CLERIC = cleanCharacter({ nm: 'Mira', cls: 'Cleric 10', lvl: 10, hp: 60, ab: { wis: 18 }, prof: 4, sc: { atk: 8, dc: 16, ab: 'WIS' }, slots: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2 }, gear: [{ n: 'Pearl of Power', q: 1 }] });

const tokenOf = (dm, id) => run(dm, 'return JSON.parse(JSON.stringify(t.tokById(arg)))', id);
const sheet = async (dm, id) => (await tokenOf(dm, id)).sh || {};
const table = (dm, body, arg) => run(dm, `const m = await T.fx.dnd.dmPlayNow(); const D = await T.fx.dnd.loadDm(); ${body}`, arg);
const tab = (page, k) => page.click(`#dnBar .tab[data-k="${k}"]`);
const at = (n) => `#dnSlots .aslot[aria-label="${n}"]`;
const slot = async (page, k, n) => {
  assert.ok(await until(() => tab(page, k).then(() => page.isVisible(at(n)))), `${n} is on the bar`);
  await page.click(at(n));
};
async function aimAt(page, id) {
  assert.ok(await until(() => page.evaluate(() => document.body.classList.contains('dnAiming'))), 'aiming');
  const [x, y] = await run(page, 'const q = t.tokById(arg); const r = t.view.getBoundingClientRect(); return [r.left + q.x * t.cam.zoom + t.cam.panX, r.top + q.y * t.cam.zoom + t.cam.panY]', id);
  await page.mouse.move(x, y);
  await page.mouse.click(x, y);
}
const miss = (dm) => dm.click('#dnConfirm [data-v="miss"]');
const rests = (dm, kind) => run(dm, 'const P = { ...T.fx.play, ...(await T.fx.play.loadLive()) }; P.dm.dmClock("rest:" + arg)', kind === 'short' ? 3600 : 28800);
async function start(c, init = '') {
  const { dm, link } = await R.host({ init });
  const { page, tok } = await R.join(c.nm, link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', c);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  await run(dm, `const me = t.tokById(arg); const c = T.art.CELL; V.tokens.push({ id: 'g1', k: 'm', nm: 'Goblin 3', mon: 'goblin', sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x + 3 * c, y: me.y, hp: 40, hpMax: 40 }); t.tokChanged(); await t.srdLoad()`, tok);
  // two or three squares off, wherever this player can see it
  let seen = false;
  for (const [dx, dy] of [[3, 0], [0, 3], [-3, 0], [0, -3], [2, 0], [0, 2], [-2, 0], [0, -2]]) {
    await run(dm, 'const me = t.tokById(arg[0]), g = t.tokById("g1"), c = T.art.CELL; g.x = me.x + arg[1] * c; g.y = me.y + arg[2] * c; t.tokChanged()', [tok, dx, dy]);
    if ((seen = await until(() => run(page, 'return !!t.tokById("g1")'), 1500))) break;
  }
  assert.ok(seen, 'the player sees the goblin');
  dm.setDefaultTimeout(8000);
  page.setDefaultTimeout(8000);
  return { dm, page, tok };
}
async function fight(dm, page, tok) {
  await run(dm, 't.cbStart(); for (const id of [...t.CB.need.keys()]) t.cbInit(id, id === arg ? 40 : 5)', tok);
  assert.ok(await until(() => run(dm, 'if (t.CB.started && t.CB.ord[t.CB.pos].id !== arg) t.cbNext(); return t.CB.started && t.CB.ord[t.CB.pos].id === arg', tok)), 'the player’s turn');
  assert.ok(await myTurn(page));
}
const done = async (...pages) => {
  assert.deepEqual(R.problems, []);
  for (const p of pages) await p.close();
};
/** The DM's own way: Give item… in the token's menu, searched by name. */
async function give(dm, tok, name, q = 1) {
  await run(dm, 'await T.fx.dnd.startDmPlay(); t.showTokMenu(t.tokById(arg), 300, 300)', tok);
  assert.ok(await until(() => dm.evaluate(() => !!document.querySelector('#tokMenu .dnGiveBtn'))), 'Give item… in the token menu');
  await dm.evaluate(() => document.querySelector('#tokMenu .dnGiveBtn').click());
  await dm.waitForSelector('#dnGive:not([hidden])');
  await dm.fill('#dnGive input[type=search]', name);
  await dm.fill('#dnGive input[type=number]', String(q));
  const pick = (n) => [...document.querySelectorAll('#dnGive .row')].find((r) => r.querySelector('.tx').firstChild.textContent === n);
  assert.ok(await until(() => dm.evaluate(`!!(${pick})(${JSON.stringify(name)})`)), `${name} in the Armoury`);
  const had = ((await sheet(dm, tok)).gx || []).length;
  await dm.evaluate(`(${pick})(${JSON.stringify(name)}).querySelector('button.g').click()`);
  assert.ok(await until(async () => ((await sheet(dm, tok)).gx || []).length === had + q), `${name} given`);
  await dm.evaluate(() => document.querySelector('#dnGive .x').click());
}

test('a gift is ready to use; daggers grey out when both are thrown, one click picks one up, the end of the fight the rest', async () => {
  const { dm, page, tok } = await start(FIGHTER);
  await give(dm, tok, 'Longsword');
  assert.ok(await until(() => tab(page, 'a').then(() => page.isVisible(at('Longsword')))), 'its attack is on the player’s bar');
  await fight(dm, page, tok);
  await slot(page, 'a', 'Dagger');
  await aimAt(page, 'g1');
  await miss(dm);
  assert.ok(await until(async () => ((await sheet(dm, tok)).th || {}).dagger === 1));
  assert.equal(await page.isVisible('#dnSlots .aslot.lying'), false, 'one still in hand');
  await slot(page, 'a', 'Dagger');
  await aimAt(page, 'g1');
  await miss(dm);
  assert.ok(await until(() => page.isVisible('#dnSlots .aslot.lying[aria-label="Dagger"]')), 'the last one is thrown');
  await page.click(at('Dagger'));
  assert.ok(await until(async () => ((await sheet(dm, tok)).th || {}).dagger === 1), 'picked up');
  assert.equal(await page.isVisible('#dnSlots .aslot.lying'), false);
  // a flask isn't one of the Attack action's attacks
  await run(dm, 'const q = t.tokById(arg); q.sh = { ...q.sh, a: 0, x: 0 }; t.tokChanged()', tok);
  assert.ok(await until(() => run(page, 'const s = T.fx.dnd.DN.sheet.st.sh; return !s.a && !s.x')));
  await slot(page, 'i', 'Alchemist’s fire');
  await aimAt(page, 'g1');
  assert.ok(await until(async () => (await sheet(dm, tok)).a === 1), 'the whole action');
  await miss(dm);
  // armour in a fight is told to the DM
  await slot(page, 'i', 'Chain Mail');
  assert.ok(await until(() => table(dm, 'const P = { ...T.fx.play, ...(await T.fx.play.loadLive()) }; return P.PL.log.some((x) => /puts on Chain Mail/.test(x.text.map((q) => q[0]).join("")))')), 'in the log');
  await run(dm, 't.cbEndCombat()');
  assert.ok(await until(async () => !(await sheet(dm, tok)).th), 'all back');
  await done(page, dm);
});

test('charges: two wands, how many to spend, rolled back at dawn; a magic arrow; beads never come back', async () => {
  const { dm, page, tok } = await start(FIGHTER, 'localStorage.setItem("tm1:dnd-house", JSON.stringify({ ammo: 1 }));'); // Ammo depletion on
  await give(dm, tok, 'Wand of Magic Missiles', 2);
  await give(dm, tok, 'Necklace of Fireballs');
  await give(dm, tok, 'Arrow, +1');
  const wand = 'arm.wand-of-magic-missiles';
  assert.ok(await until(() => tab(page, 'i').then(() => page.isVisible(at('Wand of Magic Missiles')))));
  assert.ok(await until(async () => /14\/14/.test(await page.textContent(at('Wand of Magic Missiles')))), 'each wand has its own'); // the count comes once the item's own data has loaded
  await page.click(at('Wand of Magic Missiles'));
  await page.locator('#dnNext button', { hasText: /^3$/ }).click();
  assert.ok(await until(async () => (await sheet(dm, tok)).rs[wand] === 3), 'three charges');
  await table(dm, 'D.applySheet(t.tokById(arg), { ...t.tokById(arg).sh, rs: { "arm.wand-of-magic-missiles": 14, "arm.necklace-of-fireballs": 4 } })', tok);
  await run(dm, 'window.__r = Math.random; Math.random = () => 0.01');
  await rests(dm, 'long');
  await run(dm, 'Math.random = window.__r');
  assert.deepEqual((await sheet(dm, tok)).rs['arm.necklace-of-fireballs'], 4, 'the beads are gone for good');
  const left = (await sheet(dm, tok)).rs[wand] || 0;
  assert.ok(left >= 0 && left <= 10, `1d6 + 1 for each wand: ${left} still spent`);
  // the magic arrow is a choice beside the aim
  await slot(page, 'a', 'Shortbow');
  const [x, y] = await run(page, 'const q = t.tokById("g1"); const r = t.view.getBoundingClientRect(); return [r.left + q.x * t.cam.zoom + t.cam.panX, r.top + q.y * t.cam.zoom + t.cam.panY]');
  await page.mouse.click(x, y, { button: 'right' });
  await page.locator('#dnAimPop [data-tg]', { hasText: 'Arrow' }).click();
  await aimAt(page, 'g1');
  const roll = () => run(dm, 'const P = { ...T.fx.play, ...(await T.fx.play.loadLive()) }; const e = P.PL.log.filter((q) => q.roll && /Shortbow/.test(q.text.map((z) => z[0]).join(""))).pop(); return e ? e.roll.bonus.reduce((n, b) => n + b.v, 0) : null');
  assert.ok(await until(async () => (await roll()) === 6), `+5 and the arrow’s +1: ${await roll()}`);
  await miss(dm);
  assert.ok(await until(async () => Object.values((await sheet(dm, tok)).as || {}).includes(1)), 'one arrow spent');
  assert.equal((await sheet(dm, tok)).qn['arm.arrow-1'], 0, 'the magic one');
  // no arrows left: it doesn’t shoot
  await table(dm, 'const q = t.tokById(arg); D.applySheet(q, { ...q.sh, qn: { ...q.sh.qn, "ammo.arrow": 0, "n:arrows": 0, "item.arrows": 0, "arm.arrows-20": 0 }, as: {} })', tok);
  await slot(page, 'a', 'Shortbow');
  await aimAt(page, 'g1');
  assert.ok(await until(() => page.evaluate(() => /no Arrows? left/i.test(document.body.textContent))), 'told there are none left');
  assert.equal((await sheet(dm, tok)).as, undefined, 'and nothing was shot');
  await done(page, dm);
});

test('a short rest leaves conditions and slots; a long rest puts all right, an NPC’s too; a god who answered waits a week', async () => {
  const { dm, page, tok } = await start(CLERIC);
  await table(dm, 'const q = t.tokById(arg); m.setCond(q, "poisoned", 1, null); m.setCond(q, "petrified", 1, null); D.applySheet(q, { ...q.sh, sl: { 3: 2, 5: 1 }, rs: { cd: 1 } })', tok);
  await rests(dm, 'short');
  let q = await tokenOf(dm, tok);
  assert.deepEqual([q.cond.includes('poisoned'), q.cond.includes('petrified'), q.sh.sl[3], q.sh.rs.cd], [true, true, 2, undefined]);
  await table(dm, 'm.setCond(t.tokById(arg), "petrified", 0, null)', tok); // (it couldn’t act)
  // one slot back from the pearl
  await slot(page, 'i', 'Pearl of Power');
  assert.equal(await page.locator('#dnNext button', { hasText: '5th' }).count(), 0, 'none above 3rd level');
  await page.locator('#dnNext button', { hasText: '3rd' }).click();
  assert.ok(await until(async () => { const s = await sheet(dm, tok); return s.sl[3] === 1 && s.rs['arm.pearl-of-power'] === 1; }), 'back, and the pearl is spent');
  await run(dm, 'window.__r = Math.random; Math.random = () => 0.01');
  await slot(page, 'a', 'Divine Intervention');
  assert.ok(await until(async () => ((await sheet(dm, tok)).dy || {}).di === 7), JSON.stringify(await sheet(dm, tok)));
  await run(dm, 'Math.random = window.__r');
  // an NPC with the same sheet
  await run(dm, 'const q = t.tokById(arg); V.tokens.push({ ...JSON.parse(JSON.stringify(q)), id: "n1", k: "m", npc: 1, nm: "Old Mira", x: q.x, y: q.y + 2 * T.art.CELL, hp: 3, cond: ["cursed", "poisoned"].filter((c) => t.CONDMAP ? t.CONDMAP[c] : true), sh: { sl: { 1: 4 } } }); t.tokChanged()', tok);
  await rests(dm, 'long');
  q = await tokenOf(dm, tok);
  assert.deepEqual([q.cond, q.sh.sl, q.sh.rs, q.sh.dy], [[], {}, { di: 1 }, { di: 6 }]);
  const n = await tokenOf(dm, 'n1');
  assert.deepEqual([n.hp, n.cond, n.sh.sl], [60, [], {}], 'the NPC rested too');
  for (let i = 0; i < 6; i++) await rests(dm, 'long');
  assert.deepEqual((await sheet(dm, tok)).rs, {}, 'a week later');
  await done(page, dm);
});
