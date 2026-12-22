// TM1.39.0, the bar keeps count, on a player's page with the DM table beside it: consumables count down every time and
// every way they are used, Dash takes the action and Action Surge gives it back, a thrown flask burns its target, a choice
// marker lands, Help distracts an enemy, Flurry of Blows strikes twice, and the token menu fits the screen.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startRig, run, until, myTurn } from '../helpers/remote-rig.mjs';
import { cleanCharacter } from '../../src/rules/character.js';

let R;
before(async () => { R = await startRig(); });
after(async () => { await R?.stop(); });

const FIGHTER = cleanCharacter({ nm: 'Brakk', cls: 'Fighter 2', lvl: 2, hp: 20, ab: { str: 16, dex: 14 }, atk: [{ n: 'Longsword', hit: 5, dmg: '1d8+3 slashing' }],
  gear: [{ n: 'Potion of Healing', q: 3 }, { n: 'Torch', q: 2 }, { n: 'Potion of Resistance', q: 2 }, { n: 'Alchemist’s fire (flask)', q: 2 }] });
const MONK = cleanCharacter({ nm: 'Lin', cls: 'Monk 5', lvl: 5, hp: 30, ab: { str: 10, dex: 16, wis: 14 }, prof: 3 });

const sheet = (dm, tok) => run(dm, 'return JSON.parse(JSON.stringify(t.tokById(arg).sh || {}))', tok);
const goblin = (dm) => run(dm, 'return JSON.parse(JSON.stringify(t.tokById("g1")))');
const slot = (page, n) => page.click(`#dnSlots .aslot[aria-label="${n}"]`);
const tab = (page, k) => page.click(`#dnBar .tab[data-k="${k}"]`);
async function aimAt(page, id) {
  assert.ok(await until(() => page.evaluate(() => document.body.classList.contains('dnAiming'))), 'aiming');
  const [x, y] = await run(page, 'const q = t.tokById(arg); const r = t.view.getBoundingClientRect(); return [r.left + q.x * t.cam.zoom + t.cam.panX, r.top + q.y * t.cam.zoom + t.cam.panY]', id);
  await page.mouse.move(x, y);
  await page.mouse.click(x, y);
}
/** A new turn's action and bonus action, on both screens. */
async function fresh(dm, page, tok) {
  await run(dm, 'const q = t.tokById(arg); q.sh = { ...q.sh, a: 0, b: 0, x: 0 }; t.tokChanged()', tok);
  assert.ok(await until(() => run(page, 'const s = T.fx.dnd.DN.sheet.st.sh; return !s.a && !s.b')), 'the player’s action is back');
}
async function table(c) {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join(c.nm, link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', c);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  await run(dm, `const me = t.tokById(arg); V.tokens.push({ id: 'g1', k: 'm', nm: 'Goblin 3', mon: 'goblin', sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x + 60, y: me.y, hp: 40, hpMax: 40 }); t.tokChanged(); await t.srdLoad(); t.cbStart(); for (const id of [...t.CB.need.keys()]) t.cbInit(id, id === arg ? 40 : 5)`, tok);
  assert.ok(await until(() => run(dm, 'if (t.CB.started && t.CB.ord[t.CB.pos].id !== arg) t.cbNext(); return t.CB.started && t.CB.ord[t.CB.pos].id === arg', tok)), 'the player’s turn');
  assert.ok(await myTurn(page));
  return { dm, page, tok };
}

test('consumables count down every time; Dash and Action Surge; a flask burns; Resistance and Help land', async () => {
  const { dm, page, tok } = await table(FIGHTER);
  const left = async (id) => ((await sheet(dm, tok)).qn || {})[id];
  await tab(page, 'i');
  assert.ok(await until(() => page.isVisible('#dnSlots .aslot[aria-label="Potion of Healing"] .iq')));
  await slot(page, 'Potion of Healing');
  assert.ok(await until(async () => (await left('item.potion-of-healing')) === 2), 'the first one');
  assert.equal((await sheet(dm, tok)).b, 1, 'and it cost the bonus action');
  await slot(page, 'Torch');
  assert.ok(await until(async () => (await left('item.torch')) === 1), 'a second consumable counts too');
  assert.equal(await left('item.potion-of-healing'), 2);
  assert.equal((await sheet(dm, tok)).a, 1, 'and it cost the action');

  // Use an object: the same potion, the same cost
  await fresh(dm, page, tok);
  await tab(page, 'a');
  await slot(page, 'Use an object');
  await page.click('#dnNext button:has-text("Potion of Healing")');
  assert.ok(await until(async () => (await left('item.potion-of-healing')) === 1), 'Use an object counts down');
  let s = await sheet(dm, tok);
  assert.deepEqual([s.a, s.b], [0, 1], 'the house rule: a bonus action');

  // a choice first: nothing is used until it's made, and the marker reaches the token
  await tab(page, 'i');
  await slot(page, 'Potion of Resistance');
  await page.locator('#dnNext button:has-text("fire")').waitFor();
  assert.equal(await left('item.potion-of-resistance'), undefined, 'not used yet');
  await page.click('#dnNext button:has-text("fire")');
  assert.ok(await until(async () => (await left('item.potion-of-resistance')) === 1));
  assert.ok(await until(() => run(dm, 'return t.tokById(arg).cond.includes("resp.fire")', tok)), 'resistant to fire');

  // Dash takes the action; Action Surge gives one back
  await fresh(dm, page, tok);
  await tab(page, 'a');
  await slot(page, 'Dash');
  assert.ok(await until(async () => (await sheet(dm, tok)).dsh === 1));
  assert.equal((await sheet(dm, tok)).a, 1, 'Dash is the action');
  await slot(page, 'Action Surge');
  assert.ok(await until(async () => { s = await sheet(dm, tok); return s.rs.as === 1 && s.a === 0; }), 'one more action');

  // a flask: kept when the throw is cancelled, gone when thrown; the DM's Hit sets the goblin burning
  await tab(page, 'i');
  const flask = await page.evaluate(() => [...document.querySelectorAll('#dnSlots .aslot')].map((b) => b.getAttribute('aria-label')).find((n) => /^Alchemist/.test(n)));
  await slot(page, flask);
  assert.ok(await until(() => page.evaluate(() => document.body.classList.contains('dnAiming'))));
  await page.keyboard.press('Escape');
  assert.equal(await left('item.alchemists-fire'), undefined, 'cancelled: still two');
  await slot(page, flask);
  await aimAt(page, 'g1');
  assert.ok(await until(async () => (await left('item.alchemists-fire')) === 1), 'thrown: one left');
  assert.ok(await until(() => dm.isVisible('#dnConfirm [data-v="hit"]')));
  assert.equal((await goblin(dm)).og, undefined, 'nothing before the DM decides');
  await dm.click('#dnConfirm [data-v="hit"]');
  assert.ok(await until(async () => ((await goblin(dm)).og || []).some((o) => o.dice === '1d4' && o.type === 'fire' && o.by === tok)), 'burning each turn');

  // Help on an enemy: the next attack against it has advantage; no buff on the enemy
  await fresh(dm, page, tok);
  await tab(page, 'a');
  await slot(page, 'Help');
  await aimAt(page, 'g1');
  assert.ok(await until(async () => (await goblin(dm)).cond.includes('distracted')));
  assert.equal((await goblin(dm)).cond.includes('helped'), false);

  // the log: no doubled verb, and the DM's own line for a placed area names its caster
  await run(dm, 'const me = t.tokById(arg); V.tpls.push({ id: "tx", lv: S.cur, sh: "cone", x: me.x, y: me.y, ang: 0, ft: 15, w: 5, dmg: "fire", nm: "Test Cone", by: "x", own: arg }); t.tokChanged()', tok);
  const log = () => run(dm, 'const P = await T.fx.play.loadLive(); void P; return T.fx.play.PL.log.map((e) => [e.text.map((x) => x[0]).join(""), !!e.secret])');
  assert.ok(await until(async () => (await log()).some(([x]) => /cast Test Cone/.test(x))));
  const L = await log();
  assert.deepEqual(L.find(([x]) => /cast Test Cone/.test(x)), ['Brakk cast Test Cone', true]);
  assert.equal(L.some(([x]) => /used used|used uses/.test(x)), false, L.map((x) => x[0]).join(' | '));
  assert.deepEqual(R.problems, []);
  await page.close();
  await dm.close();
});

test('Flurry of Blows: 1 ki, two strikes, each with its own roll', async () => {
  const { dm, page, tok } = await table(MONK);
  await tab(page, 'b');
  await slot(page, 'Flurry of Blows');
  await aimAt(page, 'g1');
  assert.ok(await until(() => dm.isVisible('#dnConfirm [data-v="hit"]')), 'the first strike waits for the DM');
  assert.equal((await sheet(dm, tok)).rs.ki, 1);
  await dm.click('#dnConfirm [data-v="hit"]');
  await page.click('#dnNext button:has-text("Roll damage")');
  assert.ok(await until(() => dm.isVisible('#dnConfirm [data-v="apply"]')));
  await dm.click('#dnConfirm [data-v="apply"]');
  assert.ok(await until(async () => /2nd strike/.test((await dm.textContent('#dnConfirm')) || '')), 'then the second');
  assert.equal((await sheet(dm, tok)).rs.ki, 1, 'for the same ki');
  assert.deepEqual(R.problems, []);
  await page.close();
  await dm.close();
});

test('the token menu fits a 1920 × 1080 and a 4K screen: every row can be reached', async () => {
  const { dm } = await R.host();
  await run(dm, 'await T.fx.dnd.startDmPlay()');
  let ui = 1;
  for (const [width, height] of [[1920, 1080], [3840, 2160]]) {
    await dm.setViewportSize({ width, height });
    // bigger than at the last window size, and settled
    let was = 0;
    assert.ok(await until(async () => {
      const k = await dm.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui')));
      const settled = k > ui && k === was;
      was = k;
      return settled;
    }), 'the interface grew with the window');
    ui = was;
    await run(dm, `const q = { id: 'g' + arg, k: 'm', nm: 'Goblin', mon: 'goblin', sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: 300, y: 300, hp: 7, hpMax: 7 }; V.tokens.push(q); t.tokChanged(); t.showTokMenu(q, 700, arg - 60)`, height);
    assert.ok(await until(() => dm.isVisible('#tokMenu .dnGiveBtn')), 'the late rows are in');
    const r = await dm.evaluate(() => {
      const M = document.getElementById('tokMenu');
      const b = [...M.querySelectorAll('button')].find((x) => /^Remove/.test(x.textContent.trim()));
      b.scrollIntoView({ block: 'nearest' });
      const m = M.getBoundingClientRect();
      const q = b.getBoundingClientRect();
      const top = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
      return { in: m.top >= 0 && m.bottom <= innerHeight + 1, hit: !!top && b.contains(top) };
    });
    assert.deepEqual(r, { in: true, hit: true }, `${width} × ${height}`);
    await run(dm, 't.hideTokMenu()');
  }
  assert.deepEqual(R.problems, []);
  await dm.close();
});
