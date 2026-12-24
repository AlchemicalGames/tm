// Arriving on a level by stairs lights only the room they come out in, on the DM's screen, the TV and a remote player's;
// the level button takes the stairs nearest the party; opening a map with no Party start still lights its stairs. And
// Check map in the editor: the list, going to a problem, Ignore (kept in the map), and the count after a save.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { openEditor } from '../helpers/editor-page.mjs';
import { run, startRig, until } from '../helpers/remote-rig.mjs';
import { openTable } from '../helpers/table-page.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
let R;
before(async () => {
  assert.ok(existsSync(REPO + 'dist/version.json'), 'dist/ is missing: run "npm run build" first');
  R = await startRig();
});
after(async () => {
  await R?.stop();
});

const on = (type, x, y, rot = 0, more = []) => [type, x * 60, y * 60, rot, 1, 0, 0, 1, ...more];
const to = (level) => [1, level];
const floor = (...rects) => Object.fromEntries(rects.flatMap(([x0, y0, x1, y1]) => {
  const cells = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) cells.push([x + ',' + y, 'cave']);
  return cells;
}));
// three rooms cut in rock on level -1: stairs up in the left and the right one, the next stairs down in the middle one
const CELLAR = { bg: 'solid', terrain: floor([1, 1, 3, 3], [8, 1, 10, 3], [5, 5, 6, 6]),
  objects: [on('stairsup', 2.5, 2.5, 0, to(0)), on('stairsup', 9.5, 2.5, 0, to(0)), on('stairs', 5.5, 5.5, 0, to(-2))] };
const DEEP = { bg: 'solid', terrain: floor([4, 4, 7, 7]), objects: [on('stairsup', 5.5, 5.5, 0, to(-1))] };
const STAIRS = JSON.stringify({ cols: 12, rows: 8, bg: 'grass', levels: { '-1': CELLAR, '-2': DEEP },
  objects: [on('partystart', 2.5, 5.5), on('stairs', 2.5, 2.5, 0, to(-1)), on('stairs', 9.5, 2.5, 0, to(-1))] });

/** Which of the three rooms are lit on this screen, for the level it shows. */
const lit = (page) => run(page, `
  const at = (x, y) => { const r = t.board.rooms.reg[Math.floor(y) * S.cols + Math.floor(x)]; return !!(V.vis && V.vis[r]); };
  return { lv: S.cur, left: at(1.5, 1.5), right: at(8.5, 1.5), next: at(6.5, 6.5) }`);
const shows = (page, want) => until(async () => JSON.stringify(await lit(page)) === JSON.stringify(want));

test('the level button takes the stairs nearest the party and lights that room only, on the TV too', async () => {
  const dm = await openTable(R.browser, R.server.url);
  await dm.app.open(STAIRS, 'stairs.json');
  await dm.app.settled();
  const tv = await openTable(R.browser, R.server.url, { page: 'tv', context: dm.context });
  assert.ok(await until(() => run(tv.page, 'return V.loaded')), 'the TV shows the map');
  await run(dm.page, `V.tokens = [{ id: 'p1', k: 'p', nm: 'Aria', sz: 1, col: null, cond: [], hide: false, lv: 0, x: 510, y: 150 }]; t.tokChanged(); t.vStep(-1)`);
  const want = { lv: -1, left: false, right: true, next: false };
  assert.ok(await shows(dm.page, want), 'the DM: ' + JSON.stringify(await lit(dm.page)));
  assert.ok(await shows(tv.page, want), 'the TV: ' + JSON.stringify(await lit(tv.page)));
  assert.equal(await run(dm.page, 'return V.tokens[0].lv'), -1, 'the party came along');
  await dm.app.settled();
  // down the next stairs, and back: what was lit stays lit, and the room they come back to is added
  await run(dm.page, 'await t.vGo(-2, { x: 330, y: 330 }); await t.vGo(-1, { x: 330, y: 330 })');
  assert.deepEqual(await lit(dm.page), { lv: -1, left: false, right: true, next: true });
  assert.deepEqual([dm.problems, tv.problems], [[], []]);
  await dm.context.close();
});

test('with no known way in, as when a map opens, the stairs rooms are lit as before', async () => {
  const dm = await openTable(R.browser, R.server.url);
  await dm.app.open(JSON.stringify({ cols: 12, rows: 8, ...CELLAR }), 'cellar.json');
  await dm.app.settled();
  const opened = await lit(dm.page);
  assert.equal(opened.next, true, 'opening lights the room with stairs');
  await dm.app.open(STAIRS, 'stairs.json');
  await dm.app.settled();
  await run(dm.page, 'await t.vGo(-1)');
  assert.deepEqual(await lit(dm.page), { lv: -1, left: false, right: false, next: true });
  await dm.context.close();
});

test('a remote player who takes the stairs lights only the room they arrive in', async () => {
  const { dm, link } = await R.host();
  await run(dm, 'return t.openMap(arg, "stairs.json")', STAIRS);
  assert.ok(await until(() => run(dm, 'return V.loaded && S.cols === 12')), 'the map is up');
  const { page, tok } = await R.join('Aria', link);
  await run(dm, 'const me = V.tokens.find((q) => q.id === arg); me.x = 510; me.y = 150; t.tokChanged()', tok);
  assert.ok(await until(() => run(page, 'const me = V.tokens.find((q) => q.id === arg); return S.cur === 0 && me && me.x === 510', tok)), 'beside the right-hand stairs');
  await run(page, 'const i = S.objects.findIndex((o) => o.type === "stairs" && o.x > 400); L.rpSend({ t: "use", i, x: 570, y: 150 })');
  const want = { lv: -1, left: false, right: true, next: false };
  assert.ok(await shows(page, want), 'the player: ' + JSON.stringify(await lit(page)));
  assert.equal(await run(dm, 'return S.cur'), 0, 'the DM stays where they were');
  await run(dm, 'await t.vGo(-1)');
  assert.deepEqual(await lit(dm), want, 'the DM who follows sees the same rooms');
  await page.close();
  await dm.close();
  assert.deepEqual(R.problems, []);
});

test('Check map: the list on every level, going there, Ignore, putting one right, and the count after a save', async () => {
  const setup = `localStorage.setItem('tm1:store', '"browser"');`;
  const { context, page, problems, app } = await openEditor(R.browser, R.server.url, { setup });
  const cellar = { ...CELLAR, objects: [...CELLAR.objects, on('door', 5.9, 6.4)] }; // a door in the middle of a room
  const text = JSON.stringify({ cols: 12, rows: 8, bg: 'grass', levels: { '-1': cellar, '-2': DEEP },
    objects: [on('stairs', 2.5, 2.5, 0, to(-1)), on('stairs', 9.5, 2.5, 0, to(-1)), on('trapdoor', 6, 6)] });
  await page.evaluate(async (map) => (await window.tmEditor).session.openMapText(map), text);
  assert.equal(await page.isVisible('#checkCount'), false, 'nothing is known before the first check');
  await page.click('#checkBtn');
  const rows = () => page.$$eval('#checkList .ckRow', (all) => all.map((row) => row.dataset.kind));
  assert.ok(await until(async () => (await rows()).length === 3), 'three to look at: ' + await rows());
  assert.deepEqual(await rows(), ['nostart', 'nolink', 'loose']);
  assert.equal(await page.textContent('#checkCount'), '3');
  assert.ok(await page.evaluate(() => document.getElementById('checkCount').classList.contains('bad')), 'red: there are mistakes');

  // a click goes to the level, puts it in the middle of the free part of the map and rings it
  await page.click('.ckRow[data-kind="loose"] .ckGo');
  const view = await page.evaluate(async () => {
    const { ed } = (await window.tmEditor).editor;
    const free = document.getElementById('checkPanel').getBoundingClientRect().left - document.getElementById('view').getBoundingClientRect().left;
    return { ring: ed.ring && [ed.ring.lv, ed.ring.kind], x: Math.round(ed.panX + ed.ring.x * ed.zoom - free / 2) };
  });
  assert.deepEqual(view, { ring: [-1, 'loose'], x: 0 });
  assert.equal(await page.getAttribute('#lvList .on', 'aria-pressed'), 'true');
  assert.match(await page.textContent('#lvList .on'), /−1/);

  // Ignore hides it and is kept in the map; Undo and Bring back show it again
  await page.click('.ckRow[data-kind="loose"] .link');
  assert.deepEqual(await rows(), ['nostart', 'nolink']);
  assert.match(await app.mapText(), /"checkIgnored":\["loose:-1:\w+"\]/);
  await page.click('.ckFoot .link');
  assert.deepEqual(await rows(), ['nostart', 'nolink', 'loose']);
  assert.ok(!(await app.mapText()).includes('checkIgnored'));
  await page.click('.ckRow[data-kind="loose"] .link');

  // putting one right takes it off the list while the panel is open
  await page.evaluate(async () => {
    const { session, editor } = await window.tmEditor;
    session.edGo(0);
    const level = session.lvData(0);
    level.objects.splice(level.objects.findIndex((o) => o.type === 'trapdoor'), 1);
    session.commit();
    editor.render();
  });
  assert.ok(await until(async () => (await rows()).join() === 'nostart'), 'the trapdoor is gone from the list: ' + await rows());

  // Escape closes it; a save checks once more and never waits for the answer
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('Escape');
  assert.ok(await until(async () => !(await page.isVisible('#checkPanel'))), 'Escape closes the panel');
  await page.evaluate(() => { document.getElementById('checkCount').hidden = true; }); // so that only the save can bring it back
  await page.click('#saveBtn');
  await page.fill('#libCard input[aria-label="Name for the new map"]', 'Cellar');
  await page.click('#libCard >> text=Save as new map');
  assert.ok(await until(() => page.isVisible('#checkCount')), 'the count is back after the save');
  assert.equal(await page.textContent('#checkCount'), '1');
  assert.equal(await page.isVisible('#checkPanel'), false, 'the panel stays closed');
  assert.deepEqual(problems, []);
  await context.close();
});
