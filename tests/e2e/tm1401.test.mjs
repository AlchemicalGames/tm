// Monsters' leftovers and pushes on the DM's table: a save that succeeds makes a creature immune for a day, pushes it or hurts
// it anyway; a vampire heals by its bite's necrotic damage; a pudding splits; a closed door stops a push. And on a player's
// page, Action Surge gives the action back even when the page last heard an older sheet.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startRig, run, until, myTurn } from '../helpers/remote-rig.mjs';
import { cleanCharacter } from '../../src/rules/character.js';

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

test('Horrifying Visage: whoever saved, or shook it off, is immune the next time', async () => {
  const dm = await start('ghost');
  await slot(dm, 'a', 'Horrifying Visage');
  await aim(dm, 'm1');
  await rollAll(dm, true);
  assert.equal(await has(dm, 'g1', 'frightened'), false);
  await close(dm);
  // a third ogre comes, fails, and shakes it off
  await run(dm, 'const g = t.tokById("g2"); V.tokens.push({ ...g, id: "g3", nm: "g3", y: g.y + 60, imu: undefined }); t.tokChanged()');
  const again = async () => {
    await slot(dm, 'a', 'Horrifying Visage');
    await aim(dm, 'm1');
    await dm.locator('#dnSaves .round').last().waitFor();
    return dm.locator('#dnSaves .round').last().locator('.sr').allTextContents();
  };
  const rows = await again();
  assert.equal(rows.filter((x) => /immune/.test(x)).length, 2, rows.join(' | '));
  if (process.env.SHOT) await dm.screenshot({ path: process.env.SHOT + '-immune.png' });
  await rollAll(dm, false);
  assert.ok(await until(() => has(dm, 'g3', 'frightened')));
  await close(dm);
  await table(dm, 'm.setCond(t.tokById("g3"), "frightened", 0, null)');
  const all = await again();
  assert.equal(all.filter((x) => /immune/.test(x)).length, 3, all.join(' | '));
  assert.equal(await dm.locator('#dnSaves [data-do="roll"]').count(), 0, 'nobody to roll for');
  await done(dm);
});

test('a save that succeeds pushes it aside (Engulf), or hurts and frightens it anyway', async () => {
  const dm = await start('gelatinous-cube');
  const was = await tokenOf(dm, 'g1');
  await slot(dm, 'a', 'Engulf');
  await aim(dm, 'g1');
  await rollAll(dm, true);
  assert.ok(await until(async () => (await tokenOf(dm, 'g1')).x === was.x + 60), 'pushed 5 ft');
  assert.equal(await has(dm, 'g1', 'restrained'), false);
  await close(dm);
  await table(dm, `const by = t.tokById('m1'); const r = await m.ridersNow();
    m.startSave({ ...r.riderSave(by, { n: 'Wail' }, { a: 'con', dc: 5, cond: '', dmg: [], pass: [{ b: 'damage', dice: '3d6', type: 'psychic' }, { b: 'condition', cond: 'frightened', dur: 6 }] }), targets: ['g1', 'g2'], why: 'Boss: Wail' })`);
  await rollAll(dm, true);
  const lost = async (id) => 400 - (await tokenOf(dm, id)).hp;
  assert.ok(await until(async () => (await lost('g1')) >= 3 && (await lost('g2')) >= 3 && (await has(dm, 'g2', 'frightened'))));
  assert.equal(await lost('g1'), await lost('g2'), 'one roll for everyone');
  await done(dm);
});

test('a vampire spawn’s bite heals it by the necrotic damage that landed', async () => {
  const dm = await start('vampire-spawn', { hp: 20 });
  await slot(dm, 'a', 'Bite');
  await aim(dm, 'g1');
  await dm.click('#plReveal .plConfirm:last-child [data-v="hit"]');
  await dm.click('#dnNext button:text-is("Roll damage")');
  await dm.click('#plReveal .plConfirm:last-child [data-v="apply"]');
  assert.ok(await until(async () => (await tokenOf(dm, 'm1')).hp > 20), 'healed');
  const [dealt, gained] = [400 - (await tokenOf(dm, 'g1')).hp, (await tokenOf(dm, 'm1')).hp - 20];
  assert.ok(gained >= 2 && gained <= 12 && gained <= dealt - 4, `${gained} of ${dealt}: not the piercing`);
  await done(dm);
});

test('a black pudding hit by a sword it is immune to splits in two, and both are in the turn order', async () => {
  const dm = await start('black-pudding', { hp: 85, sz: 2 });
  await run(dm, 't.cbStart(); for (const id of [...t.CB.need.keys()]) t.cbInit(id, 10)');
  assert.ok(await until(() => run(dm, 'return t.CB.started')));
  const hit = () => run(dm, 'const live = await T.fx.play.loadLive(); live.dm.dmRoll({ dice: [8], bonus: [{ v: 3, k: "Slashing" }], label: "Longsword: damage", who: "g1", to: "m1" })');
  const card = dm.locator('#dnActs .round.split');
  await hit();
  await dm.click('#plReveal .plConfirm:last-child [data-v="none"]');
  await card.waitFor();
  if (process.env.SHOT) await dm.screenshot({ path: process.env.SHOT + '-split.png' });
  await card.locator('button', { hasText: 'Split' }).click();
  const both = () => run(dm, 'return V.tokens.filter((q) => q.mon === "black-pudding").map((q) => ({ id: q.id, nm: q.nm, hp: q.hp, max: q.hpMax, sz: q.sz, x: q.x, y: q.y }))');
  assert.ok(await until(async () => (await both()).length === 2));
  const L = await both();
  assert.deepEqual(L.map((q) => [q.hp, q.max, q.sz]), [[42, 42, 1], [42, 42, 1]]);
  assert.equal(L[1].nm, 'Boss 2');
  assert.equal(Math.max(Math.abs(L[0].x - L[1].x), Math.abs(L[0].y - L[1].y)), 60, 'side by side');
  assert.ok(await until(() => run(dm, 'return t.CB.ord.some((o) => o.id === arg)', L[1].id)), 'it has a turn');
  await done(dm);
});

test('a closed door stops a push, an open one doesn’t', async () => {
  const dm = await start('ogre');
  const r = await table(dm, `const c = T.art.CELL; const a = t.tokById('m1'); const g = t.tokById('g1'); V.tokens.splice(V.tokens.indexOf(t.tokById('g2')), 1);
    const [x, y] = [3, 5]; for (let i = 0; i < 6; i++) S.terrain[(x + i) + ',' + y] = 'grass';
    S.objects = [{ type: 'door', x: (x + 3) * c, y: (y + 0.5) * c, rot: 90, scale: 1 }]; V.open.clear(); V.found.clear();
    a.x = (x + 0.5) * c; g.x = (x + 1.5) * c; a.y = g.y = (y + 0.5) * c; t.tokChanged();
    const go = () => { g.x = (x + 1.5) * c; m.setCond(g, 'prone', 0, null); return m.pushNow(a, g, 3); };
    const shut = go(); V.open.add(0); const open = go(); return { shut, open };`);
  assert.deepEqual(r, { shut: 1, open: 3 });
  await done(dm);
});

const FIGHTER = cleanCharacter({ nm: 'Brakk', cls: 'Fighter 2', lvl: 2, hp: 20, ab: { str: 16, dex: 14 }, atk: [{ n: 'Longsword', hit: 5, dmg: '1d8+3 slashing' }] });
test('Action Surge gives the action back when the page last heard an older sheet', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Brakk', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', FIGHTER);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  await run(dm, `const me = t.tokById(arg); V.tokens.push({ id: 'g1', k: 'm', nm: 'Goblin', mon: 'goblin', sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x + 60, y: me.y, hp: 40, hpMax: 40 }); t.tokChanged(); await t.srdLoad(); t.cbStart(); for (const id of [...t.CB.need.keys()]) t.cbInit(id, 40)`, tok);
  assert.ok(await until(() => run(dm, 'if (t.CB.started && t.CB.ord[t.CB.pos].id !== arg) t.cbNext(); return t.CB.started && t.CB.ord[t.CB.pos].id === arg', tok)));
  assert.ok(await myTurn(page));
  await slot(page, 'a', 'Dash');
  assert.ok(await until(async () => { const s = (await tokenOf(dm, tok)).sh; return s.a === 1 && s.dsh === 1; }));
  // the sheet from before the Dash arrives late
  await run(page, 'T.fx.dnd.DN.sheet.st.sh.a = 0; document.querySelector(\'#dnSlots .aslot[aria-label="Action Surge"]\').click()');
  assert.ok(await until(async () => { const s = (await tokenOf(dm, tok)).sh; return s.rs.as === 1 && s.a === 0; }), 'one more action on the DM’s table');
  await page.close();
  await done(dm);
});
