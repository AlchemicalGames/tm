// TM1.0.3 (smooth camera) on a made-up forest (tests/fixtures/speed/forest-speed.json: 629 trees, overcast mood, a river):
// pans and pan stops within budget, still crowns in the tiles (nothing redrawn for them while the camera moves), about N
// trees swaying at every zoom, trees holding their pose while this screen's camera moves and easing back after, the picture
// after a pan the same as one drawn exactly, and the editor's frames on a mood map. The test machines draw in software,
// so the layers and the tile worker are forced on, and the limits are about twice the targets in tm1/tm1.0.3-build-plan.md.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serveFolder } from '../../tools/serve.mjs';
import { BENCH } from '../../tools/perf-bench.mjs';
import { openTable } from '../helpers/table-page.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
const FOREST = readFileSync(REPO + 'tests/fixtures/speed/forest-speed.json', 'utf8');
const FAST = "localStorage.setItem('tm1:layers', '1'); localStorage.setItem('tm1:tileWorker', '1');";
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

/** The DM table on the forest with the wind at 3 (medium), locked, and the timing helpers of tools/perf-bench.mjs. */
async function forest() {
  const t = await openTable(browser, server.url, { setup: FAST });
  await t.page.evaluate(BENCH);
  await t.page.evaluate(async (text) => {
    const mods = await window.tmTable;
    window.tmTableNow = mods;
    await mods.table.openMap(text, 'forest-speed.json');
  }, FOREST);
  await t.page.evaluate(() => window.__settle());
  await t.page.evaluate(async () => {
    const W = window.tmTableNow.fx.wind;
    W.WD.lock = true;
    W.windSet(3, true);
    for (let i = 0; i < 40; i++) {
      window.tmTableNow.table.drawNow();
      await new Promise((d) => setTimeout(d, 60));
    }
  });
  return t;
}
const stats = (a) => ({ worst: Math.max(...a), avg: a.reduce((x, y) => x + y, 0) / a.length });

test('pans and pan stops stay within budget, and nothing is redrawn for the tree crowns while the camera moves', async () => {
  const { context, page, problems } = await forest();
  const r = await page.evaluate(async () => {
    const T = window.tmTableNow, W = T.fx.wind, cam = T.table.cam;
    // one step first: the first move after opening a map starts the camera hold (camera.js)
    cam.panX += 2;
    T.table.viewChanged();
    T.table.drawNow();
    const SLY0 = W.SLY.t;
    const pan = await window.__phase('pan');
    const held = { slyRedraws: W.SLY.t !== SLY0, held: W.SLY.held, stillCanvas: 'c' in W.windVars.SWC, shifted: T.table.SCR.shifted || 0, margins: T.table.SCR.mv };
    const stop = await window.__phase('stop');
    return { pan, stop, ...held, sway: W.WD.swN };
  });
  const p = stats(r.pan);
  assert.ok(p.worst <= 120, 'worst pan frame ' + p.worst.toFixed(1) + ' ms (target 60)');
  assert.ok(p.avg <= 30, 'average pan frame ' + p.avg.toFixed(1) + ' ms');
  assert.ok(r.stop[0] <= 50, 'pan stop ' + r.stop[0].toFixed(1) + ' ms (target 25)');
  assert.equal(r.slyRedraws, false, 'the live crowns were held (slid), not drawn again, while the camera moved');
  assert.equal(r.held, true);
  assert.equal(r.stillCanvas, false, 'no still-crown picture any more: the still crowns are in the tiles');
  assert.ok(r.shifted >= 1 || r.margins <= 1, 'margin pictures after the first one were shifted, not drawn again');
  assert.ok(r.sway > 0, 'trees were swaying');
  assert.deepEqual(problems, []);
  await context.close();
});

test('about N trees sway on screen at every zoom (N = 30, within 30%), and the trees that sway are fixed per zoom band', async () => {
  const { context, page, problems } = await forest();
  const counts = [];
  for (const z of [1, 1.25, 1.25]) {
    if (z !== 1) {
      await page.evaluate((f) => window.__phase('zoom', f), z);
      await page.evaluate(() => window.__settle());
    }
    counts.push(await page.evaluate(async () => {
      const T = window.tmTableNow;
      for (let i = 0; i < 10; i++) {
        T.table.drawNow();
        await new Promise((d) => setTimeout(d, 70));
      }
      const W = T.fx.wind, k = W.swayKs()[0], a = [...W.swaySetK(k)].length;
      // pan a little and back: the same set at this zoom band
      await window.__phase('pan');
      return { sway: W.WD.swN, n: W.swayN(), setSame: [...W.swaySetK(k)].length === a, k };
    }));
  }
  for (const c of counts) {
    assert.ok(c.sway >= c.n * 0.7 && c.sway <= c.n * 1.3, `swaying ${c.sway} of N ${c.n} at tile zoom ${c.k.toFixed(2)}`);
    assert.ok(c.setSame);
  }
  assert.deepEqual(problems, []);
  await context.close();
});

test('trees hold their pose while this screen\'s camera moves and ease back into the wind when it rests', async () => {
  const { context, page, problems } = await forest();
  const r = await page.evaluate(async () => {
    const T = window.tmTableNow, W = T.fx.wind, cam = T.table.cam, CELL = T.art.CELL;
    const live = W.windVars.SWC.live.filter((X) => !W.windVars.SWC.rest.has(X));
    // a slow drag for 400 ms: the wind clock goes on, the crowns keep the pose they had
    const x0 = cam.panX, t0 = performance.now();
    while (performance.now() - t0 < 400) {
      cam.panX = x0 + (performance.now() - t0) * 0.5;
      T.table.viewChanged();
      T.table.drawNow();
      await new Promise((d) => setTimeout(d, 16));
    }
    const heldPoses = new Map(live.map((X) => [X, X.hp && { ...X.hp }]));
    const heldWhile = W.SLY.held;
    cam.panT = 0; // the camera rests
    const later = [];
    for (let i = 0; i < 14; i++) {
      T.table.drawNow();
      later.push({ t: W.SLY.t, restT: W.SLY.restT, d: Math.max(...live.map((X) => { const h = heldPoses.get(X), p = X.dp; return h && p ? Math.hypot(p.dx - h.dx, p.dy - h.dy) : 0; })) });
      await new Promise((d) => setTimeout(d, 35));
    }
    return { heldWhile, later, cell: CELL, n: live.length };
  });
  assert.equal(r.heldWhile, true, 'held while the camera moved');
  assert.ok(r.n > 0);
  // the first drawing after the rest: no jump, at most the first step of the 300 ms ease (smoothstep) of a full sway
  const first = r.later.find((a) => a.t > a.restT);
  assert.ok(first, 'the crowns were drawn again after the rest');
  const u = Math.min(1, (first.t - first.restT) / 300), step = u * u * (3 - 2 * u);
  const fullSway = r.cell * 1.7 * 0.075 * 1.6 * 2;
  assert.ok(first.d <= step * fullSway + 0.5, `first step after rest moved a crown ${first.d.toFixed(2)} (allowed ${(step * fullSway).toFixed(2)})`);
  assert.deepEqual(problems, []);
  await context.close();
});

test('the still picture after a pan is the same as one drawn exactly', async () => {
  const { context, page, problems } = await forest();
  const r = await page.evaluate(async () => {
    const T = window.tmTableNow.table, cam = T.cam, SCR = T.SCR;
    const reused0 = SCR.reused || 0;
    const x0 = cam.panX, y0 = cam.panY;
    for (let i = 0; i < 40; i++) {
      cam.panX = x0 + i * 13;
      cam.panY = y0 - i * 7;
      T.viewChanged();
      T.drawNow();
    }
    cam.panT = 0;
    T.drawNow();
    const reused = (SCR.reused || 0) > reused0;
    const read = (c) => c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    const a = read(SCR.c).slice();
    SCR.k = '';
    SCR.cm = null; // draw it exactly from the tiles
    T.drawNow();
    const b = read(SCR.c);
    let n = 0, most = 0;
    for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); if (d) { n++; most = Math.max(most, d); } }
    return { reused, n, most, whole: Number.isInteger(cam.panX * T.vDpr()) };
  });
  assert.equal(r.whole, true, 'the camera sits on whole device pixels');
  assert.equal(r.reused, true, 'the slid picture was used at the stop');
  assert.equal(r.n, 0, `not one pixel differs (${r.n}, most ${r.most})`);
  assert.deepEqual(problems, []);
  await context.close();
});

test('the editor draws a mood-lit map within budget, still and panning', async () => {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  await context.addInitScript("localStorage.setItem('tm1:welcomed','1')");
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(String(e)));
  await page.goto(server.url + 'editor.html');
  await page.waitForSelector('body[data-editor="ready"]');
  // the forest without its flowing river (mood light, lights, animated stamps on land)
  const map = JSON.parse(FOREST);
  map.objects = map.objects.filter((o) => o.type !== 'river');
  map.objects.push({ type: 'campfirefx', x: 25 * 60, y: 10 * 60, rot: 0, scale: 1, flip: false, v: 0 });
  const r = await page.evaluate(async (text) => {
    const E = await window.tmEditor;
    E.session.openMapText(text);
    E.editor.fit();
    for (let i = 0; i < 300; i++) {
      E.editor.render();
      await new Promise((d) => setTimeout(d, 50));
      const s = E.frame.frameStats();
      if (!s.working && !s.showsOldGround && document.getElementById('edBusy').hidden && i > 5) break;
    }
    const { editor } = E, ed = editor.ed;
    // each frame read back (as the table's bench does), so its drawing is really done before the clock stops
    const vctx = document.getElementById('view').getContext('2d', { willReadFrequently: false });
    const time = (fn) => { const a = performance.now(); fn(); vctx.getImageData(0, 0, 1, 1); return performance.now() - a; };
    const idle = [];
    for (let i = 0; i < 20; i++) idle.push(time(() => editor.renderFrame()));
    const x0 = ed.panX, y0 = ed.panY, pan = [];
    ed.drag = { mode: 'pan', px: x0, py: y0, sx: 0, sy: 0 };
    for (let i = 0; i < 60; i++) pan.push(time(() => { ed.panX = x0 + Math.sin(i / 60 * Math.PI * 2) * 600; ed.panY = y0 + i; editor.renderFrame(); }));
    ed.drag = null;
    return { idle, pan };
  }, JSON.stringify(map));
  const i = stats(r.idle), p = stats(r.pan);
  assert.ok(i.avg <= 30, 'still frame ' + i.avg.toFixed(1) + ' ms (target 15)');
  assert.ok(p.avg <= 50, 'panning frame ' + p.avg.toFixed(1) + ' ms (target 25)');
  assert.deepEqual(problems, []);
  await context.close();
});
