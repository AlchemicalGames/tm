// TM1.39.6, items and armour on the DM's table with a player beside it: items that aim, save, call and stabilise like spells,
// a potion given to a friend, three breaths of fire, a belt that raises a score, the invisibility that ends with an attack.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startRig, run, until, myTurn } from '../helpers/remote-rig.mjs';
import { cleanCharacter } from '../../src/rules/character.js';

let R;
before(async () => { R = await startRig(); });
after(async () => { await R?.stop(); });

const HERO = cleanCharacter({ nm: 'Brakk', cls: 'Fighter 5', lvl: 5, hdn: 5, hp: 44, ac: 16, speed: 30, prof: 3, ab: { str: 10, dex: 10, con: 14, int: 10, wis: 10, cha: 10 }, gear: [{ n: 'Chain Mail', q: 1 }],
  atk: [{ n: 'Mace', hit: 30, dmg: '1d6 bludgeoning' }] });
const tokenOf = (page, id) => run(page, 'return JSON.parse(JSON.stringify(t.tokById(arg)))', id);
const has = async (page, id, c) => ((await tokenOf(page, id)).cond || []).includes(c);
const table = (dm, body, arg) => run(dm, `const m = await T.fx.dnd.dmPlayNow(); const D = await T.fx.dnd.loadDm(); const me = V.tokens.find((x) => x.ch); const g = t.tokById('g1'); ${body}`, arg);
const said = (page) => run(page, 'const P = { ...T.fx.play, ...(await T.fx.play.loadLive()) }; return P.PL.log.map((x) => x.text.map((q) => q[0]).join(""))');

async function start(gx, sh = {}) {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Brakk', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', HERO);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  assert.ok(await until(() => run(dm, 'return !!(await T.fx.dnd.dmPlayNow())')));
  await run(dm, `const me = t.tokById(arg); for (const [id, dx] of [['g1', 60], ['g2', 120]]) V.tokens.push({ id, k: 'm', nm: id, mon: 'ogre', sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x + dx, y: me.y, hp: 400, hpMax: 400 });
    V.tokens.push({ id: 'pal', k: 'p', nm: 'Pal', sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x, y: me.y + 60, hp: 5, hpMax: 30 }); t.tokChanged(); await t.srdLoad()`, tok);
  await table(dm, 'D.applySheet(me, { ...me.sh, ...arg })', { gx, ...sh });
  assert.ok(await until(() => run(page, 'return !!t.tokById("pal")')));
  for (const p of [dm, page]) p.setDefaultTimeout(8000);
  return { dm, page, tok };
}
const slot = async (page, tab, name) => {
  const b = `#dnSlots .aslot[aria-label="${name}"]:not(.nomech)`; // an item's rules come from the DM a moment after the item
  assert.ok(await until(() => page.click(`#dnBar .tab[data-k="${tab}"]`).then(() => page.isVisible(b)), 10000), `${name} is on the bar`);
  await page.click(b);
};
async function clickMap(page, id, dx = 0, dy = 0) {
  assert.ok(await until(() => page.evaluate(() => document.body.classList.contains('dnAiming') || document.body.classList.contains('dnAreaAim'))), 'aiming');
  const [x, y] = await run(page, 'const q = t.tokById(arg[0]); const r = t.view.getBoundingClientRect(); return [r.left + (q.x + arg[1]) * t.cam.zoom + t.cam.panX, r.top + (q.y + arg[2]) * t.cam.zoom + t.cam.panY]', [id, dx, dy]);
  await page.mouse.move(x, y);
  await page.mouse.click(x, y);
}
const fight = async (dm, page, tok) => {
  await run(dm, 't.cbStart(); for (const id of [...t.CB.need.keys()]) t.cbInit(id, id === arg ? 40 : -5)', tok);
  assert.ok(await myTurn(page));
};
const fresh = (dm) => table(dm, 'D.applySheet(me, { ...me.sh, a: 0, b: 0, x: 0 })');
const done = async (...pages) => {
  assert.deepEqual(R.problems, []);
  for (const p of pages) await p.close();
};

test('a wand asks for its save, a bead of the necklace burns an area, a kit stabilises a friend', async () => {
  const { dm, page, tok } = await start(['Wand of Paralysis', 'Necklace of Fireballs', "Healer's Kit"]);
  await slot(page, 'i', 'Wand of Paralysis');
  await clickMap(page, 'g1');
  const round = dm.locator('#dnSaves .round').last();
  assert.ok(await until(async () => /Constitution/.test(await round.textContent())), 'the DM is asked for the save');
  await run(dm, 'window.__r = Math.random; Math.random = () => 0.01');
  await round.locator('[data-do="roll"]').click();
  assert.ok(await until(() => has(dm, 'g1', 'paralyzed')), 'a natural 1 fails');
  await run(dm, 'Math.random = window.__r');
  assert.ok(await until(async () => Object.keys((await tokenOf(dm, tok)).sh.rs || {}).some((k) => /wand-of-paralysis/.test(k))), 'a charge is spent');

  await fresh(dm);
  await slot(page, 'i', 'Necklace of Fireballs');
  await page.click('#dnNext button:text-is("3")'); // beads at once: 8d6, and 1d6 for each one more
  await clickMap(page, 'g2');
  await page.click('.dnSaveP [data-s="1"]'); // the hero is in it too
  assert.ok(await until(async () => /Dexterity/.test(await dm.locator('#dnSaves .round').last().textContent())));
  await page.click('#dnNext button:text-is("Roll damage")');
  await dm.locator('#dnSaves .round').last().locator('[data-do="roll"]').click();
  await dm.locator('#dnSaves .round').last().locator('[data-do="dmg"]').click();
  assert.ok(await until(async () => (await tokenOf(dm, 'g2')).hp <= 400 - 5), 'burnt');
  assert.equal((await tokenOf(dm, tok)).sh.rs['arm.necklace-of-fireballs'], 3, 'three beads gone');

  await fresh(dm);
  await run(dm, 'const p = t.tokById("pal"); p.hp = 0; p.cond = ["unconscious"]; V.tpls.length = 0; t.tokChanged()');
  await slot(page, 'i', 'Healer’s Kit');
  await clickMap(page, 'pal');
  assert.ok(await until(async () => (((await tokenOf(dm, 'pal')).sh || {}).ds || [])[0] === 3), 'stable');
  await done(page, dm);
});

test('a potion given to a friend heals the friend, and costs an action', async () => {
  const { dm, page, tok } = await start(['Potion of Healing', 'Potion of Healing']);
  await fight(dm, page, tok);
  await slot(page, 'i', 'Potion of Healing');
  await page.click('#dnNext button:text-is("Give to Pal")');
  assert.ok(await until(async () => (await tokenOf(dm, 'pal')).hp >= 9), '2d4 + 2');
  assert.equal((await tokenOf(dm, tok)).hp, 44);
  assert.ok(await until(async () => (await tokenOf(dm, tok)).sh.a === 1), 'an action');
  assert.equal((await tokenOf(dm, tok)).sh.b, 0, 'not the bonus action that drinking one costs');
  assert.ok((await said(dm)).some((x) => /gave Potion of Healing to Pal/.test(x)));
  await done(page, dm);
});

test('fire breathing: three breaths, a bonus action each, then it is over', async () => {
  const { dm, page, tok } = await start(['Potion of Fire Breathing']);
  await run(dm, 't.tokById("pal").x += 900; t.tokChanged()');
  assert.ok(await until(() => run(page, 'const p = t.tokById("pal"); return !p || p.x > t.tokById(arg).x + 500', tok)));
  await fight(dm, page, tok);
  await slot(page, 'i', 'Potion of Fire Breathing');
  assert.ok(await until(() => has(page, tok, 'firebreath')));
  for (let i = 1; i <= 3; i++) {
    await fresh(dm);
    await slot(page, 'b', 'Fire breath (potion)');
    await clickMap(page, 'g1');
    assert.ok(await until(async () => await dm.locator('#dnSaves .round').count() >= i), `breath ${i}`);
    if (i === 1) assert.ok(await until(async () => (await tokenOf(dm, tok)).sh.b === 1), 'a bonus action');
  }
  assert.ok(await until(async () => !(await has(dm, tok, 'firebreath'))), 'spent');
  assert.ok(await until(async () => !(await page.isVisible('#dnSlots .aslot[aria-label="Fire breath (potion)"]'))));
  await done(page, dm);
});

test('a belt of giant strength counts on the bar, the sheet and a save; an amulet moves the hit points; both go with the item', async () => {
  const { dm, page, tok } = await start(['Belt of Hill Giant Strength', 'Amulet of Health']);
  assert.ok(await until(async () => (await tokenOf(dm, tok)).hpMax === 54), 'Constitution 19: +2 a level');
  assert.equal((await tokenOf(dm, tok)).hp, 54);
  await page.click('#hudBtns [data-p="sheet"]');
  const str = () => page.textContent('#dnSheetP [data-r="save"][data-a="str"] b');
  assert.ok(await until(async () => /\+5/.test(await str())), 'Strength 21');
  assert.equal(await table(dm, 'return D.charOf(me).ab.str'), 21, 'for the DM too');
  assert.equal(await table(dm, 'return D.charOf({ k: "p", ch: me.ch }).ab.str'), 10, 'the sheet keeps its own');
  await table(dm, 'D.applySheet(me, { ...me.sh, gx: [] })');
  assert.ok(await until(async () => (await tokenOf(dm, tok)).hpMax === 44));
  assert.ok(await until(async () => /\+0/.test(await str())));
  await done(page, dm);
});

test('invisible from a potion until it attacks; noisy armour on a Stealth roll; a save says what it is against', async () => {
  const { dm, page, tok } = await start(['Potion of Invisibility', 'Mantle of Spell Resistance']);
  await run(dm, 't.tokById("pal").x += 900; t.tokChanged()');
  assert.ok(await until(() => run(page, 'const p = t.tokById("pal"); return !p || p.x > t.tokById(arg).x + 500', tok)));
  await slot(page, 'i', 'Potion of Invisibility');
  assert.ok(await until(async () => (await tokenOf(dm, tok)).ivb === 1), 'it ends with an attack');
  assert.equal((await tokenOf(page, tok)).ivb, undefined, 'the DM’s own note');
  await page.click('#hudBtns [data-p="sheet"]');
  await page.click('#dnSheetP [data-r="skill"][data-s="stealth"]');
  const roll = (re) => run(dm, 'const P = { ...T.fx.play, ...(await T.fx.play.loadLive()) }; const e = P.PL.log.filter((x) => x.roll && new RegExp(arg, "i").test(x.text.map((q) => q[0]).join(""))).pop(); return e ? { dice: e.roll.dice, say: e.text.map((q) => q[0]).join("") } : null', re);
  assert.ok(await until(() => roll('Stealth')));
  assert.equal((await roll('Stealth')).dice.length, 2, 'two dice: chain mail');
  assert.equal(await has(dm, tok, 'invisible'), true, 'a check gives nothing away');
  await page.click('#hudBtns [data-p="sheet"]');

  assert.ok(await until(async () => ((await tokenOf(page, tok)).wear || []).includes('wear.mantle-of-spell-resistance')), 'worn');
  await table(dm, 'm.startSave({ targets: [me.id], a: "wis", dc: 12, spell: true, why: "Hold Person" })');
  await page.locator('.dnSaveP', { hasText: 'Hold Person' }).waitFor();
  assert.match(await page.locator('.dnSaveP').textContent(), /advantage/, 'the mantle, against a spell');
  assert.doesNotMatch(await page.locator('.dnSaveP').textContent(), /12/, 'never the DC');
  await page.click('.dnSaveP [data-s="0"]');
  await table(dm, 'm.startSave({ targets: [me.id], a: "wis", dc: 12, why: "A pit" })');
  await page.locator('.dnSaveP', { hasText: 'A pit' }).waitFor();
  assert.doesNotMatch(await page.locator('.dnSaveP').textContent(), /advantage/);
  await page.click('.dnSaveP [data-s="0"]');
  await fresh(dm);
  await slot(page, 'a', 'Mace');
  await clickMap(page, 'g1');
  assert.ok(await until(async () => !(await has(dm, tok, 'invisible'))), 'seen as it attacks');
  assert.ok((await said(dm)).some((x) => /attacks: the invisibility ends/.test(x)));
  await done(page, dm);
});
