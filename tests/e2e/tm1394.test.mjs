// TM1.39.4, single spells and the cantrips made with a weapon, on the DM's table with a player beside it. The DM's library
// (faked, made-up spells) gives the player a cantrip that is a weapon attack, a blade a spell puts in their hand, a blessing
// that ends in a burst and a beast whose breath starts at the beast; the table's own spells check saves, zones and repeats.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startRig, run, until, myTurn } from '../helpers/remote-rig.mjs';
import { cleanCharacter } from '../../src/rules/character.js';

let R;
before(async () => { R = await startRig(); });
after(async () => { await R?.stop(); });

const spell = (id, name, o) => ({ id: 'spell.' + id, name, src: 'Test', kind: 'spell', for: 'spell', when: 'action', level: 2, conc: false, cast: '1 action', range: { say: '60 feet', ft: 60 }, dur: '1 minute', aim: 'foe', does: 'A made-up test spell.', ...o });
const STEP = '0@1,1@5,2@11,3@17';
const BOOKS = { file: 'books', made: 'test', slots: [
  spell('ember-edge', 'Ember Edge', { level: 0, range: { say: 'Self (5-ft radius)', ft: 0 }, dur: '1 round', roll: { attack: 'w' }, hit: [{ b: 'damage', dice: '1d8', type: 'fire', n: STEP }, { b: 'damage', dice: '1d8', type: 'fire', n: STEP, mod: true, near: 5 },
    { b: 'buff', look: 'humming', n: 'Humming', dur: 6, till: 'start of your next turn' }, { b: 'ongoing', dice: '1d8', type: 'fire', n: '1@1,2@5', when: 'when it moves', while: 'humming', once: true }] }),
  spell('rime-blade', 'Rime Blade', { when: 'bonus', cast: '1 bonus action', conc: true, aim: '', always: [{ b: 'again', when: 'action', only: true, say: 'attack', hit: [{ b: 'attack', kind: 'melee', ab: 'finesse', dice: '1d6', type: 'cold', n: '2@2,3@3', props: 'finesse, light' }] }] }),
  spell('bright-arms', 'Bright Arms', { when: 'bonus', cast: '1 bonus action', conc: true, dur: '1 hour', aim: 'ally', always: [{ b: 'damage.rider', dice: '1d8', type: 'radiant', what: 'weapon' },
    { b: 'again', when: 'bonus', say: 'burst', aim: 'area', ends: true, save: 'con', half: true, sh: 'sphere', ft: 10, from: 'point', fail: [{ b: 'damage', dice: '2d8', type: 'radiant' }, { b: 'condition', cond: 'blinded', dur: 60 }] }] }),
  spell('paper-wyrm', 'Paper Wyrm', { conc: true, aim: 'point', roll: { save: 'wis', foes: 30 }, fail: [{ b: 'condition', cond: 'frightened', dur: 60 }], always: [{ b: 'choose', of: 'cold or fire' }, { b: 'proxy', what: 'dragon', move: 60, dur: 60 },
    { b: 'again', when: 'bonus', say: 'breath', aim: 'area', save: 'int', half: true, sh: 'cone', ft: 15, from: 'self', fail: [{ b: 'damage', dice: '3d6', type: '' }] }] }),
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
      if (url.pathname === '/repos/o/r/contents/slots') return json([{ name: 'books.slots.json', path: 'slots/books.slots.json', type: 'file', sha: 's1' }]);
      if (url.pathname === '/repos/o/r/contents/slots/books.slots.json') return /raw/.test(JSON.stringify(o.headers || {})) ? new Response(text) : json({ sha: 's1', content: btoa(text), encoding: 'base64' });
      return json({ message: 'Not Found' }, 404);
    }; }`;

const HERO = cleanCharacter({ nm: 'Brakk', cls: 'Wizard 5', lvl: 5, hp: 90, speed: 30, prof: 3, ab: { str: 10, dex: 16, int: 18 }, sc: { atk: 30, dc: 30, ab: 'INT' }, slots: { 2: 4 },
  atk: [{ n: 'Mace', hit: '+30', dmg: '1d6+3 bludgeoning' }], spells: [['Ember Edge', 0], ['Rime Blade', 2], ['Bright Arms', 2], ['Paper Wyrm', 2]].map(([n, lvl]) => ({ n, lvl })) });
const tokenOf = (page, id) => run(page, 'return JSON.parse(JSON.stringify(t.tokById(arg)))', id);
const has = async (page, id, c) => ((await tokenOf(page, id)).cond || []).includes(c);
const table = (dm, body, arg) => run(dm, `const m = await T.fx.dnd.dmPlayNow(); const me = V.tokens.find((x) => x.k === 'p'); const g = t.tokById('g1'); ${body}`, arg);

async function start({ library = false } = {}) {
  const { dm, link } = await R.host(library ? { init: LIBRARY } : {});
  const { page, tok } = await R.join('Brakk', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', HERO);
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
  assert.ok(await until(() => page.evaluate(() => document.body.classList.contains('dnAiming'))), 'aiming');
  const [x, y] = await run(page, 'const q = t.tokById(arg[0]); const r = t.view.getBoundingClientRect(); return [r.left + (q.x + arg[1]) * t.cam.zoom + t.cam.panX, r.top + (q.y + arg[2]) * t.cam.zoom + t.cam.panY]', [id, dx, dy]);
  await page.mouse.move(x, y);
  await page.mouse.click(x, y);
}
const verdict = async (dm, v) => {
  assert.ok(await until(() => dm.isVisible(`#dnConfirm [data-v="${v}"]`)), `the DM is asked: ${v}`);
  await dm.click(`#dnConfirm [data-v="${v}"]`);
};
const cardOf = (dm, text) => dm.locator('.round.dnRd', { hasText: text });
/** A new turn's action and bonus action, on both screens: a click before the page knows only gets "Click again to do it anyway". */
async function fresh(dm, page) {
  await table(dm, 'const D = await T.fx.dnd.loadDm(); D.applySheet(me, { ...me.sh, a: 0, b: 0, x: 0 })');
  assert.ok(await until(() => run(page, 'const s = T.fx.dnd.DN.sheet.st.sh; return !s.a && !s.b')), 'the player’s action is back');
}
const done = async (...pages) => {
  assert.deepEqual(R.problems, []);
  for (const p of pages) await p.close();
};

test('a cantrip made with the weapon you hold: its dice after the weapon’s, the creature next to it, damage when it moves', async () => {
  const { dm, page, tok } = await start({ library: true });
  await run(dm, 't.cbStart(); for (const id of [...t.CB.need.keys()]) t.cbInit(id, id === arg ? 40 : -5)', tok);
  assert.ok(await myTurn(page));
  await slot(page, 'a', 'Ember Edge');
  await clickMap(page, 'g1');
  await verdict(dm, 'hit');
  assert.ok(await until(() => has(dm, 'g1', 'humming')), 'its marker comes with the hit');
  assert.equal((await tokenOf(dm, 'g1')).og[0].dice, '2d8', 'two dice at 5th level');
  await page.click('#dnNext button:text-matches("^Roll (critical )?damage$")'); // a natural 20 now and then
  await clickMap(page, 'g2'); // the fire leaps
  const rolls = () => run(dm, 'return document.querySelector("#dnConfirm") ? [...document.querySelectorAll("#dnConfirm .plConfirm, #plReveal .plConfirm")].length : 0');
  const hp = async (id) => (await tokenOf(dm, id)).hp;
  assert.ok(await until(async () => {
    if (await dm.isVisible('#dnConfirm [data-v="apply"]')) await dm.click('#dnConfirm [data-v="apply"]');
    return (await hp('g1')) < 400 && (await hp('g2')) < 400 && !(await rolls());
  }), 'both are hurt');
  assert.ok((await hp('g2')) <= 400 - 5, 'the leap adds the spellcasting modifier');

  await run(dm, 'const D = await T.fx.dnd.loadDm(); const g = t.tokById("g1"); const was = { x: g.x, y: g.y, lv: g.lv }; g.y += 60; D.tokMoved ? D.tokMoved(g, was) : 0; t.tokChanged()');
  await cardOf(dm, 'Ember Edge').waitFor();
  const was = await hp('g1');
  await cardOf(dm, 'Ember Edge').locator('[data-k="roll"]').click();
  assert.ok(await until(async () => (await hp('g1')) < was), 'it moved: hurt');
  assert.equal(await has(dm, 'g1', 'humming'), false, 'once');
  await done(page, dm);
});

test('a blade in the caster’s hand, a blessing that ends in a burst, a breath that starts at the beast', async () => {
  const { dm, page, tok } = await start({ library: true });
  await slot(page, 'b', 'Rime Blade');
  assert.ok(await until(async () => !!(await tokenOf(dm, tok)).agn));
  await slot(page, 'a', 'Rime Blade: attack');
  await clickMap(page, 'g1');
  await verdict(dm, 'hit');
  await page.click('#dnNext button:text-matches("^Roll (critical )?damage$")'); // a natural 20 now and then
  assert.ok(await until(() => dm.isVisible('#dnConfirm [data-v="apply"]')));
  const roll = await run(dm, 'const r = document.querySelector("#dnConfirm").textContent; return r');
  assert.match(roll, /Rime Blade/);
  await dm.click('#dnConfirm [data-v="apply"]');
  assert.ok(await until(async () => (await tokenOf(dm, 'g1')).hp <= 395), '2d6 + 3');

  await fresh(dm, page);
  await slot(page, 'b', 'Bright Arms');
  await clickMap(page, tok);
  assert.ok(await until(() => has(dm, tok, 'empowered')), 'the weapon is blessed');
  assert.equal(await dm.locator('#dnSaves [data-do="roll"]').count(), 0, 'nobody saves yet');
  assert.equal(!!((await tokenOf(dm, tok)).agn || {})['rime blade'], false, 'the blade went with its concentration');
  const T1 = await table(dm, 'return m.placeTpl(me, { sh: "sphere", ft: 10, nm: "Bright Arms", x: g.x, y: g.y }).id');
  await table(dm, 'm.castFor(me, { sp: "Bright Arms", tpl: arg, on: 1, slot: 2, sid: "burst" })', T1);
  await dm.locator('#dnSaves .round', { hasText: 'Constitution' }).waitFor();
  assert.ok(await until(async () => !(await has(dm, tok, 'empowered')) && !(await has(dm, tok, 'concentrating'))), 'the burst ends it');
  assert.equal(!!((await tokenOf(dm, tok)).agn || {})['bright arms'], false, 'and its button');
  await run(dm, 'document.querySelectorAll("#dnSaves .round button[data-do=close]").forEach((b) => b.click()); V.tpls.length = 0; t.tokChanged()');

  // the beast: enemies near it save; its breath is a cone from where it stands
  await fresh(dm, page);
  await slot(page, 'a', 'Paper Wyrm');
  await page.click('#dnNext button:text-is("Fire")');
  await clickMap(page, 'g1', 0, 120);
  await dm.click('#dnSaves [data-do="roll"]');
  assert.ok(await until(async () => (await has(dm, 'g1', 'frightened')) && (await has(dm, 'g2', 'frightened'))), 'both are near it');
  assert.equal(await has(dm, tok, 'frightened'), false);
  assert.ok(await until(() => run(page, 'return V.tpls.some((q) => q.nm === "Paper Wyrm" && q.pm === 60)')));
  await slot(page, 'b', 'Paper Wyrm: breath');
  assert.ok(await until(() => run(page, 'return !!(L.RPS.spell && L.RPS.spell.at)')));
  const [x, y] = await run(page, 'const q = t.tokById("g1"); const r = t.view.getBoundingClientRect(); return [r.left + q.x * t.cam.zoom + t.cam.panX, r.top + q.y * t.cam.zoom + t.cam.panY]');
  await page.mouse.move(x, y);
  await page.mouse.click(x, y);
  assert.ok(await until(() => run(dm, 'return V.tpls.some((q) => q.sh === "cone")')), 'the cone is on the map');
  const [cone, beast] = await run(dm, 'return [V.tpls.find((q) => q.sh === "cone"), V.tpls.find((q) => q.pm === 60)].map((q) => [q.x, q.y])');
  assert.deepEqual(cone, beast, 'from the beast');
  await dm.locator('#dnSaves .round', { hasText: 'Intelligence' }).waitFor();
  await done(page, dm);
});

test('the table’s own spells: damage a save doesn’t change, a save with the action, light round a wall', async () => {
  const { dm, page, tok } = await start();
  // Feeblemind saved against: hurt all the same
  await table(dm, 'm.castFor(me, { sp: "Feeblemind", to: "g1", slot: 8, sid: "fee", dc: 1, byDm: 1, aslot: { n: "Feeblemind", k: "spell", lv: 8, dc: 1, aim: "foe", info: arg } })', { lvl: 8, dur: 'Instantaneous', save: 'int', atk: '', cond: '', sure: 1, dmg: { n: 4, dice: [6, 6, 6, 6], bonus: 0, type: 'psychic' } });
  await dm.click('#dnSaves [data-do="roll"]');
  await dm.click('#dnSaves [data-do="rolldmg"]');
  assert.ok(await until(async () => (await tokenOf(dm, 'g1')).hp <= 396));
  await run(dm, 'document.querySelectorAll("#dnSaves .round button[data-do=close]").forEach((b) => b.click())');

  // Irresistible Dance: no save when cast; on its turn the DM is asked whether it uses its action
  await table(dm, 'm.castFor(me, { sp: "Irresistible Dance", to: "g1", slot: 6 })');
  assert.ok(await until(() => has(dm, 'g1', 'dancing')));
  assert.equal(await dm.locator('#dnSaves [data-do="roll"]').count(), 0);
  await run(dm, 't.cbStart(); for (const id of [...t.CB.need.keys()]) t.cbInit(id, 10)');
  assert.ok(await until(() => run(dm, 'if (!t.CB.started) return false; if (t.CB.ord[t.CB.pos].id === "g1") return true; t.cbNext(); return false')), 'its turn');
  const ask = dm.locator('.dnAct');
  await ask.waitFor();
  await ask.locator('[data-k="roll"]').click();
  await dm.locator('#dnSaves .round', { hasText: 'Wisdom' }).waitFor();
  await table(dm, 'm.setCond(me, "concentrating", 0, null)');
  assert.ok(await until(async () => !(await has(dm, 'g1', 'dancing')) && !(await tokenOf(dm, 'g1')).rsv), 'gone with the concentration');

  // Power Word Stun: a save at the end of each of its turns
  await table(dm, 'g.hp = 100; m.castFor(me, { sp: "Power Word Stun", to: "g1", slot: 8 })');
  assert.ok(await until(async () => (await has(dm, 'g1', 'stunned')) && (await tokenOf(dm, 'g1')).rsv.a === 'con'));
  await table(dm, 'm.setCond(g, "stunned", 0, null)');
  await run(dm, 'document.querySelectorAll("#dnSaves .round button[data-do=close]").forEach((b) => b.click())');

  // Prismatic Wall: nobody saves when it appears; a creature that comes within 20 ft does
  const W = await table(dm, 'return m.placeTpl(me, { sh: "line", ft: 30, w: 5, nm: "Prismatic Wall", x: g.x + 1200, y: g.y, ang: 0 }).id');
  await table(dm, 'm.castFor(me, { sp: "Prismatic Wall", tpl: arg, slot: 9 })', W);
  assert.ok(await until(() => run(dm, 'return V.tpls.find((q) => q.id === arg).znN === 20', W)));
  assert.equal(await dm.locator('#dnSaves .round', { hasText: 'Prismatic Wall' }).count(), 0);
  await run(dm, 'await new Promise((ok) => setTimeout(ok, 700))'); // the table has seen where everyone stands
  await run(dm, 'const g = t.tokById("g1"); g.x += 1200 - 180; t.tokChanged()'); // 15 ft short of it
  await dm.locator('#dnSaves .round', { hasText: 'Prismatic Wall' }).waitFor();
  assert.ok(tok);
  await done(page, dm);
});

test('a click held while the bar changes still counts; an action given back stays back after the DM touched the sheet', async () => {
  const { dm, page, tok } = await start();
  await run(dm, 't.cbStart(); for (const id of [...t.CB.need.keys()]) t.cbInit(id, id === arg ? 40 : -5)', tok);
  assert.ok(await myTurn(page));
  await page.click('#dnBar .tab[data-k="a"]');
  const box = await page.locator(label('Dodge')).boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await table(dm, 'const D = await T.fx.dnd.loadDm(); D.applySheet(me, { ...me.sh, b: 1 })');
  assert.ok(await until(() => run(page, 'return T.fx.dnd.DN.sheet.st.sh.b === 1')), 'news from the DM while the button is down');
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 450))); // the bar has looked (every 400 ms)
  await page.mouse.up();
  const sheet = async () => (await tokenOf(dm, tok)).sh;
  assert.ok(await until(async () => (await sheet()).a === 1), 'Dodge took the action');
  assert.ok(await until(() => page.locator('#dnBar .tab.used[data-k="b"]').count()), 'and the bar caught up');

  await table(dm, 'const D = await T.fx.dnd.loadDm(); D.applySheet(me, { ...me.sh })'); // the DM's change opens the few seconds when both count
  await page.click('#dnBar .tab[data-k="a"]', { button: 'right' });
  await page.click('#dnRefund [data-k="a"]');
  assert.ok(await until(async () => (await sheet()).a === 0, 4000), 'the action is back');
  assert.equal((await sheet()).b, 1, 'the DM’s own change stays');
  await done(page, dm);
});
