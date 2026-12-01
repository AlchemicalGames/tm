// Undo and redo as patches (src/model/history.js) and the whole-map edits (src/model/edit.js).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { seededRandom } from '../../src/core/random.js';
import { addLevel, linkDown, linkUp, removeLevel, replaceMap, resizeMap, setLinks } from '../../src/model/edit.js';
import { createHistory, patchBytes } from '../../src/model/history.js';
import { createLevel } from '../../src/model/level.js';
import { createMap, loadMap, saveMap } from '../../src/model/map.js';
import { setTerrainAt } from '../../src/model/terrain-codec.js';
import { mapCatalog } from '../../src/stamps/map-catalog.js';

const fixture = (name) => readFileSync(new URL(`../fixtures/maps/${name}.json`, import.meta.url), 'utf8');
const stampAt = (type, x, y) => ({ type, x, y, rot: 0, scale: 1, flip: false, v: 0 });

test('each commit records only what changed, and nothing when nothing changed', () => {
  const map = createMap();
  const history = createHistory(map);
  const level = map.levels.get(0);
  assert.equal(history.commit(), null);
  assert.equal(history.canUndo(), false);

  setTerrainAt(level, 5, 'dirt');
  setTerrainAt(level, 6, 'water');
  const painted = history.commit();
  assert.equal(Object.keys(painted.patch.levels[0][1].cells).join(), 'terrain');
  assert.equal(painted.patch.levels[0][1].cells.terrain.at.length, 2);
  assert.ok(patchBytes(painted.patch) < 50, 'two painted cells cost a few bytes, not a copy of the map');

  level.objects.push(stampAt('tree', 60, 60));
  const placed = history.commit();
  assert.ok(placed.patch.levels[0][1].list);
  level.objects[0].x = 120;
  const moved = history.commit();
  assert.deepEqual(Object.keys(moved.patch.levels[0][1]), ['fields']);
  assert.ok(patchBytes(moved.patch) < 200);
  assert.equal(history.commit(), null);
});

test('undo and redo walk through every kind of change and back', () => {
  const map = createMap();
  const history = createHistory(map);
  const level = map.levels.get(0);
  const states = [saveMap(map)];
  const steps = [
    () => { setTerrainAt(level, 5, 'dirt'); level.elev[9] = 2; },
    () => { level.objects.push(stampAt('tree', 60, 60), stampAt('rock', 90, 90)); },
    () => { level.objects[0].x = 120; level.objects[1].hid = true; level.objects.push({ ...level.objects[0] }); },
    () => { map.meta.season = 'winter'; map.meta.grid.style = 'dots'; level.bg = 'dirt'; level.mood = { type: 'night', strength: 0.6 }; },
    () => { addLevel(map, -1).objects.push(stampAt('stairs', 300, 300)); map.meta.levelNames[-1] = 'Cellar'; },
    () => { level.objects = level.objects.filter((object, index) => index !== 1).reverse(); },
    () => { level.fog[3] = 1; level.fogDefault = true; },
    () => { resizeMap(map, 40, 10, [0, 0]); },
    () => { removeLevel(map, -1); },
  ];
  for (const step of steps) {
    step();
    assert.ok(history.commit({ n: states.length }), 'a change is recorded');
    states.push(saveMap(map));
  }
  for (let index = states.length - 2; index >= 0; index--) {
    assert.equal(history.undo().tag.n, index + 1);
    assert.equal(saveMap(map), states[index], `undo back to state ${index}`);
  }
  assert.equal(history.undo(), null);
  for (let index = 1; index < states.length; index++) {
    history.redo();
    assert.equal(saveMap(map), states[index], `redo to state ${index}`);
  }
  assert.equal(history.redo(), null);
  history.undo();
  level.objects.push(stampAt('bush', 30, 30));
  history.commit();
  assert.equal(history.canRedo(), false, 'a new change drops the steps that were undone');
});

test('objects keep their identity and id through undo and redo; copies get ids of their own', () => {
  const { map } = loadMap(fixture('levels'), mapCatalog);
  const history = createHistory(map);
  const level = map.levels.get(0);
  const first = level.objects[0];
  const savedId = first.id;
  const copy = { ...first, x: first.x + 60 };
  level.objects.push(copy);
  history.commit();
  assert.equal(first.id, savedId, 'an object from the file keeps its id');
  assert.notEqual(copy.id, savedId, 'a copy that carried the same id gets a new one');
  level.objects = level.objects.filter((object) => object !== first);
  first.x += 999; // changed after being taken off the map
  history.commit();
  history.undo();
  assert.equal(level.objects.includes(first), true);
  assert.equal(first.id, savedId);
  assert.equal(first.x, copy.x - 60, 'it comes back as it was when it was removed');
  const ids = [...map.levels.values()].flatMap((each) => each.objects.map((object) => object.id));
  assert.equal(new Set(ids).size, ids.length);
});

test('discard throws away changes made since the last commit, including half-moved objects', () => {
  const { map } = loadMap(fixture('levels'), mapCatalog);
  const history = createHistory(map);
  const before = saveMap(map);
  const level = map.levels.get(0);
  const moved = level.objects[0];
  level.objects = level.objects.slice(1);
  moved.x += 300;
  level.terrain[0] = level.terrain[0] ? 0 : 1;
  level.elev[3] = 3;
  map.meta.coffee = !map.meta.coffee;
  assert.equal(history.discard(), true);
  assert.equal(saveMap(map), before);
  assert.equal(history.discard(), false);
  assert.equal(history.canUndo(), false, 'discarding is not an undo step');
});

test('opening another map is one step that undo reverses', () => {
  const { map } = loadMap(fixture('levels'), mapCatalog);
  const history = createHistory(map);
  const before = saveMap(map);
  replaceMap(map, loadMap(fixture('grounds'), mapCatalog).map);
  history.commit();
  const opened = saveMap(map);
  assert.notEqual(opened, before);
  history.undo();
  assert.equal(saveMap(map), before);
  history.redo();
  assert.equal(saveMap(map), opened);
});

test('fields named in ignoreMeta are left alone by undo', () => {
  const map = createMap();
  const history = createHistory(map, { ignoreMeta: ['editorLevel'] });
  map.meta.editorLevel = 1;
  assert.equal(history.commit(), null, 'changing only an ignored field is not a step');
  map.meta.season = 'autumn';
  map.meta.editorLevel = 2;
  history.commit();
  map.meta.editorLevel = 3;
  history.undo();
  assert.equal(map.meta.season, 'summer');
  assert.equal(map.meta.editorLevel, 3);
});

test('the history keeps at most `limit` states', () => {
  const map = createMap();
  const history = createHistory(map, { limit: 5 });
  for (let index = 0; index < 12; index++) {
    map.levels.get(0).objects.push(stampAt('tree', index * 60, 60));
    history.commit();
  }
  let undone = 0;
  while (history.undo()) undone++;
  assert.equal(undone, 4);
  assert.equal(map.levels.get(0).objects.length, 8);
});

test('random edits: every state can be reached again by undo and redo', () => {
  const random = seededRandom(20261201);
  const pick = (count) => Math.floor(random() * count);
  const map = loadMap(fixture('levels'), mapCatalog).map;
  const history = createHistory(map);
  const states = [saveMap(map)];
  const grounds = ['dirt', 'water', 'flagstone', 'cave', ''];
  for (let round = 0; round < 60; round++) {
    const numbers = [...map.levels.keys()];
    const level = map.levels.get(numbers[pick(numbers.length)]);
    const cells = level.terrain.length;
    const action = pick(9);
    if (action === 0) for (let k = 0; k < 6; k++) setTerrainAt(level, pick(cells), grounds[pick(grounds.length)]);
    else if (action === 1) level.elev[pick(cells)] = pick(4);
    else if (action === 2) level.fog[pick(cells)] ^= 1;
    else if (action === 3) level.objects.push(stampAt(['tree', 'rock', 'barrel'][pick(3)], pick(700), pick(400)));
    else if (action === 4 && level.objects.length) Object.assign(level.objects[pick(level.objects.length)], { x: pick(700), rot: pick(360), scale: 1 + pick(3) / 4 });
    else if (action === 5 && level.objects.length > 1) level.objects.splice(pick(level.objects.length), 1);
    else if (action === 6 && level.objects.length > 1) level.objects.push(level.objects.shift());
    else if (action === 7) map.meta.season = ['spring', 'summer', 'autumn', 'winter'][pick(4)];
    else if (action === 8 && round % 9 === 0) resizeMap(map, 8 + pick(12), 6 + pick(8), [pick(3) / 2, pick(3) / 2]);
    if (history.commit()) states.push(saveMap(map));
  }
  assert.ok(states.length > 30);
  for (let index = states.length - 2; index >= 0; index--) {
    history.undo();
    assert.equal(saveMap(map), states[index]);
  }
  for (let index = 1; index < states.length; index++) {
    history.redo();
    assert.equal(saveMap(map), states[index]);
  }
  const { entries, bytes } = history.stats();
  assert.equal(entries, states.length - 1);
  assert.ok(bytes < states.at(-1).length * 3, `all ${entries} steps together (${bytes} bytes) cost less than three copies of the map`);
});

test('resizing moves ground, fog and objects with the anchor and drops what falls outside', () => {
  const map = createMap({ cols: 10, rows: 8 });
  const level = map.levels.get(0);
  setTerrainAt(level, 0, 'dirt'); // cell 0,0
  setTerrainAt(level, 7 * 10 + 9, 'water'); // cell 9,7
  level.fog[1] = 1;
  level.elev[2] = 2;
  level.objects.push(stampAt('tree', 30, 30), stampAt('rock', 570, 450));
  addLevel(map, 1).objects.push(stampAt('barrel', 570, 30));

  const grown = resizeMap(map, 14, 10, [0.5, 0.5]); // 2 columns and 1 row added on each side
  assert.equal(grown.changed, true);
  assert.deepEqual([map.meta.cols, map.meta.rows, level.terrain.length], [14, 10, 140]);
  assert.equal(level.palette[level.terrain[1 * 14 + 2]], 'dirt');
  assert.equal(level.palette[level.terrain[8 * 14 + 11]], 'water');
  assert.equal(level.fog[1 * 14 + 3], 1);
  assert.equal(level.elev[1 * 14 + 4], 2);
  assert.deepEqual([level.objects[0].x, level.objects[0].y], [150, 90]);

  const shrunk = resizeMap(map, 6, 6, [0, 0]); // keep the top-left corner
  assert.deepEqual([shrunk.lost.get(0), shrunk.lost.get(1)], [1, 1]);
  assert.equal(level.objects.length, 1);
  assert.equal(map.levels.get(1).objects.length, 0);
  assert.equal(resizeMap(map, 6, 6).changed, false);
  assert.equal(resizeMap(map, 1, 9999).changed, true);
  assert.deepEqual([map.meta.cols, map.meta.rows], [4, 200], 'sizes are kept to 4–200');
});

test('levels and links', () => {
  const map = createMap();
  assert.equal(addLevel(map, 9), null);
  assert.equal(addLevel(map, -2).bg, 'solid');
  assert.equal(addLevel(map, 1).bg, 'open');
  assert.equal(addLevel(map, 1), map.levels.get(1), 'adding a level that exists returns it');
  map.levels.set(3, createLevel(3, 32, 18));
  const stairs = stampAt('spiralstairs', 0, 0);
  setLinks(stairs, 1, -2);
  assert.deepEqual([linkUp(stairs, 0), linkDown(stairs, 0)], [1, -2]);
  assert.deepEqual([stairs.to, stairs.to2], [1, -2]);
  setLinks(stairs, undefined, -2);
  assert.deepEqual([linkUp(stairs, 0), linkDown(stairs, 0), stairs.to, stairs.to2], [undefined, -2, -2, undefined]);
  assert.equal(linkUp(stairs, -3), -2, 'seen from below, the same link leads up');
  setLinks(stairs);
  assert.equal('to' in stairs || 'to2' in stairs, false);
});
