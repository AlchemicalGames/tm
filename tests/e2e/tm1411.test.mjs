// On the DM's table with a player beside it: teleporting without crossing the ground between, ending what is on somebody,
// Counterspell asked and answered, back from the dead, hit points that can't come back, Sleep by hit points left, a shield
// that burns whoever hits it, a trap on the ground, and a made-up spell that goes off and takes its caster away.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startRig, run, until, myTurn } from '../helpers/remote-rig.mjs';
import { cleanCharacter } from '../../src/rules/character.js';

let R;
before(async () => { R = await startRig(); });
after(async () => { await R?.stop(); });

const spells = [['Misty Step', 2], ['Lesser Restoration', 2], ['Dispel Magic', 3], ['Counterspell', 3], ['Revivify', 3], ['Fire Shield', 4], ['Sleep', 1], ['Chill Touch', 0], ['Dimension Door', 4], ['Expeditious Retreat', 1], ['Boom Hop', 3], ['Fling Away', 3]];
const HERO = cleanCharacter({ nm: 'Brakk', cls: 'Wizard 9', lvl: 9, hp: 60, ac: 12, speed: 30, prof: 4, ab: { str: 10, dex: 14, con: 14, int: 18, wis: 10, cha: 10 }, sc: { atk: 30, dc: 30, ab: 'INT' },
  slots: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 1 }, gear: [{ n: 'Hunting Trap', q: 1 }], feats: 'Paper Ward', spells: spells.map(([n, lvl]) => ({ n, lvl })) });
const BOOKS = { file: 'books', made: 'test', slots: [
  { id: 'spell.boom-hop', name: 'Boom Hop', src: 'Test', kind: 'spell', for: 'spell', when: 'action', level: 3, conc: false, cast: '1 action', range: { say: '60 feet', ft: 60 }, dur: 'Instantaneous', aim: 'area', area: { sh: 'emanation', ft: 10, w: 5, from: 'self' }, does: 'A made-up test spell.',
    roll: { save: 'con', half: true }, fail: [{ b: 'damage', dice: '2d10', type: 'thunder' }], always: [{ b: 'teleport', ft: 60, who: 'self' }] },
  { id: 'spell.fling-away', name: 'Fling Away', src: 'Test', kind: 'spell', for: 'spell', when: 'action', level: 3, conc: false, cast: '1 action', range: { say: '30 feet', ft: 30 }, dur: 'Instantaneous', aim: 'foe', does: 'A made-up test spell.',
    roll: { save: 'wis' }, fail: [{ b: 'teleport', ft: 120, who: 'target' }] },
] };
const FEATS = { file: 'books-features', made: 'test', slots: [
  { id: 'book.t-ward', name: 'Paper Ward', src: 'Test', kind: 'ability', for: 'feature', when: 'passive', does: 'A made-up test feature.', always: [{ b: 'ward', lvl: 2, ab: 'int', school: 'abjuration', back: 2 }] },
] };
// the DM's page has a library: GitHub answered inside the page
const LIBRARY = `localStorage.setItem('tm1:gh', JSON.stringify({ owner: 'o', repo: 'r', token: 'test-token' })); localStorage.setItem('tm1:store', '"github"');
  { const real = globalThis.fetch; const files = ${JSON.stringify({ 'books.slots.json': JSON.stringify(BOOKS), 'books-features.slots.json': JSON.stringify(FEATS) })};
    const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
    globalThis.fetch = async (q, o = {}) => {
      const url = new URL(typeof q === 'string' ? q : q.url || String(q), location.href);
      if (url.hostname !== 'api.github.com') return real(q, o);
      if ((o.method || 'GET') !== 'GET') return json({ message: 'no writes in this test' }, 403);
      if (url.pathname === '/repos/o/r') return json({ full_name: 'o/r', private: true, permissions: { push: true } });
      if (url.pathname === '/repos/o/r/contents/slots') return json(Object.keys(files).map((name) => ({ name, path: 'slots/' + name, type: 'file', sha: name })));
      const name = url.pathname.split('/contents/slots/')[1];
      if (files[name]) return /raw/.test(JSON.stringify(o.headers || {})) ? new Response(files[name]) : json({ sha: name, content: btoa(files[name]), encoding: 'base64' });
      return json({ message: 'Not Found' }, 404);
    }; }`;
const tokenOf = (page, id) => run(page, 'return JSON.parse(JSON.stringify(t.tokById(arg) || null))', id);
const has = async (page, id, c) => ((await tokenOf(page, id)).cond || []).includes(c);
/** On the DM's table: `m` is dm-play.js, `D` dm.js, `me` the player's token, `g` the first monster. */
const table = (dm, body, arg) => run(dm, `const m = await T.fx.dnd.dmPlayNow(); const D = await T.fx.dnd.loadDm(); const me = V.tokens.find((x) => x.ch); const g = t.tokById('g1'); ${body}`, arg);
const said = (page) => run(page, 'const P = { ...T.fx.play, ...(await T.fx.play.loadLive()) }; return P.PL.log.map((x) => x.text.map((q) => q[0]).join(""))');
const says = (page, re) => until(async () => (await said(page)).some((x) => re.test(x)));

async function start({ mon = 'ogre', init = '' } = {}) {
  const { dm, link } = await R.host({ init });
  const { page, tok } = await R.join('Brakk', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', HERO);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  assert.ok(await until(() => run(dm, 'return !!(await T.fx.dnd.dmPlayNow())')));
  await run(dm, `const me = t.tokById(arg[0]); const mk = (id, k, nm, dx, dy, hp, max, o) => V.tokens.push({ id, k, nm, sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x + dx * 60, y: me.y + dy * 60, hp, hpMax: max, ...o });
    mk('g1', 'm', 'Boss', 1, 0, 100, 100, { mon: arg[1] }); mk('g2', 'm', 'Weak', 3, 0, 1, 7, { mon: 'goblin' }); mk('pal', 'p', 'Pal', 0, 1, 20, 30, {}); t.tokChanged(); await t.srdLoad()`, [tok, mon]);
  assert.ok(await until(() => run(page, 'return !!t.tokById("pal")')));
  for (const p of [dm, page]) p.setDefaultTimeout(8000);
  return { dm, page, tok };
}
const slot = async (page, tab, name) => {
  const b = `#dnSlots .aslot[aria-label="${name}"]:not(.nomech)`;
  assert.ok(await until(() => page.click(`#dnBar .tab[data-k="${tab}"]`).then(() => page.isVisible(b)), 10000), `${name} is on the bar`);
  await page.click(b);
};
const aiming = (page) => until(() => page.evaluate(() => document.body.classList.contains('dnAiming') || document.body.classList.contains('dnAreaAim')));
async function clickMap(page, id, dx = 0, dy = 0) {
  assert.ok(await aiming(page), 'aiming');
  const [x, y] = await run(page, 'const q = t.tokById(arg[0]); const r = t.view.getBoundingClientRect(); return [r.left + (q.x + arg[1]) * t.cam.zoom + t.cam.panX, r.top + (q.y + arg[2]) * t.cam.zoom + t.cam.panY]', [id, dx, dy]);
  await page.mouse.move(x, y);
  await page.mouse.click(x, y);
}
/** The DM's bar takes the first monster. */
async function actAs(dm) {
  const acting = () => dm.evaluate(() => /Acting as: Boss/.test((document.querySelector('#dnActAs') || {}).textContent || ''));
  for (let i = 0; i < 3 && !(await acting()); i++) { // a busy test machine can miss the first click
    const [x, y] = await run(dm, 'const q = t.tokById("g1"); const r = t.view.getBoundingClientRect(); return [r.left + q.x * t.cam.zoom + t.cam.panX, r.top + q.y * t.cam.zoom + t.cam.panY]');
    await dm.mouse.click(x, y);
    await until(acting, 4000);
  }
  assert.ok(await acting(), 'acting as the monster');
}
const lowest = async (page) => { // "cast with which slot?": the first button
  if (await until(() => page.evaluate(() => /which slot/.test((document.querySelector('#dnNext') || {}).textContent || '')), 1500)) await page.click('#dnNext button.primary');
};
const fight = async (dm, page, tok) => {
  await run(dm, 't.cbStart(); for (const id of [...t.CB.need.keys()]) t.cbInit(id, id === arg ? 40 : -5)', tok);
  assert.ok(await myTurn(page));
};
const fresh = (dm) => table(dm, 'D.applySheet(me, { ...me.sh, a: 0, b: 0, x: 0, r: 0 })');
const done = async (...pages) => {
  assert.deepEqual(R.problems, []);
  for (const p of pages) await p.close();
};

test('Misty Step: the player clicks a spot; no speed used, no opportunity attack, and walking still counts after it', async () => {
  const { dm, page, tok } = await start();
  await fight(dm, page, tok);
  const from = await tokenOf(dm, tok);
  await slot(page, 'b', 'Misty Step');
  await lowest(page);
  await clickMap(page, tok, -180, 0);
  assert.ok(await until(async () => (await tokenOf(dm, tok)).x === from.x - 180), 'there: ' + (await tokenOf(dm, tok)).x);
  assert.ok(await says(dm, /Brakk teleports 15 ft/));
  assert.ok(await until(async () => (await tokenOf(dm, tok)).tp === undefined), 'the mark is off after the move');
  let q = await tokenOf(dm, tok);
  assert.deepEqual([q.sh.ft || 0, q.sh.b, q.sh.sl[2]], [0, 1, 1]);
  assert.equal(await dm.locator('text=/opportunity/i').count(), 0, 'nobody gets to strike');
  await table(dm, 'me.x -= 60; t.tokChanged()');
  assert.ok(await until(async () => ((q = await tokenOf(dm, tok)), q.sh.ft === 5)), 'a step on foot: ' + q.sh.ft);
  assert.ok(await until(async () => (await tokenOf(page, tok)).x === from.x - 240), 'the player sees it');
  await done(page, dm);
});

test('ending an effect: one of two conditions is picked, a spell of a higher level takes a check', async () => {
  const { dm, page } = await start();
  await table(dm, 'const p = t.tokById("pal"); m.setCond(p, "poisoned", 1, null); m.setCond(p, "blinded", 1, null)');
  await slot(page, 'a', 'Lesser Restoration');
  await lowest(page);
  await clickMap(page, 'pal');
  const card = dm.locator('.dnEnds');
  assert.ok(await until(async () => (await card.count()) === 1 && (await card.locator('button:text-is("End it")').count()) === 2), 'the DM picks which');
  await card.locator('.row:has-text("Blinded") button').click();
  assert.ok(await until(async () => !(await has(dm, 'pal', 'blinded'))));
  assert.ok(await has(dm, 'pal', 'poisoned'), 'only one');
  assert.equal(await card.count(), 0);

  await fresh(dm);
  await table(dm, 'm.setCond(g, "blessed", 1, null); m.setCond(t.tokById("pal"), "concentrating", 1, null); Object.assign(t.tokById("pal"), { ccId: "k9", ccSp: "Hold Monster", ccL: 5 }); m.setCond(g, "paralyzed", 1, null); g.cc = { paralyzed: "k9" }; t.tokChanged()');
  await slot(page, 'a', 'Dispel Magic');
  await page.locator('#dnNext button').first().waitFor();
  await lowest(page);
  await clickMap(page, 'g1');
  assert.ok(await until(async () => !(await has(dm, 'g1', 'blessed'))), 'the low one just ends');
  assert.ok(await has(dm, 'g1', 'paralyzed'));
  await run(dm, 'window.__r = Math.random; Math.random = () => 0.99');
  await card.locator('button:has-text("DC 15")').click();
  assert.ok(await until(async () => !(await has(dm, 'g1', 'paralyzed'))), 'a 20 undoes it');
  await run(dm, 'Math.random = window.__r');
  assert.ok(await until(async () => !(await has(dm, 'pal', 'concentrating'))), 'and nothing is left to concentrate on');
  await done(page, dm);
});

test('Counterspell: the player is asked without the spell’s name; yes stops it, no answer lets the DM go on', async () => {
  const { dm, page, tok } = await start({ mon: 'mage' });
  await actAs(dm);
  await slot(dm, 'a', 'Fire Bolt');
  await clickMap(dm, 'pal');
  const ask = page.locator('text=/is casting a spell/');
  await ask.waitFor();
  assert.ok(await dm.isVisible('.dnCounter'), 'the DM sees who is asked');
  assert.doesNotMatch(await page.evaluate(() => document.body.innerText), /Fire Bolt/, 'not which spell');
  await page.click('button[data-lv="3"]');
  assert.ok(await says(dm, /Brakk counters Boss’s spell: nothing happens/));
  assert.equal(await dm.isVisible('.dnCounter'), false);
  assert.ok(await until(async () => { const s = (await tokenOf(dm, tok)).sh; return s.sl[3] === 1; }), 'a slot is spent (reactions count in a fight only)');
  assert.equal(await dm.isVisible('#dnConfirm [data-v="hit"]'), false, 'no attack roll');

  await fresh(dm);
  await slot(dm, 'a', 'Fire Bolt');
  await clickMap(dm, 'pal');
  await dm.click('.dnCounter button');
  assert.ok(await until(() => dm.isVisible('[data-v="miss"]')), 'the spell goes on: it rolls to hit');
  await dm.locator('[data-v="miss"]').last().click();
  await done(page, dm);
});

test('back from the dead, no healing after Chill Touch, Sleep by hit points left, Fire Shield burns', async () => {
  const { dm, page, tok } = await start();
  await table(dm, 'const p = t.tokById("pal"); p.hp = 0; p.cond = ["dead"]; t.tokChanged()');
  await slot(page, 'a', 'Revivify');
  await lowest(page);
  await clickMap(page, 'pal');
  assert.ok(await until(async () => (await tokenOf(dm, 'pal')).hp === 1), 'back with 1 HP');
  assert.equal(await has(dm, 'pal', 'dead'), false);

  await table(dm, 'g.hp = 50; m.setCond(g, "noheal", 1, me, 6); m.healTok(g, 10, me)');
  assert.equal((await tokenOf(dm, 'g1')).hp, 50, 'barred');
  await table(dm, 'm.setCond(g, "noheal", 0, null); m.healTok(g, 10, me)');
  assert.equal((await tokenOf(dm, 'g1')).hp, 60);

  await table(dm, 'm.castFor(me, { sp: "Sleep", slot: 1, tgts: ["g1", "g2"], byDm: 1 })');
  assert.ok(await until(() => has(dm, 'g2', 'unconscious')), 'the weak one sleeps');
  assert.equal(await has(dm, 'g1', 'unconscious'), false, '60 hit points are too many');
  await table(dm, 'const w = t.tokById("g2"); w.hp = 7; D.damage(w, 1)');
  assert.ok(await until(async () => !(await has(dm, 'g2', 'unconscious'))), 'damage wakes it');

  await fresh(dm);
  await slot(page, 'a', 'Fire Shield');
  await page.click('#dnNext button:has-text("warm")');
  await lowest(page);
  assert.ok(await until(() => has(dm, tok, 'fshield.warm')));
  await table(dm, 'const P = await T.fx.play.loadLive(); P.dm.dmRoll({ dice: [20], bonus: [{ v: 30, k: "to hit" }], label: "Club vs Brakk (attack)", who: g.id, to: me.id, pend: 1, fx: "m" })');
  await dm.click('#plReveal .plConfirm:last-child [data-v="hit"]');
  await dm.click('.dnGuard button.primary');
  assert.ok(await until(async () => (await tokenOf(dm, 'g1')).hp <= 58), '2d8 fire back');
  await done(page, dm);
});

test('a monster teleports from the DM’s bar; whoever fails a save is sent where the DM clicks', async () => {
  const { dm, page } = await start({ mon: 'balor', init: LIBRARY });
  const from = await tokenOf(dm, 'g1');
  await actAs(dm);
  await slot(dm, 'a', 'Teleport');
  await clickMap(dm, 'g1', 0, 180);
  assert.ok(await until(async () => (await tokenOf(dm, 'g1')).y === from.y + 180), 'the monster is there');

  await table(dm, 'm.castFor(me, { sp: "Fling Away", slot: 3, to: "g2", byDm: 1 })');
  const weak = await tokenOf(dm, 'g2');
  const roll = dm.locator('#dnSaves .round').last().locator('[data-do="roll"]');
  await roll.waitFor();
  await run(dm, 'window.__r = Math.random; Math.random = () => 0.01');
  await roll.click();
  await dm.click('.dnSend button.primary');
  await run(dm, 'Math.random = window.__r');
  await clickMap(dm, 'g2', 60, 120);
  assert.ok(await until(async () => { const q = await tokenOf(dm, 'g2'); return q.x === weak.x + 60 && q.y === weak.y + 120; }), 'sent away');
  await done(page, dm);
});

test('a ward made by an abjuration spell is hurt before its wizard, and a later one mends it', async () => {
  const { dm, page, tok } = await start({ init: LIBRARY });
  await table(dm, 'm.castFor(me, { sp: "Dispel Magic", slot: 3, to: "pal", byDm: 1 })');
  assert.ok(await until(async () => (await tokenOf(dm, tok)).aw === 22), 'twice the level and Intelligence: ' + (await tokenOf(dm, tok)).aw);
  assert.ok(await has(dm, tok, 'arcward'));
  await table(dm, 'D.damage(me, 10)');
  let q = await tokenOf(dm, tok);
  assert.deepEqual([q.aw, q.hp], [12, 60]);
  assert.equal((await tokenOf(page, tok)).aw, undefined, 'its number stays with the DM');
  await table(dm, 'm.castFor(me, { sp: "Dispel Magic", slot: 3, to: "pal", byDm: 1 })');
  assert.ok(await until(async () => (await tokenOf(dm, tok)).aw === 18), 'twice the slot’s level back');
  await table(dm, 'D.damage(me, 20)');
  q = await tokenOf(dm, tok);
  assert.deepEqual([q.aw || 0, q.hp, q.cond.includes('arcward')], [0, 58, false], 'what is left goes on');
  await done(page, dm);
});

test('a hunting trap is set, catches the first one in and is gone; a boom takes its caster away', async () => {
  const { dm, page, tok } = await start({ init: LIBRARY });
  await slot(page, 'i', 'Hunting trap');
  await clickMap(page, tok, 60, 60);
  assert.ok(await until(() => run(dm, 'return V.tpls.length === 1 && !!V.tpls[0].zn')), 'it lies there, set: ' + await run(dm, 'return JSON.stringify(V.tpls)'));
  await table(dm, 'g.x = me.x + 60; g.y = me.y + 60; t.tokChanged()');
  const round = dm.locator('#dnSaves .round').last();
  assert.ok(await until(async () => /Dexterity/.test(await round.textContent())), 'whoever steps in saves');
  await run(dm, 'window.__r = Math.random; Math.random = () => 0.01');
  await round.locator('[data-do="roll"]').click();
  assert.ok(await until(() => has(dm, 'g1', 'restrained')), 'caught');
  await run(dm, 'Math.random = window.__r');
  assert.ok(await until(() => run(dm, 'return V.tpls.length === 0')), 'sprung');

  await fresh(dm);
  const from = await tokenOf(dm, tok);
  await slot(page, 'a', 'Boom Hop');
  await lowest(page);
  await run(page, 'const now = Date.now; Date.now = () => now() + 6000'); // a player who thinks for a while before placing it
  await clickMap(page, tok, 0, 0); // the area round the caster
  assert.ok(await until(() => page.evaluate(() => document.body.classList.contains('dnAiming') && !document.body.classList.contains('dnAreaAim'))), 'then: where to?');
  await clickMap(page, tok, -240, 0);
  assert.ok(await until(async () => (await tokenOf(dm, tok)).x === from.x - 240), 'away');
  assert.ok(await until(async () => /Constitution/.test(await dm.locator('#dnSaves .round').last().textContent())), 'those left behind save');
  assert.match(await dm.locator('#dnSaves .round').last().textContent(), /Boss|Pal/);
  await done(page, dm);
});
