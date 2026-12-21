// TM1.21.0: the level shown while panning, the home page (three rows, Join a table with the code, the 4K size, one
// Continue button), right sidebars (one at a time: Creatures with On the board and Bestiary, Add NPC, a monster's sheet,
// the add menus), white top-bar buttons until open, and the editor's Open map. Made-up data only.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { startRig, run, until } from '../helpers/remote-rig.mjs';
import { barClick } from '../helpers/table-page.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const LEVELS = readFileSync(REPO + 'tests/fixtures/maps/levels.json', 'utf8');
let R;
before(async () => {
  assert.ok(existsSync(REPO + 'dist/version.json'), 'dist/ is missing: run "npm run build" first');
  R = await startRig();
});
after(async () => {
  await R?.stop();
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const GOBLIN = `const me = V.tokens.find((x) => x.k === 'p') || { x: 300, y: 300 }; V.tokens.push({ id: 'g1', k: 'm', nm: 'Goblin 1', mon: 'goblin', sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x + 60, y: me.y, hp: 7, hpMax: 7 }); t.tokChanged(); await t.srdLoad(); return 1`;

test('TM1.21.0 (A): a pan after changing level slides the new level, never the old one', async () => {
  const page = await R.newPage('dm');
  await page.goto(R.server.url + 'table.html');
  await page.waitForSelector('body[data-table="ready"]');
  await run(page, 'return t.openMap(arg, "levels.json")', LEVELS);
  assert.ok(await until(() => run(page, 'return V.loaded && !!t.VC.ov')), 'the map is up');
  // a pan as dragging makes it: the camera moves a little each frame (the table slides its margin picture meanwhile)
  const pan = (dx) => run(page, 'for (let i = 0; i < 6; i++) { t.cam.panX += arg / 6; t.viewChanged(); await new Promise((r) => setTimeout(r, 30)); }', dx);
  await run(page, 'V.hideUi = false');
  await pan(60);
  const was = await run(page, 'return { kb: t.SCR.kb || "", n: t.VC.ovN || 0 }');
  await sleep(600);
  const to = await run(page, 'return T.session.lvList().find((k) => k !== S.cur)');
  await run(page, 'await t.vGo(arg)', to);
  assert.ok(await until(() => run(page, 'return S.cur === arg && t.VC.ovLv === arg && !!t.VC.ov', to)), 'on the other level');
  await sleep(300);
  await pan(40);
  const during = await run(page, 'return { kb: t.SCR.kb || "", n: t.VC.ovN || 0, panning: t.panning() }');
  assert.ok(during.n > was.n, 'the new level has its own overview');
  assert.ok(during.panning && during.kb, 'a pan picture was slid: ' + JSON.stringify(during));
  assert.equal(during.kb.split('|').pop(), String(during.n), 'the picture slid is of this level: ' + JSON.stringify([was, during]));
  await page.close();
});

test('TM1.21.0 (B, K): the home page has Play, Explore and Editors; Join a table takes the DM’s code', async () => {
  const { dm, link } = await R.host({ ask: true });
  const code = link.split('#join=')[1];
  const sam = await R.newPage('sam');
  await sam.goto(R.server.url);
  await sam.waitForSelector('body[data-ready="start"]');
  // TM1.23.0 (A, on purpose): Join a table first, then Host as DM with Join as TV beside it; no campaigns: Start a campaign
  assert.deepEqual(await sam.$$eval('.homeHero [data-page]', (L) => L.map((x) => x.dataset.page)), ['join', 'table', 'tv']);
  assert.match(await sam.textContent('.join-go'), /Join a table/);
  assert.ok(await sam.isVisible('.campStart'), 'Start a campaign');
  assert.ok(await sam.isVisible('[data-page="rules"]'), 'the Rules page');
  assert.match(await sam.textContent('[data-page="editor"]'), /Map builder/);
  await sam.fill('.join-card input', 'not a code');
  await sam.click('.join-go');
  assert.match(await sam.textContent('.join-say'), /doesn.t look like a code/);
  await sam.fill('.join-card input', code.toUpperCase());
  await sam.click('.join-go');
  await sam.waitForURL(/play\.html#join=/);
  await sam.click('#rpWho [data-who="name"]');
  await sam.fill('#rpName', 'Sam');
  await sam.click('#rpJoin');
  assert.ok(await until(() => sam.evaluate(() => /Waiting for the DM to let you in/.test(document.getElementById('rpStat').textContent))), 'waiting for the DM, who still lets them in');
  // the DM's remote-play panel has Copy code beside Copy link
  await barClick(dm, '#tvBtn');
  assert.ok(await dm.isVisible('#rsCode'), 'Copy code');
  await sam.close();
  await dm.close();
});

test('TM1.21.0 (B, K): 4K is as big as 1080p; one Continue button opens the newer of the two', async () => {
  const sizes = [];
  for (const viewport of [{ width: 1920, height: 1080 }, { width: 3840, height: 2160 }]) {
    const p = await R.newPage('home', { viewport, init: `localStorage.setItem('tm1:viewer-session', JSON.stringify(JSON.stringify({ name: 'Cave.json', at: Date.now() - 600000 })));
      localStorage.setItem('tm1:session-saved', JSON.stringify(JSON.stringify({ name: 'Cave', at: Date.now() - 60000 })));` });
    await p.goto(R.server.url);
    await p.waitForSelector('body[data-ready="start"]');
    sizes.push(await p.evaluate(() => document.querySelector('[data-page="table"]').getBoundingClientRect().width / innerWidth));
    // TM1.22.0 (C): the Your campaigns cards replaced the single Continue card (continueChoice still picks each card's Continue)
    assert.equal(await p.locator('.continue').count(), 0, 'no single Continue card');
    await p.close();
  }
  assert.ok(Math.abs(sizes[0] - sizes[1]) < 0.02, 'the cards take the same share of the screen: ' + sizes.join(', '));
});

test('TM1.21.0 (C, G, H, D): Creatures opens on Bestiary, then On the board; a monster’s sheet is a sidebar; one sidebar at a time', async () => {
  const { dm } = await R.host();
  await barClick(dm, '#tokBtn');
  assert.ok(await until(() => dm.isVisible('#tokPanel .ctBest .mlR')), 'the Bestiary tab, with no monsters on the board');
  assert.ok(await dm.isVisible('#tokPanel .ctClear'), 'Remove beside Place');
  await dm.$eval('#tokPanel .ctBest .mlR[data-k="goblin"]', (b) => b.click());
  assert.equal(await dm.inputValue('#tokPanel input[aria-label="Name"]'), 'Goblin', 'it fills the Add creatures row');
  await dm.keyboard.press('Escape');
  await run(dm, GOBLIN);
  await dm.evaluate(() => (document.getElementById('tokPanel').hidden = true));
  await barClick(dm, '#tokBtn');
  assert.ok(await until(() => dm.isVisible('#tokPanel .ctBoard[data-id="g1"]')), 'On the board, with the goblin');
  assert.match(await dm.textContent('#tokPanel .ctTab.on'), /On the board \(1\)/);
  await dm.click('#tokPanel .ctBoard [data-k="sheet"]');
  assert.ok(await until(() => dm.isVisible('#monSheet #monCard')), 'the goblin’s sheet in the right sidebar');
  assert.equal(await dm.isVisible('#tokPanel'), false, 'Creatures closed');
  // the top-bar buttons: TM1.25.3 (changed on purpose) always the theme colour (gold here); boxed while open
  const look = () => dm.$eval('#hudBtns [data-p="log"]', (b) => [getComputedStyle(b).color, getComputedStyle(b).borderColor]);
  const closed = await look();
  const accent = await dm.evaluate(() => { const i = document.createElement('i'); i.style.color = 'var(--accent)'; document.body.append(i); const c = getComputedStyle(i).color; i.remove(); return c; });
  assert.equal(closed[0], accent, 'the theme colour when closed: ' + closed);
  await dm.click('#hudBtns [data-p="log"]');
  assert.ok(await until(() => dm.isVisible('#plLog')), 'the Log');
  assert.ok(await until(async () => !(await dm.isVisible('#monSheet'))), 'the sheet closed when the Log opened');
  const open = await look();
  assert.notDeepEqual(open, closed, 'gold when open');
  await dm.close();
});

test('TM1.21.0 (F): Add NPC is a sidebar with On the board and Saved NPCs', async () => {
  const { dm } = await R.host();
  await barClick(dm, '#npcBtn');
  assert.ok(await until(() => dm.isVisible('#dnNpc.sideP')), 'a sidebar');
  assert.match(await dm.textContent('#dnNpc [data-tab].on'), /Saved NPCs/, 'opens on Saved NPCs with none on the board');
  await dm.fill('#npcNm', 'Guard Vell');
  await dm.click('#dnNpc [data-side="ally"]');
  await dm.click('#dnNpc [data-a="place"]');
  const v = await dm.locator('#view').boundingBox();
  await dm.mouse.click(v.x + v.width / 2, v.y + v.height / 2);
  assert.ok(await until(() => run(dm, 'return V.tokens.some((t) => t.nm === "Guard Vell" && t.npc)')), 'placed');
  await barClick(dm, '#npcBtn');
  assert.ok(await until(() => dm.isVisible('#dnNpc [data-tok]')), 'opens On the board now');
  assert.match(await dm.textContent('#dnNpc [data-tok]'), /Guard Vell[\s\S]*ally/);
  await dm.click('#dnNpc [data-a="clear"]');
  await dm.click('#dnNpc [data-a="clear"]');
  assert.ok(await until(() => run(dm, 'return !V.tokens.some((t) => t.npc)')), 'Remove NPCs on this level (asks once)');
  await dm.close();
});

test('TM1.21.0 (E): each tab’s + opens its own menu; a weapon item brings its attack and takes it away', async () => {
  const { dm } = await R.host();
  await run(dm, GOBLIN);
  await run(dm, 'await T.fx.dnd.startDmPlay(); await T.offered.actAs("g1")');
  assert.ok(await until(() => dm.isVisible('#dnBar')), 'the goblin’s bar');
  await dm.click('#dnBar .tab[data-k="a"]');
  await dm.click('#dnSlots .plus');
  assert.ok(await until(() => dm.isVisible('#dnAddA')), 'Add actions');
  assert.equal(await dm.textContent('#dnAddA .chips.main button.on'), 'Attacks');
  assert.equal(await dm.textContent('#dnAddA .chips.sub button.on'), 'Simple melee');
  assert.ok(await dm.isVisible('#dnAddA .row'), 'rows');
  await dm.click('#dnBar .tab[data-k="b"]');
  await dm.click('#dnSlots .plus');
  assert.ok(await until(() => dm.isVisible('#dnAddB')), 'Add bonus actions');
  assert.equal(await dm.isVisible('#dnAddA'), false, 'one menu at a time');
  assert.equal(await dm.textContent('#dnAddB .chips.main button.on'), 'Spells');
  assert.equal(await dm.textContent('#dnAddB .chips.sub button.on'), 'Cantrip');
  await dm.click('#dnBar .tab[data-k="i"]');
  await dm.click('#dnSlots .plus');
  assert.ok(await until(() => dm.isVisible('#dnAddI')), 'Add items');
  assert.equal(await dm.textContent('#dnAddI .chips.main button.on'), 'Potions');
  await dm.fill('#dnAddI input[type=search]', 'longsword');
  const row = '#dnAddI .row:has(.tx:text-is("Longsword")) button';
  assert.ok(await until(() => dm.isVisible(row)), 'the longsword');
  await dm.click(row);
  assert.ok(await until(() => run(dm, 'const g = t.tokById("g1"); return (g.gx || []).includes("Longsword") && (g.axw || []).length === 1 && (g.ax || []).includes(g.axw[0])')), 'its attack came with it');
  await dm.click(row);
  assert.ok(await until(() => run(dm, 'const g = t.tokById("g1"); return !(g.gx || []).includes("Longsword") && !(g.ax || []).length')), 'and went with it');
  await dm.close();
  assert.deepEqual(R.problems, []);
});

test('TM1.21.0 (J): the editor’s Start a map box has an Open map button', async () => {
  const page = await R.newPage('editor');
  await page.goto(R.server.url);
  await page.click('[data-page="editor"]');
  await page.waitForSelector('#newDlg:not([hidden])');
  assert.ok(await page.isVisible('#newDlg .btnrow #newOpenMap'), 'Open map beside Cancel');
  assert.equal(await page.locator('#newDlg .cards #newOpenMap').count(), 0, 'not a third card');
  await page.close();
});
