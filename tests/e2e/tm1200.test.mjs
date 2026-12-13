// TM1.20.0: players ask to join (Let in, Turn away, blocked on the third), Give item reaches only that player, the start
// page leaves the storage choice for the first save, the editor's Home button asks about unsaved changes, and the Armoury
// page with Try it in the Lab. Made-up data only.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { startRig, run, until } from '../helpers/remote-rig.mjs';
import { openEditor } from '../helpers/editor-page.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
let R;
before(async () => {
  assert.ok(existsSync(REPO + 'dist/version.json'), 'dist/ is missing: run "npm run build" first');
  R = await startRig();
});
after(async () => {
  await R?.stop();
});
const text = (page) => page.evaluate(() => document.body.textContent);

/** A player fills in the join form; resolves to the page (not waiting to be let in). */
async function ask(name, link, page = null) {
  page ||= await R.newPage(name);
  await page.goto('about:blank'); // the link differs only after #: a fresh load each time
  await page.goto(link);
  await page.click('#rpWho [data-who="name"]');
  await page.fill('#rpName', name);
  await page.click('#rpJoin');
  return page;
}

test('TM1.20.0 (A): a new player waits until the DM lets them in; reloads come back without asking', async () => {
  const { dm, link } = await R.host({ ask: true });
  const sam = await ask('Sam', link);
  assert.ok(await until(() => sam.evaluate(() => /Waiting for the DM to let you in/.test(document.getElementById('rpStat').textContent))), 'Sam waits');
  assert.ok(await until(() => dm.evaluate(() => /Sam wants to join/.test((document.querySelector('.joinAsk') || {}).textContent || ''))), 'the DM gets a card');
  await sam.waitForTimeout(600);
  assert.equal(await run(sam, 'return !!(V.loaded && V.tokens.length)'), false, 'nothing about the game reaches Sam yet');
  await dm.evaluate(() => [...document.querySelectorAll('.joinAsk button')].find((b) => b.textContent === 'Let in').click());
  assert.ok(await until(() => run(sam, 'return V.loaded && !!L.RPS.tok && V.tokens.length > 0')), 'Sam is in');
  assert.equal(await dm.locator('.joinAsk').count(), 0, 'the card has gone');
  await sam.reload();
  assert.ok(await until(() => run(sam, 'return V.loaded && !!L.RPS.tok')), 'back in after a reload');
  await sam.waitForTimeout(500);
  assert.equal(await dm.locator('.joinAsk').count(), 0, 'without asking again');
  await sam.close();
  await dm.close();
});

test('TM1.20.0 (A): Turn away ends the join; the third time blocks that browser, and Unblock lets it ask again', async () => {
  const { dm, link } = await R.host({ ask: true });
  const lee = await R.newPage('lee');
  for (let i = 1; i <= 3; i++) {
    await ask('Lee', link, lee);
    assert.ok(await until(() => dm.evaluate(() => !!document.querySelector('.joinAsk'))), `card ${i}`);
    await dm.evaluate(() => [...document.querySelectorAll('.joinAsk button')].find((b) => b.textContent === 'Turn away').click());
    assert.ok(await until(async () => /didn.t let you in/.test(await text(lee))), `Lee is told (${i})`);
  }
  assert.ok(await until(() => dm.evaluate(() => /Blocked \(1\)/.test((document.getElementById('rsGate') || {}).textContent || ''))), 'Blocked (1) in the remote panel');
  await ask('Lee again', link, lee);
  assert.ok(await until(async () => /didn.t let you in/.test(await text(lee))), 'turned away without asking');
  assert.equal(await dm.locator('.joinAsk').count(), 0, 'no card for a blocked browser');
  await dm.evaluate(() => [...document.querySelectorAll('#rsGate button')].find((b) => /Unblock/.test(b.textContent)).click());
  await ask('Lee', link, lee);
  assert.ok(await until(() => dm.evaluate(() => !!document.querySelector('.joinAsk'))), 'a card again after Unblock');
  await lee.close();
  await dm.close();
});

test('TM1.20.0 (E): Give item reaches only that player', async () => {
  const { dm, link } = await R.host();
  const sam = await R.join('Sam', link);
  const lia = await R.join('Lia', link);
  await run(dm, 'await T.fx.dnd.startDmPlay()');
  await run(dm, 'const tk = t.tokById(arg); t.showTokMenu(tk, 300, 300)', sam.tok);
  assert.ok(await until(() => dm.evaluate(() => !!document.querySelector('#tokMenu .dnGiveBtn'))), 'Give item… in the token menu');
  await dm.evaluate(() => document.querySelector('#tokMenu .dnGiveBtn').click()); // the Action bar may sit over the menu at this size
  await dm.waitForSelector('#dnGive:not([hidden])');
  await dm.fill('#dnGive input[type=search]', 'potion of healing');
  assert.ok(await until(() => dm.evaluate(() => !!document.querySelector('#dnGive button.g'))), 'the Armoury list');
  await dm.evaluate(() => document.querySelector('#dnGive button.g').click());
  assert.ok(await until(async () => /The DM has given you a Potion of Healing/.test(await text(sam.page))), 'Sam is told');
  await lia.page.waitForTimeout(500);
  assert.ok(!/The DM has given you/.test(await text(lia.page)), 'Lia is not');
  assert.ok(await run(dm, 'const tk = t.tokById(arg); return JSON.stringify(tk.gx || (tk.sh && tk.sh.gx) || []).includes("Potion of Healing")', sam.tok), 'Sam carries it');
  await sam.page.close();
  await lia.page.close();
  await dm.close();
});

test('TM1.20.0 (B, C): the start page leaves the choice for the first save and offers Download all', async () => {
  const page = await R.newPage('start');
  await page.goto(R.server.url + 'index.html');
  await page.waitForSelector('.store-line');
  await page.waitForTimeout(800);
  assert.equal(await page.locator('#libModal').count(), 0, 'no storage choice by itself');
  assert.match(await page.textContent('.store-line'), /not chosen yet/);
  assert.match(await text(page), /Never backed up/);
  assert.ok(await page.locator('a[href*="armoury"]').count(), 'the Armoury card');
  await page.close();
});

test('TM1.20.0 (B, D): the editor\'s first save asks where once; Home asks about unsaved changes', async () => {
  const { context, page, app } = await openEditor(R.browser, R.server.url);
  // two saves at once: one question
  await page.evaluate(async () => {
    const L = (await window.tmEditor).files.library;
    const one = (n) => L.askFirst().then(() => L.saveDocAt('custom/' + n + '.json', '{}', null, n)); // a Save button's way
    window.saves = Promise.allSettled([one('a'), one('b')]);
  });
  assert.ok(await until(() => page.evaluate(() => /Where should your things be saved/.test(document.body.textContent))), 'the first save asks');
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('#libModal')].length), 1, 'once');
  await page.evaluate(() => [...document.querySelectorAll('#libModal button')].find((b) => b.textContent === 'Not now').click());
  assert.deepEqual(await page.evaluate(async () => (await window.saves).map((r) => r.status)), ['fulfilled', 'fulfilled'], 'Not now: kept in this browser');
  // an edit, then Home
  await page.keyboard.press('b');
  await page.mouse.move(...await app.at(10.5, 10.5));
  await page.mouse.down();
  await page.mouse.move(...await app.at(13.5, 12.5), { steps: 4 });
  await page.mouse.up();
  await page.click('#homeBtn');
  assert.ok(await until(() => page.evaluate(() => /Save and go home/.test(document.body.textContent))), 'Home asks');
  assert.match(await text(page), /Go home without saving/);
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent === 'Go home without saving').click());
  await page.waitForURL(/index\.html|\/tm\/$/);
  await context.close();
});

test('TM1.20.0 (E): the Armoury page lists the SRD gear, copies an item to edit and tries it in the Lab', async () => {
  const page = await R.newPage('armoury');
  await page.goto(R.server.url + 'armoury.html');
  assert.ok(await until(() => page.evaluate(() => +document.body.dataset.armoury > 500)), 'the SRD Armoury');
  assert.ok(await page.locator('#homeBtn').count(), 'a Home button');
  await page.fill('input[type=search]', 'flame tongue');
  await page.click('.arRow');
  assert.match(await page.textContent('.arCard'), /Flame Tongue/);
  await page.click('text=Copy to edit');
  assert.ok(await until(() => page.evaluate(() => /\(yours\)/.test(document.querySelector('.arCol:nth-child(2) h3').textContent))), 'your own copy');
  await page.click('text=Try it');
  await page.waitForURL(/lab\.html\?try=1/);
  assert.ok(await until(() => page.evaluate(() => document.body.dataset.tried !== undefined), 60000), 'the Lab took it');
  await page.close();
});

// TM1.20.0 (F): a player's screen must not do more work than the DM's for the same 20 s pan and zoom (the test browser
// draws in software, so times mean nothing here; the work counts do). Layers and the tile worker forced on both.
const FAST = "try{localStorage.setItem('tm1:layers','1');localStorage.setItem('tm1:tileWorker','1');}catch(e){}";
const workOf = (s) => /(\d+) tiles started · (\d+) whole redraws · (\d+) pan margins/.exec(s).slice(1).map(Number);
test('TM1.20.0 (F): the player page does no more drawing work than the DM table in the Speed test', async () => {
  const { dm, link } = await R.host({ init: FAST });
  const bree = await R.join('Bree', link, { init: FAST });
  // the same start on both: the whole map in view (a player's view starts closer, around their token, which needs more
  // tiles for the same moves because none of the screen is off the map)
  for (const p of [dm, bree.page]) await run(p, 't.fit(); t.draw()');
  await dm.waitForTimeout(1500);
  await dm.evaluate(() => document.getElementById('speedRun').click());
  assert.ok(await until(() => dm.evaluate(() => /frames in the 20 s run/.test(document.getElementById('speedOut').textContent)), 90000), 'the DM result');
  const d = workOf(await dm.textContent('#speedOut'));
  await bree.page.click('#hudBtns [data-p="set"]'); // TM1.25.1: the Speed test is in Settings
  await bree.page.click('#hudSpeed');
  assert.ok(await until(() => bree.page.evaluate(() => /frames in the 20 s run/.test(document.getElementById('hudSpeedOut').textContent)), 90000), 'the player result');
  const p = workOf(await bree.page.textContent('#hudSpeedOut'));
  console.log(`speed test work, DM: ${d.join(' / ')}, player: ${p.join(' / ')} (tiles / whole redraws / pan margins)`);
  // room for timing: a few frames either way
  assert.ok(p[0] <= d[0] * 1.5 + 10, 'tiles: ' + p[0] + ' vs ' + d[0]);
  assert.ok(p[1] <= d[1] * 1.5 + 5, 'whole redraws: ' + p[1] + ' vs ' + d[1]);
  assert.ok(p[2] <= d[2] * 1.5 + 8, 'pan margins: ' + p[2] + ' vs ' + d[2]);
  await bree.page.close();
  await dm.close();
});
