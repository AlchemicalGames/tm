// Lasting areas and aiming: an area looks at the way walked and asks once a turn; who is in it (walls, tents, the caster,
// the dead); walls start where they are clicked; moving an effect costs its action; aiming at what nobody can see; picking
// several targets, and whom an area leaves out.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startRig, run, until } from '../helpers/remote-rig.mjs';
import { cleanCharacter } from '../../src/rules/character.js';

let R;
before(async () => { R = await startRig(); });
after(async () => { await R?.stop(); });

const SPELLS = [['Acid Splash', 0], ['Thunderwave', 1], ['Grease', 1], ['Bless', 1], ['Moonbeam', 2], ['Spike Growth', 2], ['Gust of Wind', 2], ['Flaming Sphere', 2], ['Fog Cloud', 1], ['Slow', 3], ['Fireball', 3], ['Wind Wall', 3], ['Holy Aura', 8], ['Lightning Bolt', 3]];
const HERO = cleanCharacter({ nm: 'Fern', cls: 'Druid 15', lvl: 15, hdn: 15, hp: 90, ac: 15, speed: 30, prof: 5, ab: { str: 10, dex: 14, con: 14, int: 10, wis: 18, cha: 10 }, sc: { atk: 9, dc: 30, ab: 'WIS' },
  slots: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1, 7: 1, 8: 1 }, atk: [{ n: 'Shortbow', hit: 7, dmg: '1d6+2 Piercing', notes: 'Ammunition, Range (80/320)' }], spells: SPELLS.map(([n, lvl]) => ({ n, lvl })) });
const on = (type, x, y, rot = 0, more = []) => [type, x * 60, y * 60, rot, 1, 0, 0, 1, ...more];
// grass, with a wall from top to bottom between columns 13 and 14 but for the last two rows
const MAP = JSON.stringify({ cols: 20, rows: 14, bg: 'grass', terrain: {}, objects: [on('partystart', 3.5, 5.5), ...Array.from({ length: 12 }, (_, y) => on('wall', 14, y + 0.5, 90))] });

const table = (dm, body, arg) => run(dm, `const m = await T.fx.dnd.dmPlayNow(); const me = V.tokens.find((x) => x.ch); const q = (id) => t.tokById(id); ${body}`, arg);
const tokenOf = (page, id) => run(page, 'return JSON.parse(JSON.stringify(t.tokById(arg) || null))', id);
const sq = async (page, id) => { const q = await tokenOf(page, id); return [Math.floor(q.x / 60), Math.floor(q.y / 60)]; };
const cast = (dm, d) => table(dm, 'return m.castFor(me, arg)', d);
const settled = (dm) => dm.waitForFunction(() => new Promise((ok) => setTimeout(() => ok(true), 350)));
/** The save cards up on the DM's table: what for, and who is asked. */
const rounds = (dm) => dm.evaluate(() => [...document.querySelectorAll('#dnSaves .round')].filter((r) => r.querySelector('[data-do]')).map((r) => r.textContent.replace(/\s+/g, ' ')));
const asked = async (dm, re, n = 1) => assert.ok(await until(async () => (await rounds(dm)).filter((x) => re.test(x)).length === n, 4000), `${re} × ${n}: ${JSON.stringify(await rounds(dm))}`);
const clear = (dm) => run(dm, 'document.querySelectorAll("#dnSaves [data-do=close], #dnSaves .x").forEach((b) => b.click())');
const roll = async (dm) => {
  await dm.locator('#dnSaves [data-do="roll"]').first().click();
  await settled(dm);
  await clear(dm);
};
const put = async (dm, id, x, y, more = {}) => {
  await run(dm, 'const q = t.tokById(arg[0]); Object.assign(q, { x: arg[1] * 60 + 30, y: arg[2] * 60 + 30, tp: 1 }, arg[3]); t.tokChanged()', [id, x, y, more]);
  await settled(dm);
};
const walk = async (dm, id, x, y) => {
  await run(dm, 'const q = t.tokById(arg[0]); delete q.tp; Object.assign(q, { x: arg[1] * 60 + 30, y: arg[2] * 60 + 30 }); t.tokChanged()', [id, x, y]);
  await settled(dm);
};
/** Put an area down (in squares; an area's own middle) and cast. */
const area = async (dm, sp, S, d = {}) => {
  const id = await table(dm, 'return m.placeTpl(me, { nm: arg.sp, w: 5, ang: 0, ...arg.S, x: arg.S.x * 60, y: arg.S.y * 60 }).id', { sp, S });
  await cast(dm, { sp, tpl: id, ...d });
  await settled(dm);
  return id;
};
const tpl = (page, id) => run(page, 'return JSON.parse(JSON.stringify(V.tpls.find((T) => T.id === arg) || null))', id);
const spot = (page, x, y) => run(page, 'const r = t.view.getBoundingClientRect(); return [r.left + arg[0] * 60 * t.cam.zoom + t.cam.panX, r.top + arg[1] * 60 * t.cam.zoom + t.cam.panY]', [x, y]);
const click = async (page, x, y) => page.mouse.click(...(await spot(page, x, y)));
/** Click a slot of the player's bar; the lowest level if it asks. */
async function slot(page, tab, name) {
  await page.click(`#dnBar .tab[data-k="${tab}"]`);
  await page.locator(`#dnSlots .aslot[aria-label="${name}"]`).first().click();
  await settled(page);
  if (await page.locator('#dnNext', { hasText: 'which slot' }).count()) await page.locator('#dnNext button').first().click();
  await settled(page);
}
const fight = async (dm, id) => {
  await run(dm, 'if (!t.CB.started) { t.cbStart(); for (const x of [...t.CB.need.keys()]) t.cbInit(x, 10); } let n = 0; while (t.CB.ord[t.CB.pos].id !== arg && n++ < 20) t.cbNext()', id);
  await settled(dm);
};
const used = (dm, k) => table(dm, 'return ((me.sh || {})[arg]) || 0', k);

async function start(mons = [['o1', 'Orc', 'orc', 9, 5]]) {
  const { dm, link } = await R.host();
  dm.setDefaultTimeout(9000);
  await run(dm, 'return t.openMap(arg, "areas.json")', MAP);
  assert.ok(await until(() => run(dm, 'return V.loaded && S.cols === 20')));
  const { page, tok } = await R.join('Fern', link);
  page.setDefaultTimeout(9000);
  await run(page, 'L.rpSend({ t: "char", c: arg })', HERO);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  assert.ok(await until(() => run(dm, 'return !!(await T.fx.dnd.dmPlayNow()) && !!t.tokById(arg).ch', tok)));
  await run(dm, 'await t.srdLoad(); V.explore = false; for (const [id, nm, mon, x, y, more] of arg) V.tokens.push({ id, k: "m", nm, mon, sz: 1, col: null, cond: [], hide: false, lv: 0, x: x * 60 + 30, y: y * 60 + 30, hp: 60, hpMax: 60, ...more }); t.tokChanged()', mons);
  await put(dm, tok, 5, 5);
  await settled(dm);
  return { dm, page, tok };
}
const done = async (...pages) => {
  assert.deepEqual(R.problems.splice(0), []);
  for (const p of pages) await p.close();
};

test('running through Moonbeam or Grease asks for the save, once a turn, and again on a later one, in a fight or out of it (R2Z4, R2T12, R2Z5, R2Z14)', async () => {
  const { dm, page } = await start();
  await put(dm, 'o1', 9, 9);
  await area(dm, 'Moonbeam', { sh: 'sphere', ft: 5, x: 9, y: 6 }, { slot: 2 });
  await clear(dm);
  await put(dm, 'o1', 11, 6);
  await walk(dm, 'o1', 7, 6);
  await asked(dm, /Moonbeam/);
  await clear(dm);
  await walk(dm, 'o1', 8, 6);
  await asked(dm, /Moonbeam/, 0); // the same six seconds
  await put(dm, 'o1', 11, 6);
  await run(dm, 'const P = { ...T.fx.play, ...(await T.fx.play.loadLive()) }; P.PL.clock.s += 7');
  await walk(dm, 'o1', 6, 6);
  await asked(dm, /Moonbeam/);
  await clear(dm);
  await fight(dm, 'o1');
  await walk(dm, 'o1', 11, 6);
  await asked(dm, /Moonbeam/);
  await clear(dm);
  await walk(dm, 'o1', 6, 6);
  await asked(dm, /Moonbeam/, 0);
  await done(page, dm);
});

test('Spike Growth hurts for the feet walked in it, and not when it is teleported over (R2Z4, R2Z10)', async () => {
  const { dm, page } = await start();
  await put(dm, 'o1', 12, 9);
  await area(dm, 'Spike Growth', { sh: 'sphere', ft: 10, x: 9, y: 6 }, { slot: 2 });
  await put(dm, 'o1', 12, 5);
  await settled(dm);
  const hp = async () => (await tokenOf(dm, 'o1')).hp;
  await put(dm, 'o1', 5, 7);
  await settled(dm);
  assert.equal(await hp(), 60, 'a teleport');
  await walk(dm, 'o1', 12, 7);
  assert.ok(await until(async () => (await hp()) < 60), 'four squares of spikes');
  await done(page, dm);
});

test('Gust of Wind pushes along its line on a failed save (SL6)', async () => {
  const { dm, page } = await start();
  await area(dm, 'Gust of Wind', { sh: 'line', ft: 60, w: 10, x: 5.5, y: 5.5, self: 1 }, { slot: 2 });
  await clear(dm);
  await fight(dm, 'o1');
  await asked(dm, /Gust/);
  await roll(dm);
  assert.ok(await until(async () => (await sq(dm, 'o1'))[0] === 12), `15 ft away: ${await sq(dm, 'o1')}`);
  await done(page, dm);
});

test('the caster stands in their own Holy Aura and Moonbeam, not in their Thunderwave; the dead save against nothing (H3, R2Z9, R2Z16, SL3)', async () => {
  const { dm, page, tok } = await start([['o1', 'Orc', 'orc', 6, 5], ['o2', 'Corpse', 'orc', 6, 6, { hp: 0, cond: ['dead'] }]]);
  await slot(page, 'a', 'Thunderwave');
  await click(page, 8.5, 5.5);
  await asked(dm, /Thunderwave/);
  const [text] = await rounds(dm);
  assert.ok(/Orc/.test(text) && !/Corpse/.test(text), text);
  assert.ok(!(await dm.evaluate(() => [...document.querySelectorAll('#dnSaves .round [data-id]')].map((x) => x.dataset.id))).includes(tok), 'not the caster');
  await clear(dm);
  await area(dm, 'Moonbeam', { sh: 'sphere', ft: 5, x: 8, y: 9 }, { slot: 2 });
  await clear(dm);
  await walk(dm, tok, 8, 9);
  await asked(dm, /Moonbeam/);
  await clear(dm);
  await area(dm, 'Holy Aura', { sh: 'emanation', ft: 30, x: 8.5, y: 9.5 }, { slot: 8 });
  assert.ok(await until(async () => ((await tokenOf(dm, tok)).cond || []).some((c) => /holy/i.test(c))), JSON.stringify((await tokenOf(dm, tok)).cond));
  await done(page, dm);
});

test('a Fireball reaches round a corner and not through a wall; the DM sees why, and may let them roll (R2T11)', async () => {
  const { dm, page } = await start([['o1', 'Near', 'orc', 11, 5], ['o2', 'Far', 'orc', 15, 5]]);
  await area(dm, 'Lightning Bolt', { sh: 'line', ft: 100, x: 5.5, y: 5.5, self: 1 }, { slot: 3 });
  await asked(dm, /Lightning/);
  const [text] = await rounds(dm);
  assert.match(text, /Far.*behind a wall/);
  assert.doesNotMatch(text, /Near[^F]*behind a wall/);
  await clear(dm);
  await area(dm, 'Fireball', { sh: 'sphere', ft: 20, x: 12, y: 5 }, { slot: 3 });
  assert.match((await rounds(dm)).join(), /Far.*behind a wall/, 'too far from the wall’s end');
  await clear(dm);
  await put(dm, 'o2', 15, 11);
  await area(dm, 'Fireball', { sh: 'sphere', ft: 20, x: 13, y: 11 }, { slot: 3 });
  await asked(dm, /Fireball/);
  assert.doesNotMatch((await rounds(dm)).join(), /behind a wall/, 'round the end');
  await done(page, dm);
});

test('Wind Wall starts at the first click and runs toward the second (SL2)', async () => {
  const { dm, page } = await start();
  await slot(page, 'a', 'Wind Wall');
  await click(page, 8.5, 3.5);
  await settled(page);
  assert.equal(await run(dm, 'return V.tpls.length'), 0, 'not cast yet');
  await click(page, 8.5, 6.5);
  assert.ok(await until(() => run(dm, 'return V.tpls.some((T) => /Wind Wall/.test(T.nm))')));
  const T = await run(dm, 'const W = V.tpls.find((x) => /Wind Wall/.test(x.nm)); return [W.x / 60, W.y / 60, W.ang, W.o || 0]');
  assert.ok(Math.abs(T[0] - 8.5) <= 0.5 && Math.abs(T[1] - 3.5) <= 0.5 && Math.abs(T[2] - Math.PI / 2) < 0.2 && !T[3], JSON.stringify(T));
  await done(page, dm);
});

test('moving Moonbeam takes the action, a Flaming Sphere the bonus action, and rolling it onto a creature asks its save (R2Z11, R2Z12)', async () => {
  const { dm, page, tok } = await start();
  const beam = await area(dm, 'Moonbeam', { sh: 'sphere', ft: 5, x: 8, y: 9 }, { slot: 2 });
  await fight(dm, tok);
  assert.equal(await used(dm, 'a'), 0);
  await slot(page, 'a', 'Move Moonbeam');
  await page.keyboard.press('Escape');
  assert.equal(await used(dm, 'a'), 0, 'backed out: nothing spent');
  await slot(page, 'a', 'Move Moonbeam');
  await click(page, 10, 9);
  assert.ok(await until(async () => (await tpl(dm, beam)).x === 600), 'moved');
  assert.ok(await until(async () => !!(await used(dm, 'a'))), 'the action');
  assert.ok(!(await used(dm, 'b')), 'not the bonus action');
  const ball = await area(dm, 'Flaming Sphere', { sh: 'square', ft: 5, x: 7.5, y: 5.5 }, { slot: 2 });
  await clear(dm);
  await slot(page, 'b', 'Move Flaming Sphere');
  await click(page, 9.5, 5.5);
  assert.ok(await until(async () => (await tpl(dm, ball)).x === 570), `on its square: ${(await tpl(dm, ball)).x}`);
  assert.ok(await until(async () => !!(await used(dm, 'b'))), 'the bonus action');
  await asked(dm, /Flaming Sphere/);
  await done(page, dm);
});

test('a monster’s instant area that catches nobody goes away (R2F9)', async () => {
  const { dm, page } = await start([['d1', 'Drake', 'young-red-dragon', 9, 5]]);
  for (let i = 0; i < 3 && !(await dm.isVisible('#dnActAs')); i++) { // (a busy test machine can miss the first click)
    await click(dm, 9.5, 5.5);
    await until(() => dm.isVisible('#dnActAs'), 4000);
  }
  await slot(dm, 'a', 'Fire Breath (Recharge 5–6)');
  await click(dm, 13, 5.5);
  assert.ok(await until(() => run(dm, 'return V.tpls.length === 1')), 'placed');
  assert.ok(await until(() => run(dm, 'return !V.tpls.length'), 6000), 'gone');
  assert.deepEqual(await rounds(dm), []);
  await done(page, dm);
});

test('aiming into Fog Cloud: the DM says who is there; the page learns no name; nobody there uses it up (R2Z17)', async () => {
  const { dm, page, tok } = await start();
  await area(dm, 'Fog Cloud', { sh: 'sphere', ft: 10, fx: 'fog', x: 9.5, y: 5.5 }, { slot: 1 });
  assert.ok(await until(async () => !(await tokenOf(page, 'o1'))), 'hidden from the player');
  await fight(dm, tok);
  await slot(page, 'a', 'Shortbow');
  await click(page, 9.5, 5.5);
  await dm.locator('.round.spot').waitFor();
  await dm.locator('.round.spot button', { hasText: 'Orc' }).click();
  assert.ok(await until(() => page.evaluate(() => /something unseen/.test((document.getElementById('dnNext') || {}).textContent || ''))), 'rolled against it');
  assert.ok(await until(() => dm.evaluate(() => /Orc/.test(document.body.innerText) && /Shortbow/.test(document.body.innerText))));
  assert.ok(!(await page.evaluate(() => /\bOrc\b/.test(document.body.innerText))), 'the player reads no name');
  await run(dm, 't.cbEndCombat()');
  await page.reload();
  assert.ok(await until(() => page.isVisible('#dnBar'), 15000));
  await fight(dm, tok);
  await table(dm, 'me.sh.a = 0; me.sh.x = 0; t.tokChanged()');
  await settled(page);
  await slot(page, 'a', 'Shortbow');
  await click(page, 8.5, 4.5);
  await dm.locator('.round.spot button', { hasText: 'Nobody there' }).click();
  assert.ok(await until(async () => !!(await used(dm, 'a')) || !!(await used(dm, 'x'))), 'used up');
  await done(page, dm);
});

test('several targets: rings, a second click takes one back, Done; Acid Splash takes two side by side (SL5, SL9)', async () => {
  const { dm, page, tok } = await start([['o1', 'Orc', 'orc', 9, 5], ['o2', 'Ork', 'orc', 9, 6], ['o3', 'Urk', 'orc', 9, 10]]);
  await slot(page, 'a', 'Bless');
  await click(page, 5.5, 5.5);
  await page.locator('#dnAimLbl .done').waitFor();
  assert.equal(await page.locator('#dnAimSvg .picked').count(), 1);
  await click(page, 5.5, 5.5);
  assert.equal(await page.locator('#dnAimSvg .picked').count(), 0, 'taken back');
  await click(page, 5.5, 5.5);
  await page.locator('#dnAimLbl .done').click();
  assert.ok(await until(async () => ((await tokenOf(dm, tok)).cond || []).includes('blessed')), JSON.stringify((await tokenOf(dm, tok)).cond));
  await slot(page, 'a', 'Acid Splash');
  await click(page, 9.5, 5.5);
  await click(page, 9.5, 10.5); // 25 ft from the first: a warning, not picked
  assert.equal(await page.locator('#dnAimSvg .picked').count(), 1);
  await click(page, 9.5, 6.5);
  await asked(dm, /Acid Splash/);
  const [text] = await rounds(dm);
  assert.ok(/Orc/.test(text) && /Ork/.test(text) && !/Urk/.test(text), text);
  await done(page, dm);
});

test('Slow: the foes in it are ticked; one unticked is left out (SL8)', async () => {
  const { dm, page } = await start([['o1', 'Orc', 'orc', 9, 5], ['o2', 'Ork', 'orc', 9, 6]]);
  await slot(page, 'a', 'Slow');
  await click(page, 8, 5);
  await page.locator('#dnAimLbl .done').waitFor();
  assert.equal(await page.locator('#dnAimSvg .picked').count(), 2);
  assert.ok((await page.locator('#dnAimSvg .left').count()) >= 1, 'Fern, not ticked');
  await click(page, 9.5, 6.5);
  await page.keyboard.press('Enter');
  await asked(dm, /Slow/);
  const [text] = await rounds(dm);
  assert.ok(/Orc/.test(text) && !/Ork/.test(text) && !/Fern [^:]*WIS/.test(text), text);
  await done(page, dm);
});
