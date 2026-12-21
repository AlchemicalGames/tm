// Opening the built DM table (or the TV page) in a test browser, with the hooks the table tests share.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { STATE_EXPR, TABLE_INIT, TABLE_MAP, VIEWPORT } from './table-sessions.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
export const TEST_MAP_TEXT = readFileSync(REPO + TABLE_MAP, 'utf8');

/** How long the viewer takes to react after an act: its level fade, picture rebuilds and door fades. */
export async function tableSettled(page) {
  await page.waitForTimeout(250);
  await page.waitForFunction(() => document.getElementById('busy').hidden, null, { timeout: 60000 });
  await page.waitForTimeout(250);
}

/**
 * Open table.html (or tv.html with { page: 'tv' }) in a fresh browser profile, or in `context` if given.
 * Resolves to { context, page, problems, app }. options: { seeded, setup (script run before the page loads), viewport, page }
 */
export async function openTable(browser, baseUrl, { seeded = true, setup = '', viewport = VIEWPORT, page: which = 'table', context = null } = {}) {
  const ownContext = !context;
  context ||= await browser.newContext({ viewport, deviceScaleFactor: 1, acceptDownloads: true });
  if (ownContext) await context.addInitScript((seeded ? TABLE_INIT : '') + setup);
  const page = await context.newPage();
  const problems = [];
  page.on('console', (message) => { if (message.type() === 'error') problems.push(message.text()); });
  page.on('pageerror', (error) => problems.push(String(error)));
  page.on('requestfailed', (request) => problems.push('request failed: ' + request.url()));
  await page.goto(baseUrl + which + '.html');
  await page.waitForSelector('body[data-table="ready"]');
  return { context, page, problems, app: tableApp(page) };
}

export function tableApp(page) {
  return {
    /** Open the test map, as the start card's Open would. */
    open: (text = TEST_MAP_TEXT, name = 'table-test.json') => page.evaluate(async ([t, n]) => (await window.tmTable).table.openMap(t, n), [text, name]),
    /** The viewer's state (STATE_EXPR), with v63's names passed in. */
    state: () => page.evaluate(async (expression) => {
      const { table, scene } = await window.tmTable;
      const { cam, scr, board } = table;
      const read = new Function('state', 'V', 'RG', 'fogRev', 'gridLook', 'zoom', 'panX', 'panY', 'RULER', 'vTool', 'PARTY', 'CB', 'tokById', 'return ' + expression);
      return read(scene.mapScene, table.V, board.rooms, scene.sceneVars.fogRev, scene.sceneVars.gridLook, cam.zoom, cam.panX, cam.panY, scr.RULER, scr.vTool, scr.PARTY, table.CB, table.tokById);
    }, STATE_EXPR),
    /** Run an expression with the moved viewer code's names in scope (v63's names), as v63's eval hook does. */
    call: (expression) => page.evaluate(async (source) => {
      const { table, scene } = await window.tmTable;
      const names = Object.keys(table).filter((name) => name !== 'default');
      return new Function('state', ...names, source)(scene.mapScene, ...names.map((name) => table[name]));
    }, expression),
    camera: () => page.evaluate(async () => {
      const { cam } = (await window.tmTable).table;
      const box = document.getElementById('view').getBoundingClientRect();
      return { left: box.left, top: box.top, zoom: cam.zoom, panX: cam.panX, panY: cam.panY };
    }),
    settled: () => tableSettled(page),
  };
}

/** TM1.0.8.1: click a DM bar item (#gridBtn, #tvBtn…), opening its menu first when it sits in a closed one. */
export async function barClick(page, sel) {
  // a menu item clicked just before closes its menu a moment later (setTimeout 0): let that happen first
  await page.evaluate(async (s) => {
    await new Promise((r) => setTimeout(r, 30));
    const m = document.querySelector(s) && document.querySelector(s).closest('.bmenu');
    if (m && m.hidden) m.parentElement.querySelector(':scope>button').click();
  }, sel);
  // TM1.25.3: Settings and Controls left the Screen menu; their old buttons stay out of sight (the gear and H open them)
  if (await page.evaluate((q) => { let e; try { e = document.querySelector(q); } catch { return false; } return !!(e && e.closest('#screenMenu') && !e.getClientRects().length); }, sel)) return void (await page.evaluate((q) => { const e = document.querySelector(q); e.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); e.click(); }, sel));
  await page.click(sel);
}
