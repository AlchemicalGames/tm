// The look tests: TM1 draws every stamp, every ground texture and whole maps, and each picture is compared
// with the one recorded from the frozen v63 app (tests/golden/v63/pictures, written by tools/golden-v63.mjs).
// At most 1% of the pixels of any picture may differ.
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { serveFolder } from '../../tools/serve.mjs';
import { FONT_URL_PATH, USE_FIXED_FONT } from '../helpers/fixed-font.mjs';
import { MAP_CASES, MAP_PICTURE, MAX_DIFFERENT, SPRITE_LIMITS } from '../helpers/picture-cases.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const GOLDEN = join(REPO, 'tests/golden/v63/pictures');
const FIXTURES = join(REPO, 'tests/fixtures/maps');

let folder;
let server;
let browser;
let page;
const problems = [];

before(async () => {
  folder = await mkdtemp(join(tmpdir(), 'tm-pictures-'));
  await build({
    entryPoints: [join(REPO, 'tests/helpers/picture-page.js')], bundle: true, format: 'iife', globalName: 'TMTest',
    outfile: join(folder, 'page.js'), target: 'es2022', logLevel: 'error',
  });
  await writeFile(join(folder, 'index.html'), '<!doctype html><meta charset="utf-8"><title>pictures</title><script src="./page.js"></script>');
  server = await serveFolder(folder);
  browser = await chromium.launch();
  page = await browser.newPage();
  page.on('console', (message) => { if (message.type() === 'error') problems.push(message.text()); });
  page.on('pageerror', (error) => problems.push(String(error)));
  await page.route('**/golden/*', async (route) => {
    const name = new URL(route.request().url()).pathname.split('/').pop();
    await route.fulfill({ body: await readFile(join(GOLDEN, name)), contentType: 'image/webp' });
  });
  await page.route('**' + FONT_URL_PATH, async (route) => {
    await route.fulfill({ body: await readFile(join(REPO, 'tests/fonts/DejaVuSans.ttf')), contentType: 'font/ttf' });
  });
  await page.goto(server.url);
  await page.waitForFunction(() => typeof window.TMTest === 'object');
  await page.evaluate(USE_FIXED_FONT);
});

after(async () => {
  await browser?.close();
  await server?.close();
  if (folder) await rm(folder, { recursive: true, force: true });
});

const percent = (share) => (share * 100).toFixed(2) + '%';
const limitFor = (name) => SPRITE_LIMITS[name.split('#')[0]] ?? MAX_DIFFERENT;
const worstOf = (results) => results.filter((r) => r.share > limitFor(r.name)).sort((a, b) => b.share - a.share)
  .slice(0, 10).map((r) => `${r.name} ${percent(r.share)}${r.size ? ' (' + r.size + ')' : ''}`);

test('every stamp, in every variant and season, matches v63', async () => {
  const golden = JSON.parse(await readFile(join(GOLDEN, 'index.json'), 'utf8'));
  const expected = await page.evaluate(() => window.TMTest.expectedSpriteNames());
  const recorded = golden.sprites.map((s) => `${s.key}#${s.v}~${s.sk}|${s.jl}`);
  assert.deepEqual([...expected].sort(), [...recorded].sort(), 'the recorded sprites are exactly the ones the registry has');
  assert.ok(recorded.length > 1700);
  const urls = Array.from({ length: golden.spriteSheets }, (_, i) => `./golden/sprites-${i}.webp`);
  const results = await page.evaluate(([index, sheetUrls]) => window.TMTest.compareSprites(index, sheetUrls), [golden.sprites, urls]);
  assert.equal(results.length, recorded.length);
  assert.deepEqual(worstOf(results), [], 'sprites that differ from v63 by more than 1%');
});

test('TM1.18.1: the graveyard stamps TM1 added draw something in every variant', async () => {
  const results = await page.evaluate(() => window.TMTest.tm1SpriteFill());
  assert.ok(results.length >= 21, 'six stamps, 21 variants');
  const empty = results.filter((r) => !(r.share > 0.05) || !r.w || !r.h).map((r) => r.name + ' ' + percent(r.share));
  assert.deepEqual(empty, [], 'variants that drew (almost) nothing');
});

test('every ground texture, in every season, matches v63', async () => {
  const index = JSON.parse(await readFile(join(GOLDEN, 'index.json'), 'utf8')).grounds;
  assert.ok(index.filter((entry) => entry.season === 'summer').length >= 57, '51 grounds and 6 meeting-point textures');
  const results = await page.evaluate(([entries, url]) => window.TMTest.compareGrounds(entries, url), [index, './golden/grounds.webp']);
  assert.deepEqual(worstOf(results), [], 'ground textures that differ from v63 by more than 1%');
});

for (const mapCase of MAP_CASES) {
  test(`the whole-map picture "${mapCase.name}" matches v63`, async () => {
    const text = await readFile(join(FIXTURES, mapCase.file), 'utf8');
    const result = await page.evaluate(([mapText, theCase, size, url]) => window.TMTest.compareMap(mapText, theCase, size, url),
      [text, mapCase, MAP_PICTURE, `./golden/map-${mapCase.name}.webp`]);
    console.log(`# ${mapCase.name}: ${percent(result.share)} differ`);
    assert.ok(result.share <= MAX_DIFFERENT, `${percent(result.share)} of the pixels differ from v63 (limit 1%)`);
  });
}

test('tiles add up to the same picture as one whole drawing', async () => {
  const text = await readFile(join(FIXTURES, 'grounds.json'), 'utf8');
  const result = await page.evaluate((mapText) => window.TMTest.compareTilesWithWhole(mapText, 40), text);
  assert.ok(result.tiles >= 12);
  assert.ok(result.share <= 0.002, `${percent(result.share)} of the pixels differ between tiles and the whole drawing`);
});

test('no errors were reported while drawing', () => {
  assert.deepEqual(problems, []);
});
