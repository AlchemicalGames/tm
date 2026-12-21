// The scene drawing (src/engine/scene/) as ordinary modules: every shared setting and cache starts in scene-vars.js, so
// no file has to load before another, and a setting a page makes before the drawing code loads is not reset by it.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serveFolder } from '../../tools/serve.mjs';
import { openTable } from '../helpers/table-page.mjs';
import { openEditor } from '../helpers/editor-page.mjs';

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

test('the DM table gets the scene drawing with every shared setting already set', async () => {
  const { context, page, problems, app } = await openTable(browser, server.url);
  await app.open();
  await app.settled();
  const r = await page.evaluate(() => {
    const { scene } = window.tmTableNow;
    const S = scene.sceneVars;
    return {
      grid: { ...S.gridLook }, gridLook: { ...scene.GRID_LOOK }, anim: S.ANIM_T, fog: S.fogRev instanceof Set,
      caches: ['maskCache', 'carveCache', 'elevCache', 'tglow', 'fogC'].every((k) => S[k] && typeof S[k] === 'object'),
      names: ['mapScene', 'drawSceneBase', 'paintTerrain', 'terrainMasks', 'drawMood', 'drawPaper', 'trapFX', 'drawStartMarker'].filter((n) => !scene[n]),
      cols: scene.mapScene.cols > 0,
    };
  });
  assert.deepEqual(r.grid, r.gridLook, 'the grid look starts as GRID_LOOK');
  assert.equal(r.anim, 2600);
  assert.ok(r.fog && r.caches, 'the fog and cache fields are there');
  assert.deepEqual(r.names, [], 'the page hands tests every scene name, as before');
  assert.ok(r.cols, 'a map is on the board');
  assert.deepEqual(problems, []);
  await context.close();
});

test('the editor keeps "Animate steam and smoke" off when it was saved off', async () => {
  const { context, page, problems } = await openEditor(browser, server.url, { setup: "localStorage.setItem('tm1:anim', '0');" });
  await page.evaluate(async () => { await window.tmEditor; });
  assert.equal(await page.isChecked('#animChk'), false, 'the setting shows off');
  assert.deepEqual(problems, []);
  await context.close();
});
