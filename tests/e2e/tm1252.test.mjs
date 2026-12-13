// TM1.25.2: one kind of right-hand menu, and fixes after playing TM1.25.1 (tm-maps project-docs/tm1/tm1.25.2-plan.md):
// every right-hand menu on the DM's and a player's screens is the same shell (width, background, header with ×), only one
// is open at a time whatever opened it, and the button that opened one is lit only while it's open; DM options; a
// player's Rules chips; a weapon click equips it and its attack shows only then; rows a step at a time with no "1/2";
// Adv. / Dis. above Last Roll on both dice bars; a player's right-click stops Ping; pings in the pinger's colour.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { run, startRig, until, sleep } from '../helpers/remote-rig.mjs';
import { barClick } from '../helpers/table-page.mjs';
import { RANGER } from '../helpers/tm1180-sheet.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const SHOTS = process.env.TM_SHOTS || ''; // a folder: screenshots of each menu, for a person to look at
let R;
before(async () => {
  assert.ok(existsSync(REPO + 'dist/version.json'), 'dist/ is missing: run "npm run build" first');
  R = await startRig();
});
after(async () => R?.stop());

/** The open right-hand menus: [{ id, w, bg, title, x }] (the shell's own id is the panel it holds). */
const openMenus = (page) => page.evaluate(() => [...document.querySelectorAll('.sideP')].filter((s) => !s.hidden && s.getClientRects().length).map((s) => {
  const c = getComputedStyle(s);
  return { id: s.dataset.for || s.id, w: Math.round(s.getBoundingClientRect().width), cw: c.width, bg: c.backgroundColor, title: (s.querySelector('.sideH b') || {}).textContent || '', x: !!s.querySelector('.sideH .sideX'), font: getComputedStyle(s.querySelector('.sideH b')).fontFamily };
}));
async function one(page, name, want) {
  let list = [];
  await until(async () => (list = await openMenus(page)).length === 1 && list[0].id === want.id && (!want.title || list[0].title === want.title), 5000);
  assert.equal(list.length, 1, `${name}: exactly one right-hand menu open, got ${JSON.stringify(list)}`);
  const [m] = list;
  assert.equal(m.id, want.id, name);
  if (want.title) assert.equal(m.title, want.title, `${name}: its title`);
  assert.ok(m.x, `${name}: has the ×`);
  assert.match(m.font, /Cinzel/, `${name}: title in Cinzel`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name.replace(/\W+/g, '-')}.png` });
  return m;
}

test('the DM: every right-hand menu is the same shell, one at a time, its buttons lit only while open; DM options', async () => {
  const { dm } = await R.host();
  assert.equal(await dm.getAttribute('#screenMenuBtn', 'aria-label'), 'DM options');
  assert.match(await dm.getAttribute('#screenMenuBtn', 'title'), /players’ screen, settings and controls/);
  const seen = [];
  await dm.click('#hudBtns [data-p="rules"]');
  seen.push(await one(dm, 'dm rules', { id: 'rulesPanel', title: 'Rules' }));
  assert.ok(await until(() => dm.evaluate(() => document.querySelector('#hudBtns [data-p="rules"]').classList.contains('on'))), 'Rules lit');
  await dm.click('#hudBtns [data-p="set"]');
  seen.push(await one(dm, 'dm settings', { id: 'gridPanel', title: 'Settings' }));
  assert.equal(await dm.evaluate(() => document.querySelector('#hudBtns [data-p="rules"]').classList.contains('on')), false, 'Rules unlit when Settings opened');
  assert.ok(await until(() => dm.evaluate(() => document.getElementById('gridSetBtn').classList.contains('on') && document.getElementById('screenMenuBtn').classList.contains('has'))), 'Settings lit in DM options');
  // the × closes it and the DM options menu is no longer lit (TM1.25.1 left it lit)
  await dm.click('.sideP[data-for="gridPanel"] .sideX');
  assert.ok(await until(() => dm.evaluate(() => !document.getElementById('gridSetBtn').classList.contains('on') && !document.getElementById('screenMenuBtn').classList.contains('has'))), 'unlit after ×');
  assert.equal(await dm.isVisible('#gridPanel'), false);
  await barClick(dm, '#helpBtn');
  await dm.waitForSelector('#helpCard .keys');
  await sleep(100);
  seen.push(await one(dm, 'dm controls', { id: 'helpCard', title: 'Controls' }));
  assert.ok(await until(() => dm.evaluate(() => document.getElementById('helpBtn').classList.contains('on'))), 'Controls lit while open');
  await barClick(dm, '#tvBtn');
  seen.push(await one(dm, 'dm players screen', { id: 'tvPanel', title: 'Players’ screen' }));
  assert.equal(await dm.evaluate(() => document.getElementById('helpBtn').classList.contains('on')), false, 'Controls unlit');
  await dm.keyboard.press('Escape');
  await dm.click('#hudBtns [data-p="tools"]');
  seen.push(await one(dm, 'dm tools', { id: 'hudTools', title: 'Tools' }));
  assert.equal(await dm.isVisible('#hudTools [data-nx]'), false, 'Next d20 left the DM’s Tools (it is on the dice bar)');
  await dm.click('#hudTools .tl[data-k="tokens"]');
  seen.push(await one(dm, 'dm creatures', { id: 'tokPanel', title: 'Add Creatures' }));
  await run(dm, 't.setTool("tpl")');
  seen.push(await one(dm, 'dm spell areas', { id: 'tplPanel', title: 'Spell areas' }));
  await dm.click('#hudBtns [data-p="log"]');
  seen.push(await one(dm, 'dm log', { id: 'plLog', title: 'Game log' }));
  await barClick(dm, '#npcBtn');
  seen.push(await one(dm, 'dm add npc', { id: 'dnNpc', title: 'Add NPC' }));
  await barClick(dm, '#customBtn');
  seen.push(await one(dm, 'dm custom', { id: 'dnCustomP', title: 'Custom abilities' }));
  for (const m of seen) {
    assert.equal(m.w, seen[0].w, `${m.id} as wide as ${seen[0].id}`);
    assert.equal(m.bg, seen[0].bg, `${m.id} the same background`);
  }
  assert.equal(Math.round(parseFloat(seen[0].cw)), 360, 'one width: 360 (times the interface size)');
  // Adv. / Dis. above Last Roll on the DM's dice bar too
  assert.ok(await dm.isVisible('#plLast #plAdv [data-adv="1"]'));
  assert.equal(await dm.textContent('#plLast .k'), 'Last Roll');
  assert.equal(await dm.textContent('#plLastV'), '–');
  await dm.click('#plAdv [data-adv="1"]');
  assert.equal(await dm.evaluate(() => document.body.dataset.nextAdv), '1');
  await dm.click('#plAdv [data-adv="1"]');
  assert.equal(await dm.evaluate(() => document.body.dataset.nextAdv), undefined, 'pressing the lit one again turns it off');
  // the DM's ping in the DM's theme colour; gold keeps the old gold
  await run(dm, 't.doPing({ x: 100, y: 100 })');
  assert.equal(await run(dm, 'return t.PINGS.at(-1).c'), '', 'gold keeps the old gold');
  assert.deepEqual(R.problems, []);
});

test('a player: the same shell, one at a time (+ menus close the Sheet), Rules chips, weapons, rows, right-click, pings', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Ilsa', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', RANGER);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  const seen = [];
  await page.click('#hudBtns [data-p="sheet"]');
  seen.push(await one(page, 'player sheet', { id: 'dnSheetP', title: 'Character sheet' }));
  assert.ok(await until(() => page.isVisible('.sideP[data-for="dnSheetP"] .sideA .sheetPen')), 'the pencil sits in the header');
  await page.click('.sideP[data-for="dnSheetP"] .sheetPen');
  assert.ok(await until(() => page.isVisible('#dnSheetP .pmenu')), 'the pencil opens the sheet’s menu');
  // a + on the Action bar opens its add menu and closes the Sheet (TM1.25.1 opened it on top)
  await page.click('#dnSlots .plus');
  const add = await one(page, 'player add', { id: 'dnAddA', title: 'Add actions' });
  seen.push(add);
  assert.equal(await page.evaluate(() => document.querySelector('#hudBtns [data-p="sheet"]').classList.contains('on')), false, 'Sheet button unlit');
  await page.click('#hudBtns [data-p="rules"]');
  seen.push(await one(page, 'player rules', { id: 'hudRules', title: 'Game rules' }));
  // Rules: no All, no Monsters, one row; the lit chip again shows everything
  await page.waitForSelector('#hudRules .dnCats [data-cat]');
  const chips = await page.$$eval('#hudRules .dnCats [data-cat]', (L) => L.map((b) => [b.dataset.cat, Math.round(b.getBoundingClientRect().top)]));
  assert.deepEqual(chips.map((c) => c[0]), ['rules', 'cond', 'spell', 'item']);
  assert.equal(new Set(chips.map((c) => c[1])).size, 1, 'one row');
  const count = () => page.$$eval('#hudRules .dnHit', (L) => L.length);
  await until(async () => (await count()) > 0);
  const all = await count();
  await page.click('#hudRules [data-cat="cond"]');
  await until(async () => (await count()) < all);
  assert.ok((await count()) < all, 'Conditions only');
  await page.click('#hudRules [data-cat="cond"]');
  await until(async () => (await count()) === all);
  assert.equal(await page.$$eval('#hudRules .dnCats .on', (L) => L.length), 0, 'none lit: everything');
  await page.click('#hudBtns [data-p="tools"]');
  seen.push(await one(page, 'player tools', { id: 'hudTools', title: 'Tools' }));
  await page.click('#hudBtns [data-p="set"]');
  seen.push(await one(page, 'player settings', { id: 'hudSet', title: 'Settings' }));
  // the theme colours are one row of small squares
  const sw = await page.$$eval('#hudSet .thRow [data-th]', (L) => L.map((b) => { const r = b.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.top), getComputedStyle(b).borderRadius]; }));
  assert.equal(sw.length, 9);
  assert.ok(sw.every(([w, top, rad]) => w <= 26 && top === sw[0][1] && rad === '5px'), `nine small squares in a row: ${JSON.stringify(sw)}`);
  await page.click('#hudBtns [data-p="log"]');
  seen.push(await one(page, 'player log', { id: 'plLog', title: 'Game log' }));
  await page.keyboard.press('Escape');
  for (const m of seen) {
    assert.equal(m.w, seen[0].w, `${m.id} as wide as ${seen[0].id}`);
    assert.equal(m.bg, seen[0].bg, `${m.id} the same background`);
  }
  // Items: a click on the Scimitar puts it away (its attack goes from the Action tab) and back in hand
  const tab = (re) => page.evaluate((s) => [...document.querySelectorAll('#dnBar .tab')].find((x) => new RegExp(s).test(x.textContent)).click(), re);
  const attacks = () => page.$$eval('#dnSlots .aslot', (L) => L.map((b) => b.getAttribute('aria-label')));
  await tab('Action');
  assert.ok((await attacks()).includes('Scimitar'), 'equipped: its attack shows');
  assert.equal(await page.$$eval('#dnBar .tab .cnt', (L) => L.map((c) => c.textContent).join('')), '', 'no "1/2" on the tabs');
  await tab('Items');
  await page.click('#dnSlots .aslot.it[aria-label^="Scimitar"]');
  await until(async () => (await page.$$eval('#dnSlots .aslot.it.eq[aria-label^="Scimitar"]', (L) => L.length)) === 0);
  await tab('Action');
  assert.ok(await until(async () => !(await attacks()).includes('Scimitar')), 'put away: its attack is gone');
  assert.ok((await attacks()).includes('Fire Bolt'), 'attacks with no item always show');
  await tab('Items');
  await page.click('#dnSlots .aslot.it[aria-label^="Scimitar"]');
  await tab('Action');
  assert.ok(await until(async () => (await attacks()).includes('Scimitar')), 'in hand again: back');
  // rows: the wheel moves one row and the pill follows at once
  const rows = await page.evaluate(() => { const o = document.querySelector('#dnSlots .own'); return { more: !!document.querySelector('#dnSlots .moreRows:not(.up)'), top: o && o.dataset.top }; });
  if (rows.more) {
    await page.hover('#dnSlots .own');
    await page.mouse.wheel(0, 100);
    assert.equal(await page.evaluate(() => document.querySelector('#dnSlots .own').dataset.top), '1', 'one row down');
  }
  // Resources and HP have their icons; Resources isn't in capitals
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#dnRes .hd')).textTransform), 'none');
  assert.ok(await page.isVisible('#dnStat .hpI'));
  // a right-click on the map stops Ping and Measure
  const box = await page.locator('#view').boundingBox();
  await page.click('#hudBtns [data-p="tools"]');
  for (const [m, k] of [['ping', 'ping'], ['ruler', 'measure']]) {
    await page.click(`#hudTools .tl[data-k="${k}"]`);
    assert.ok(await until(() => run(page, 'return L.RPS.mode === arg', m)), `${m} on: ${await run(page, 'return [L.RPS.mode, !!document.querySelector("#hudTools:not([hidden])")]')}`);
    await page.mouse.click(box.x + 300, box.y + 300, { button: 'right' });
    assert.ok(await until(() => run(page, 'return L.RPS.mode === "move"')), `right-click stopped ${m}`);
  }
  // the player's ping in their theme colour on the DM's screen
  await page.click('#hudBtns [data-p="set"]');
  await page.click('#hudSet [data-th="teal"]');
  assert.ok(await until(() => run(dm, 'return (t.tokById(arg).lk || {}).th === "teal"', tok)));
  const [x, y] = await run(dm, 'const k = t.tokById(arg); return [k.x, k.y]', tok);
  await run(page, 'L.rpSend({ t: "ping", x: arg[0], y: arg[1] })', [x * 1, y * 1]);
  assert.ok(await until(() => run(dm, 'return t.PINGS.some((p) => p.c === "54,191,174")')), 'the DM sees it in teal');
  assert.deepEqual(R.problems, []);
});
