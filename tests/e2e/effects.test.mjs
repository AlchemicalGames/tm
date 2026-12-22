// TM0.6 browser tests: the effects run as plug-ins (wind, weather, wildlife, animated stamps, ambience) on the pages
// they belong to; wind, weather and wildlife give the same state as v63 frame by frame with the clock held
// (tests/golden/v63/effects-steps.json, recorded with `node tools/golden-v63.mjs effects <v63>`); and the v63 bug
// not copied: a moving token scares animals more than a standing one. Run `npm run build` first.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serveFolder } from '../../tools/serve.mjs';
import { EFFECTS_CONFIGS, EFFECTS_INIT, EFFECTS_VIEWPORT, playEffects, tm1Names } from '../helpers/effects-lockstep.mjs';
import { TEST_MAP_TEXT, openTable } from '../helpers/table-page.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const GOLDEN = JSON.parse(readFileSync(REPO + 'tests/golden/v63/effects-steps.json', 'utf8'));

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

test('the effects are plug-ins: all five on the DM table and a player\'s page (and TM0.8\'s play, TM0.9\'s dnd), no ambience on the TV (it never plays sound)', async () => {
  const names = {};
  for (const which of ['table', 'tv', 'play']) {
    const { context, page, problems } = await openTable(browser, server.url, { page: which });
    names[which] = await page.evaluate(() => Object.keys(window.tmTableNow.plugins));
    assert.deepEqual(problems, [], which);
    await context.close();
  }
  // TM0.8: play (turns, clock, dice, log) runs on the DM table and players' pages, never on the in-person TV
  // TM0.9: dnd (rules library, monster card rolls, characters) likewise: the DM table and players' pages only
  assert.deepEqual(names.table, ['wind', 'weather', 'wildlife', 'animated', 'ambience', 'play', 'dnd']);
  assert.deepEqual(names.tv, ['wind', 'weather', 'wildlife', 'animated']);
  assert.deepEqual(names.play, ['wind', 'weather', 'wildlife', 'animated', 'ambience', 'play', 'dnd']);
});

for (const cfg of EFFECTS_CONFIGS) {
  test(`effects side by side with v63: ${cfg.name}, ${cfg.steps} frames with the clock held`, async () => {
    const expected = GOLDEN.configs[cfg.name];
    assert.equal(expected.length, cfg.steps, 'golden recorded for this many frames');
    const context = await browser.newContext({ viewport: EFFECTS_VIEWPORT, deviceScaleFactor: 1 });
    await context.clock.install();
    await context.addInitScript(EFFECTS_INIT);
    const page = await context.newPage();
    const problems = [];
    page.on('pageerror', (error) => problems.push(String(error)));
    await page.goto(server.url + 'table.html');
    await page.waitForSelector('body[data-table="ready"]');
    const states = await playEffects(context, page, tm1Names(page), TEST_MAP_TEXT, cfg, false);
    await context.close();
    states.forEach((state, i) => {
      if (state === expected[i]) return;
      const a = JSON.parse(expected[i]), b = JSON.parse(state);
      // TM1.0.5 (on purpose, item 11): rain falls straight down whatever the wind, so where drops land (and splash) differs
      const keys = Object.keys(a).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]) && !(k === 'particles' && /rain/.test(cfg.name)));
      if (!keys.length) return;
      assert.fail(`frame ${i + 1}: ${keys.join(', ')} differ from v63\n v63 ${JSON.stringify(keys.map((k) => a[k])).slice(0, 400)}\n tm1 ${JSON.stringify(keys.map((k) => b[k])).slice(0, 400)}`);
    });
    const last = JSON.parse(states.at(-1));
    assert.ok(last.animals.length > 5, 'there are animals on the test map');
    assert.ok(last.particles.some((n) => n > 0), 'rain or snow is falling');
    assert.deepEqual(problems, []);
  });
}

test('a moving token scares animals more than one standing still (the scaring line v63 lost to a comment)', async () => {
  const { context, page } = await openTable(browser, server.url);
  const result = await page.evaluate(async (text) => {
    const T = window.tmTableNow;
    const { WL, wlSources } = T.fx.wildlife;
    T.table.openMap(text, 'table-test.json');
    const V = T.table.V;
    V.tokens.push({ id: 'p1', k: 'p', nm: 'Aria', sz: 1, col: null, cond: [], hide: false, lv: 0, x: 390, y: 630 });
    WL.mouse = null;
    const now = performance.now() + 10000;
    const first = wlSources(now).map((s) => s.m); // first sight: standing
    const still = wlSources(now + 500).map((s) => s.m);
    V.tokens[V.tokens.length - 1].x += 60; // the token moves a square (noticed from the next frame on)
    wlSources(now + 600);
    const moved = wlSources(now + 700).map((s) => s.m);
    const later = wlSources(now + 2200).map((s) => s.m); // 1.5 s after the move it counts as standing again
    return { first, still, moved, later };
  }, TEST_MAP_TEXT);
  await context.close();
  assert.deepEqual(result.first, [0.8]);
  assert.deepEqual(result.still, [0.8]);
  assert.deepEqual(result.moved, [1.6], 'v63 never noticed the move (0.8)');
  assert.deepEqual(result.later, [0.8]);
});

// W no longer toggles wildlife: the switch is in Settings → World (tm1382 checks W does nothing)
test('the effects\' keys reach their plug-ins: N wind, Shift+3 forces wind 3, K lock, Y weather, B ambience', async () => {
  const { context, page, app } = await openTable(browser, server.url);
  await app.open();
  await app.settled();
  const read = () => page.evaluate(() => {
    const F = window.tmTableNow.fx;
    return { wl: F.wildlife.WL.on, wind: F.wind.WD.on, lvl: F.wind.WD.lvl, lock: F.wind.WD.lock, wx: F.weather.WX.on, amb: window.tmTableNow.table.snd.SND.amb.on };
  });
  const start = await read();
  await page.mouse.move(400, 400);
  await page.keyboard.press('n');
  await page.keyboard.press('y');
  const toggled = await read();
  assert.equal(toggled.wind, !start.wind);
  assert.equal(toggled.wx, !start.wx);
  await page.keyboard.press('n');
  await page.keyboard.press('Shift+Digit3');
  const forced = await read();
  assert.equal(forced.lvl, 3);
  assert.equal(forced.lock, true);
  await page.keyboard.press('k');
  assert.equal((await read()).lock, false);
  // B: sounds are off until a click turns them on, so B says so and leaves the ambience setting alone
  const sfx = await page.evaluate(() => window.tmTableNow.table.snd.SFX_ON);
  await page.keyboard.press('b');
  const end = await read();
  if (sfx) assert.equal(end.amb, !start.amb);
  else assert.equal(end.amb, start.amb);
  const toasts = await page.evaluate(() => window.__toasts.join(' | '));
  assert.match(toasts, /Wind forced to 3/);
  await context.close();
});
