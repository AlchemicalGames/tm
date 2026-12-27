// TM1.42.10: birds in the air show over roofs, windmills turn to face the wind, and grid lines are crisp on a stretched
// stand-in picture (while the sharp one is made). Made-up data only.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serveFolder } from '../../tools/serve.mjs';
import { openTable } from '../helpers/table-page.mjs';

const REPO = fileURLToPath(new URL('../..', import.meta.url));
let server;
let browser;
let opened;
before(async () => {
  assert.ok(existsSync(REPO + 'dist/version.json'), 'dist/ is missing: run "npm run build" first');
  server = await serveFolder(REPO + 'dist', { basePath: '/tm/' });
  browser = await chromium.launch();
  opened = await openTable(browser, server.url);
  await opened.app.open();
  await opened.app.settled();
  await opened.page.waitForFunction(() => window.tmTableNow.fx.wildlife && window.tmTableNow.fx.wind, null, { timeout: 30000 });
});
after(async () => {
  await browser?.close();
  await server?.close();
});

test('a bird in the air over a building shows though the rooms under it are dark; one on the floor there does not', async () => {
  const r = await opened.page.evaluate(() => {
    const T = window.tmTableNow, t = T.table, { V } = t, C = T.art.CELL, S = T.scene.mapScene, W = T.fx.wildlife;
    const dark = V.dark;
    V.dark = true;
    try {
      for (let y = 0; y < S.rows; y++)
        for (let x = 0; x < S.cols; x++) {
          const at = { x: (x + 0.5) * C, y: (y + 0.5) * C }, bi = t.bldAt(at);
          if (bi < 0 || !t.bldSeen(bi) || t.cellVisible(at.x, at.y)) continue;
          const bird = (more) => W.wlSeen({ k: 'bird', sp: 'sparrow', ...at, ...more });
          const out = { high: bird({ st: 'pass', L: 'h', z: 3 }), flock: bird({ st: 'fly', L: 'a', z: 1 }), floor: bird({ st: 'idle', L: 'g', z: 0 }) };
          const fog = [S.fogOn, T.scene.sceneVars.fogRev];
          S.fogOn = true;
          T.scene.sceneVars.fogRev = new Set();
          out.fog = bird({ st: 'pass', L: 'h', z: 3 });
          [S.fogOn, T.scene.sceneVars.fogRev] = fog;
          return out;
        }
    } finally {
      V.dark = dark;
    }
    return null;
  });
  assert.deepEqual(r, { high: true, flock: true, floor: false, fog: false });
});

test('the sails of a windmill stand on the side the wind comes from, however it was placed', async () => {
  // where the sails are: the middle of what a frame draws beyond the tower (the tail is on the other side, and small)
  const r = await opened.page.evaluate(() => {
    const T = window.tmTableNow, { WIND, CELL } = T.art, sv = T.scene.sceneVars, N = 400, s = 0.5;
    const was = [WIND.mill, WIND.live, sv.ANIM_T], out = [];
    WIND.live = true;
    sv.ANIM_T = 1000;
    for (const v of [0, 2])
      for (const o of [{ rot: 0, flip: false }, { rot: 75, flip: false }, { rot: 75, flip: true }])
        for (const a of [0, 1, Math.PI / 2, Math.PI, -2]) {
          WIND.mill = a;
          const c = document.createElement('canvas');
          c.width = c.height = N;
          const g = c.getContext('2d');
          g.setTransform(s, 0, 0, s, N / 2, N / 2);
          T.scene.drawObj(g, { type: 'windmillsails', x: 0, y: 0, scale: 1, v, ...o }, 1, CELL * s);
          const d = g.getImageData(0, 0, N, N).data, u = CELL * s;
          let x = 0, y = 0;
          for (let j = 0; j < N; j++)
            for (let i = 0; i < N; i++) {
              const dx = (i - N / 2) / u, dy = (j - N / 2) / u;
              // cream sail cloth only
              const p = (j * N + i) * 4;
              if (d[p + 3] > 200 && d[p] > 190 && d[p + 2] > 150) (x += dx, y += dy);
            }
          const n = Math.hypot(x, y);
          out.push(Math.round((100 * (x * Math.cos(a) + y * Math.sin(a))) / n) / 100);
        }
    [WIND.mill, WIND.live, sv.ANIM_T] = was;
    return out;
  });
  for (const along of r) assert.ok(along < -0.75, `the sails face the wind (${r})`);
});

test('a windmill turns towards a new wind little by little', async () => {
  const r = await opened.page.evaluate(() => {
    const T = window.tmTableNow, { WIND } = T.art, { WD, windStep } = T.fx.wind;
    WIND.a = WD.ta = 0;
    WIND.mill = 3;
    WD.last = 1000;
    windStep(1100);
    const step = 3 - WIND.mill;
    for (let i = 1; i < 200; i++) windStep(1100 + i * 100);
    return { step, end: WIND.mill };
  });
  assert.ok(r.step > 0.01 && r.step < 0.05, `a small step (${r.step})`);
  assert.ok(Math.abs(r.end) < 0.01, `and in the end into the wind (${r.end})`);
});

test('grid lines on a stretched picture are as thin as on a sharp one', async () => {
  const r = await opened.page.evaluate(() => {
    const T = window.tmTableNow, t = T.table, C = T.art.CELL, W = 300, k = 0.25;
    // a plain grey tile with a black grid line down the middle of each square's edge, shown at 4× its scale
    const n = 4 * C, tile = t.newTile(k, 0, 0, n, n);
    const c = document.createElement('canvas');
    c.width = tile.cw;
    c.height = tile.ch;
    const g = c.getContext('2d');
    g.fillStyle = '#999';
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#000';
    for (let i = 0; i <= 4; i++) (g.fillRect(i * C * k + t.TB, 0, 1, c.height), g.fillRect(0, i * C * k + t.TB, c.width, 1));
    Object.assign(tile, { frame: c, stage: 3, empty: true });
    const o = document.createElement('canvas');
    o.width = o.height = W;
    const G = o.getContext('2d'), cam = { zoom: t.cam.zoom, panX: t.cam.panX, panY: t.cam.panY };
    const width = (soft) => {
      Object.assign(t.cam, { zoom: 1, panX: 0, panY: 0 });
      G.clearRect(0, 0, W, W);
      t.tilePut(G, tile, 1, 1, 1, { x: 0, y: 0, w: W, h: W }, 0, 0, 0, soft);
      Object.assign(t.cam, cam);
      const d = G.getImageData(C - 20, Math.round(C / 2), 40, 1).data;
      let dark = 0;
      for (let i = 0; i < 40; i++) if (d[i * 4] < 0x99 - 6) dark++;
      return dark;
    };
    return { soft: width(true), crisp: width(false), grid: T.scene.mapScene.grid.show };
  });
  assert.equal(r.grid, true);
  assert.ok(r.soft >= 4, `stretched, the line was ${r.soft} pixels wide`);
  assert.ok(r.crisp >= 1 && r.crisp <= 2, `laid again, it is ${r.crisp}`);
});

test('the overview gets a twin without the grid, made again after a door opens', async () => {
  const { page, problems } = opened;
  const ready = () => page.waitForFunction(() => window.tmTableNow.table.VC.ov?.twin?.stage === 2, null, { timeout: 30000 });
  await ready();
  const stage = await page.evaluate(() => {
    const t = window.tmTableNow.table;
    t.refreshFrames(false);
    return t.VC.ov.twin.stage;
  });
  assert.equal(stage, 1, 'the old one is not used any more');
  await ready();
  assert.deepEqual(problems, []);
});
