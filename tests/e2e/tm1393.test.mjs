// TM1.39.3, the blocks every spell uses, on the DM's table with a player beside it: a choice asked when cast; a spell used
// again without a slot; a weapon that appears where the player clicked; Aid on one creature; a smite's save on the creature
// struck; what waits for the DM's Hit; areas that hold their effect; one cast in several areas; a guardian that knows its friends.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startRig, run, until, myTurn } from '../helpers/remote-rig.mjs';
import { cleanCharacter } from '../../src/rules/character.js';

let R;
const quick = (...pages) => pages.forEach((p) => p.setDefaultTimeout(8000));
before(async () => { R = await startRig(); });
after(async () => { await R?.stop(); });

const spells = [['Aid', 2], ['Blindness/Deafness', 2], ['Compulsion', 4], ['Contagion', 5], ['Flame Blade', 2], ['Guardian of Faith', 4], ['Meteor Swarm', 9], ['Silence', 2], ['Spiritual Weapon', 2]];
const CASTER = cleanCharacter({ nm: 'Brakk', cls: 'Cleric 17', lvl: 17, hp: 90, speed: 30, ab: { wis: 20 }, sc: { atk: 25, dc: 30, ab: 'WIS' },
  slots: { 2: 4, 4: 3, 5: 2, 9: 1 }, spells: spells.map(([n, lvl]) => ({ n, lvl })) });
const tokenOf = (page, id) => run(page, 'return JSON.parse(JSON.stringify(t.tokById(arg)))', id);
const has = async (page, id, c) => ((await tokenOf(page, id)).cond || []).includes(c);
/** On the DM's table: `m` is dm-play.js, `me` the player's token, `g` the monster. */
const table = (dm, body, arg) => run(dm, `const m = await T.fx.dnd.dmPlayNow(); const me = V.tokens.find((x) => x.k === 'p'); const g = t.tokById('g1'); ${body}`, arg);

async function start() {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Brakk', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', CASTER);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  assert.ok(await until(() => run(dm, 'return !!(await T.fx.dnd.dmPlayNow())')));
  await run(dm, `const me = t.tokById(arg); for (const [id, dx] of [['g1', 60], ['g2', 120]]) V.tokens.push({ id, k: 'm', nm: id, mon: 'ogre', sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x + dx, y: me.y, hp: 200, hpMax: 200 }); t.tokChanged(); await t.srdLoad()`, tok);
  assert.ok(await until(() => run(page, 'return !!t.tokById("g2")')));
  quick(dm, page);
  return { dm, page, tok };
}
const slot = (page, tab, name) => page.click(`#dnBar .tab[data-k="${tab}"]`).then(() => page.click(`#dnSlots .aslot[aria-label="${name}"]`));
async function clickMap(page, id, dx = 0, dy = 0, button = 'left') {
  assert.ok(await until(() => page.evaluate(() => document.body.classList.contains('dnAiming'))), 'aiming');
  const [x, y] = await run(page, 'const q = t.tokById(arg[0]); const r = t.view.getBoundingClientRect(); return [r.left + (q.x + arg[1]) * t.cam.zoom + t.cam.panX, r.top + (q.y + arg[2]) * t.cam.zoom + t.cam.panY]', [id, dx, dy]);
  await page.mouse.move(x, y);
  await page.mouse.click(x, y, { button });
}
const lowest = async (page) => { // "cast with which slot?": the first button
  if (await until(async () => /which slot/.test((await page.textContent('#dnNext').catch(() => '')) || ''), 1500)) await page.click('#dnNext button.primary');
};
const spent = (dm, lvl) => run(dm, 'const me = V.tokens.find((x) => x.k === "p"); return ((me.sh || {}).sl || {})[arg] || 0', lvl);
const done = async (...pages) => {
  assert.deepEqual(R.problems, []);
  for (const p of pages) await p.close();
};

test('a player’s spells: a choice, using one again for free, the spot they clicked, Aid on one creature', async () => {
  const { dm, page, tok } = await start();
  await run(dm, 't.cbStart(); for (const id of [...t.CB.need.keys()]) t.cbInit(id, id === arg ? 40 : -5)', tok);
  assert.ok(await myTurn(page));
  const fresh = () => table(dm, 'const D = await T.fx.dnd.loadDm(); D.applySheet(me, { ...me.sh, a: 0, b: 0 })');

  await slot(page, 'a', 'Blindness/Deafness');
  await page.click('#dnNext button:text-is("Deafened")');
  await lowest(page);
  await clickMap(page, 'g1');
  await dm.click('#dnSaves [data-do="roll"]');
  assert.ok(await until(() => has(dm, 'g1', 'deafened')), 'what they picked');
  assert.equal(await has(dm, 'g1', 'blinded'), false);

  await fresh();
  await slot(page, 'b', 'Flame Blade');
  await lowest(page);
  assert.ok(await until(() => page.locator('#dnBar .tab[data-k="a"]').click().then(() => page.isVisible('#dnSlots .aslot[aria-label="Flame Blade: attack"]'))), 'its own button');
  const used = await spent(dm, 2);
  assert.equal(await dm.isVisible('#dnConfirm'), false, 'evoking it attacks nobody');
  await page.click('#dnSlots .aslot[aria-label="Flame Blade: attack"]');
  await clickMap(page, 'g1');
  assert.ok(await until(() => dm.isVisible('#dnConfirm [data-v="hit"]')));
  await dm.click('#dnConfirm [data-v="hit"]');
  await page.click('#dnNext button:text-is("Roll damage")');
  assert.ok(await until(() => dm.isVisible('#dnConfirm [data-v="apply"]')));
  await dm.click('#dnConfirm [data-v="apply"]');
  assert.equal(await spent(dm, 2), used, 'no slot');

  await fresh();
  await slot(page, 'b', 'Spiritual Weapon');
  await lowest(page);
  await clickMap(page, tok, 0, 120);
  assert.ok(await until(() => run(dm, 'return V.tokens.some((x) => x.sw === arg)', tok)));
  const [w, me] = await run(dm, 'const w = V.tokens.find((x) => x.sw === arg); const me = t.tokById(arg); return [[w.x, w.y], [me.x, me.y]]', tok);
  assert.ok(Math.abs(w[0] - me[0]) <= 60 && w[1] - me[1] >= 60, `where they clicked: ${w} from ${me}`);

  await fresh();
  const hp = (await tokenOf(dm, tok)).hpMax;
  await slot(page, 'a', 'Aid');
  await lowest(page);
  await clickMap(page, tok);
  await clickMap(page, tok, 0, 0, 'right');
  await page.click('button.done'); // one of the three it could have
  assert.ok(await until(async () => (await tokenOf(dm, tok)).hpMax >= hp + 5), 'one creature is enough');
  await done(page, dm);
});

test('a smite’s save is the struck creature’s; an attack spell’s effects wait for the hit; repeats need no condition', async () => {
  const { dm, page, tok } = await start();
  const aslot = { n: 'Test Smite', k: 'spell', lv: 1, aim: '', conc: false, info: { lvl: 1, dur: 'Up to 1 minute', save: 'wis', cond: 'frightened', smite: { dice: [6], type: 'psychic', save: '', cond: 'frightened' }, atk: '' } };
  await table(dm, 'm.castFor(me, { sp: "Test Smite", aslot: arg })', aslot);
  await run(dm, 'await new Promise((ok) => setTimeout(ok, 300))');
  assert.equal(await dm.locator('#dnSaves [data-do="roll"]').count(), 0, 'nobody saves when it is cast');
  await table(dm, 'm.smite(me, { sp: "Test Smite", to: "g1", slot: 1, aslot: arg })', { ...aslot, dc: 30 });
  await dm.click('#dnSaves [data-do="roll"]');
  assert.ok(await until(() => has(dm, 'g1', 'frightened')));
  assert.equal(await has(dm, tok, 'frightened'), false);

  // Contagion: nothing until the DM says Hit
  await table(dm, 'm.castFor(me, { sp: "Contagion", to: "g1", slot: 5 })');
  assert.equal(await has(dm, 'g1', 'poisoned'), false);
  await run(dm, 'dispatchEvent(new CustomEvent("tm1:verdict", { detail: { rid: "r1", v: "hit", from: arg, to: "g1" } }))', tok);
  assert.ok(await until(() => has(dm, 'g1', 'poisoned')));
  assert.equal((await tokenOf(dm, 'g1')).rsv.n, 3, 'three saves to shake it off');

  await table(dm, 'm.castFor(me, { sp: "Compulsion", tgts: ["g2"], slot: 4 })');
  await dm.locator('#dnSaves [data-do="roll"]').last().click();
  assert.ok(await until(async () => !!(await tokenOf(dm, 'g2')).rsv), 'it saves again each turn');
  await table(dm, 'm.setCond(me, "concentrating", 0, null)');
  assert.ok(await until(async () => !(await tokenOf(dm, 'g2')).rsv), 'and stops with the concentration');
  await done(page, dm);
});

test('areas: Silence holds whoever is inside; four meteors are one save each; a guardian spares its caster’s side', async () => {
  const { dm, page, tok } = await start();
  const place = (sh, ft, nm, dx) => table(dm, 'return m.placeTpl(me, { sh: arg[0], ft: arg[1], nm: arg[2], x: g.x + arg[3], y: g.y }).id', [sh, ft, nm, dx]);
  const T1 = await place('sphere', 5, 'Silence', 0);
  await table(dm, 'm.castFor(me, { sp: "Silence", tpl: arg, slot: 2 })', T1);
  assert.ok(await until(async () => (await has(dm, 'g1', 'silenced')) && (await has(dm, 'g1', 'deafened'))));
  await run(dm, 'const g = t.tokById("g1"); g.x += 900; t.tokChanged()');
  assert.ok(await until(async () => !(await has(dm, 'g1', 'silenced')) && !(await has(dm, 'g1', 'deafened'))), 'gone once it leaves');
  await run(dm, 'const g = t.tokById("g1"); g.x -= 900; V.tpls.length = 0; t.tokChanged()');

  const ids = [];
  for (const dx of [0, 0, 60, 60]) ids.push(await place('sphere', 10, 'Meteor Swarm', dx));
  await table(dm, 'm.castFor(me, { sp: "Meteor Swarm", tpl: arg[0], tpls: arg.slice(1), sid: "met", slot: 9 })', ids);
  await dm.locator('#dnSaves').waitFor();
  assert.equal(await dm.locator('#dnSaves [data-do="roll"]').count(), 1, 'one round');
  await dm.click('#dnSaves .round button[data-do=close]');
  assert.ok(await until(() => run(dm, 'return !V.tpls.some((q) => arg.includes(q.id))', ids)), 'all four go with it');

  // the guardian: the caster walks in, then a monster; only the monster saves
  await run(dm, 'document.querySelectorAll("#dnSaves .round button[data-do=close]").forEach((b) => b.click()); V.tpls.length = 0; t.tokChanged()');
  assert.ok(await until(async () => (await dm.locator('#dnSaves .round').count()) === 0));
  const far = await place('sphere', 10, 'Guardian of Faith', 600);
  await table(dm, 'm.castFor(me, { sp: "Guardian of Faith", tpl: arg, slot: 4 })', far);
  assert.ok(await until(() => run(dm, 'return !!V.tpls.find((q) => q.id === arg).zn', far)));
  await run(dm, 'await new Promise((ok) => setTimeout(ok, 700))'); // the table has seen where everyone stands
  await run(dm, 'for (const id of arg) t.tokById(id).x += 600; t.tokChanged()', [tok, 'g1']);
  await dm.locator('#dnSaves .round').waitFor();
  const saves = await dm.textContent('#dnSaves');
  assert.match(saves, /g1/);
  assert.equal(await dm.locator('#dnSaves .round').count(), 1, 'its caster’s side walks through');
  await done(page, dm);
});
