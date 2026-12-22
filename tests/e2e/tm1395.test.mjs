// TM1.39.5, class and book features on the DM's table with a player beside it. The DM's library (faked, made-up features) gives the
// player's typed subclass an area save, a choice and an attack; the paladin's aura, Bless and the metamagic saves come with them.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startRig, run, until } from '../helpers/remote-rig.mjs';
import { cleanCharacter } from '../../src/rules/character.js';

let R;
before(async () => { R = await startRig(); });
after(async () => { await R?.stop(); });

const feat = (id, name, o) => ({ id: 'book.' + id, name, src: 'Test', kind: 'ability', for: 'feature', when: 'action', does: 'A made-up test feature.', ...o });
const BOOKS = { file: 'books-features', made: 'test', slots: [
  feat('t-blaze', 'Morning Blaze', { aim: 'area', range: { say: 'Self', ft: 0 }, area: { sh: 'emanation', ft: 30, w: 5, from: 'self' }, cls: 'cleric', sub: 'lantern', lvl: 2, dcAb: 'wis', roll: { save: 'con', half: true, side: 'foes' }, fail: [{ b: 'damage', dice: '2d10', lvl: 1, type: 'radiant' }] }),
  feat('t-look', 'Odd Look', { cls: 'cleric', sub: 'lantern', lvl: 2, aim: 'foe', range: { ft: 60 }, dcAb: 'cha', roll: { save: 'wis' }, fail: [{ b: 'choose', of: 'charmed or frightened', with: [{ b: 'condition', cond: 'charmed', dur: 60 }, { b: 'condition', cond: 'frightened', dur: 60 }] }] }),
  feat('t-fist', 'Bell Fist', { cls: 'cleric', sub: 'lantern', lvl: 2, aim: 'foe', roll: { attack: 'm', ab: 'str' }, hit: [{ b: 'damage', dice: '1d8', type: 'thunder' }, { b: 'condition', cond: 'deafened', dur: 60 }] }),
] };
// the DM's page has a library: GitHub answered inside the page
const LIBRARY = `localStorage.setItem('tm1:gh', JSON.stringify({ owner: 'o', repo: 'r', token: 'test-token' })); localStorage.setItem('tm1:store', '"github"');
  { const real = globalThis.fetch; const text = ${JSON.stringify(JSON.stringify(BOOKS))};
    const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
    globalThis.fetch = async (q, o = {}) => {
      const url = new URL(typeof q === 'string' ? q : q.url || String(q), location.href);
      if (url.hostname !== 'api.github.com') return real(q, o);
      if ((o.method || 'GET') !== 'GET') return json({ message: 'no writes in this test' }, 403);
      if (url.pathname === '/repos/o/r') return json({ full_name: 'o/r', private: true, permissions: { push: true } });
      if (url.pathname === '/repos/o/r/contents/slots') return json([{ name: 'books-features.slots.json', path: 'slots/books-features.slots.json', type: 'file', sha: 's1' }]);
      if (url.pathname === '/repos/o/r/contents/slots/books-features.slots.json') return /raw/.test(JSON.stringify(o.headers || {})) ? new Response(text) : json({ sha: 's1', content: btoa(text), encoding: 'base64' });
      return json({ message: 'Not Found' }, 404);
    }; }`;

const HERO = cleanCharacter({ nm: 'Brakk', cls: 'Cleric 6 (Lantern) / Paladin 6 / Barbarian 1', lvl: 13, hp: 90, speed: 30, prof: 5, ab: { str: 18, dex: 10, con: 14, wis: 60, cha: 60 }, sv: { wis: 0 }, sk: { athletics: 9 }, sc: { atk: 30, dc: 30, ab: 'WIS' }, slots: { 1: 4 },
  atk: [{ n: 'Mace', hit: '+30', dmg: '1d6+3 bludgeoning' }], spells: [{ n: 'Fireball', lvl: 3 }] });
const tokenOf = (page, id) => run(page, 'return JSON.parse(JSON.stringify(t.tokById(arg)))', id);
const has = async (page, id, c) => ((await tokenOf(page, id)).cond || []).includes(c);
const table = (dm, body, arg) => run(dm, `const m = await T.fx.dnd.dmPlayNow(); const me = V.tokens.find((x) => x.k === 'p'); const g = t.tokById('g1'); ${body}`, arg);

async function start({ library = false, hero = HERO } = {}) {
  const { dm, link } = await R.host(library ? { init: LIBRARY } : {});
  const { page, tok } = await R.join('Brakk', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', hero);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  assert.ok(await until(() => run(dm, 'return !!(await T.fx.dnd.dmPlayNow())')));
  await run(dm, `const me = t.tokById(arg); for (const [id, dx] of [['g1', 60], ['g2', 120]]) V.tokens.push({ id, k: 'm', nm: id, mon: 'ogre', sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x + dx, y: me.y, hp: 400, hpMax: 400 }); t.tokChanged(); await t.srdLoad()`, tok);
  assert.ok(await until(() => run(page, 'return !!t.tokById("g2")')));
  for (const p of [dm, page]) p.setDefaultTimeout(8000);
  return { dm, page, tok };
}
const label = (name) => `#dnSlots .aslot[aria-label="${name}"]`;
const slot = async (page, tab, name) => {
  assert.ok(await until(() => page.click(`#dnBar .tab[data-k="${tab}"]`).then(() => page.isVisible(label(name))), 10000), `${name} is on the bar`);
  await page.click(label(name));
};
async function clickMap(page, id, dx = 0, dy = 0) {
  assert.ok(await until(() => page.evaluate(() => document.body.classList.contains('dnAiming') || document.body.classList.contains('dnAreaAim'))), 'aiming');
  const [x, y] = await run(page, 'const q = t.tokById(arg[0]); const r = t.view.getBoundingClientRect(); return [r.left + (q.x + arg[1]) * t.cam.zoom + t.cam.panX, r.top + (q.y + arg[2]) * t.cam.zoom + t.cam.panY]', [id, dx, dy]);
  await page.mouse.move(x, y);
  await page.mouse.click(x, y);
}
const verdict = async (dm, v) => {
  assert.ok(await until(() => dm.isVisible(`#dnConfirm [data-v="${v}"]`)), `the DM is asked: ${v}`);
  await dm.click(`#dnConfirm [data-v="${v}"]`);
};
const fresh = (dm) => table(dm, 'const D = await T.fx.dnd.loadDm(); D.applySheet(me, { ...me.sh, a: 0, b: 0, x: 0 })');
const done = async (...pages) => {
  assert.deepEqual(R.problems, []);
  for (const p of pages) await p.close();
};

test('a typed subclass’s book features act: an area of enemies, a choice, an attack that also deafens', async () => {
  const { dm, page, tok } = await start({ library: true });
  await run(dm, 'const me = t.tokById(arg); V.tokens.push({ id: "pal", k: "p", nm: "pal", sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x, y: me.y + 60, hp: 30, hpMax: 30 }); t.tokChanged()', tok);
  await slot(page, 'a', 'Morning Blaze');
  await clickMap(page, 'g1');
  await dm.locator('#dnSaves .round', { hasText: 'Constitution' }).waitFor();
  assert.match(await dm.locator('#dnSaves .round').first().textContent(), /g1/);
  assert.doesNotMatch(await dm.locator('#dnSaves .round').first().textContent(), /pal/, 'not the caster’s own side');
  await page.click('#dnNext button:text-is("Roll damage")');
  await dm.click('#dnSaves [data-do="roll"]');
  assert.ok(await until(() => dm.isVisible('#dnSaves [data-do="dmg"]')));
  await dm.click('#dnSaves [data-do="dmg"]');
  assert.ok(await until(async () => (await tokenOf(dm, 'g1')).hp <= 400 - 4), '2d10 + 6, half at least');
  await run(dm, 'document.querySelectorAll("#dnSaves .round button[data-do=close]").forEach((b) => b.click()); V.tpls.length = 0; t.tokChanged()');

  await fresh(dm);
  await slot(page, 'a', 'Odd Look');
  await page.click('#dnNext button:text-is("Frightened")');
  await clickMap(page, 'g1');
  await dm.click('#dnSaves [data-do="roll"]');
  assert.ok(await until(() => has(dm, 'g1', 'frightened')), 'the one that was picked');
  assert.equal(await has(dm, 'g1', 'charmed'), false);

  await fresh(dm);
  await slot(page, 'a', 'Bell Fist');
  await clickMap(page, 'g1');
  await verdict(dm, 'hit');
  assert.ok(await until(() => has(dm, 'g1', 'deafened')));
  await page.locator('#dnNext button:text-matches("^Roll (critical )?damage$")').waitFor();
  await done(page, dm);
});

test('the paladin’s aura and Bless count on a save from the sheet; metamagic changes who saves how; a rest starts Relentless Rage again', async () => {
  const { dm, page, tok } = await start();
  await run(dm, 'const me = t.tokById(arg); V.tokens.push({ id: "pal", k: "p", nm: "pal", sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x, y: me.y + 60, hp: 30, hpMax: 30 }); t.tokChanged()', tok);
  assert.ok(await until(async () => ((await tokenOf(dm, tok)).wear || []).some((w) => /^aop\.\d+$/.test(w))), 'the paladin wears it');
  assert.ok(await until(async () => ((await tokenOf(dm, 'pal')).wear || []).some((w) => /^aop\.\d+$/.test(w))), 'and so does an ally within 10 ft');
  await run(dm, 't.tokById("pal").x += 600; t.tokChanged()');
  assert.ok(await until(async () => !((await tokenOf(dm, 'pal')).wear || []).length), 'not from afar');

  // a save rolled from the sheet: Bless's d4 beside the d20, the aura in the bonus
  await table(dm, 'm.setCond(me, "blessed", 1, null)');
  assert.ok(await until(() => has(page, tok, 'blessed')));
  await page.click('#hudBtns [data-p="sheet"]');
  await page.click('#dnSheetP [data-r="save"][data-a="wis"]');
  const rolled = () => run(dm, 'const P = { ...T.fx.play, ...(await T.fx.play.loadLive()) }; const e = P.PL.log.filter((x) => x.roll && /Wisdom sav/i.test(x.text.map((q) => q[0]).join(""))).pop(); return e ? { dice: e.roll.dice, bonus: e.roll.bonus, say: e.text.map((q) => q[0]).join("") } : null');
  assert.ok(await until(rolled), 'the DM has the roll');
  const save = await rolled();
  assert.deepEqual(save.dice, [20, 4], 'a d4 beside the d20');
  assert.ok(save.bonus.some((x) => /aura/i.test(x.k)), 'and the aura');

  // Careful and Heightened, as the player's cast message brings them
  await table(dm, 'm.castFor(me, { sp: "Fireball", tgts: ["g1", me.id], man: "careful", slot: 3, sid: "care" })');
  const care = dm.locator('#dnSaves .round').last();
  assert.ok(await until(async () => /Careful Spell/.test(await care.textContent())), 'the caster’s side succeeds');
  await table(dm, 'm.castFor(me, { sp: "Fireball", tgts: ["g1", "g2"], man: "heightened", slot: 3, sid: "heavy" })');
  await dm.locator('#dnSaves .round').last().locator('[data-do="roll"]').click();
  const saves = () => run(dm, 'const P = { ...T.fx.play, ...(await T.fx.play.loadLive()) }; return P.PL.log.filter((x) => x.roll && /Dexterity save .*Fireball/i.test(x.text.map((q) => q[0]).join(""))).map((x) => [x.who.id, x.roll.dice.length])');
  assert.ok(await until(async () => (await saves()).length === 2), 'both roll');
  assert.deepEqual((await saves()).sort(), [['g1', 2], ['g2', 1]], 'one of them with disadvantage');

  await table(dm, 'me.rrN = 3; const P = { ...T.fx.play, ...(await T.fx.play.loadLive()) }; P.PL.restHooks.forEach((f) => f("short"))');
  assert.equal((await tokenOf(dm, tok)).rrN, undefined, 'DC 10 again');
  await done(page, dm);
});

test('a dragon sorcerer’s fire: Charisma on the damage, Empowered Spell’s reroll reaches the DM, hit dice of two sizes', async () => {
  const hero = cleanCharacter({ nm: 'Brakk', cls: 'Sorcerer 6 (Draconic Bloodline) / Bard 2', lvl: 8, hdn: 8, hp: 40, speed: 30, prof: 3, ab: { str: 10, dex: 10, con: 14, int: 10, wis: 10, cha: 18 }, sc: { atk: 30, dc: 15, ab: 'CHA' }, slots: { 1: 4 },
    feats: '* Dragon Ancestor: Red (Fire)\n* Font of Magic\n* Metamagic\n* Empowered Spell\n* Elemental Affinity', spells: [{ n: 'Fire Bolt', lvl: 0 }] });
  const { dm, page, tok } = await start({ hero });
  await slot(page, 'a', 'Fire Bolt');
  await page.click('#dnNext button:has-text("Empowered")');
  await clickMap(page, 'g1');
  await verdict(dm, 'hit');
  await page.click('#dnNext button:text-matches("^Roll (critical )?damage$")');
  const log = () => run(dm, 'const P = { ...T.fx.play, ...(await T.fx.play.loadLive()) }; return P.PL.log.filter((x) => x.roll && /damage|Empowered/i.test(x.text.map((q) => q[0]).join(""))).map((x) => ({ bonus: x.roll.bonus, res: x.roll.res, total: x.res }))');
  assert.ok(await until(async () => (await log()).length));
  assert.deepEqual((await log())[0].bonus.map((b) => b.v), [4], 'Elemental Affinity');
  // low dice are offered again (none low: nothing to offer)
  const total = (await log())[0].total;
  let sum = total;
  if ((await log())[0].res.some((v) => v < 5.5)) {
    await page.click('#dnNext button:has-text("Reroll")');
    assert.ok(await until(async () => (await log()).length === 2), 'the DM has the rerolled dice');
    sum = total + (await log())[1].total;
  }
  await dm.click('#dnConfirm [data-v="apply"]');
  assert.ok(await until(async () => (await tokenOf(dm, 'g1')).hp === 400 - sum), 'the new total lands');

  await page.click('#hudBtns [data-p="sheet"]');
  await page.click('#dnSheetP [data-r="hd"][data-d="8"]');
  assert.ok(await until(async () => ((await tokenOf(dm, tok)).sh || {}).hd === 1));
  assert.deepEqual((await tokenOf(dm, tok)).sh.hk, { 8: 1 }, 'a bard’s d8 is spent');
  await done(page, dm);
});

test('smites with pact slots, Survivor at the start of a turn, points and Song of Rest on a short rest', async () => {
  const hero = cleanCharacter({ nm: 'Brakk', cls: 'Fighter 18 (Champion)/Paladin 2/Warlock 2/Bard 2/Sorcerer 20', lvl: 20, hdn: 20, hp: 100, speed: 30, prof: 4, ab: { str: 16, dex: 10, con: 14, int: 10, wis: 10, cha: 18 }, sc: { atk: 9, dc: 17, ab: 'CHA' }, pact: { n: 2, lvl: 1 },
    atk: [{ n: 'Longsword', hit: '+30', dmg: '1d8+3 slashing' }] });
  const { dm, page, tok } = await start({ hero });
  await slot(page, 'a', 'Longsword');
  await clickMap(page, 'g1');
  await verdict(dm, 'hit');
  await page.locator('#dnNext button:has-text("Smite (1st)")').waitFor();
  await page.click('#dnNext button:has-text("Smite (1st)")');
  assert.ok(await until(async () => ((await tokenOf(dm, tok)).sh || {}).ps === 1), 'a pact slot pays');
  await dm.click('#dnConfirm [data-v="apply"]').catch(() => {});

  await table(dm, 'const D = await T.fx.dnd.loadDm(); D.applySheet(me, { ...me.sh, rs: { ...(me.sh.rs || {}), sp: 10 } }); me.hp = 40; t.tokChanged()');
  assert.ok(await until(async () => (await tokenOf(dm, tok)).hp === 40));
  await run(dm, 't.cbStart(); for (const id of [...t.CB.need.keys()]) t.cbInit(id, id === arg ? 40 : -5)', tok);
  assert.ok(await until(async () => (await tokenOf(dm, tok)).hp === 47), '5 + Constitution at the start of its turn');
  await run(dm, 't.cbEndCombat()');
  await run(dm, 'const P = { ...T.fx.play, ...(await T.fx.play.loadLive()) }; P.PL.restHooks.forEach((f) => f("short"))');
  assert.ok(await until(async () => (await tokenOf(dm, tok)).sh.rs.sp === 6), 'four sorcery points back');
  assert.ok(await until(async () => ((await tokenOf(page, tok)).wear || []).some((w) => /^song\./.test(w))));
  await page.click('#hudBtns [data-p="sheet"]');
  await page.locator('#dnSheetP [data-r="hd"]:enabled').first().click();
  assert.ok(await until(async () => (await tokenOf(dm, tok)).sh.sg === 1), 'the song’s die went with the first hit die');
  await done(page, dm);
});
