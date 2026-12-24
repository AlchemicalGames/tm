// The free common actions and Take Cover, on a player's page with the DM table beside it: Take Cover, Search and Object
// Interaction sit on the right in grey, cost nothing and stay bright when the action is used; the DM's card gives the cover,
// the AC follows on both screens, the attack card can leave it out, and moving ends it.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startRig, run, until, myTurn } from '../helpers/remote-rig.mjs';
import { cleanCharacter } from '../../src/rules/character.js';

let R;
before(async () => { R = await startRig(); });
after(async () => { await R?.stop(); });

const HERO = cleanCharacter({ nm: 'Brakk', cls: 'Fighter 2', lvl: 2, hp: 20, ab: { str: 16, dex: 14 }, atk: [{ n: 'Longsword', hit: 5, dmg: '1d8+3 slashing' }], gear: [{ n: 'Torch', q: 2 }] });
const slot = (page, n) => page.click(`#dnSlots .aslot[aria-label="${n}"]`);
const token = (page, id) => run(page, 'return JSON.parse(JSON.stringify(t.tokById(arg)))', id);
const has = async (page, id, c) => ((await token(page, id)).cond || []).includes(c);
const barAc = (page) => page.evaluate(() => +/AC\s*(\d+)/.exec(document.querySelector('#dnStat .ac').textContent)[1]);
const opacity = (page, n) => page.evaluate((x) => +getComputedStyle(document.querySelector(`#dnSlots .aslot[aria-label="${x}"]`)).opacity, n);
const FREE = ['Take Cover', 'Search', 'Object Interaction'];

test('the free actions, and cover from the click to the move that ends it', async () => {
  const { dm, link } = await R.host();
  const errors = [];
  dm.on('pageerror', (e) => errors.push(e.message));
  const { page, tok } = await R.join('Brakk', link);
  page.on('pageerror', (e) => errors.push(e.message));
  await run(page, 'L.rpSend({ t: "char", c: arg })', HERO);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  await run(dm, `const me = t.tokById(arg); V.tokens.push({ id: 'g1', k: 'm', nm: 'Goblin 3', mon: 'goblin', sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x + 60, y: me.y, hp: 40, hpMax: 40 }); t.tokChanged(); await t.srdLoad(); t.cbStart(); for (const id of [...t.CB.need.keys()]) t.cbInit(id, id === arg ? 40 : 5)`, tok);
  assert.ok(await until(() => run(dm, 'if (t.CB.started && t.CB.ord[t.CB.pos].id !== arg) t.cbNext(); return t.CB.started && t.CB.ord[t.CB.pos].id === arg', tok)), 'the player’s turn');
  assert.ok(await myTurn(page));
  await page.click('#dnBar .tab[data-k="a"]');
  await page.locator('#dnSlots .free .aslot').first().waitFor();

  // on the right, in this order, grey
  const at = await page.evaluate(() => {
    const row = document.querySelector('#dnSlots .std').getBoundingClientRect();
    const free = [...document.querySelectorAll('#dnSlots .free .aslot')];
    const k = row.width / document.querySelector('#dnSlots .std').offsetWidth;
    return { names: free.map((b) => b.getAttribute('aria-label')), gap: (row.right - free.at(-1).getBoundingClientRect().right) / k, colour: [...new Set(free.map((b) => getComputedStyle(b.querySelector('svg')).color))] };
  });
  assert.deepEqual(at.names, FREE);
  assert.ok(at.gap >= 0 && at.gap < 14, 'at the right edge: ' + at.gap);
  assert.deepEqual(at.colour, ['rgb(169, 175, 187)']);

  // the action is used: the others are dimmed, these aren't, and using them costs nothing
  await slot(page, 'Dash');
  assert.ok(await until(async () => (await token(dm, tok)).sh.a === 1));
  assert.ok(await until(async () => (await opacity(page, 'Dodge')) < 0.5), 'Dodge is dimmed');
  for (const n of FREE) assert.equal(await opacity(page, n), 1, n);
  await run(dm, 'const q = t.tokById(arg); q.sh = { ...q.sh, a: 0 }; t.tokChanged()', tok);
  assert.ok(await until(async () => (await opacity(page, 'Dodge')) === 1), 'a new action');
  await slot(page, 'Object Interaction');
  assert.ok(await until(() => run(dm, 'return document.body.innerText.includes("interacts with an object")')), 'everyone is told');
  assert.equal(await page.locator('#dnNext').count(), 0, 'nothing to pick');
  await slot(page, 'Search');
  await page.click('#dnNext button:has-text("Perception")');
  const ac = await barAc(page);
  await slot(page, 'Take Cover');
  const card = dm.locator('#dnActs .round.cover');
  await card.waitFor();
  assert.deepEqual(await card.locator('button').allTextContents(), ['Half (+2)', 'Three-quarters (+5)', 'Full', 'No cover']);
  if (process.env.SHOT) {
    await page.screenshot({ path: process.env.SHOT + '-player.png' });
    await dm.screenshot({ path: process.env.SHOT + '-dm.png' });
  }
  await card.locator('button', { hasText: 'Half' }).click();
  assert.ok(await until(() => has(page, tok, 'coverhalf')), 'the player sees it');
  assert.ok(await until(async () => (await barAc(page)) === ac + 2), 'AC +2 on the bar');
  assert.equal((await token(dm, tok)).sh.a, 0, 'and the action is still there');

  // again, with more: one cover at a time
  await slot(page, 'Take Cover');
  await card.locator('button', { hasText: 'Three-quarters' }).click();
  assert.ok(await until(async () => (await has(dm, tok, 'coverthree')) && !(await has(dm, tok, 'coverhalf'))));
  assert.ok(await until(async () => (await barAc(page)) === ac + 5));

  // the player moves: gone
  await run(page, 'const q = t.tokById(arg); L.rpSend({ t: "move", id: arg, x: q.x, y: q.y + 60 })', tok);
  assert.ok(await until(async () => !(await has(dm, tok, 'coverthree'))), 'moving ends it');
  assert.ok(await until(async () => (await barAc(page)) === ac));

  // a goblin in cover, attacked by the player: counted, left out with the tick, and gone when it is pushed
  const goblinAc = () => dm.locator('#dnConfirm .tc .ac b').textContent();
  await run(dm, 't.tokById("g1").cond = ["coverhalf"]; const me = t.tokById(arg); const g = t.tokById("g1"); g.x = me.x + 60; g.y = me.y; t.tokChanged()', tok);
  await until(async () => !(await has(dm, 'g1', 'coverhalf'))); // placed somewhere else: that ended it
  await run(dm, 't.tokById("g1").cond = ["coverhalf"]; t.tokChanged()');
  await slot(page, 'Longsword');
  assert.ok(await until(() => page.evaluate(() => document.body.classList.contains('dnAiming'))));
  const [x, y] = await run(page, 'const q = t.tokById("g1"); const r = t.view.getBoundingClientRect(); return [r.left + q.x * t.cam.zoom + t.cam.panX, r.top + q.y * t.cam.zoom + t.cam.panY]');
  await page.mouse.move(x, y);
  await page.mouse.click(x, y);
  await dm.locator('#dnConfirm [data-nocover]').waitFor();
  assert.equal(await goblinAc(), '17', 'a goblin’s 15 and 2');
  await dm.click('#dnConfirm [data-nocover]');
  assert.ok(await until(async () => (await goblinAc()) === '15'), 'cover left out of this attack');
  assert.equal(await dm.locator('#dnConfirm [data-nocover]').isChecked(), true);
  await dm.click('#dnConfirm [data-v="miss"]');
  assert.equal(await has(dm, 'g1', 'coverhalf'), true, 'it still has it');
  await run(dm, 'const g = t.tokById("g1"); g.x += 60; g.forced = 1; t.tokChanged()');
  assert.ok(await until(async () => !(await has(dm, 'g1', 'coverhalf'))), 'pushed out of it');
  assert.deepEqual(errors, []);
});

test('a Thief’s Fast Hands still uses a carried item, as a bonus action', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Lyra', link);
  const THIEF = cleanCharacter({ nm: 'Lyra', cls: 'Rogue 3', sub: 'Thief', lvl: 3, hp: 20, ab: { dex: 16 }, feats: '=== ROGUE FEATURES ===\n\n* Roguish Archetype • SRD\nThief\n\n* Fast Hands • SRD\nUse an object as a bonus action.', gear: [{ n: 'Potion of Healing', q: 2 }] });
  await run(page, 'L.rpSend({ t: "char", c: arg })', THIEF);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  await page.click('#dnBar .tab[data-k="b"]');
  await slot(page, 'Fast Hands');
  await page.click('#dnNext button:text-is("Use an item")');
  const potion = page.locator('#dnNext button:has-text("Potion of Healing")');
  await potion.waitFor();
  assert.match(await potion.textContent(), /×2/);
  await potion.click();
  assert.ok(await until(async () => ((await token(dm, tok)).sh.qn || {})['item.potion-of-healing'] === 1), 'one drunk');
});
