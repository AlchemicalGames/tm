// TM1.0.3 (smooth camera): the pure parts. Which trees sway (fixed per tree and per zoom band), the mood layer cache kept
// by world area, and the animated water's cut-out key.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pickSway, swayEligible } from '../../src/plugins/wind/sway-pick.js';
import { cutKey } from '../../src/plugins/animated/cut-key.js';
import { MOOD_STEP, moodCache } from '../../src/engine/mood-cache.js';
import { mapScene } from '../../src/engine/scene/index.js';

// a made-up forest: 2000 trees of mixed sizes with stable ranks (as swayRank gives them)
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const TREES = Array.from({ length: 2000 }, (_, i) => ({ id: i, sz: 0.7 + rnd() * 1.5, rank: rnd() }));
const BASE = { N: 30, cell: 60, wref: 0.5, screenW: 1920, screenH: 1080, mapW: 120 * 60, mapH: 100 * 60 };
const ids = (list) => list.map((T) => T.id).join(',');

test('the sway pick is fixed per tree: the same at the same zoom however the view moves, and nested as you zoom in', () => {
  const a = pickSway(TREES, { ...BASE, k: 0.5 }),
    b = pickSway(TREES.slice().reverse(), { ...BASE, k: 0.5 }).reverse();
  assert.equal(ids(a), ids(b), 'nothing about the view is an input: the same trees');
  assert.ok(a.length > 0);
  // zoomed in, the screen covers less of the map: a larger share of the trees sway, and those picked further out stay picked
  const zin = new Set(pickSway(TREES, { ...BASE, k: 1 }).map((T) => T.id));
  assert.ok(a.every((T) => zin.has(T.id)), 'every tree swaying further out still sways zoomed in');
});

test('the sway pick follows the "Swaying trees" setting and the screen size, not the wind', () => {
  const k = 0.6,
    n10 = pickSway(TREES, { ...BASE, k, N: 10 }).length,
    n30 = pickSway(TREES, { ...BASE, k, N: 30 }).length,
    n100 = pickSway(TREES, { ...BASE, k, N: 100 }).length;
  assert.ok(n10 < n30 && n30 < n100, `more trees for a bigger N: ${n10} ${n30} ${n100}`);
  assert.equal(pickSway(TREES, { ...BASE, k, N: 9999 }).length, TREES.filter((T) => swayEligible(T.sz, k, 60, 0.5)).length, '"all": every eligible tree');
  const small = pickSway(TREES, { ...BASE, k, screenW: 960, screenH: 540 }).length;
  assert.ok(small > n30, 'a smaller screen shows fewer trees at once, so a larger share of them sway');
  // on screen at once: about N (the pick is a little over N; the live layer caps it at N)
  const onScreen = n30 * ((1920 / k) * (1080 / k)) / (BASE.mapW * BASE.mapH);
  assert.ok(onScreen > 30 * 0.7 && onScreen < 30 * 1.8, 'about N trees of the pick on one screen: ' + onScreen.toFixed(1));
  // the wind's strength is not an input at all (a fixed reference wind decides which trees can be seen to move)
  assert.equal(pickSway.length, 2);
});

test('the mood layers are kept by world area: small pans reuse them, a zoom or a new light makes new ones', () => {
  Object.assign(mapScene, { cols: 40, rows: 30, cur: 0, mood: { type: 'night', strength: 1 } });
  let screen = { x: 0, y: 0, w: 1920, h: 1080 };
  const cache = moodCache(() => screen);
  const M = { layers: [] }; // no canvases are made in this test (Node has none); the boxes and keys are what's checked
  const lights = [{ x: 300, y: 300, r: 200 }];
  const a = cache(M, 1920, 1080, 1, 0, 0, 1, lights, null);
  screen = { x: 37, y: -21, w: 1920, h: 1080 };
  const b = cache(M, 1920, 1080, 1, -37, 21, 1, lights, null);
  assert.equal(b.L, a.L, 'the same layers after a small pan');
  assert.deepEqual([b.x - a.x, b.y - a.y], [37, -21], 'taken further along');
  const crown = cache(M, 120, 120, 1, -400, -500, 1, lights, null);
  assert.equal(crown.L, a.L, "a crown's picture on screen takes its part of the same layers");
  assert.notEqual(cache(M, 1920, 1080, 1.25, 0, 0, 1, lights, null).L, a.L, 'another zoom: new layers');
  assert.notEqual(cache(M, 1920, 1080, 1, 0, 0, 1, [{ x: 320, y: 300, r: 200 }], null).L, a.L, 'a light moved: new layers');
  // a pan past the box's edge (a step beyond the screen) makes a new box
  screen = { x: 1920 + MOOD_STEP * 2, y: 0, w: 1920, h: 1080 };
  assert.notEqual(cache(M, 1920, 1080, 1, -(1920 + MOOD_STEP * 2), 0, 1, lights, null).L, a.L);
});

test("the animated water's cut-out key is the tiles under the stamp: a pan doesn't change it, a redone tile does", () => {
  const tile = (key, x, y, v = 1) => ({ key, k: 0.5, x, y, w: 1000, h: 1000, stage: 3, v });
  const tiles = [{ key: undefined, k: 0.1, x: 0, y: 0, w: 4000, h: 4000, stage: 3, v: 1 }, tile('0,0', 0, 0), tile('1,0', 1000, 0), tile('3,3', 3000, 3000)];
  const water = { x: 980, y: 400 },
    k1 = cutKey(water, 60, tiles);
  assert.equal(k1, 'ov:0.1:1;0,0:0.5:1;1,0:0.5:1', 'the overview and the two tiles it straddles');
  assert.equal(cutKey(water, 60, tiles), k1, 'nothing about the camera is an input');
  tiles[3].v = 2;
  assert.equal(cutKey(water, 60, tiles), k1, 'a tile far away redone: the same');
  tiles[2].v = 2;
  assert.notEqual(cutKey(water, 60, tiles), k1, 'a tile under it redone: cut again');
  tiles[1].stage = 1;
  assert.ok(!cutKey(water, 60, tiles).includes('0,0'), 'an unfinished tile is not used');
});
