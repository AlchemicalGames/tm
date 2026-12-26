// TM1.18.0 (A–D, H4): a character keeps its play state on another map, Save session writes to the save place and the
// home page's Resume saved session brings it back, a level-up keeps items, rests clear conditions, and item counts are
// set by hand with ▲ ▼ on the Items tab. Made-up data only.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serveFolder } from '../../tools/serve.mjs';
import { openTable, TEST_MAP_TEXT } from '../helpers/table-page.mjs';
import { RANGER } from '../helpers/tm1180-sheet.mjs';
import { TABLE_INIT } from '../helpers/table-sessions.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
let server;
let browser;
before(async () => {
  assert.ok(existsSync(REPO + 'dist/version.json'), 'dist/ is missing: run "npm run build" first');
  server = await serveFolder(REPO + 'dist', { basePath: '/tm/' });
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  await server?.close();
});
const until = async (f, ms = 15000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 120))) {
    try {
      if (await f()) return true;
    } catch {
      // still loading
    }
  }
  return false;
};
const run = (page, body, arg) => page.evaluate(async ([src, a]) => {
  const T = await window.tmTable;
  const dm = await T.fx.dnd.loadDm();
  return new (async () => {}).constructor('T', 't', 'V', 'S', 'dm', 'arg', src)(T, T.table, T.table.V, T.scene.mapScene, dm, a);
}, [body, arg]);
const PARTY_TOK = (id) => `V.tokens.push({ id: '${id}', k: 'p', nm: 'Test Ranger', sz: 1, col: '#3f8f4f', cond: [], hide: false, lv: S.cur, x: 175, y: 175 }); t.tokChanged();`;

test('TM1.18.0 (A–D): play state on another map, Save session, a level-up, rests, Resume saved session', async () => {
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 }, bypassCSP: true });
  // TM1.22.0: a test campaign (its characters and session go under campaigns/t-camp/)
  await context.addInitScript(TABLE_INIT + 'localStorage.setItem("tm1:store", "\\"browser\\""); localStorage.setItem("tm1:campaign", "\\"t-camp\\""); localStorage.setItem("tm1:campaign-nm", JSON.stringify({ nm: "Test campaign", ic: "moon" }));');
  const { page, problems, app } = await openTable(browser, server.url, { context });
  await app.open();
  await run(page, 'const c = { id: "t-camp", nm: "Test campaign", ic: "moon", made: 1, played: 1, maps: [], journal: [] }; await T.files.github.saveDoc("campaigns/t-camp/campaign.json", JSON.stringify(c)); await T.files.github.saveDoc("campaigns/index.json", JSON.stringify([{ ...c, party: [] }]));');
  // a party member with a sheet, who has used a slot, gained coins and an item, taken damage and been poisoned
  await run(page, PARTY_TOK('p1') + ' dm.fromPlayer({ tok: "p1" }, { t: "char", c: arg });', RANGER);
  assert.ok(await until(() => run(page, 'return !!t.tokById("p1").ch')), 'linked');
  await run(page, 'const p = t.tokById("p1"); p.hp = 20; p.cond = ["poisoned", "blessed"]; p.sh = { ...p.sh, sl: { 1: 2 }, coins: { gp: 33 }, gx: ["Lantern"], qn: { "n:torch": 1 } }; t.tokChanged();');
  assert.ok(await until(() => run(page, 'const c = dm.charOf(t.tokById("p1")); return !!c.live && c.live.hp === 20 && c.live.sh.coins.gp === 33')), 'the character has it (this browser)');
  const id = await run(page, 'return t.tokById("p1").ch');
  // another map: the DM places the party member again; the token takes the character's play state
  await app.open(TEST_MAP_TEXT, 'other-map.json');
  await run(page, PARTY_TOK('p2'));
  assert.ok(await until(() => run(page, 'const p = t.tokById("p2"); return p.ch === arg && p.hp === 20', id)), 'the same character, its HP');
  const p2 = await run(page, 'const p = t.tokById("p2"); return { cond: p.cond, sh: p.sh }');
  assert.deepEqual(p2.cond, ['poisoned'], 'lasting conditions carry over; Bless (a spell) doesn’t');
  assert.deepEqual([p2.sh.sl[1], p2.sh.coins.gp, p2.sh.gx, p2.sh.qn['n:torch']], [2, 33, ['Lantern'], 1]);
  // Save session (Ctrl+S): the session and the changed characters go to the save place
  await page.keyboard.press('Control+s');
  assert.ok(await until(() => page.evaluate(() => (window.__toasts || []).some((x) => /Session saved/.test(x)))), 'Session saved');
  const saved = await run(page, 'const s = JSON.parse(await T.files.github.loadDoc("campaigns/t-camp/session.json")); const ch = JSON.parse(await T.files.github.loadDoc("campaigns/t-camp/characters/" + arg + ".json")).character; const C = JSON.parse(await T.files.github.loadDoc("campaigns/t-camp/campaign.json")); return { map: s.map.name, toks: s.sess.tokens.length, hp: ch.live.hp, cur: C.map && C.map.name, left: C.maps.map((m) => m.name) }', id);
  assert.deepEqual(saved, { map: 'other-map.json', toks: saved.toks, hp: 20, cur: 'other-map', left: saved.left }, 'the campaign’s session, character and map in progress');
  assert.equal(await page.textContent('#campLbl'), ' Test campaign', 'the campaign in the top bar');
  // End session: every party character written, and how many
  await page.evaluate(() => document.getElementById('endSessBtn').click());
  assert.ok(await until(() => page.evaluate(() => (window.__toasts || []).some((x) => /Session saved: 1 character\b/.test(x)))), 'Session saved: 1 character');
  // a long rest clears every condition
  await page.evaluate(async () => (await window.tmTable).fx.play.PL.restHooks.forEach((f) => f('long')));
  assert.deepEqual(await run(page, 'return t.tokById("p2").cond'), [], 'conditions cleared');
  await run(page, 'const p = t.tokById("p2"); p.cond = ["prone"]; t.tokChanged();');
  await page.evaluate(async () => (await window.tmTable).fx.play.PL.restHooks.forEach((f) => f('short')));
  assert.deepEqual(await run(page, 'return t.tokById("p2").cond'), ['prone'], 'a short rest leaves them alone');
  // a level-up (the same name, Overwrite): items and coins stay, the rest is fresh
  await run(page, 'const p = t.tokById("p2"); p.hp = 9; p.cond = ["poisoned"]; t.tokChanged(); dm.fromPlayer({ tok: "p2" }, { t: "char", c: { ...arg, cls: "Ranger 6", lvl: 6, hp: 52 } });', RANGER);
  assert.ok(await until(() => run(page, 'return t.tokById("p2").hp === 52')), 'full HP at the new max');
  const lv = await run(page, 'const p = t.tokById("p2"); return { cond: p.cond, sl: p.sh.sl, gp: p.sh.coins.gp, gx: p.sh.gx, lvl: dm.charOf(p).lvl, same: p.ch === arg }', id);
  assert.deepEqual(lv, { cond: [], sl: {}, gp: 33, gx: ['Lantern'], lvl: 6, same: true });
  // the DM's own Import with a same-name file asks first; Overwrite keeps the items
  await run(page, 'dm.togglePanel(true)');
  await page.click('#rulesPanel [data-tab="chars"]');
  const file = { name: 'test-ranger.character.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ app: 'tabletop-map-editor', kind: 'character', character: { ...RANGER, cls: 'Ranger 7', lvl: 7, hp: 60 } })) };
  await page.setInputFiles('#dnImp', file);
  await page.waitForSelector('#rulesPanel .dnOw');
  assert.match(await page.textContent('#rulesPanel .dnOw'), /Overwrite existing character but keep all items and added features/);
  await page.click('#rulesPanel .dnOw [data-ow="1"]');
  assert.ok(await until(() => run(page, 'return t.tokById("p2").hp === 60 && dm.charOf(t.tokById("p2")).lvl === 7')), 'level 7 on the token');
  assert.deepEqual(await run(page, 'return t.tokById("p2").sh.gx'), ['Lantern'], 'items kept');
  await run(page, 'dm.togglePanel(false)');
  await page.keyboard.press('Control+s');
  assert.ok(await until(() => page.evaluate(() => (window.__toasts || []).filter((x) => /Session saved/.test(x)).length >= 3)), 'saved again');
  // the home page (TM1.22.0): the campaign's card, Continue opens the table with that campaign's map
  await page.evaluate(() => (window.__toasts = []));
  await page.goto(server.url);
  await page.click('.campCard[data-camp="t-camp"] .cpBtn.primary');
  await page.waitForSelector('body[data-table="ready"]');
  assert.ok(await until(() => page.evaluate(() => window.tmTableNow.table.V.name === 'other-map.json'), 20000), 'the campaign’s map');
  assert.equal(await page.evaluate(() => window.tmTableNow.table.V.name), 'other-map.json');
  assert.deepEqual(problems.filter((p) => !/favicon/.test(p)), []);
  await context.close();
});

test('TM1.18.0 (H4): the Items tab counts: bottom left, ▲ ▼ on hover, 0 takes it away; using one doesn’t count it down', async () => {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(server.url + 'lab.html');
  await page.waitForFunction(() => document.body.dataset.table === 'ready', null, { timeout: 40000 });
  await page.frames().find((f) => /table\.html\?lab/.test(f.url())).waitForFunction(() => !!window.tmTableNow); // set just after the Lab says it is ready
  const F = page.frames().find((f) => /table\.html\?lab/.test(f.url()));
  await F.evaluate(() => window.tmLab.actAs('F'));
  await F.click('#dnBar .tab[data-k="i"]');
  const potion = '#dnSlots .aslot.it[aria-label="Potion of Healing"]';
  await F.waitForSelector(potion, { timeout: 10000 });
  assert.equal(await F.textContent(potion + ' .iq'), '×2');
  const pos = await F.evaluate((s) => { const b = document.querySelector(s); const q = b.querySelector('.iq').getBoundingClientRect(); const r = b.getBoundingClientRect(); return { left: q.left - r.left, bottom: r.bottom - q.bottom }; }, potion);
  assert.ok(pos.left < 8 && pos.bottom < 8, 'the count sits bottom left: ' + JSON.stringify(pos));
  const one = await F.evaluate(() => [...document.querySelectorAll('#dnSlots .aslot.it')].filter((b) => ![...b.querySelectorAll('.iq')].some((q) => q.textContent !== 'on')).map((b) => b.getAttribute('aria-label')));
  // TM1.19.0 (on purpose): one of a thing shows no count (no ×1), and the coin pouch moved to the common items row
  // TM1.20.0 (on purpose): worn armour shows an “on” badge, which isn't a count
  assert.deepEqual(one, ['Chain Mail', 'Shield', 'Longsword', 'Heavy Crossbow', 'Potion of Hill Giant Strength'], 'every item with more than one shows its count');
  await F.hover(potion);
  await F.click(potion + ' .qa.up');
  await F.waitForFunction((s) => document.querySelector(s + ' .iq')?.textContent === '×3', potion);
  for (let i = 0; i < 3; i++) {
    await F.hover(potion);
    await F.click(potion + ' .qa.dn');
    await F.waitForTimeout(250);
  }
  await F.waitForFunction((s) => !document.querySelector(s), potion, { timeout: 5000 });
  assert.equal(await F.evaluate(() => window.tmTableNow.table.tokById('F').sh.qn['item.potion-of-healing']), 0, 'kept in the play state');
  assert.deepEqual(errors, []);
  await page.close();
});
