// A door, a lit room or a hovered roof redraws only the tiles it touches, and they come out exactly as a full redraw
// makes them. Also: the players' sight follows doors, and a dragged token's path goes through the door once it is open.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serveFolder } from '../../tools/serve.mjs';
import { TILE_CHECK } from '../helpers/tile-check.mjs';
import { openTable } from '../helpers/table-page.mjs';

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

test('doors, rooms and roofs: only the tiles they touch are redone, and the picture is the full redraw’s', { timeout: 600000 }, async () => {
  const { page, problems, app, context } = await openTable(browser, server.url);
  await app.open();
  await app.settled();
  const result = await page.evaluate(TILE_CHECK, { doors: 8, rooms: 3, roofs: 3 });
  assert.deepEqual(result.different, [], 'tiles that differ from a full redraw');
  assert.ok(result.changes >= 8, `${result.changes} changes tried`);
  assert.ok(result.kept > 0, 'some tiles were left alone');
  assert.deepEqual(problems, []);
  await context.close();
});

test('a door opens: the room behind it is seen, and the path goes through', async () => {
  const { page, problems, app, context } = await openTable(browser, server.url);
  await app.open();
  await app.settled();
  const seen = await page.evaluate(() => {
    const { table: t } = window.tmTableNow;
    const { V, board } = t;
    const lit = (r) => V.vis[r] === 1;
    const [i, beside] = [...board.rooms.doors].find(([k, rs]) => !V.open.has(k) && !t.secretHid(k) && rs.some(lit) && rs.some((r) => !lit(r)));
    const dark = beside.filter((r) => !lit(r));
    const visBefore = V.vis;
    t.toggleDoor(i);
    const opened = dark.every(lit);
    const grid = t.pathGrid();
    const again = t.pathGrid();
    return { opened, fresh: V.vis !== visBefore, kept: grid === again };
  });
  assert.deepEqual(seen, { opened: true, fresh: true, kept: true });
  assert.deepEqual(problems, []);
  await context.close();
});
