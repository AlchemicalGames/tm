// Monsters on the DM's bar: a legendary action that asks which attack, an area save with more than one effect, grapples
// with an escape DC, a trait chip, reactions, Enslave's card, Regeneration and Undead Fortitude.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startRig, run, until } from '../helpers/remote-rig.mjs';

let R;
before(async () => { R = await startRig(); });
after(async () => { await R?.stop(); });

const tokenOf = (dm, id) => run(dm, 'return JSON.parse(JSON.stringify(t.tokById(arg)))', id);
const has = async (dm, id, c) => ((await tokenOf(dm, id)).cond || []).includes(c);
const said = (dm) => run(dm, 'const P = { ...T.fx.play, ...(await T.fx.play.loadLive()) }; return P.PL.log.map((x) => x.text.map((q) => q[0]).join(""))');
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
const next = (dm, text) => dm.click(`#dnNext button:text-is("${text}")`);
/** Rolls the newest save round with the lowest dice: everyone fails. */
async function fail(dm) {
  const round = dm.locator('#dnSaves .round').last();
  await round.locator('[data-do="roll"]').waitFor();
  await run(dm, 'window.__r = Math.random; Math.random = () => 0.01');
  await round.locator('[data-do="roll"]').click();
  assert.ok(await until(async () => /failed/.test(await round.textContent())));
  await run(dm, 'Math.random = window.__r');
  return round;
}
const done = async (dm) => {
  assert.deepEqual(R.problems, []);
  await dm.close();
};
const hurt = (dm, n, label) => table(dm, 'D.damage(t.tokById("m1"), arg[0], { who: "dm", label: arg[1] })', [n, label]);

test('a legendary action asks which of its attacks, and a hit grapples with an escape DC', async () => {
  const dm = await start('kraken');
  await slot(dm, 'l', 'Tentacle Attack or Fling');
  assert.ok(await until(() => dm.isVisible('#dnNext button:text-is("Fling")')), 'or Fling');
  await next(dm, 'Tentacle');
  await aim(dm, 'g1');
  await dm.click('#plReveal .plConfirm:last-child [data-v="hit"]');
  await next(dm, 'Roll damage');
  assert.ok(await until(async () => (await has(dm, 'g1', 'grappled')) && (await has(dm, 'g1', 'restrained'))), 'held');
  assert.equal(await table(dm, 'return (await m.ridersNow()).escapeDc(t.tokById("g1"))'), 18);
  await table(dm, 'm.setCond(t.tokById("g1"), "grappled", 0, null)');
  assert.equal(await has(dm, 'g1', 'restrained'), false, 'let go: both end');
  await done(dm);
});

test('a sphinx’s roar is picked, and everyone who fails gets all of its conditions', async () => {
  const dm = await start('androsphinx');
  await slot(dm, 'a', 'Roar (3/Day)');
  await next(dm, 'Second roar');
  await aim(dm, 'm1');
  await fail(dm);
  for (const c of ['frightened', 'deafened', 'paralyzed']) for (const id of ['g1', 'g2']) assert.ok(await until(() => has(dm, id, c)), `${id} ${c}`);
  assert.equal(await has(dm, 'm1', 'frightened'), false, 'not the sphinx');
  await done(dm);
});

test('Whelm: a failed save holds the target with the elemental’s escape DC', async () => {
  const dm = await start('water-elemental');
  await slot(dm, 'a', 'Whelm (Recharge 4–6)');
  await aim(dm, 'g1');
  await fail(dm);
  assert.ok(await until(async () => (await has(dm, 'g1', 'grappled')) && (await has(dm, 'g1', 'restrained'))));
  assert.equal(await table(dm, 'return (await m.ridersNow()).escapeDc(t.tokById("g1"))'), 14);
  assert.equal((await tokenOf(dm, 'g1')).gb, 'm1', 'held by the elemental');
  await done(dm);
});

test('Enslave: charmed, a card for the command, its note, and it all ends with the charm', async () => {
  const dm = await start('aboleth');
  await slot(dm, 'a', 'Enslave (3/Day)');
  await aim(dm, 'g1');
  await fail(dm);
  assert.ok(await until(() => has(dm, 'g1', 'charmed')));
  await dm.locator('.dnBk', { hasText: 'under the aboleth' }).waitFor();
  assert.ok((await tokenOf(dm, 'g1')).cmp, 'reminded on its turns');
  assert.ok((await said(dm)).some((x) => /Charmed until the aboleth dies/.test(x)), 'the note is in the DM’s log');
  await table(dm, 'm.setCond(t.tokById("g1"), "charmed", 0, null)');
  assert.ok(await until(async () => !(await tokenOf(dm, 'g1')).cmp), 'over');
  await done(dm);
});

test('a knight’s Parry is on the Reaction tab, and its traits are chips with their text', async () => {
  const dm = await start('knight');
  await slot(dm, 'r', 'Parry');
  assert.ok(await until(async () => (await said(dm)).some((x) => /\+2 AC against one melee attack/.test(x))));
  await dm.click('#dnBar .tab[data-k="i"]');
  await dm.locator('#dnBar .chip[data-tr]', { hasText: 'Brave' }).hover();
  assert.ok(await until(() => dm.evaluate(() => /saving throws against being frightened/.test(document.body.innerText))), 'the trait’s words');
  await done(dm);
});

test('a troll heals when its turn starts, not after fire; the DM can overrule it; at 0 it can get up', async () => {
  const dm = await start('troll', { hp: 40 });
  await run(dm, 't.cbStart(); for (const id of [...t.CB.need.keys()]) t.cbInit(id, id === "m1" ? 30 : 5)');
  const now = () => run(dm, 'return t.CB.started ? t.CB.ord[t.CB.pos].id : ""');
  const turn = async () => {
    assert.ok(await until(async () => (await now()) !== 'm1' || (await run(dm, 't.cbNext()'), false)), 'someone else’s turn');
    assert.ok(await until(async () => (await now()) === 'm1' || (await run(dm, 't.cbNext()'), false)), 'the troll’s turn');
  };
  const hp = async (n, why) => assert.ok(await until(async () => (await tokenOf(dm, 'm1')).hp === n, 5000), `${why}: ${n}, not ${(await tokenOf(dm, 'm1')).hp}`);
  await until(async () => (await now()) !== '');
  await run(dm, 'const x = t.tokById("m1"); x.hp = 40; t.tokChanged()');
  await hurt(dm, 5, 'Mace (bludgeoning)');
  await turn();
  await hp(45, 'ten back');
  await dm.click('.dnRegen input');
  await hp(35, 'No healing takes it back');
  await dm.click('.dnRegen [data-k="ok"]');
  await hurt(dm, 5, 'Fire Bolt (fire)');
  await turn();
  await dm.locator('.dnRegen', { hasText: 'it took fire' }).waitFor();
  await hp(30, 'burnt: no healing');
  assert.equal(await dm.isChecked('.dnRegen input'), true);
  await dm.click('.dnRegen [data-k="ok"]');
  await turn();
  await hp(40, 'only for that turn');
  await hurt(dm, 60, 'Mace (bludgeoning)');
  assert.ok(await until(() => has(dm, 'm1', 'dead')));
  await dm.click('.dnRegen [data-k="up"]');
  await hp(10, 'it gets up');
  assert.equal(await has(dm, 'm1', 'dead'), false);
  await done(dm);
});

test('Undead Fortitude: a zombie dropped to 0 saves for 1 hit point, but not against radiant damage', async () => {
  const dm = await start('zombie', { hp: 5 });
  await hurt(dm, 7, 'Mace (bludgeoning)');
  const round = dm.locator('#dnSaves .round', { hasText: 'Undead Fortitude' });
  await round.waitFor();
  assert.match(await round.textContent(), /DC 12/, '5 + 7');
  await run(dm, 'window.__r = Math.random; Math.random = () => 0.99');
  await round.locator('[data-do="roll"]').click();
  assert.ok(await until(async () => (await tokenOf(dm, 'm1')).hp === 1 && !(await has(dm, 'm1', 'dead'))), 'still up');
  await run(dm, 'Math.random = window.__r');
  const n = await dm.locator('#dnSaves .round').count();
  await hurt(dm, 7, 'Sacred Flame (radiant)');
  assert.ok(await until(() => has(dm, 'm1', 'dead')));
  assert.equal(await dm.locator('#dnSaves .round').count(), n, 'no save');
  await done(dm);
});
