// Records reference results ("goldens") from the frozen v63 page, and checks TM1 output against v63.
//
// The v63 page itself is never changed and is not kept in this repo. This script works on a
// temporary copy with a test hook added, loaded in a headless browser.
//
//   node tools/golden-v63.mjs catalog   <v63.html>                 writes the stamp/terrain catalog the registry is tested against
//   node tools/golden-v63.mjs pictures  <v63.html>                 writes v63's stamp sheets, ground textures and map pictures
//   node tools/golden-v63.mjs editor    <v63.html>                 plays the scripted editing sessions into v63's editor and records the results
//   node tools/golden-v63.mjs table     <v63.html>                 plays the scripted DM-table sessions into v63's viewer and records the results
//   node tools/golden-v63.mjs game      <v63.html>                 TM0.5: saves a game in v63's viewer (tests/fixtures/games/table-test.game.json); run before "table"
//   node tools/golden-v63.mjs effects   <v63.html>                 TM0.6: wind, weather and wildlife on the test map, frame by frame with the clock held
//   node tools/golden-v63.mjs roundtrip <v63.html> <maps> <out>    v63 load -> save of every map in <maps>
//   node tools/golden-v63.mjs reopen    <v63.html> <saves> <gold>  v63 opens TM1 saves; must match <gold>
//
// Pictures are kept as lossless WebP under tests/golden/v63/pictures/ (see tests/helpers/picture-cases.mjs).
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serveFolder } from './serve.mjs';
import { canonicalMapText } from '../tests/helpers/canonical.mjs';
import {
  GROUND_CROP, GROUNDS_PER_ROW, MAP_CASES, MAP_PICTURE, SHEET_MAX_HEIGHT, SHEET_WIDTH, SPRITE_RES, applyChange, spriteCasesFor,
} from '../tests/helpers/picture-cases.mjs';
import { FONT_URL_PATH, USE_FIXED_FONT } from '../tests/helpers/fixed-font.mjs';
import { SEEDED_RANDOM, SESSIONS, VIEWPORT, playSession } from '../tests/helpers/editor-sessions.mjs';
import * as TABLE from '../tests/helpers/table-sessions.mjs';
import { EFFECTS_CONFIGS, EFFECTS_INIT, EFFECTS_VIEWPORT, playEffects } from '../tests/helpers/effects-lockstep.mjs';

const REPO = resolve(fileURLToPath(import.meta.url), '../..');
const EDITOR_HOOK_AT = 'function runEditor(){\n';
const VIEWER_HOOK_AT = 'function runViewer(){\n';

/** Open a hooked copy of the v63 page; `run(page)` gets a page whose editor (or viewer) can be driven. */
async function withV63(v63Path, mode, run, { viewport, initScript } = {}) {
  const source = await readFile(v63Path, 'utf8');
  if (!source.includes(EDITOR_HOOK_AT) || !source.includes(VIEWER_HOOK_AT)) {
    throw new Error('This does not look like the v63 page (hook points not found).');
  }
  const hooked = source
    .replace(EDITOR_HOOK_AT, EDITOR_HOOK_AT + 'window.__E=s=>eval(s);')
    .replace(VIEWER_HOOK_AT, VIEWER_HOOK_AT + 'window.__V=s=>eval(s);');
  const folder = await mkdtemp(join(tmpdir(), 'v63-golden-'));
  await writeFile(join(folder, 'index.html'), hooked);
  const server = await serveFolder(folder);
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext(viewport ? { viewport, deviceScaleFactor: 1 } : {});
    if (initScript) await context.addInitScript(initScript);
    const page = await context.newPage();
    const hook = mode === 'viewer' ? '__V' : '__E';
    await page.goto(server.url + (mode === 'viewer' ? '#viewer' : ''));
    await page.waitForFunction((name) => typeof window[name] === 'function', hook);
    return await run(page, hook);
  } finally {
    await browser.close();
    await server.close();
    await rm(folder, { recursive: true, force: true });
  }
}

const READ_CATALOG = `(() => {
  const stamps = Object.keys(STAMPS).map((key) => {
    const d = STAMPS[key], probe = { type: key };
    const flags = [];
    for (const f of ['dm', 'wall', 'roof', 'shelter', 'anim', 'legacy', 'top']) if (d[f]) flags.push(f);
    if (isLink(probe)) flags.push('link');
    if (SECRET_DOORS.has(key)) flags.push('secretDoor');
    return { key, name: d.name || key, cat: d.cat || '', w: d.w, h: d.h, variants: d.nv || 3, flags, hideable: hidOK(probe) };
  });
  const terrains = Object.keys(TERRAIN).map((key) => ({ key, name: TERRAIN[key].name || key }));
  return JSON.stringify({ stamps, terrains, moods: Object.keys(MOODS), flameMigration: FLAME_MIG, levelRange: [LV_MIN, LV_MAX] });
})()`;

async function readCatalog(v63Path, mode) {
  return withV63(v63Path, mode, async (page, hook) =>
    JSON.parse(await page.evaluate(([name, code]) => window[name](code), [hook, READ_CATALOG])));
}

async function commandCatalog(v63Path) {
  const editor = await readCatalog(v63Path, 'editor');
  const viewer = await readCatalog(v63Path, 'viewer');
  // The viewer adds internal drawing states such as "door~open"; those are never stamp types in a map.
  const stampList = (catalog) => JSON.stringify(catalog.stamps.filter((s) => !s.key.includes('~'))
    .map((s) => [s.key, s.variants, s.hideable]).sort());
  const sameStamps = stampList(editor) === stampList(viewer);
  const sameTerrains = JSON.stringify(editor.terrains.map((t) => t.key)) === JSON.stringify(viewer.terrains.map((t) => t.key));
  if (!sameStamps || !sameTerrains) {
    console.warn('WARNING: the v63 editor and viewer disagree on stamps or terrains; using the editor list.');
  }
  const goldenDir = join(REPO, 'tests/golden/v63');
  await mkdir(goldenDir, { recursive: true });
  await writeFile(join(goldenDir, 'catalog.json'), JSON.stringify(editor, null, 1) + '\n');

  console.log(`catalog: ${editor.stamps.length} stamps, ${editor.terrains.length} terrains, ${editor.moods.length} moods`
    + ` (editor and viewer ${sameStamps && sameTerrains ? 'agree' : 'DISAGREE'})`);
}

/** v63 opens each text the way its Open dialog does, then saves it. Returns [{name, text?, error?}]. */
async function v63LoadSave(v63Path, files) {
  return withV63(v63Path, 'editor', async (page) => {
    const results = [];
    for (const file of files) {
      const outcome = await page.evaluate((text) => {
        try {
          const data = JSON.parse(text);
          if (!data || !Array.isArray(data.objects)) return { error: 'That map couldn’t be read' };
          window.__tmGoldenMap = data;
          window.__E('load(window.__tmGoldenMap)');
          return { text: window.__E('mapJson()') };
        } catch (error) {
          return { error: String(error && error.message || error) };
        }
      }, file.text);
      results.push({ name: file.name, ...outcome });
    }
    return results;
  });
}

async function readJsonFolder(folder) {
  const names = (await readdir(folder)).filter((name) => name.endsWith('.json')).sort();
  return Promise.all(names.map(async (name) => ({ name, text: await readFile(join(folder, name), 'utf8') })));
}

async function commandRoundtrip(v63Path, mapsDir, outDir) {
  const files = await readJsonFolder(mapsDir);
  await mkdir(outDir, { recursive: true });
  const results = await v63LoadSave(v63Path, files);
  for (const result of results) {
    const body = result.error ? JSON.stringify({ error: result.error }) + '\n' : result.text;
    await writeFile(join(outDir, result.name), body);
  }
  console.log(`roundtrip: ${results.length} maps through v63 -> ${outDir}`
    + ` (${results.filter((r) => r.error).length} refused by v63)`);
}

async function commandReopen(v63Path, savesDir, goldenDir) {
  const files = await readJsonFolder(savesDir);
  const results = await v63LoadSave(v63Path, files);
  let failures = 0;
  for (const result of results) {
    const golden = await readFile(join(goldenDir, basename(result.name)), 'utf8');
    const same = !result.error && canonicalMapText(result.text) === canonicalMapText(golden);
    if (!same) failures++;
    console.log(`${same ? 'ok  ' : 'FAIL'} v63 reopens TM1 save: ${result.name}${result.error ? ' (' + result.error + ')' : ''}`);
  }
  console.log(`reopen: ${results.length - failures}/${results.length} TM1 saves open in v63 with the same result`);
  if (failures) process.exitCode = 1;
}

// ---- pictures ---------------------------------------------------------------------------------------

const dataUrlBytes = (url) => Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');

/** Runs in the v63 page: draw every sprite case and pack them onto sheets. */
const RECORD_SPRITES = `(async ({ cases, res, sheetWidth, sheetMaxHeight }) => {
  const made = cases.map((c) => ({ ...c, canvas: sprite(c.key, res, c.v, c.sk, c.jl).c }));
  const order = made.map((m, i) => i).sort((a, b) => made[b].canvas.height - made[a].canvas.height);
  const sheets = []; let sheet = null, x = 0, y = 0, shelf = 0;
  const open = () => { sheet = document.createElement('canvas'); sheet.width = sheetWidth; sheet.height = sheetMaxHeight; sheets.push({ canvas: sheet, used: 0 }); x = y = shelf = 0; };
  open();
  for (const i of order) { const m = made[i], w = m.canvas.width, h = m.canvas.height;
    if (x + w > sheetWidth) { x = 0; y += shelf; shelf = 0; }
    if (y + h > sheetMaxHeight) open();
    sheet.getContext('2d').drawImage(m.canvas, x, y); Object.assign(m, { sheet: sheets.length - 1, x, y, w, h });
    x += w; shelf = Math.max(shelf, h); sheets.at(-1).used = Math.max(sheets.at(-1).used, y + h); }
  const urls = sheets.map((s) => { const c = document.createElement('canvas'); c.width = sheetWidth; c.height = s.used; c.getContext('2d').drawImage(s.canvas, 0, 0); return c.toDataURL('image/webp', 1); });
  return { index: made.map(({ key, v, sk, jl, sheet, x, y, w, h }) => ({ key, v, sk, jl, sheet, x, y, w, h })), urls };
})`;

const RECORD_GROUNDS = `(({ crop, perRow }) => {
  const index = []; for (const key of Object.keys(TEX)) { index.push({ key, season: 'summer' }); if (SEASON_T.has(key)) for (const season of ['spring', 'autumn', 'winter']) index.push({ key, season }); }
  const c = document.createElement('canvas'); c.width = perRow * crop; c.height = Math.ceil(index.length / perRow) * crop; const g = c.getContext('2d'); const was = state.season;
  index.forEach((e, i) => { state.season = e.season; g.drawImage(e.season === 'summer' ? TEX[e.key] : texFor(e.key), 0, 0, crop, crop, (i % perRow) * crop, Math.floor(i / perRow) * crop, crop, crop); });
  state.season = was; return { index, url: c.toDataURL('image/webp', 1) };
})`;

/** v63 builds a quick rough picture of the level below on big maps and when its editor bitmap is ready; record the proper one. */
const PROPER_BELOW_PICTURE = `lvPicFor = eval('(' + lvPicFor.toString().replace('state.cols*state.rows>2500', 'false').replace("bmpOk=typeof render==='function'", "bmpOk=false&&typeof render==='function'").replace(/^function lvPicFor/, 'function') + ')')`;

const RECORD_MAP = `(({ text, level, grid, fog, dm, width, height }) => {
  load(text); LVPIC.clear(); if (state.cur !== level) lvSwitch(level); else lvPicFor(level);
  $('expFog').checked = fog; $('expTraps').checked = dm;
  return renderExport(width, height, grid).toDataURL('image/webp', 1);
})`;

async function commandPictures(v63Path) {
  const outDir = join(REPO, 'tests/golden/v63/pictures');
  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });
  await withV63(v63Path, 'editor', async (page) => {
    await page.route('**' + FONT_URL_PATH, async (route) => {
      await route.fulfill({ body: await readFile(join(REPO, 'tests/fonts/DejaVuSans.ttf')), contentType: 'font/ttf' });
    });
    await page.evaluate(USE_FIXED_FONT);
    const run = (code, argument) => page.evaluate(([c, a]) => window.__E(c)(a), [code, argument]);
    const stamps = await page.evaluate(() => window.__E(`Object.keys(STAMPS).map((key) => ({ key, variants: STAMPS[key].nv || 3, seasonal: !!STAMPS[key].seasonal, evergreen: !!STAMPS[key].ever, joined: JOINW.has(key), animated: !!STAMPS[key].anim }))`));
    const cases = stamps.flatMap(spriteCasesFor);
    const sprites = await run(RECORD_SPRITES, { cases, res: SPRITE_RES, sheetWidth: SHEET_WIDTH, sheetMaxHeight: SHEET_MAX_HEIGHT });
    for (const [i, url] of sprites.urls.entries()) await writeFile(join(outDir, `sprites-${i}.webp`), dataUrlBytes(url));
    console.log(`pictures: ${sprites.index.length} sprites on ${sprites.urls.length} sheets`);

    const grounds = await run(RECORD_GROUNDS, { crop: GROUND_CROP, perRow: GROUNDS_PER_ROW });
    await writeFile(join(outDir, 'grounds.webp'), dataUrlBytes(grounds.url));
    await writeFile(join(outDir, 'index.json'), JSON.stringify({ spriteRes: SPRITE_RES, spriteSheets: sprites.urls.length, sprites: sprites.index, grounds: grounds.index }) + '\n');
    console.log(`pictures: ${grounds.index.length} ground textures`);

    await page.evaluate((code) => window.__E(code), PROPER_BELOW_PICTURE);
    for (const mapCase of MAP_CASES) {
      const text = applyChange(await readFile(join(REPO, 'tests/fixtures/maps', mapCase.file), 'utf8'), mapCase.change);
      const url = await run(RECORD_MAP, { text, level: mapCase.level, grid: !!mapCase.grid, fog: !!mapCase.fog, dm: !!mapCase.dmMarkers, ...MAP_PICTURE });
      await writeFile(join(outDir, `map-${mapCase.name}.webp`), dataUrlBytes(url));
      console.log(`pictures: map ${mapCase.name}`);
    }
  });
}

/** Play every scripted editing session into the v63 editor and record the map and the page after each act. */
async function commandEditor(v63Path) {
  const recorded = {};
  for (const session of SESSIONS) {
    recorded[session.name] = await withV63(v63Path, 'editor', async (page) => {
      await page.waitForTimeout(500);
      return playSession(page, session, {
        mapText: () => page.evaluate(() => window.__E('mapJson()')),
        camera: () => page.evaluate(() => {
          const box = document.getElementById('view').getBoundingClientRect();
          const [zoom, panX, panY] = window.__E('[zoom,panX,panY]');
          return { left: box.left, top: box.top, zoom, panX, panY };
        }),
        settled: async () => {
          await page.waitForTimeout(150);
          await page.waitForFunction(() => document.getElementById('edBusy').hidden, null, { timeout: 30000 });
          await page.waitForTimeout(80);
        },
      });
    }, { viewport: VIEWPORT, initScript: SEEDED_RANDOM + "try{localStorage.setItem('tme-welcomed','1')}catch(e){}" });
    console.log(`  ${session.name}: ${recorded[session.name].length} acts`);
  }
  const file = join(REPO, 'tests/golden/v63/editor-sessions.json');
  await writeFile(file, JSON.stringify({ viewport: VIEWPORT, sessions: recorded }, null, 1) + '\n');
  console.log('Wrote tests/golden/v63/editor-sessions.json');
}

/**
 * TM0.5: a game saved by v63 (tests/fixtures/games/table-test.game.json): the combat session played into v63's viewer
 * up to its last two acts (combat still on), then saved as v63's Save game does (with a fixed save time).
 */
async function commandGame(v63Path) {
  const mapText = await readFile(join(REPO, TABLE.TABLE_MAP), 'utf8');
  const session = TABLE.SESSIONS.find((s) => s.name === 'combat, hit points and blood');
  const text = await withV63(v63Path, 'viewer', async (page) => {
    await page.waitForTimeout(500);
    await TABLE.playSession(page, { ...session, acts: session.acts.slice(0, -2) }, {
      open: () => page.evaluate((t) => window.__V(`openMap(${JSON.stringify(t)},'table-test.json')`), mapText),
      state: () => page.evaluate((expression) => window.__V(expression), TABLE.STATE_EXPR),
      call: (expression) => page.evaluate((source) => window.__V('(()=>{' + source + '})()'), expression),
      camera: () => page.evaluate(() => {
        const box = document.getElementById('view').getBoundingClientRect();
        const [zoom, panX, panY] = window.__V('[zoom,panX,panY]');
        return { left: box.left, top: box.top, zoom, panX, panY };
      }),
      settled: async () => {
        await page.waitForTimeout(250);
        await page.waitForFunction(() => document.getElementById('busy').hidden, null, { timeout: 60000 });
        await page.waitForTimeout(250);
      },
    });
    return page.evaluate(() => window.__V(`JSON.stringify({...gameSnap('Table test'),saved:'2026-12-01T00:00:00.000Z'})`));
  }, { viewport: TABLE.VIEWPORT, initScript: TABLE.TABLE_INIT });
  await mkdir(join(REPO, 'tests/fixtures/games'), { recursive: true });
  await writeFile(join(REPO, TABLE.TABLE_GAME), text + '\n');
  console.log('Wrote ' + TABLE.TABLE_GAME);
}

/** Play every scripted DM-table session into the v63 viewer and record its state and the page after each act. */
async function commandTable(v63Path) {
  const mapText = await readFile(join(REPO, TABLE.TABLE_MAP), 'utf8');
  const recorded = {};
  for (const session of TABLE.SESSIONS) {
    recorded[session.name] = await withV63(v63Path, 'viewer', async (page) => {
      await page.waitForTimeout(500);
      return TABLE.playSession(page, session, {
        open: () => page.evaluate((text) => window.__V(`openMap(${JSON.stringify(text)},'table-test.json')`), mapText),
        state: () => page.evaluate((expression) => window.__V(expression), TABLE.STATE_EXPR),
        call: (expression) => page.evaluate((source) => window.__V('(()=>{' + source + '})()'), expression),
        camera: () => page.evaluate(() => {
          const box = document.getElementById('view').getBoundingClientRect();
          const [zoom, panX, panY] = window.__V('[zoom,panX,panY]');
          return { left: box.left, top: box.top, zoom, panX, panY };
        }),
        settled: async () => {
          await page.waitForTimeout(250);
          await page.waitForFunction(() => document.getElementById('busy').hidden, null, { timeout: 60000 });
          await page.waitForTimeout(250);
        },
      });
    }, { viewport: TABLE.VIEWPORT, initScript: TABLE.TABLE_INIT });
    console.log(`  ${session.name}: ${recorded[session.name].length} acts`);
  }
  const file = join(REPO, 'tests/golden/v63/table-sessions.json');
  await writeFile(file, JSON.stringify({ viewport: TABLE.VIEWPORT, sessions: recorded }, null, 1) + '\n');
  console.log('Wrote tests/golden/v63/table-sessions.json');
}

/** TM0.6: wind, weather and wildlife in v63's viewer, one frame per 33 ms step with the clock held. */
async function commandEffects(v63Path) {
  const mapText = await readFile(join(REPO, TABLE.TABLE_MAP), 'utf8');
  const source = await readFile(v63Path, 'utf8');
  if (!source.includes(VIEWER_HOOK_AT)) throw new Error('This does not look like the v63 page (hook point not found).');
  const folder = await mkdtemp(join(tmpdir(), 'v63-golden-'));
  await writeFile(join(folder, 'index.html'), source.replace(VIEWER_HOOK_AT, VIEWER_HOOK_AT + 'window.__V=s=>eval(s);'));
  const server = await serveFolder(folder);
  const browser = await chromium.launch();
  const recorded = {};
  try {
    for (const cfg of EFFECTS_CONFIGS) {
      const context = await browser.newContext({ viewport: EFFECTS_VIEWPORT, deviceScaleFactor: 1 });
      await context.clock.install();
      await context.addInitScript(EFFECTS_INIT);
      const page = await context.newPage();
      await page.goto(server.url + '#viewer');
      await page.waitForFunction(() => typeof window.__V === 'function');
      await page.waitForTimeout(500);
      recorded[cfg.name] = await playEffects(context, page, (x) => page.evaluate((e) => window.__V(e), x), mapText, cfg, true);
      await context.close();
      console.log(`  ${cfg.name}: ${recorded[cfg.name].length} steps`);
    }
  } finally {
    await browser.close();
    await server.close();
    await rm(folder, { recursive: true, force: true });
  }
  await writeFile(join(REPO, 'tests/golden/v63/effects-steps.json'), JSON.stringify({ viewport: EFFECTS_VIEWPORT, configs: recorded }, null, 1) + '\n');
  console.log('Wrote tests/golden/v63/effects-steps.json');
}

const [command, v63Path, ...rest] = process.argv.slice(2);
if (command === 'catalog' && v63Path) await commandCatalog(v63Path);
else if (command === 'pictures' && v63Path) await commandPictures(v63Path);
else if (command === 'editor' && v63Path) await commandEditor(v63Path);
else if (command === 'table' && v63Path) await commandTable(v63Path);
else if (command === 'game' && v63Path) await commandGame(v63Path);
else if (command === 'effects' && v63Path) await commandEffects(v63Path);
else if (command === 'roundtrip' && rest.length === 2) await commandRoundtrip(v63Path, rest[0], rest[1]);
else if (command === 'reopen' && rest.length === 2) await commandReopen(v63Path, rest[0], rest[1]);
else {
  console.error('Usage: node tools/golden-v63.mjs catalog|pictures|editor|table|game|effects|roundtrip|reopen <v63.html> [...] (see the top of this file)');
  process.exitCode = 2;
}
