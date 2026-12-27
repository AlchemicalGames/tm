// Companions a feature puts on the map and acts through, a hidden creature that asks for a save, Harm, healing at the slot's level,
// Destroy Undead, silence, and the phone's dice row and group roll. The book features are made up.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startRig, run, until } from '../helpers/remote-rig.mjs';
import { cleanCharacter } from '../../src/rules/character.js';

let R;
before(async () => { R = await startRig(); });
after(async () => { await R?.stop(); });

const feat = (id, name, o) => ({ id: 'book.' + id, name, src: 'Test', kind: 'ability', for: 'feature', when: 'action', does: 'A made-up test feature.', cls: 'artificer', sub: 'potter', lvl: 3, ...o });
const BOOKS = { file: 'books-features', made: 'test', slots: [
  feat('q-kennel', 'Clay Hound', { when: 'free', always: [{ b: 'summon', what: 'your hound', list: 'Mastiff', n: 1, own: true, hpLvl: 5, hpPlus: 2, hpAb: 'int' }] }),
  feat('q-bite', 'Clay Hound: Bite', { when: 'bonus', by: 'Mastiff', aim: 'foe', range: { ft: 5 }, roll: { attack: 'm', ab: 'int', spell: true, nomod: true }, hit: [{ b: 'damage', dice: '1d8', type: 'force', prof: true }] }),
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
      if (url.pathname === '/repos/o/r/contents/slots') return json([{ name: 'books-features.slots.json', path: 'slots/books-features.slots.json', type: 'file', sha: 's1' }]);
      if (url.pathname === '/repos/o/r/contents/slots/books-features.slots.json') return /raw/.test(JSON.stringify(o.headers || {})) ? new Response(text) : json({ sha: 's1', content: btoa(text), encoding: 'base64' });
      return json({ message: 'Not Found' }, 404);
    }; }`;

const POTTER = cleanCharacter({ nm: 'Tamsin', cls: 'Artificer 5 (Potter)', lvl: 5, hp: 40, speed: 30, prof: 3, ab: { int: 18, dex: 14 }, atk: [{ n: 'Mace', hit: '+5', dmg: '1d6 bludgeoning' }] });
const CLERIC = cleanCharacter({ nm: 'Mira', cls: 'Cleric 11 (Life Domain)', lvl: 11, hp: 70, speed: 30, prof: 4, ab: { wis: 18, dex: 14 }, sv: { dex: 2 }, sc: { atk: 8, dc: 16, ab: 'WIS' }, slots: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1 },
  feats: 'Disciple of Life\nDestroy Undead\nTurn Undead', spells: [{ n: 'Cure Wounds', lvl: 1 }, { n: 'Harm', lvl: 6 }, { n: 'Sacred Flame', lvl: 0 }] });
const tokenOf = (page, id) => run(page, 'return JSON.parse(JSON.stringify(t.tokById(arg) || null))', id);
const table = (dm, body, arg) => run(dm, `const m = await T.fx.dnd.dmPlayNow(); const me = V.tokens.find((x) => x.k === 'p'); const g = t.tokById('g1'); ${body}`, arg);

async function start(hero, { library = false, mon = 'ogre', opts = {} } = {}) {
  const { dm, link } = await R.host(library ? { init: LIBRARY } : {});
  const { page, tok } = await R.join(hero.nm, link, opts);
  await run(page, 'L.rpSend({ t: "char", c: arg })', hero);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  assert.ok(await until(() => run(dm, 'return !!(await T.fx.dnd.dmPlayNow())')));
  await run(dm, `const me = t.tokById(arg[0]); V.tokens.push({ id: 'g1', k: 'm', nm: 'g1', mon: arg[1], sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x + 60, y: me.y, hp: 200, hpMax: 200 }); t.tokChanged(); await t.srdLoad()`, [tok, mon]);
  assert.ok(await until(() => run(page, 'return !!t.tokById("g1")')));
  for (const p of [dm, page]) p.setDefaultTimeout(8000);
  return { dm, page, tok };
}
const label = (name) => `#dnSlots .aslot[aria-label="${name}"]`;
const shows = (page, tab, name) => page.click(`#dnBar .tab[data-k="${tab}"]`).then(() => page.isVisible(label(name)));
const done = async (...pages) => {
  assert.deepEqual(R.problems, []);
  for (const p of pages) await p.close();
};
const lastSaves = (dm) => dm.locator('#dnSaves .round').last();

test('a companion stands on the map with its maker’s hit points, and their bar acts from it', async () => {
  const { dm, page, tok } = await start(POTTER, { library: true });
  const pals = () => run(dm, 'return V.tokens.filter((x) => x.pal).map((x) => ({ id: x.id, hp: x.hp, pal: x.pal, x: x.x, y: x.y }))');
  assert.ok(await until(() => shows(page, 'a', 'Clay Hound')), 'calling it is on the bar');
  assert.equal(await shows(page, 'b', 'Clay Hound: Bite'), false, 'nothing of its own while there is none');
  await page.click('#dnBar .tab[data-k="a"]');
  await page.click(label('Clay Hound'));
  assert.ok(await until(async () => (await pals()).length === 1, 10000), 'it is on the map');
  const [pal] = await pals();
  assert.equal(pal.hp, 2 + 4 + 5 * 5, '2 + Intelligence + 5 for each level');
  assert.equal(pal.pal, `${tok}|Mastiff`);
  assert.ok(await until(async () => !!(await tokenOf(page, pal.id))), 'its maker sees it');
  assert.equal((await tokenOf(page, pal.id)).hp, undefined, 'its hit points stay on the DM’s screen');

  // its bite reaches what is beside it, though its maker is far away (and even where the party can't see)
  await run(dm, 'const p = V.tokens.find((x) => x.pal), me = t.tokById(arg); p.x = me.x + 240; p.y = me.y; t.tokChanged()', tok);
  assert.ok(await until(() => run(page, 'const p = V.tokens.find((x) => x.pal), me = t.tokById(arg); return !!p && p.x === me.x + 240', tok)), 'its maker still knows where it is');
  let seen = false; // three squares off, wherever this player can see it, with the hound beside it
  for (const [dx, dy] of [[3, 0], [0, 3], [-3, 0], [0, -3]]) {
    await run(dm, 'const p = V.tokens.find((x) => x.pal), g = t.tokById("g1"), me = t.tokById(arg[0]), c = T.art.CELL; g.x = me.x + arg[1] * c; g.y = me.y + arg[2] * c; p.x = g.x - Math.sign(arg[1]) * c; p.y = g.y - Math.sign(arg[2]) * c; t.tokChanged()', [tok, dx, dy]);
    if ((seen = await until(() => run(page, 'const g = t.tokById("g1"), me = t.tokById(arg[0]), c = T.art.CELL; return !!g && g.x === me.x + arg[1] * c && g.y === me.y + arg[2] * c', [tok, dx, dy]), 1500))) break;
  }
  assert.ok(seen, 'the player sees the ogre');
  assert.ok(await until(() => shows(page, 'b', 'Clay Hound: Bite')), 'now it can bite');
  await page.click(label('Clay Hound: Bite'));
  assert.ok(await until(() => page.evaluate(() => document.body.classList.contains('dnAiming'))), 'aiming');
  assert.ok(await until(async () => {
    const [x, y] = await run(page, 'const q = t.tokById("g1"); const r = t.view.getBoundingClientRect(); return [r.left + q.x * t.cam.zoom + t.cam.panX, r.top + q.y * t.cam.zoom + t.cam.panY]');
    await page.mouse.move(x, y);
    await page.mouse.click(x, y);
    return until(() => dm.isVisible('#dnConfirm [data-v="hit"]'), 3000);
  }), 'the DM is asked about its bite');
  await dm.click('#dnConfirm [data-v="miss"]');

  // calling it again: another takes its place
  await page.click('#dnBar .tab[data-k="a"]');
  await page.click(label('Clay Hound'));
  assert.ok(await until(async () => { const L = await pals(); return L.length === 1 && L[0].id !== pal.id; }), 'one at a time');
  await done(page, dm);
});

test('a hidden creature that asks for a save: the DM says whether it gives them away', async () => {
  const { dm, page, tok } = await start(CLERIC);
  const has = async () => (await tokenOf(dm, tok)).cond.includes('hidden');
  await table(dm, 'm.setCond(me, "hidden", 1, null)');
  await table(dm, 'm.castFor(me, { sp: "Sacred Flame", tgts: ["g1"], slot: 0, sid: "h1" })');
  await dm.locator('.dnHid', { hasText: 'Sacred Flame' }).waitFor();
  assert.equal(await has(), true, 'nothing changes until the DM answers');
  await dm.click('.dnHid [data-k="stay"]');
  assert.equal(await dm.locator('.dnHid').count(), 0);
  assert.equal(await has(), true);
  await table(dm, 'm.castFor(me, { sp: "Sacred Flame", tgts: ["g1"], slot: 0, sid: "h2" })');
  await dm.click('.dnHid [data-k="end"]');
  assert.ok(await until(async () => !(await has())), 'no longer hidden');
  await table(dm, 'm.castFor(me, { sp: "Sacred Flame", tgts: ["g1"], slot: 0, sid: "h3" })');
  await lastSaves(dm).waitFor();
  assert.equal(await dm.locator('.dnHid').count(), 0, 'nobody hidden, nothing asked');
  await done(page, dm);
});

test('Harm leaves 1 hit point and lowers the maximum; Destroy Undead ends the weak ones; silence stops spells with words', async () => {
  const { dm, page } = await start(CLERIC, { mon: 'skeleton' });
  await table(dm, 'g.hp = 12; g.hpMax = 40; t.tokChanged(); const o = Math.random; Math.random = () => 0.02; globalThis.backRandom = () => (Math.random = o); m.castFor(me, { sp: "Harm", tgts: ["g1"], slot: 6, sid: "harm" })');
  await lastSaves(dm).locator('[data-do="roll"]').click();
  await table(dm, 'const P = await T.fx.play.loadLive(); P.dm.dmRoll({ who: me.id, dice: Array(14).fill(6), bonus: [{ v: 30, k: "Test" }], label: "Harm: damage", sid: "harm" })');
  await lastSaves(dm).locator('[data-do="dmg"]').click();
  assert.ok(await until(async () => (await tokenOf(dm, 'g1')).hp === 1), 'never below 1');
  assert.ok((await tokenOf(dm, 'g1')).hpMax < 40, 'its maximum is lower');

  // turned undead: a skeleton is weak enough for an 11th-level cleric to destroy, a mummy lord is not
  await run(dm, 'const g = t.tokById("g1"); for (const [id, mon, dy] of [["u1", "skeleton", 60], ["u2", "mummy-lord", 120]]) V.tokens.push({ ...JSON.parse(JSON.stringify(g)), id, mon, nm: id, y: g.y + dy, hp: 20, hpMax: 20, cond: [] }); V.tokens.splice(V.tokens.indexOf(g), 1); t.tokChanged()');
  await table(dm, 'Math.random = () => 0.02; m.fromPlayer({ tok: me.id }, { t: "act", k: "turn", dc: 30, sp: "Turn Undead" })');
  await lastSaves(dm).locator('[data-do="roll"]').click();
  assert.ok(await until(async () => { const u = await tokenOf(dm, 'u1'); return !u || u.cond.includes('dead') || u.hp === 0; }), 'the skeleton is destroyed');
  assert.ok(await until(async () => (await tokenOf(dm, 'u2')).cond.includes('turned')), 'the mummy lord only runs');
  await run(dm, 'globalThis.backRandom()');
  assert.ok(await until(() => shows(page, 'a', 'Sacred Flame')), 'a spell on the bar');
  await table(dm, 'm.setCond(me, "silenced", 1, null)');
  assert.ok(await until(() => run(page, 'return (V.tokens.find((x) => x.k === "p").cond || []).includes("silenced")')));
  await page.click(label('Sacred Flame'));
  assert.ok(await until(() => page.evaluate(() => /can’t speak in the silence/.test(document.body.textContent))), 'said before it is cast');
  await done(page, dm);
});

test('on a phone the dice row stands clear of the buttons; a group roll starts from the sheet', async () => {
  const { dm, page, tok } = await start(CLERIC, { opts: { viewport: { width: 390, height: 844 } } });
  assert.ok(await until(() => page.isVisible('#plAdv [data-adv="-1"]')), 'the Disadvantage button shows');
  const box = await page.evaluate(() => {
    const r = document.querySelector('#plAdv [data-adv="-1"]').getBoundingClientRect();
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { hit: !!(top && top.closest('#plAdv')), right: document.querySelector('#plTray').getBoundingClientRect().right, btns: document.querySelector('#hudBtns').getBoundingClientRect().left };
  });
  assert.equal(box.hit, true, 'nothing covers it');
  assert.ok(box.right <= box.btns, `the row ends (${box.right}) before the buttons start (${box.btns})`);

  await run(dm, 'const P = { ...T.fx.play, ...(await T.fx.play.loadLive()) }; P.dm.dmAskGroup("Dexterity saving throw", [arg])', tok);
  await page.locator('#plGBonus').waitFor();
  assert.ok(await until(async () => (await page.inputValue('#plGBonus')) === '2'), 'from the sheet');
  await page.fill('#plGBonus', '7');
  await page.click('#plGroup [data-g="roll"]');
  assert.ok(await until(() => run(dm, 'const P = { ...T.fx.play, ...(await T.fx.play.loadLive()) }; const r = P.PL.group.r[arg]; return !!r && r.tot - r.nat === 7', tok), 15000), 'and it can be changed');
  await done(page, dm);
});

test('damage wakes a sleeper, but one it drops to 0 hit points stays unconscious', async () => {
  const { dm, page, tok } = await start(CLERIC);
  const asleep = () => run(dm, 'const x = t.tokById(arg); return [(x.cond || []).includes("unconscious"), x.wk || "", (x.cdu || {}).unconscious || 0]', tok);
  const hit = async (n) => {
    await table(dm, 'const P = await T.fx.play.loadLive(); P.dm.dmRoll({ who: g.id, to: me.id, pend: 1, dice: [4], bonus: [{ v: arg, k: "Slashing" }], label: "Claw: damage", fx: "m" })', n);
    await dm.locator('#plReveal .plConfirm [data-v="apply"]').last().click();
  };
  const sleep = async () => {
    await table(dm, 'me.hp = 20; m.castFor(g, { sp: "Sleep", slot: 9, tgts: [me.id], byDm: 1 })');
    await table(dm, 'if (!(me.cond || []).includes("unconscious")) { m.setCond(me, "unconscious", 1, g, 60); me.wk = "unconscious"; }');
    assert.ok((await asleep())[0], 'asleep');
  };
  await sleep();
  await hit(3);
  assert.ok(await until(async () => !(await asleep())[0]), 'a blow wakes it');
  await sleep();
  await hit(60);
  assert.ok(await until(async () => (await tokenOf(dm, tok)).hp === 0));
  assert.ok(await until(async () => (await asleep())[1] === ''), 'the spell lets go');
  assert.deepEqual(await asleep(), [true, '', 0], 'still down, with no end by the clock');
  await done(page, dm);
});
