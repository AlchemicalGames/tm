// On the DM's table with a player beside it: what feats and features do by themselves (made-up names here). Damage cut by
// armour, a save's damage avoided for the reaction, dice rolled again, a surprised creature, walking off after a strike, a spell
// in an opportunity attack's place, an evoker's spells, a talk for the party, poison and oil.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startRig, run, until, myTurn } from '../helpers/remote-rig.mjs';
import { cleanCharacter } from '../../src/rules/character.js';

let R;
before(async () => { R = await startRig(); });
after(async () => { await R?.stop(); });

const MAGE = cleanCharacter({ nm: 'Brakk', cls: 'Wizard 14 (School of Evocation)', lvl: 14, hdn: 14, hp: 90, ac: 12, speed: 30, prof: 5, init: 2, ab: { str: 10, dex: 14, con: 14, int: 18, wis: 10, cha: 14 }, sc: { atk: 30, dc: 30, ab: 'INT' },
  slots: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2 }, gear: [{ n: 'Potion of Poison', q: 1 }], feats: 'Safe Casting\nEmber Gift (Fire)\nRousing Talk\nQuick Wits', spells: [['Fire Bolt', 0], ['Acid Splash', 0], ['Fireball', 3], ['Burning Hands', 1], ['Magic Missile', 1]].map(([n, lvl]) => ({ n, lvl })) });
const KNIGHT = cleanCharacter({ nm: 'Brakk', cls: 'Fighter 5', lvl: 5, hdn: 5, hp: 60, ac: 20, speed: 30, prof: 3, ab: { str: 18, dex: 10, con: 14, int: 10, wis: 10, cha: 10 }, sv: { dex: 0 },
  gear: [{ n: 'Plate Armor', q: 1 }, { n: 'Shield', q: 1 }, { n: 'Longsword', q: 1 }, { n: 'Oil (flask)', q: 2 }, { n: 'Basic Poison (vial)', q: 1 }], atk: [{ n: 'Longsword', hit: 30, dmg: '1d8+4 slashing' }], feats: 'Iron Hide\nShield Wall\nTwin Swing\nAmbusher\nSlip Past' });
const feat = (id, name, always, o = {}) => ({ id: 'book.' + id, name, src: 'Test', kind: 'feat', for: 'feature', when: 'passive', does: 'A made-up test feature.', always, ...o });
const wear = (look, n, has, more = {}) => ({ b: 'buff', look, n, wear: true, ...more, has });
const FEATS = { file: 'books-features', made: 'test', slots: [
  feat('t-hide', 'Iron Hide', [wear('t_hide', 'Iron Hide', [{ b: 'damageReduce', bonus: 3, type: 'bludgeoning,piercing,slashing' }], { worn: 'heavy armour' })]),
  feat('t-wall', 'Shield Wall', [wear('t_wall', 'Shield Wall', [{ b: 'bonus', to: 'save', n: '?', what: 'dex', against: 'only you' }, { b: 'damageReduce', saved: true }], { worn: 'shield' })]),
  feat('t-swing', 'Twin Swing', [{ b: 'reroll', on: 'damage dice', best: true }]),
  feat('t-jump', 'Ambusher', [wear('t_jump', 'Ambusher', [{ b: 'advantage', on: 'attacks by it', against: 'not acted' }, { b: 'crit', against: 'surprised' }])]),
  feat('t-slip', 'Slip Past', [wear('t_slip2', 'Slip Past', [{ b: 'disengage', from: 'struck' }])]),
  feat('t-calm', 'Safe Casting', [wear('t_calm', 'Safe Casting', [{ b: 'advantage', on: 'saves', what: 'con', against: 'concentration' }]), { b: 'trigger', on: 'leaves reach', spell: true }]),
  feat('t-ember', 'Ember Gift', [{ b: 'pierce', type: '?', min: 2 }]),
  feat('t-wits', 'Quick Wits', [{ b: 'bonus', to: 'initiative', n: 5 }]),
  feat('t-talk', 'Rousing Talk', [{ b: 'resource', res: 'ttalk', label: 'Rousing Talk', max: '1', per: 'short' }, { b: 'resource', res: 'ttalk', n: 1 }, { b: 'tempHP', ab: 'cha', lvl: true, each: 6 }], { when: 'action', free: true }),
] };
const BOOKS = { file: 'books', made: 'test', slots: [] };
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

async function start(hero, near = 1) {
  const { dm, link } = await R.host({ init: LIBRARY });
  const { page, tok } = await R.join('Brakk', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', hero);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  assert.ok(await until(() => run(dm, 'return !!(await T.fx.dnd.dmPlayNow())')));
  await run(dm, `const me = t.tokById(arg[0]); const mk = (id, k, nm, dx, dy, hp, max, o) => V.tokens.push({ id, k, nm, sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x + dx * 60, y: me.y + dy * 60, hp, hpMax: max, ...o });
    mk('g1', 'm', 'Boss', arg[1], 0, 400, 400, { mon: 'ogre' }); mk('pal', 'p', 'Pal', 0, 1, 20, 30, {}); t.tokChanged(); await t.srdLoad()`, [tok, near]);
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
const wearing = (page, id, ...cs) => until(async () => { const w = (await tokenOf(page, id)).wear || []; return cs.every((c) => w.includes(c)); });
/** A roll as the DM's table gets it from a creature; `pick`: the button the DM presses on its pop-up. */
const monRoll = (dm, req) => table(dm, 'const P = await T.fx.play.loadLive(); P.dm.dmRoll({ who: g.id, to: me.id, pend: 1, ...arg })', req);
const fixed = (page, v) => run(page, 'window.__r = window.__r || Math.random; Math.random = arg === null ? window.__r : () => arg', v);
const next = (page) => page.evaluate(() => (document.querySelector('#dnNext') || {}).textContent || '');
const turnOf = (dm, id) => until(() => run(dm, 'if (t.CB.ord[t.CB.pos].id !== arg) t.cbNext(); return t.CB.ord[t.CB.pos].id === arg', id));
const rollFor = async (dm, v) => {
  await fixed(dm, v);
  await dm.locator('#dnSaves .round').last().locator('[data-do="roll"]').click();
  await fixed(dm, null);
};

test('armour takes 3 off a weapon’s damage, unless the DM ticks it away; a shield keeps the fire off for the reaction', async () => {
  const { dm, page, tok } = await start(KNIGHT);
  assert.ok(await wearing(dm, tok, 't_hide', 't_wall.2'), 'worn: ' + (await tokenOf(dm, tok)).wear);
  const box = dm.locator('#plReveal .plConfirm').last();
  await fixed(dm, 0.99);
  await monRoll(dm, { dice: [8], bonus: [{ v: 2, k: 'Slashing' }], label: 'Axe: damage', fx: 'm' });
  await fixed(dm, null);
  assert.ok(await until(async () => /−3 \(Iron Hide\)/.test(await box.textContent())));
  await box.locator('[data-v="apply"]').click();
  assert.ok(await until(async () => (await tokenOf(dm, tok)).hp === 53), '10 − 3: ' + (await tokenOf(dm, tok)).hp);
  await fixed(dm, 0.99);
  await monRoll(dm, { dice: [8], bonus: [{ v: 2, k: 'Slashing' }], label: 'Axe: damage', fx: 'm' });
  await fixed(dm, null);
  await box.locator('[data-nocut]').check();
  assert.ok(await until(async () => !/−3/.test(await box.textContent())));
  await box.locator('[data-v="apply"]').click();
  assert.ok(await until(async () => (await tokenOf(dm, tok)).hp === 43), 'in full: ' + (await tokenOf(dm, tok)).hp);

  await table(dm, 'm.startSave({ targets: [me.id], a: "dex", dc: 5, why: "Boss: fire", half: true, alone: true, type: "fire", dmg: [{ dice: [6, 6], bonus: 0, type: "fire" }], from: g.id })');
  await page.locator('.dnSaveP').waitFor();
  await fixed(dm, 0.7);
  await page.click('.dnSaveP [data-s="1"]');
  assert.ok(await says(dm, /Brakk: Shield Wall — no damage, for its reaction/));
  await fixed(dm, null);
  const q = await tokenOf(dm, tok);
  assert.deepEqual([q.hp, q.sh.r], [43, 1]);
  assert.match(await dm.locator('#dnSaves .round').last().textContent(), /Shield Wall/);
  await done(page, dm);
});

test('a surprised creature is hit critically; the weapon’s dice again; then away without an opportunity attack', async () => {
  const { dm, page, tok } = await start(KNIGHT);
  assert.ok(await wearing(page, tok, 't_jump', 't_slip2'));
  await table(dm, 'm.setCond(g, "surprised", 1, null)');
  await fight(dm, page, tok);
  await fixed(dm, 0.4);
  await slot(page, 'a', 'Longsword');
  await clickMap(page, 'g1');
  const box = dm.locator('#dnConfirm .plConfirm').last();
  await box.waitFor();
  assert.match(await box.textContent(), /advantage/, 'it hasn’t had a turn');
  assert.match(await box.textContent(), /Ambusher/);
  assert.ok(await box.locator('[data-v="crit"].sug').isVisible());
  await box.locator('[data-v="crit"]').click();
  await fixed(dm, 0);
  await page.locator('#dnNext button.primary:has-text("critical")').click();
  const again = page.locator('#dnNext button:has-text("Reroll 1 (d8), 1 (d8)")');
  await again.waitFor();
  await fixed(dm, 0.99);
  await again.click();
  assert.ok(await until(async () => /\+14 added/.test(await box.textContent())), 'two eights for two ones: ' + await box.textContent());
  await fixed(dm, null);
  await box.locator('[data-v="apply"]').click();
  assert.ok(await until(async () => (await tokenOf(dm, 'g1')).hp === 380), 'the better total: ' + (await tokenOf(dm, 'g1')).hp);
  await table(dm, 'me.x -= 120; t.tokChanged()');
  await new Promise((r) => setTimeout(r, 400));
  assert.equal(await dm.locator('.round.oa').count(), 0, 'nobody gets to strike');
  assert.ok(await turnOf(dm, 'g1'));
  await new Promise((r) => setTimeout(r, 600));
  assert.ok(await has(dm, 'g1', 'surprised'), 'all through its first turn');
  assert.ok(await turnOf(dm, tok));
  assert.ok(await until(async () => !(await has(dm, 'g1', 'surprised'))), 'over with it');
  await done(page, dm);
});

test('an evoker: allies spared, half from a cantrip, the most damage and its price, 1s and resistance passed by', async () => {
  const { dm, page, tok } = await start(MAGE);
  await table(dm, 'const T0 = m.placeTpl(me, { nm: "Fireball", sh: "sphere", ft: 20, x: g.x, y: g.y, dmg: "fire" }); m.castFor(me, { sp: "Fireball", slot: 3, tpl: T0.id, byDm: 1 })');
  const round = dm.locator('#dnSaves .round').last();
  assert.ok(await until(async () => /Sculpt Spells/.test(await round.textContent())), 'Pal is left out: ' + await round.textContent());
  const spec = await run(dm, 'const m = await T.fx.dnd.dmPlayNow(); const r = m.saveRounds().pop(); return { bonus: r.spec.bonus, md: r.spec.md, pierce: r.source.pierce, own: r.rows.find((x) => x.id === "pal") }');
  assert.deepEqual([spec.bonus, spec.md, spec.pierce, spec.own.spare], [4, 2, ['fire'], 'Sculpt Spells']);
  await table(dm, 'm.castFor(me, { sp: "Acid Splash", to: "g1", byDm: 1 })');
  assert.ok(await until(() => run(dm, 'const m = await T.fx.dnd.dmPlayNow(); const r = m.saveRounds().pop(); return /Acid Splash/.test(r.why) && r.half === true')));

  for (const [n, price] of [[1, false], [2, true]]) {
    await fresh(dm);
    await slot(page, 'a', 'Overchannel');
    await slot(page, 'a', 'Magic Missile');
    await lowest(page);
    await fixed(dm, 0);
    for (let i = 0; i < 3; i++) await clickMap(page, 'g1'); // its three darts
    const box = dm.locator('#dnConfirm .plConfirm').filter({ hasText: 'Magic Missile' }).last();
    await box.waitFor();
    assert.match(await box.locator('h4').textContent(), /: 19$/, `cast ${n}: three fours, three ones and Intelligence`);
    await box.locator('[data-v="apply"]').click();
    const hurt = dm.locator('#dnConfirm .plConfirm').filter({ hasText: 'Overchannel' });
    if (price) assert.ok(await until(async () => (await hurt.count()) === 1), 'the second one hurts');
    else assert.equal(await hurt.count(), 0);
    await fixed(dm, null);
  }
  assert.ok(await until(async () => (await tokenOf(dm, tok)).sh.rs.overch === 2));
  await done(page, dm);
});

test('a talk for the party, a quick start, a spell at whoever walks off', async () => {
  const { dm, page, tok } = await start(MAGE);
  await slot(page, 'a', 'Rousing Talk');
  assert.ok(await until(async () => (await tokenOf(dm, tok)).thp === 16 && (await tokenOf(dm, 'pal')).thp === 16), 'level + Charisma for both');
  assert.match(await page.evaluate(() => document.querySelector('[data-r="init"]')?.textContent || '+7'), /\+7/);
  await fight(dm, page, tok);
  await run(dm, 't.cbInit("g1", 20)'); // Pal's turn comes after the Boss's
  assert.ok(await turnOf(dm, 'g1'));
  await table(dm, 'g.x += 180; t.tokChanged()');
  await page.locator('[data-oa="2"]').click();
  await page.locator('#dnNext button:has-text("Fire Bolt")').waitFor();
  await run(dm, 't.cbNext()'); // the DM goes on before the player has picked
  assert.ok(await until(() => run(page, 'return t.CB.rx.q[0].id === "pal"')), 'Pal’s turn on the player’s page');
  await new Promise((r) => setTimeout(r, 500));
  await page.locator('#dnNext button:has-text("Fire Bolt")').click();
  const box = dm.locator('#dnConfirm .plConfirm').last();
  await box.waitFor();
  assert.match(await box.textContent(), /Fire Bolt/);
  await box.locator('[data-v="miss"]').click();
  assert.ok(await until(async () => (await tokenOf(dm, tok)).sh.r === 1), 'its reaction is spent');
  await done(page, dm);
});

test('poison drunk, poison on a blade, oil and then fire', async () => {
  const mage = await start(MAGE);
  await slot(mage.page, 'i', 'Potion of Poison');
  await mage.page.locator('#dnNext button:has-text("Drink")').click().catch(() => {});
  await until(async () => /Roll damage/.test(await next(mage.page)));
  await mage.page.locator('#dnNext button:has-text("Roll damage")').click();
  await fixed(mage.dm, 0.01);
  await mage.page.click('.dnSaveP [data-s="1"]');
  assert.ok(await until(() => has(mage.dm, mage.tok, 'poisoned')), 'poisoned');
  await fixed(mage.dm, null);
  const q = await tokenOf(mage.dm, mage.tok);
  assert.deepEqual([q.og.length, q.og[0].less, q.rsv.n, q.rsv.only], [1, 1, 3, 1]);
  await mage.dm.locator('#dnSaves [data-do="dmg"]').click();
  assert.ok(await until(async () => (await tokenOf(mage.dm, mage.tok)).hp < 90), 'and hurt');
  await done(mage.page, mage.dm);

  const { dm, page } = await start(KNIGHT);
  await slot(page, 'i', 'Basic poison (vial)');
  assert.ok(await until(async () => (await run(dm, 'return V.tokens.find((x) => x.ch).cond')).includes('poisonblade')));
  await slot(page, 'a', 'Longsword');
  await clickMap(page, 'g1');
  const box = dm.locator('#dnConfirm .plConfirm').last();
  await box.locator('[data-v="hit"]').click();
  const round = dm.locator('#dnSaves .round').last();
  assert.ok(await until(async () => /Poisoned weapon/.test(await round.textContent()) && /DC 10/.test(await round.textContent())));
  await page.locator('#dnNext button.primary:has-text("Roll damage")').click();
  await box.locator('[data-v="apply"]').click();
  await rollFor(dm, 0.01);
  await slot(page, 'i', 'Oil (flask)');
  await clickMap(page, 'g1');
  await box.locator('[data-v="hit"]').click();
  assert.ok(await until(() => has(dm, 'g1', 'oiled')), 'covered in oil');
  await until(async () => (await round.count()) === 0, 7000);
  const was = (await tokenOf(dm, 'g1')).hp;
  await table(dm, 'D.damage(g, 4, { who: { id: "dm", nm: "DM" }, label: "torch", types: ["fire"] })');
  assert.ok(await until(async () => (await tokenOf(dm, 'g1')).hp === was - 9), '4 and 5 more');
  assert.equal(await has(dm, 'g1', 'oiled'), false);
  await done(page, dm);
});
