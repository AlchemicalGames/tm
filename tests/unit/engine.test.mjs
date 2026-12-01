// Engine pieces that need no browser: camera, frame scheduler, picture quality, and putting a level on the
// drawing board. (What the engine draws is tested against v63 in tests/e2e/pictures.test.mjs.)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createCamera, fitMap, panBy, restOnCells, screenToWorld, worldToScreen, zoomAt, MAX_ZOOM, MIN_ZOOM } from '../../src/engine/camera.js';
import { showLevel, startLevel } from '../../src/engine/level-scene.js';
import { pixelRatio } from '../../src/engine/quality.js';
import { createScheduler } from '../../src/engine/scheduler.js';
import { mapScene, sceneVars } from '../../src/engine/scene/index.js';
import { loadMap } from '../../src/model/map.js';
import { mapCatalog } from '../../src/stamps/map-catalog.js';

const fixture = (name) => readFileSync(new URL(`../fixtures/maps/${name}.json`, import.meta.url), 'utf8');

test('fit shows the whole map centred', () => {
  const camera = fitMap(createCamera(), 32, 18, 1920, 1080);
  assert.equal(camera.zoom, 1);
  assert.deepEqual([camera.panX, camera.panY], [0, 0]);
  fitMap(camera, 10, 10, 1000, 500, 50);
  assert.ok(Math.abs(camera.zoom - 400 / 600) < 1e-9);
  assert.ok(Math.abs(camera.panX - 300) < 1e-9 && Math.abs(camera.panY - 50) < 1e-9);
});

test('zooming keeps the point under the pointer still, and stays within limits', () => {
  const camera = fitMap(createCamera(), 32, 18, 1920, 1080);
  const before = screenToWorld(camera, 700, 300);
  zoomAt(camera, 1.7, 700, 300);
  const after = screenToWorld(camera, 700, 300);
  assert.ok(Math.abs(before.x - after.x) < 1e-9 && Math.abs(before.y - after.y) < 1e-9);
  const there = worldToScreen(camera, before.x, before.y);
  assert.ok(Math.abs(there.x - 700) < 1e-9 && Math.abs(there.y - 300) < 1e-9);
  zoomAt(camera, 1e9, 0, 0);
  assert.equal(camera.zoom, MAX_ZOOM);
  zoomAt(camera, 1e-12, 0, 0);
  assert.equal(camera.zoom, MIN_ZOOM);
});

test('the view can rest on whole grid squares (for minis standing on a flat TV)', () => {
  const camera = createCamera();
  camera.zoom = 0.5; // one square = 30 px
  panBy(camera, 47, -71);
  restOnCells(camera);
  assert.deepEqual([camera.panX, camera.panY], [60, -60]);
  assert.equal(camera.panX % 30, 0);
});

test('picture quality is one function', () => {
  assert.equal(pixelRatio('auto', 3), 2);
  assert.equal(pixelRatio('auto', 1.25), 1.25);
  assert.equal(pixelRatio('full', 3), 3);
  assert.equal(pixelRatio('75', 2), 1.5);
  assert.equal(pixelRatio('50', 2), 1);
});

function fakeClock() {
  const frames = [];
  const timers = [];
  let hidden = false;
  return {
    options: {
      raf: (callback) => frames.push(callback),
      setTimer: (callback, ms) => timers.push({ callback, ms }) && timers.length,
      clearTimer: (id) => { timers[id - 1] = null; },
      isHidden: () => hidden,
    },
    runFrame() { const run = frames.splice(0); run.forEach((callback) => callback(16)); return run.length; },
    runTimers() { timers.splice(0).forEach((timer) => timer && timer.callback()); },
    setHidden(value) { hidden = value; },
    pending: () => frames.length,
  };
}

test('many requests in one frame draw once; nothing draws when nothing asks', () => {
  const clock = fakeClock();
  const scheduler = createScheduler(clock.options);
  const drawn = [];
  scheduler.onFrame((time, reasons) => drawn.push(reasons));
  scheduler.requestFrame('camera');
  scheduler.requestFrame('camera');
  scheduler.requestFrame('tiles');
  assert.equal(clock.pending(), 1);
  clock.runFrame();
  assert.deepEqual(drawn, [['camera', 'camera', 'tiles']]);
  assert.equal(clock.runFrame(), 0, 'no further frame was asked for');
  assert.deepEqual(scheduler.stats(), { frames: 1, reasons: { camera: 2, tiles: 1 } });
});

test('a delayed request replaces an earlier one for the same reason', () => {
  const clock = fakeClock();
  const scheduler = createScheduler(clock.options);
  let count = 0;
  scheduler.onFrame(() => count++);
  scheduler.requestFrame('sharpen', 150);
  scheduler.requestFrame('sharpen', 150);
  assert.equal(clock.pending(), 0);
  clock.runTimers();
  clock.runFrame();
  assert.equal(count, 1);
});

test('a hidden tab draws nothing and catches up when shown again', () => {
  const clock = fakeClock();
  const scheduler = createScheduler(clock.options);
  let count = 0;
  scheduler.onFrame(() => count++);
  clock.setHidden(true);
  scheduler.requestFrame('camera');
  assert.equal(clock.pending(), 0);
  clock.setHidden(false);
  scheduler.resume();
  clock.runFrame();
  assert.equal(count, 1);
  const remove = scheduler.onFrame(() => count++);
  remove();
  scheduler.requestFrame('x');
  clock.runFrame();
  assert.equal(count, 2);
});

test('putting a level on the drawing board fills the scene from the map', () => {
  const { map } = loadMap(fixture('levels'), mapCatalog);
  assert.equal(startLevel(map), -1);
  showLevel(map, -1);
  const cellar = map.levels.get(-1);
  assert.equal(mapScene.cur, -1);
  assert.equal(mapScene.cols, 12);
  assert.equal(mapScene.bg, cellar.bg);
  assert.equal(mapScene.objects, cellar.objects, 'objects are shared, not copied');
  assert.equal(mapScene.season, 'autumn');
  const painted = cellar.terrain.reduce((n, cell) => n + (cell ? 1 : 0), 0);
  assert.equal(Object.keys(mapScene.terrain).length, painted);
  for (const [key, type] of Object.entries(mapScene.terrain)) {
    const [x, y] = key.split(',').map(Number);
    assert.equal(type, cellar.palette[cellar.terrain[y * 12 + x]]);
  }
  assert.equal(sceneVars.fogRev.size, cellar.fog.reduce((n, cell) => n + cell, 0));
});

test('each level keeps its own ground caches, and an edited level gets fresh ones', () => {
  const { map } = loadMap(fixture('levels'), mapCatalog);
  showLevel(map, -1);
  const cellarVersion = sceneVars.terrVer;
  sceneVars.maskCache = { key: 'cellar', masks: [] };
  showLevel(map, -2);
  assert.notEqual(sceneVars.terrVer, cellarVersion);
  assert.equal(sceneVars.maskCache.key, null);
  showLevel(map, -1);
  assert.equal(sceneVars.terrVer, cellarVersion);
  assert.equal(sceneVars.maskCache.key, 'cellar', 'coming back to a level brings its pictures back');
  map.levels.get(-1).rev = 1; // what an edit does
  showLevel(map, -1);
  assert.notEqual(sceneVars.terrVer, cellarVersion);
  assert.equal(sceneVars.maskCache.key, null);
});

test('a look override applies to one screen without changing the map', () => {
  const { map } = loadMap(fixture('demo-catalog'), mapCatalog);
  showLevel(map, 0, { roofs: false });
  assert.equal(mapScene.roofs, false);
  assert.equal(map.meta.roofs, true);
  showLevel(map, 0);
  assert.equal(mapScene.roofs, true);
  assert.throws(() => showLevel(map, 3), /no level 3/);
});
