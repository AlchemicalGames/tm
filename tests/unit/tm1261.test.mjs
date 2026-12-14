// TM1.26.1: preparing the map before play: the level's tiles in order, when a prepared zoom can stand in, tile memory
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fits, levelTiles, tileBytes } from '../../src/apps/table/prepare.js';

test('TM1.26.1 (A2): every tile of the level, nearest the middle of the view first, the edge tiles cut to the map', () => {
  const v = { x: 0, y: 0, w: 600, h: 600 };
  const tiles = levelTiles(1, 20, 10, v, 512); // 20×10 cells of 60 px: 1200×600 world px at scale 1
  assert.equal(tiles.length, 3 * 2);
  assert.equal(tiles[0].key, '0,0');
  assert.equal(new Set(tiles.map((t) => t.key)).size, tiles.length);
  const edge = tiles.find((t) => t.key === '2,1');
  assert.equal(edge.w, 1200 - 1024);
  assert.equal(edge.h, 600 - 512);
  for (let i = 1; i < tiles.length; i++) assert.ok(tiles[i].d >= tiles[i - 1].d);
});

test('TM1.26.1 (A3): a prepared zoom stands in for the table\'s own rule (up to 15% less sharp, or up to 1.7× sharper)', () => {
  assert.equal(fits(1, 1), true);
  assert.equal(fits(0.88, 1), true);
  assert.equal(fits(0.8, 1), false);
  assert.equal(fits(1.6, 1), true);
  assert.equal(fits(2, 1), false);
  assert.equal(fits(0.25, 0.1), true, 'at low zooms sharper tiles are kept');
});

test('TM1.26.1 (A4): a tile\'s memory counts each picture once', () => {
  const a = { width: 100, height: 50 };
  assert.equal(tileBytes({ base: a, frame: a, dark: { width: 10, height: 10 } }), 100 * 50 * 4 + 400);
  assert.equal(tileBytes({}), 0);
});
