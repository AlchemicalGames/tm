import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createIdSource } from '../../src/core/ids.js';
import { seededRandom } from '../../src/core/random.js';
import { cellIndexFromKey, cellKeyFromIndex } from '../../src/model/cells.js';
import { MapFileError, createMap, loadMap, mapSummary, saveMap, withoutTm1Additions } from '../../src/model/map.js';
import { linkedLevels, normaliseObject, packObject, syncCaveEntryLength, unpackObject } from '../../src/model/objects.js';
import { decodeTerrain, encodeTerrain, setTerrainAt, terrainAt } from '../../src/model/terrain-codec.js';
import { mapCatalog } from '../../src/stamps/map-catalog.js';

const open = (data) => loadMap(typeof data === 'string' ? data : JSON.stringify(data), mapCatalog,
  { idSource: createIdSource(seededRandom(3)) });
const minimal = (extra = {}) => ({ cols: 6, rows: 5, bg: 'grass', terrain: {}, objects: [], ...extra });

test('cell keys', () => {
  assert.equal(cellIndexFromKey('3,2', 6, 5), 15);
  assert.equal(cellKeyFromIndex(15, 6), '3,2');
  for (const bad of ['6,0', '0,5', '-1,2', '03,2', '1.5,2', 'a,b', '3', '']) assert.equal(cellIndexFromKey(bad, 6, 5), -1, bad);
});

test('terrain: run-length text and one byte per cell', () => {
  const isTerrain = (key) => ['water', 'wood'].includes(key);
  const decoded = decodeTerrain({ types: ['water', 'lost', 'wood'], rle: '0:2,1:3,2:2,3,0:50' }, 4, 3, isTerrain);
  assert.ok(decoded.cells instanceof Uint8Array);
  assert.equal(decoded.cells.length, 12);
  assert.deepEqual(decoded.palette, ['', 'water', 'wood']);
  assert.deepEqual([...decoded.cells], [0, 0, 1, 1, 1, 0, 0, 2, 0, 0, 0, 0]);
  assert.deepEqual(decoded.dropped, { lost: 2 });
  assert.deepEqual(encodeTerrain(decoded.cells, decoded.palette), { types: ['water', 'wood'], rle: '0:2,1:3,0:2,2,0:4' });
});

test('terrain: old {"x,y": type} files, and painting cells', () => {
  const level = (() => {
    const decoded = decodeTerrain({ '1,0': 'water', '9,9': 'water', '0,1': 'nope' }, 3, 2, (key) => key !== 'nope');
    return { terrain: decoded.cells, palette: decoded.palette };
  })();
  assert.equal(terrainAt(level, 1), 'water');
  assert.equal(terrainAt(level, 0), '');
  setTerrainAt(level, 5, 'cave');
  setTerrainAt(level, 1, '');
  assert.deepEqual(encodeTerrain(level.terrain, level.palette), { types: ['cave'], rle: '0:5,1' });
  for (const junk of [null, undefined, 'text', 7, [], { rle: 5 }]) {
    assert.deepEqual([...decodeTerrain(junk, 2, 2, () => true).cells], [0, 0, 0, 0]);
  }
});

test('objects: pack leaves trailing defaults off and unpack restores them', () => {
  assert.deepEqual(packObject({ type: 'tree', x: 10, y: 20, rot: 0, scale: 1, flip: false, v: 0 }), ['tree', 10, 20]);
  assert.deepEqual(packObject({ type: 'tree', x: 10, y: 20, rot: 0, scale: 1, flip: true, v: 0 }), ['tree', 10, 20, 0, 1, 1]);
  assert.deepEqual(packObject({ type: 'stairs', x: 1, y: 2, rot: 0, scale: 1, flip: false, v: 0, to: -1 }),
    ['stairs', 1, 2, 0, 1, 0, 0, 1, 1, -1]);
  assert.deepEqual(packObject({ type: 'spiralstairs', x: 1, y: 2, rot: 0, scale: 1, flip: false, v: 0, to: 1, to2: -1, hid: true }),
    ['spiralstairs', 1, 2, 0, 1, 0, 0, 1, 1, 1, 1, 0, -1]);
  assert.deepEqual(packObject({ type: 'chest', x: 1, y: 2, rot: 0, scale: 1, flip: false, v: 0, hid: true }),
    ['chest', 1, 2, 0, 1, 0, 0, 1, 1, null, 1]);
  const stairs = normaliseObject(unpackObject(['spiralstairs', 1, 2, 0, 1, 0, 0, 1, 1, 1, 1, 0, -1]), mapCatalog);
  assert.deepEqual(linkedLevels(stairs), [1, -1]);
  assert.equal(stairs.hid, true);
  assert.equal(unpackObject(null), null);
  assert.equal(unpackObject('door'), null);
});

test('objects: values are tidied and optional fields only appear when they matter', () => {
  const tree = normaliseObject({ type: 'tree', x: '120', y: null, rot: 'abc', scale: 0, flip: 1, v: 99, hid: 0, nm: 'ignored' }, mapCatalog);
  assert.deepEqual(tree, { id: '', type: 'tree', x: 120, y: 0, rot: 0, scale: 1, flip: true, v: 4 });
  assert.equal(normaliseObject({ type: 'no-such-stamp', x: 1, y: 1 }, mapCatalog), null);
  assert.equal(normaliseObject({ type: 'constructor', x: 1, y: 1 }, mapCatalog), null);
  assert.equal(normaliseObject({ type: 'wall', x: 1, y: 1, hid: 1 }, mapCatalog).hid, undefined, 'walls cannot be hidden');
  assert.equal(normaliseObject({ type: 'door', x: 1, y: 1, hid: 1 }, mapCatalog).hid, true, 'secret door');
  assert.equal(normaliseObject({ type: 'stairs', x: 1, y: 1, to: 9 }, mapCatalog).to, undefined, 'level out of range');
  assert.equal(normaliseObject({ type: 'token', x: 1, y: 1, nm: 'x'.repeat(50) }, mapCatalog).nm.length, 32);
});

test('objects: a cave entrance is as wide as its variant says', () => {
  assert.equal(normaliseObject({ type: 'caveentry', x: 0, y: 0, v: 3, len: 9 }, mapCatalog).len, 4);
  assert.equal(normaliseObject({ type: 'caveentry', x: 0, y: 0, v: 0, len: 9 }, mapCatalog).len, undefined);
  assert.equal(syncCaveEntryLength({ v: 4 }).len, 5);
});

test('TM1 deliberately does not copy two v63 quirks', () => {
  // v63 keeps an infinite coordinate (and then writes it as null) and a fractional ground height.
  const { map } = open('{"cols":6,"rows":5,"bg":"grass","terrain":{},"elev":{"1,1":1.5,"2,2":2},"objects":[["bush",1e999,30]]}');
  const level = map.levels.get(0);
  assert.equal(level.objects[0].x, 0);
  assert.equal(level.elev[cellIndexFromKey('1,1', 6, 5)], 0);
  assert.equal(level.elev[cellIndexFromKey('2,2', 6, 5)], 2);
});

test('a new map has one empty surface level', () => {
  const map = createMap({ cols: 500, rows: 2 });
  assert.deepEqual(mapSummary(map), { cols: 200, rows: 4, levels: [0], objects: 0 });
  const reopened = open(saveMap(map)).map;
  assert.deepEqual(reopened, map);
  assert.equal(saveMap(createMap()).split('\n')[0], '{"tm":1,');
});

test('files that are not maps are refused with a clear message, never half-loaded', () => {
  for (const bad of ['not json', '[]', '42', 'null', '{"cols":5}', '{"objects":{}}']) {
    assert.throws(() => open(bad), (error) => error instanceof MapFileError && /couldn’t be read/.test(error.message), bad);
  }
  assert.throws(() => open(minimal({ tm: 2 })), (error) => error.code === 'too-new');
  assert.equal(open(minimal({ tm: 1 })).map.meta.cols, 6);
});

test('sizes are kept between 4 and 200, and settings fall back to defaults', () => {
  const { map, report } = open(minimal({ cols: 1000, rows: '2', season: 'monsoon', windMax: 9, grid: { style: 'hex' }, bg: 'nope' }));
  assert.equal(map.meta.cols, 200);
  assert.equal(map.meta.rows, 4);
  assert.equal(report.resized, true);
  assert.equal(map.meta.season, 'summer');
  assert.equal(map.meta.windMax, 5);
  assert.deepEqual(map.meta.grid, { show: true, style: 'lines' });
  assert.equal(map.levels.get(0).bg, 'grass');
  assert.equal(map.levels.get(0).terrain.length, 800);
  assert.equal(open(minimal()).report.resized, false);
});

test('unknown stamps and terrains are dropped and counted', () => {
  const { map, report } = open(minimal({
    terrain: { types: ['swamp-of-doom', 'water'], rle: '1:3,2:2' },
    objects: [['tree', 1, 1], ['dragon', 2, 2], ['dragon', 3, 3], ['ufo', 4, 4], 17],
    levels: { 1: { bg: 'open', terrain: {}, objects: [['dragon', 1, 1]] }, 9: { objects: [['tree', 1, 1]] }, 0: { objects: [['tree', 1, 1]] } },
  }));
  assert.deepEqual(report.droppedObjects, { dragon: 3, ufo: 1, '(unreadable)': 1 });
  assert.deepEqual(report.droppedTerrain, { 'swamp-of-doom': 3 });
  assert.deepEqual(mapSummary(map), { cols: 6, rows: 5, levels: [1, 0], objects: 1 });
});

test('object ids: added on first load, kept after that, unique across levels', () => {
  const first = open(minimal({
    objects: [['tree', 1, 1], ['dragon', 2, 2], ['rock', 3, 3]],
    levels: { '-1': { bg: 'solid', terrain: {}, objects: [['chest', 1, 1], ['barrel', 2, 2]] } },
  }));
  assert.equal(first.report.idsAdded, 4);
  const allIds = (map) => [...map.levels.values()].flatMap((level) => level.objects.map((object) => object.id));
  const ids = allIds(first.map);
  assert.equal(new Set(ids).size, 4);
  assert.ok(ids.every((id) => /^[0-9a-z]{4}$/.test(id)));

  const saved = saveMap(first.map);
  const second = open(saved);
  assert.equal(second.report.idsAdded, 0);
  assert.deepEqual(allIds(second.map), ids);
  assert.equal(JSON.parse(saved).ids, ids.slice(0, 2).join(' '));
  assert.equal(JSON.parse(saved).levels['-1'].ids, ids.slice(2).join(' '));
});

test('object ids: stale, duplicated or malformed saved ids are replaced', () => {
  const data = minimal({ objects: [['tree', 1, 1], ['rock', 2, 2], ['bush', 3, 3]], ids: 'aaaa aaaa NOPE' });
  const { map, report } = open(data);
  const ids = map.levels.get(0).objects.map((object) => object.id);
  assert.equal(ids[0], 'aaaa');
  assert.equal(new Set(ids).size, 3);
  assert.equal(report.idsAdded, 2);
  // v63 edited the file and added an object: the id line no longer lines up, so every id is renewed.
  const edited = open({ ...data, ids: 'aaaa bbbb' });
  assert.equal(edited.report.idsAdded, 3);
  // Ids stay attached to the right objects when an unknown stamp sits between them.
  const gap = open(minimal({ objects: [['tree', 1, 1], ['dragon', 2, 2], ['rock', 3, 3]], ids: 'aaaa bbbb cccc' }));
  assert.deepEqual(gap.map.levels.get(0).objects.map((object) => object.id), ['aaaa', 'cccc']);
});

test('saved text keeps v63’s layout: one line per field, one line per surface object', () => {
  const { map } = open(minimal({ objects: [['tree', 60, 60], ['rock', 120, 60, 45]], fog: { on: true, rev: ['1,1'] } }));
  const text = saveMap(map);
  const lines = text.split('\n');
  assert.equal(lines[0], '{"tm":1,');
  assert.equal(lines[1], '"cols":6,');
  assert.equal(lines.at(-3), '["tree",60,60],');
  assert.equal(lines.at(-2), '["rock",120,60,45]');
  assert.equal(lines.at(-1), ']}');
  const plain = withoutTm1Additions(text);
  assert.ok(!plain.includes('"tm"') && !plain.includes('"ids"'));
  assert.deepEqual(JSON.parse(plain).fog, { on: true, rev: ['1,1'] });
  assert.equal(JSON.parse(text).windMax, undefined, 'only saved when below 5');
  assert.equal(JSON.parse(text).weather, undefined, 'only saved when switched off');
});
