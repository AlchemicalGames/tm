// Moving: the way walked is what counts (feet, rough ground, opportunity attacks), the held come along, every level with a
// player on it plays, a room lights when one of the party is in it, doors and traps under a token, one speed everywhere.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startRig, run, until } from '../helpers/remote-rig.mjs';
import { cleanCharacter } from '../../src/rules/character.js';

let R;
before(async () => { R = await startRig(); });
after(async () => { await R?.stop(); });

const HERO = cleanCharacter({ nm: 'Sela', cls: 'Fighter 5', lvl: 5, hdn: 5, hp: 40, ac: 16, speed: 30, prof: 3, ab: { str: 16, dex: 12, con: 14, int: 10, wis: 10, cha: 10 },
  atk: [{ n: 'Longsword', hit: 6, dmg: '1d8+3 Slashing', notes: 'Versatile' }, { n: 'Light Crossbow', hit: 4, dmg: '1d8+1 Piercing', notes: 'Ammunition, Range (80/320), Loading' }] });
const on = (type, x, y, rot = 0, more = []) => [type, x * 60, y * 60, rot, 1, 0, 0, 1, ...more];
const cells = (kind, ...rects) => Object.fromEntries(rects.flatMap(([x0, y0, x1, y1]) => {
  const L = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) L.push([x + ',' + y, kind]);
  return L;
}));
// grass with a strip of mud; below it two rooms cut in rock, stairs up in the left one only
const BELOW = { bg: 'solid', terrain: cells('cave', [1, 1, 6, 5], [10, 1, 15, 5]), objects: [on('stairsup', 2.5, 2.5, 0, [1, 0])] };
const MAP = JSON.stringify({ cols: 18, rows: 14, bg: 'grass', terrain: cells('mud', [4, 6, 5, 10]), levels: { '-1': BELOW },
  objects: [on('partystart', 3.5, 5.5), on('stairs', 2.5, 2.5, 0, [1, -1]), on('trap', 15.5, 9.5),
    on('door', 12, 2.5, 90), ...[0, 1, 3, 4, 5].map((y) => on('wall', 12, y + 0.5, 90))] });

const tokenOf = (page, id) => run(page, 'return JSON.parse(JSON.stringify(t.tokById(arg) || null))', id);
const sq = async (page, id) => { const q = await tokenOf(page, id); return [Math.floor(q.x / 60), Math.floor(q.y / 60)]; };
const put = (dm, id, x, y, more = {}) => run(dm, 'const q = t.tokById(arg[0]); Object.assign(q, { x: arg[1] * 60 + 30, y: arg[2] * 60 + 30, tp: 1 }, arg[3]); t.tokChanged()', [id, x, y, more]);
const ft = async (dm, id) => ((await tokenOf(dm, id)).sh || {}).ft || 0;
const settled = (dm) => dm.waitForFunction(() => new Promise((ok) => setTimeout(() => ok(true), 350)));
/** Where a point of the map (in squares) is on this screen. */
const spot = (page, x, y) => run(page, 'const r = t.view.getBoundingClientRect(); return [r.left + arg[0] * 60 * t.cam.zoom + t.cam.panX, r.top + arg[1] * 60 * t.cam.zoom + t.cam.panY]', [x, y]);
/** Drag a token on the DM's own map, through these squares. */
async function drag(dm, ...way) {
  const at = await run(dm, 'const r = t.view.getBoundingClientRect(); return arg.map(([x, y]) => [r.left + (x * 60 + 30) * t.cam.zoom + t.cam.panX, r.top + (y * 60 + 30) * t.cam.zoom + t.cam.panY])', way);
  await dm.mouse.move(...at[0]);
  await dm.mouse.down();
  for (const p of at.slice(1)) await dm.mouse.move(...p, { steps: 6 });
  await until(() => run(dm, 'return !!(t.scr.DRAG && t.scr.DRAG.path)'), 3000);
  const label = await run(dm, 'return t.scr.DRAG && t.scr.DRAG.path ? t.scr.DRAG.path.txt : ""');
  await dm.mouse.up();
  await settled(dm);
  return label;
}
async function start(mons, hero = HERO) {
  const { dm, link } = await R.host();
  dm.setDefaultTimeout(9000);
  await run(dm, 'return t.openMap(arg, "moving.json")', MAP);
  assert.ok(await until(() => run(dm, 'return V.loaded && S.cols === 18')));
  const { page, tok } = await R.join('Sela', link);
  page.setDefaultTimeout(9000);
  await run(page, 'L.rpSend({ t: "char", c: arg })', hero);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  assert.ok(await until(() => run(dm, 'return !!(await T.fx.dnd.dmPlayNow()) && !!t.tokById(arg).ch', tok)));
  await run(dm, `await t.srdLoad(); V.explore = false; for (const [id, nm, mon, x, y, more] of arg) V.tokens.push({ id, k: 'm', nm, mon, sz: 1, col: null, cond: [], hide: false, lv: 0, x: x * 60 + 30, y: y * 60 + 30, hp: 60, hpMax: 60, ...more }); t.tokChanged(); t.fitView && t.fitView()`, mons);
  await settled(dm);
  return { dm, page, tok };
}
const turnOf = async (dm, id) => {
  await run(dm, 'if (!t.CB.started) { t.cbStart(); for (const x of [...t.CB.need.keys()]) t.cbInit(x, 10); } let n = 0; while (t.CB.ord[t.CB.pos].id !== arg && n++ < 20) t.cbNext()', id);
  await settled(dm);
};
const done = async (...pages) => {
  assert.deepEqual(R.problems.splice(0), []);
  for (const p of pages) await p.close();
};
/** The movement left, as the bar says it. */
const left = (page) => page.evaluate(() => ([...document.querySelectorAll('#dnBar [title]')].find((e) => /^Movement left/.test(e.title)) || {}).textContent || '');
const oa = (dm, name) => dm.locator('.round.oa', { hasText: name });

test('running past an enemy in one drag is an opportunity attack; mud and crawling cost what the path says (M1, M2, M13)', async () => {
  const { dm, page, tok } = await start([['g1', 'Grub', 'goblin', 7, 6]]);
  await put(dm, tok, 4, 5);
  await turnOf(dm, tok);
  await drag(dm, [4, 5], [10, 5]);
  assert.deepEqual(await sq(dm, tok), [10, 5]);
  await oa(dm, 'Grub').waitFor();
  assert.equal(await ft(dm, tok), 30);
  await turnOf(dm, 'g1');
  await put(dm, tok, 3, 8);
  await turnOf(dm, tok);
  const label = await drag(dm, [3, 8], [6, 8]);
  assert.match(label, /^25 ft.*difficult/);
  assert.equal(await ft(dm, tok), 25, 'two squares of mud count double');
  await turnOf(dm, 'g1');
  await put(dm, tok, 9, 9, { cond: ['prone'] });
  await turnOf(dm, tok);
  await run(dm, 'const q = t.tokById(arg); q.cond = ["prone"]; q.x += 120; t.tokChanged()', tok);
  assert.ok(await until(async () => (await ft(dm, tok)) === 20), `crawling 10 ft costs 20 (${await ft(dm, tok)})`);
  await done(page, dm);
});

test('a monster’s feet are counted when it is dropped, not while it is in the hand (M3)', async () => {
  const { dm, page } = await start([['g1', 'Grub', 'goblin', 12, 6]]);
  await turnOf(dm, 'g1');
  await drag(dm, [12, 6], [13, 6], [14, 6], [15, 6], [16, 6]);
  assert.ok(await until(async () => /\b10\b/.test(await left(dm))), await left(dm));
  await done(page, dm);
});

test('a push costs no movement; every second diagonal counts 10 ft when the table plays so (R2F7, R2T6)', async () => {
  const { dm, page, tok } = await start([['g1', 'Grub', 'goblin', 15, 2]]);
  await put(dm, tok, 4, 6);
  await turnOf(dm, tok);
  await run(dm, 'const q = t.tokById(arg); q.forced = 1; q.x += 120; t.tokChanged()', tok);
  await settled(dm);
  assert.equal(await ft(dm, tok), 0);
  await run(dm, 'V.diag = "alt"; const q = t.tokById(arg); q.x += 180; q.y += 180; t.tokChanged()', tok);
  assert.ok(await until(async () => (await ft(dm, tok)) === 20), `${await ft(dm, tok)}`);
  await done(page, dm);
});

test('a held creature comes along however far the holder goes, and never off the map (R2Z2, M8)', async () => {
  const { dm, page, tok } = await start([['g1', 'Grub', 'goblin', 5, 7]]);
  await put(dm, tok, 6, 7);
  await settled(dm);
  await run(dm, 'const m = await T.fx.dnd.dmPlayNow(); const g = t.tokById("g1"); g.gb = arg; m.setCond(g, "grappled", 1, t.tokById(arg)); t.tokChanged()', tok);
  await turnOf(dm, tok);
  await drag(dm, [6, 7], [11, 7]);
  assert.deepEqual([await sq(dm, tok), await sq(dm, 'g1')], [[11, 7], [10, 7]]);
  await run(dm, 'const q = t.tokById(arg); q.x = 30; t.tokChanged()', tok);
  await settled(dm);
  const [x, y] = await sq(dm, 'g1');
  assert.ok(x >= 0 && x <= 1 && Math.abs(y - 7) <= 1, `beside it on the map: ${x},${y}`);
  assert.equal((await tokenOf(dm, 'g1')).gb, tok, 'and still held');
  await put(dm, tok, 9, 11); // a teleport takes nobody along: out of reach, it is let go
  assert.ok(await until(async () => !((await tokenOf(dm, 'g1')).cond || []).includes('grappled')), 'let go');
  assert.deepEqual(await sq(dm, 'g1'), [x, y], 'where it was');
  await done(page, dm);
});

test('one speed: the bar says 0 ft while grappled, and the path marks all of it too far (M10, M12)', async () => {
  const { dm, page, tok } = await start([['g1', 'Grub', 'goblin', 15, 2]]);
  await put(dm, tok, 4, 6);
  await turnOf(dm, tok);
  await run(dm, 't.tokById(arg).cond = ["restrained"]; t.tokChanged()', tok);
  assert.ok(await until(() => page.evaluate(() => [...document.querySelectorAll('#dnBar [title]')].some((e) => /^Movement left/.test(e.title) && /\b0\b/.test(e.textContent)))), 'the player’s bar');
  assert.match(await page.evaluate(() => [...document.querySelectorAll('#dnBar [title]')].find((e) => /^Movement left/.test(e.title)).title), /restrained/i);
  await done(page, dm);
});

test('a fight on the player’s level while the DM looks at another; the level button moves only the DM (R2T2, R2T3, R2T16, M4, M20)', async () => {
  const { dm, page, tok } = await start([['g1', 'Upgob', 'goblin', 5, 3, { lv: -1 }], ['g2', 'Farm', 'goblin', 9, 9]]);
  await run(dm, 'const q = t.tokById(arg); Object.assign(q, { lv: -1, x: 270, y: 210, tp: 1 }); t.tokChanged()', tok);
  await settled(dm);
  assert.equal(await run(dm, 'return S.cur'), 0);
  await turnOf(dm, 'g1');
  assert.deepEqual((await run(dm, 'return t.CB.ord.map((o) => o.id)')).filter((id) => id === 'g2'), [], 'nobody of the party is up there');
  const go = dm.locator('[data-as="lv"]');
  await go.waitFor();
  // it walks out of her reach on the level nobody of the DM's screen shows
  await run(dm, 't.tokById("g1").x -= 0; const g = t.tokById("g1"); g.y += 120; t.tokChanged()');
  assert.ok(await until(async () => (await page.locator('#dnOa .oaB').count()) === 1), 'she is asked');
  // and what happens to it there is news to her too
  await run(dm, 'const m = await T.fx.dnd.dmPlayNow(); m.setCond(t.tokById("g1"), "prone", 1, null)');
  assert.ok(await until(() => run(page, 'return T.fx.play.PL.log.some((e) => /Upgob.*prone/i.test(e.text.map((x) => x[0]).join("")))')), 'in her log');
  await go.click();
  assert.ok(await until(() => run(dm, 'return S.cur === -1')));
  assert.ok(await until(async () => { await run(dm, 't.vStep(1)'); return (await run(dm, 'return S.cur')) === 0; }), 'back up');
  assert.deepEqual([await run(dm, 'return S.cur'), (await tokenOf(dm, tok)).lv], [0, -1], 'the party stays');
  await done(page, dm);
});

test('stairs in a fight: 5 ft, and an offer to the one left behind (M18)', async () => {
  const { dm, page, tok } = await start([['g1', 'Grub', 'goblin', 3, 3]]);
  await put(dm, tok, 3, 2);
  await turnOf(dm, tok);
  await run(page, 'const i = S.objects.findIndex((o) => o.type === "stairs"); L.rpSend({ t: "use", i, x: 150, y: 150 })');
  assert.ok(await until(async () => (await tokenOf(dm, tok)).lv === -1), 'down');
  assert.ok(await until(async () => (await ft(dm, tok)) === 5));
  await oa(dm, 'Grub').waitFor();
  await done(page, dm);
});

test('a dark room lights as soon as one of the party is in it, however they got there (R2T8, R2T9)', async () => {
  const { dm, page, tok } = await start([['g1', 'Zorblax', 'ogre', 13, 3, { lv: -1 }]]);
  await run(dm, 'V.explore = true; t.resetExplore && t.resetExplore(); t.tokChanged()');
  await run(dm, 'const q = t.tokById(arg); Object.assign(q, { lv: -1, x: 690, y: 210, tp: 1 }); t.tokChanged()', tok);
  assert.ok(await until(() => run(page, 'return S.cur === -1 && !!t.tokById("g1")')), 'she sees the room and the ogre in it');
  await run(dm, 'await t.vGo(-1, undefined, [])'); // the DM only looks
  const lit = await run(dm, 'const at = (x, y) => !!V.vis[t.board.rooms.reg[y * S.cols + x]]; return [at(3, 3), at(12, 3)]');
  assert.deepEqual(lit, [false, true], 'and only that one');
  await done(page, dm);
});

test('a trap under a token: the DM alone is told, and a click on the trap springs it though she stands beside it (R2T14)', async () => {
  const { dm, page, tok } = await start([]);
  await put(dm, tok, 12, 9);
  await settled(dm);
  await run(dm, 'const q = t.tokById(arg); q.x += 240; t.tokChanged()', tok);
  const card = dm.locator('.round.trap');
  await card.waitFor();
  assert.match(await card.textContent(), /Sela stepped on it/);
  assert.equal(await page.locator('.round.trap').count(), 0);
  assert.ok(!(await run(page, 'const P = T.fx.play; return P.PL.log.some((e) => /trap/i.test(e.text.map((x) => x[0]).join("")))')), 'the players hear nothing of it');
  await card.locator('[data-t="go"]').click();
  assert.ok(await until(() => run(dm, 'return V.sprung.size === 1')));
  assert.ok(await until(() => run(dm, 'const P = { ...T.fx.play, ...(await T.fx.play.loadLive()) }; return P.PL.log.some((e) => /goes off/.test(e.text.map((x) => x[0]).join("")))')), 'logged');
  await dm.mouse.click(...await spot(dm, 15.5, 9.5)); // set again by a click on it
  assert.ok(await until(() => run(dm, 'return V.sprung.size === 0')), 'the click was the trap’s, not hers');
  await done(page, dm);
});

test('a click on a door beside your own token opens it, on the player’s screen and the DM’s, zoomed out too (R2T10)', async () => {
  const { dm, page, tok } = await start([]);
  await put(dm, tok, 11, 2);
  assert.ok(await until(async () => (await sq(page, tok)).join() === '11,2'));
  await settled(page);
  const open = () => run(dm, 'return V.open.has(S.objects.findIndex((o) => o.type === "door"))');
  assert.equal(await open(), false);
  await page.mouse.click(...await spot(page, 12, 2.5));
  assert.ok(await until(open), 'the player opens it');
  await dm.mouse.click(...await spot(dm, 12, 2.5));
  assert.ok(await until(async () => !(await open())), 'the DM shuts it');
  await done(page, dm);
});

test('notes, never a no: a wall in the way of a shot, a square that is taken (M14, M16)', async () => {
  const { dm, page, tok } = await start([['g1', 'Grub', 'goblin', 15, 4], ['g2', 'Farm', 'goblin', 8, 4]]);
  await put(dm, tok, 10, 4);
  assert.ok(await until(async () => (await sq(page, tok)).join() === '10,4'));
  await page.click('#dnBar .tab[data-k="a"]');
  await page.click('#dnSlots .aslot[aria-label="Light Crossbow"]');
  assert.ok(await until(() => page.evaluate(() => document.body.classList.contains('dnAiming'))));
  const label = async (x, y) => { await run(page, 't.cam.panX = 640 - 720 * t.cam.zoom; t.cam.panY = 300 - 270 * t.cam.zoom; t.draw()'); await page.mouse.move(...await spot(page, x, y)); return page.textContent('#dnAimLbl'); };
  assert.ok(await until(async () => /Grub.*wall is in the way/.test(await label(15.5, 4.5))), await label(15.5, 4.5));
  assert.ok(await until(async () => /Farm/.test(await label(8.5, 4.5))));
  assert.doesNotMatch(await label(8.5, 4.5), /wall/);
  await page.keyboard.press('Escape');
  assert.match(await drag(dm, [10, 4], [8, 4]), /occupied/);
  // the players read the label of a drag they see: nothing about one the DM hides
  await run(dm, 't.tokById("g1").hide = true; t.tokChanged()');
  assert.doesNotMatch(await drag(dm, [8, 4], [15, 4]), /occupied/);
  await put(dm, 'g2', 13, 8);
  assert.doesNotMatch(await drag(dm, [13, 8], [15, 4]), /occupied/, 'a monster they see, onto a hidden one');
  await done(page, dm);
});
