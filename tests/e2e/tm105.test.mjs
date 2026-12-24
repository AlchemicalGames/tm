// TM1.0.5 (tm1/tm1.0.5-list.md): the start page's empty Editor and Table, the DM's chrome (traps on for the DM, no banner,
// the map name in the Map menu, the leaf, the round clock dial), the rendering fixes (the sky slides with the map, calm
// trees never redraw, rain falls straight down, flapping tents take the night's light), the sound defaults and Rise and
// fall, the size slider, a miss is blue, the attacker's reach, one dock for decisions, picking a target keeps who the DM
// acts as, a monster's save spell rolls its damage and pushes, the Creatures panel and Mage Armor's AC.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serveFolder } from '../../tools/serve.mjs';
import { BENCH } from '../../tools/perf-bench.mjs';
import { TEST_MAP_TEXT, openTable, tableSettled, barClick } from '../helpers/table-page.mjs';
import { startRig, run, until, sleep } from '../helpers/remote-rig.mjs';
import { readPdfFields } from '../../src/library/pdf-fields.js';
import { fromDdbFields } from '../../src/rules/character.js';
import { makePdf, BATTLE_MASTER } from '../helpers/ddb-pdf.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const FOREST = readFileSync(REPO + 'tests/fixtures/speed/forest-speed.json', 'utf8');
const FAST = "localStorage.setItem('tm1:layers', '1'); localStorage.setItem('tm1:tileWorker', '1');";
let server;
let browser;
let R;
let BRAKK;
before(async () => {
  assert.ok(existsSync(REPO + 'dist/version.json'), 'dist/ is missing: run "npm run build" first');
  server = await serveFolder(REPO + 'dist', { basePath: '/tm/' });
  browser = await chromium.launch();
  R = await startRig();
  BRAKK = fromDdbFields(await readPdfFields(makePdf(BATTLE_MASTER)));
});
after(async () => {
  await browser?.close();
  await server?.close();
  await R?.stop();
});
const quads = (page) => page.evaluate(() => {
  const c = window.tmTableNow.table.screenPicture(), g = c.getContext('2d'), W = c.width, H = c.height, out = [];
  for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const d = g.getImageData((x * W) / 2, (y * H) / 2, W / 2, H / 2).data;
    let s = 0;
    for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2];
    out.push(s / (d.length / 4) / 3);
  }
  return out;
});
async function forestAt(mood, setup = FAST) {
  const t = await openTable(browser, server.url, { setup });
  await t.page.evaluate(BENCH);
  const m = JSON.parse(FOREST);
  m.mood = { type: mood, strength: 1 };
  await t.page.evaluate(async (text) => {
    const mods = await window.tmTable;
    window.tmTableNow = mods;
    await mods.table.openMap(text, 'forest-speed.json');
  }, JSON.stringify(m));
  await t.page.evaluate(() => window.__settle());
  return t;
}

test('item 1: the start page’s plain Map editor and DM table cards open with no map; Continue opens the last one', async () => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await context.addInitScript("try{localStorage.setItem('tm1:welcomed','1');localStorage.setItem('tm1:store','\"browser\"')}catch(e){}");
  // TM1.16.0: a place to save is already chosen, so the home page's first-run card stays shut
  const page = await context.newPage();
  await page.goto(server.url + 'table.html');
  await page.waitForSelector('body[data-table="ready"]');
  await page.evaluate(async (text) => (await window.tmTable).table.openMap(text, 'table-test.json'), TEST_MAP_TEXT);
  await tableSettled(page);
  await page.evaluate(async () => (await window.tmTable).table.saveSession(true));
  await sleep(600);
  // TM1.22.0 (on purpose): Host as DM picks a campaign first (no campaigns: the new-campaign form); a campaign's card
  // Continue brings its last map back (tests/e2e/tm1220-campaigns.test.mjs). The table opened by itself still has its map.
  await page.goto(server.url);
  await page.click('[data-page="table"]');
  await page.waitForSelector('#cpName');
  await page.goto(server.url + 'table.html');
  await page.waitForSelector('body[data-table="ready"]');
  assert.ok(await until(() => page.evaluate(async () => (await window.tmTable).table.V.loaded)), 'the last map');
  // the Map editor card: the New / Open prompt over an empty map
  await page.goto(server.url);
  await page.click('[data-page="editor"]');
  await page.waitForSelector('#newDlg:not([hidden])');
  assert.equal((await page.textContent('#newT')).trim(), 'Start a map');
  assert.ok(await page.isVisible('#newOpenMap'), 'Open a map');
  await context.close();
});

test('items 2–5: traps on for the DM, no banner; the map name heads the Map menu; the leaf; the size slider in Settings', async () => {
  const { context, page, problems, app } = await openTable(browser, server.url, { seeded: false });
  await app.open();
  await tableSettled(page);
  assert.ok(await page.locator('#trapBtn.on').count(), 'T is on from the start');
  assert.equal(await page.locator('#dmPill').count(), 0, 'no red banner');
  assert.equal(await page.isVisible('#mapName'), false, 'no pill top-left');
  await page.click('#mapMenuBtn');
  assert.equal((await page.textContent('#mapMenu #mapName')).trim(), 'table-test', 'the name heads the Map menu');
  await page.keyboard.press('Escape');
  const leaf = await page.getAttribute('#gridPanel [data-gt="world"] svg path', 'd');
  assert.ok(leaf.startsWith('M5 19C5'), 'the World tab has the leaf');
  await barClick(page, '#gridSetBtn');
  assert.ok(await page.isVisible('#uiRange'), 'the size slider at the top of Look');
  await page.evaluate(() => {
    const r = document.getElementById('uiRange');
    r.value = '150';
    r.dispatchEvent(new Event('input', { bubbles: true }));
  });
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ui').trim()), '1.5');
  await page.click('#uiAuto');
  assert.equal(await page.evaluate(() => localStorage.getItem('tm1:ui')), '"auto"');
  assert.deepEqual(problems, []);
  await context.close();
});

test('items 7, 8: while panning a night map the weather’s sky slides with the map (each quarter as bright as at rest)', async () => {
  const { context, page, problems } = await forestAt('night');
  const r = await page.evaluate(async () => {
    const N = window.tmTableNow, T = N.table, cam = T.cam, W = N.fx.weather;
    N.scene.sceneVars.ANIM_ON = true;
    Object.assign(W.WX, { on: true, lock: true, tg: 'rain' });
    for (const k in W.WX.c) W.WX.c[k] = 0;
    W.WX.c.rain = 1;
    W.WX.wet = 1;
    await window.__phase('zoom', 1.6);
    await window.__settle();
    const x0 = cam.panX, y0 = cam.panY, out = [];
    for (let i = 1; i <= 30; i++) {
      cam.panX = x0 - i * 6;
      cam.panY = y0 - i * 3;
      T.viewChanged();
      T.drawNow();
      await new Promise((d) => setTimeout(d, 16));
      if (i % 10 === 0) out.push(i);
    }
    return out.length;
  });
  assert.equal(r, 3);
  const moving = await quads(page);
  await page.evaluate(async () => {
    window.tmTableNow.table.cam.panT = 0;
    await new Promise((d) => setTimeout(d, 400));
    window.tmTableNow.table.drawNow();
  });
  const rest = await quads(page);
  for (let i = 0; i < 4; i++) assert.ok(Math.abs(moving[i] - rest[i]) < 2.5, `quarter ${i}: ${moving[i].toFixed(1)} moving, ${rest[i].toFixed(1)} at rest`);
  assert.deepEqual(problems, []);
  await context.close();
});

test('item 10: with no wind and a still camera the trees’ picture is never made again (pixel for pixel the same a second later)', async () => {
  const { context, page, problems } = await forestAt('none');
  const r = await page.evaluate(async () => {
    const N = window.tmTableNow, T = N.table, W = N.fx.wind;
    N.fx.weather.WX.on = false;
    W.WD.lock = true;
    W.windSet(0, true);
    N.art.WIND.s = 0;
    for (let i = 0; i < 20; i++) {
      T.drawNow();
      await new Promise((d) => setTimeout(d, 50));
    }
    const S = W.SLY;
    const pic = () => (S.c ? S.c.getContext('2d').getImageData(0, 0, S.c.width, S.c.height).data.slice() : null);
    const a = pic(), t0 = S.t;
    await new Promise((d) => setTimeout(d, 1000));
    T.drawNow();
    const b = pic();
    let n = 0;
    if (a && b) for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++;
    return { made: !!a, again: S.t !== t0, n };
  });
  assert.ok(r.made, 'the trees in the sway set are on the live layer');
  assert.equal(r.again, false, 'not made again');
  assert.equal(r.n, 0, 'the same pixels');
  assert.deepEqual(problems, []);
  await context.close();
});

test('items 11, 9, 12, 13: rain falls straight down; a flapping tent takes the night’s light; quieter sounds and Rise and fall', async () => {
  const { context, page, problems, app } = await openTable(browser, server.url, { setup: FAST });
  const m = JSON.parse(TEST_MAP_TEXT);
  for (const o of m.objects) if (o.type === 'tent') Object.assign(o, { type: 'flaptent', rot: 30 });
  const tentAt = (mood) => page.evaluate(async ([text, md]) => {
    const T = (await window.tmTable).table;
    const map = JSON.parse(text);
    map.mood = { type: md, strength: 1 };
    await T.openMap(JSON.stringify(map), 'x.json');
    T.cam.zoom = 3;
    T.cam.panX = 640 - 1470 * 3;
    T.cam.panY = 400 - 390 * 3;
    T.viewChanged();
    T.cam.panT = 0;
    for (let i = 0; i < 30; i++) {
      T.drawNow();
      await new Promise((d) => setTimeout(d, 60));
    }
    const g = document.getElementById('laySlow').getContext('2d');
    const d = g.getImageData(500, 260, 280, 280).data;
    let s = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) (s += d[i] + d[i + 1] + d[i + 2], n++);
    return n ? s / n / 3 : -1;
  }, [JSON.stringify(m), mood]);
  await app.open();
  const day = await tentAt('none');
  const night = await tentAt('night');
  assert.ok(day > 0 && night > 0, 'the tent is on the slow layer');
  assert.ok(night < day - 25, `the tent is darker at night (${night.toFixed(0)} against ${day.toFixed(0)})`);
  // rain: a strong wind blowing across, and the drops still fall straight down
  const rain = await page.evaluate(async () => {
    const N = window.tmTableNow, W = N.fx.weather;
    N.scene.sceneVars.ANIM_ON = true;
    N.fx.wind.windSet(4, true);
    N.art.WIND.s = 0.75;
    N.art.WIND.a = 0;
    Object.assign(W.WX, { on: true, lock: true, tg: 'rain' });
    for (const k in W.WX.c) W.WX.c[k] = 0;
    W.WX.c.rain = 1;
    for (let i = 0; i < 10; i++) {
      N.table.drawNow();
      await new Promise((d) => setTimeout(d, 40));
    }
    // a drop lives under half a second and starts again somewhere else: follow all of them, and count those still falling
    const was = W.WXP.map((p) => ({ p, x: p.x, y: p.y, age: p.age }));
    N.table.drawNow();
    await new Promise((d) => setTimeout(d, 40));
    N.table.drawNow();
    const falling = was.filter((q) => q.p.age > q.age);
    return { n: falling.length, side: Math.max(...falling.map((q) => Math.abs(q.p.x - q.x))), down: Math.min(...falling.map((q) => q.p.y - q.y)) };
  });
  assert.ok(rain.n > 0, 'it rains');
  assert.ok(rain.side < 1e-6 && rain.down > 0, `straight down (${JSON.stringify(rain)})`);
  // sounds
  const snd = await page.evaluate(async () => {
    const T = (await window.tmTable).table;
    const d = T.SND_DEF();
    const w = [];
    for (let t = 0; t < 120; t += 0.5) w.push(T.sndWaveAt('water', t), T.sndWaveAt('creatures', t));
    return { water: d.water.v, fire: d.fire.v, wind: d.wind.v, wave: d.wave.on, lo: Math.min(...w), hi: Math.max(...w), apart: T.sndWaveAt('water', 30) !== T.sndWaveAt('creatures', 30) };
  });
  assert.equal(snd.water, 0.2);
  assert.equal(snd.fire, 0.1);
  assert.equal(snd.wind, 0.25);
  assert.equal(snd.wave, true, 'Rise and fall is on by default');
  assert.ok(snd.lo >= 0.5 && snd.hi <= 1, `between half and all of the slider (${snd.lo}–${snd.hi})`);
  assert.ok(snd.apart, 'each channel on its own timing');
  await barClick(page, '#gridSetBtn');
  await page.click('#gridPanel [data-gt="snd"]');
  assert.ok(await page.isChecked('#sndWave'), 'the Rise and fall tick');
  assert.deepEqual(problems, []);
  await context.close();
});

test('items 6, 14, 19, 22: the round dial before the word; the Creatures panel; the size slider in Tools; the decisions dock', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Brakk', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', BRAKK);
  assert.ok(await until(() => page.isVisible('#dnBar')));
  // the clock chip: a round dial, then the word
  assert.ok(await until(() => page.evaluate(() => {
    const c = document.querySelector('#plClock');
    return !!c && c.firstElementChild && c.firstElementChild.matches('svg.dial') && !!c.querySelector('svg.dial circle');
  })), 'the round dial comes first');
  // the size slider (players too; TM1.25.1, changed on purpose: at the top of Settings)
  await page.click('#hudBtns [data-p="set"]');
  assert.ok(await page.isVisible('#hudUi'), 'the slider at the top of Settings');
  await page.evaluate(() => {
    const r = document.getElementById('hudUi');
    r.value = '125';
    r.dispatchEvent(new Event('input', { bubbles: true }));
  });
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ui').trim()), '1.25');
  await page.click('#hudUiAuto');
  // the Creatures panel: the switch, size letters, the count on the button and the creatures on this level
  await barClick(dm, '#tokBtn');
  // TM1.17.0 (changed on purpose): Game → Add Creatures opens the monsters' part (Load Party is its own menu item)
  assert.ok(await until(() => dm.isVisible('#tokPanel .ctMon'))); // TM1.25.2: the title is the shell's
  await dm.fill('#tokPanel input[aria-label="Name"]', 'gobl');
  assert.ok(await until(() => dm.isVisible('#tokPanel .ctHit')), 'the monster search');
  assert.match(await dm.textContent('#tokPanel .ctHit'), /Goblin.*CR 1\/4 · AC 15 · 7 HP/);
  await dm.click('#tokPanel .ctHit');
  await dm.fill('#tokPanel input[aria-label="How many"]', '3');
  assert.equal((await dm.textContent('#ctPlace')).trim(), 'Place 3 goblins');
  assert.equal(await dm.locator('#tokPanel .ctSz .chip').count(), 6, 'T S M L H G');
  assert.ok(await dm.isVisible('#tokPanel .ctSz .chip.on[data-z="S"]'), 'a goblin is Small');
  assert.ok(await dm.isVisible('#tokPanel .ctHid') && await dm.isVisible('#tokPanel .ctRoll'), 'Hidden and Roll HP as icons');
  await dm.keyboard.press('Escape');
  // the dock: a save round sits in it — TM1.0.6 moved the dock on purpose: left, above the dice panel and below the clock
  await run(dm, 'const m = await T.fx.dnd.dmPlayNow(); m.startSave({ targets: [arg], a: "dex", dc: 13, why: "Test: a save" })', tok);
  assert.ok(await until(() => dm.evaluate(() => !!document.querySelector('#plDock > #dnSaves .round'))), 'the save round is in the dock');
  await dm.waitForTimeout(700); // place() runs every 500 ms
  const [dock, stack, clock] = await dm.evaluate(() => {
    const r = (id) => { const e = document.getElementById(id); return e && e.getClientRects().length ? e.getBoundingClientRect() : null; };
    const d = r('plDock');
    const s = r('plStack');
    const c = r('hudClock');
    return [{ l: d.left, b: d.bottom, t: d.top }, s && { l: s.left, t: s.top }, c && { b: c.bottom }];
  });
  if (stack) assert.ok(dock.b <= stack.t + 1 && Math.abs(dock.l - stack.l) < 40, 'on the left, above the dice panel');
  if (clock) assert.ok(dock.t >= clock.b - 1, 'below the clock');
  await dm.close();
  await page.close();
});

test('items 23, 24: acting as a goblin, a click on the target keeps "Acting as"; a monster’s save spell rolls its damage and pushes', async () => {
  const { dm, link } = await R.host();
  const { page, tok } = await R.join('Brakk', link);
  await run(page, 'L.rpSend({ t: "char", c: arg })', BRAKK);
  assert.ok(await until(() => run(dm, 'return !!t.tokById(arg).ch', tok)));
  await run(dm, 'const me = t.tokById(arg); V.tokens.push({ id: "g1", k: "m", nm: "Goblin 1", mon: "goblin", sz: 1, col: null, cond: [], hide: false, lv: S.cur, x: me.x + 60, y: me.y, hp: 7, hpMax: 7 }); t.tokChanged(); await t.srdLoad();', tok);
  const at = (id) => dm.evaluate((x) => {
    const T = window.tmTableNow.table, t = T.tokById(x), r = T.view.getBoundingClientRect();
    return [r.left + t.x * T.cam.zoom + T.cam.panX, r.top + t.y * T.cam.zoom + T.cam.panY];
  }, id);
  const acting = async () => /Acting as: Goblin 1/.test((await dm.textContent('#dnActAs').catch(() => '')) || '');
  for (let i = 0; i < 3 && !(await acting()); i++) { // setup: act as the goblin (a busy test machine can miss the first click)
    const [gx, gy] = await at('g1');
    await dm.mouse.click(gx, gy);
    await until(acting, 4000);
  }
  assert.ok(await acting(), 'acting as the goblin');
  assert.ok(await until(() => dm.isVisible('#dnSlots .aslot[aria-label="Scimitar"]')));
  await dm.click('#dnSlots .aslot[aria-label="Scimitar"]');
  const [px, py] = await at(tok);
  await dm.mouse.move(px, py);
  await dm.mouse.click(px, py);
  await sleep(600);
  assert.match(await dm.textContent('#dnActAs'), /Acting as: Goblin 1/, 'still the goblin after picking the target');
  // a monster's Thunderwave (the save panel's own Roll damage, then the push)
  const was = await run(dm, 'const b = t.tokById(arg); return { hp: t.tokById("g1").hp, x: t.tokById("g1").x, bx: b.x }', tok);
  await run(dm, 'const m = await T.fx.dnd.dmPlayNow(); m.startSave({ targets: ["g1"], a: "con", dc: 30, why: "Brakk: Thunderwave", half: true, from: arg, spellDmg: true, spec: { dice: [8, 8], bonus: 0, type: "thunder" }, push: { from: arg, sq: 2 } })', tok);
  assert.ok(await until(() => dm.isVisible('#dnSaves [data-do="rolldmg"]')), 'Roll damage on the panel');
  await dm.click('#dnSaves [data-do="roll"]');
  assert.ok(await until(() => run(dm, 'return t.tokById("g1").x !== arg', was.x)), 'pushed away on the failed save');
  const pushed = await run(dm, 'return t.tokById("g1").x');
  assert.ok(Math.abs(pushed - was.x) <= 120 + 1 && (pushed - was.bx) > (was.x - was.bx), 'away from the caster, up to 10 ft');
  await dm.click('#dnSaves [data-do="rolldmg"]');
  assert.ok(await until(() => run(dm, 'return t.tokById("g1").hp < 7')), 'the damage went on');
  await dm.close();
  await page.close();
});
