// The editor's tools by job (src/apps/editor/tools/): every field of the working state starts in state.js, and each
// tool wires its own buttons in a wire function that wireEditor runs once the page is up, so nothing depends on which
// file loads first.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serveFolder } from '../../tools/serve.mjs';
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

test('the editor starts from its tools: state, saved choices and every tool’s buttons are wired', async () => {
  const saved = "localStorage.setItem('tm1:favs', JSON.stringify(['tree'])); localStorage.setItem('tm1:pin', '1');";
  const { context, page, problems } = await openEditor(browser, server.url, { setup: saved });

  const state = await page.evaluate(async () => {
    const { editor } = await window.tmEditor;
    const { ed } = editor;
    return {
      wire: typeof editor.wireEditor,
      tool: ed.tool, stampSet: ed.stampSet, curPane: ed.curPane, zoomed: ed.zoom > 0, anchor: ed.anchor,
      star: ed.favs.has('tree'),
      libraryTiles: document.querySelectorAll('#stampLib .lib .tile').length,
      wallTiles: document.querySelectorAll('#wallLib .tile').length + document.querySelectorAll('#doorLib .tile').length,
      chips: document.querySelectorAll('#catChips button').length,
      anchorButtons: document.querySelectorAll('#anchor button').length,
      grounds: document.querySelectorAll('#terrainLib .tile').length,
      moods: document.getElementById('moodSel').options.length,
      pinned: document.getElementById('pinBtn').getAttribute('aria-pressed'),
    };
  });
  assert.equal(state.wire, 'function');
  assert.deepEqual([state.tool, state.stampSet, state.curPane, state.zoomed, state.anchor], ['select', 'made', 'stamps', true, [0.5, 0.5]]);
  assert.ok(state.star, 'a starred stamp comes back from the saved choices');
  assert.ok(state.libraryTiles > 100, `the stamp library is filled (${state.libraryTiles})`);
  assert.ok(state.wallTiles > 3, 'walls and doors have their own tiles');
  assert.equal(state.chips, 3, 'All, Starred and Recent');
  assert.equal(state.anchorButtons, 9, 'the map-size anchor grid');
  assert.ok(state.grounds > 20, 'the ground swatches are drawn');
  assert.ok(state.moods > 2, 'the mood list is filled');
  assert.equal(state.pinned, 'true', 'the pinned library comes back');

  // buttons from several tools: the toolbar (settings), the rail (flyout), the object card (selection), the keys (pointer)
  await page.click('#gridBtn');
  assert.equal(await page.getAttribute('#gridBtn', 'aria-pressed'), 'false', 'the grid button turns the grid off');
  await page.click('#helpBtn');
  assert.ok(await page.isVisible('#helpDlg'), 'Shortcuts and help opens');
  await page.keyboard.press('Escape');
  await page.click('#mapBtn');
  assert.ok(await page.isVisible('#mapPanel'), 'Map settings opens');
  await page.click('#mapClose');
  assert.equal(await page.evaluate(async () => (await window.tmEditor).editor.ed.tool), 'select');
  await page.mouse.move(400, 400);
  await page.keyboard.press('b');
  assert.equal(await page.evaluate(async () => (await window.tmEditor).editor.ed.tool), 'paint', 'B picks the ground brush');

  assert.deepEqual(problems, []);
  await context.close();
});
