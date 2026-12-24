// Check map (src/rules/space/map-check.js): each rule on small made-up maps, a tidy map with nothing to say, and the
// ignored list kept in the map file.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHECK_FACTS } from '../../src/engine/room-facts.js';
import { createHistory } from '../../src/model/history.js';
import { loadMap, saveMap } from '../../src/model/map.js';
import { checkMap } from '../../src/rules/space/map-check.js';
import { mapCatalog } from '../../src/stamps/map-catalog.js';

const C = 60;
/** An object as map files write it, placed in squares. */
const on = (type, x, y, rot = 0, more = []) => [type, x * C, y * C, rot, 1, 0, 0, 1, ...more];
const to = (level) => [1, level];
const START = on('partystart', 0.5, 0.5);
const across = (y, x0, x1, skip = []) => Array.from({ length: x1 - x0 + 1 }, (_, i) => x0 + i).filter((x) => !skip.includes(x)).map((x) => on('wall', x + 0.5, y));
const down = (x, y0, y1, skip = []) => Array.from({ length: y1 - y0 + 1 }, (_, i) => y0 + i).filter((y) => !skip.includes(y)).map((y) => on('wall', x, y + 0.5, 90));
/** A room of 3 by 3 squares at 3,3 with a doorway at the left. */
const room = () => [...across(3, 3, 5), ...across(6, 3, 5), ...down(3, 3, 5, [4]), ...down(6, 3, 5)];
const DOOR = on('door', 3, 4.5, 90);
/** Floor squares x0..x1, y0..y1 as object-form terrain. */
const floor = (ground, x0, y0, x1, y1) => {
  const out = {};
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out[x + ',' + y] = ground;
  return out;
};
const open = (objects, more = {}) => loadMap({ cols: 12, rows: 12, bg: 'grass', terrain: {}, objects, ...more }, mapCatalog).map;
const check = (...args) => checkMap(open(...args), CHECK_FACTS);
const kinds = (issues) => issues.map((issue) => issue.kind);

test('a tidy house has nothing to look at', () => {
  assert.deepEqual(check([START, ...room(), DOOR]), []);
});

test('doors and windows: outside a wall, two on one spot, and a gap beside the door', () => {
  const [loose] = check([START, ...room(), DOOR, on('door', 9.5, 9)]);
  assert.deepEqual([loose.kind, loose.weight, loose.lv, loose.x, loose.y], ['loose', 'mistake', 0, 9.5 * C, 9 * C]);
  assert.deepEqual(kinds(check([START, ...room(), DOOR, on('irondoor', 3, 4.5, 90)])), ['twin']);
  const gap = room().filter(([, x, y]) => !(x === 4.5 * C && y === 6 * C));
  assert.deepEqual(kinds(check([START, ...gap, DOOR])), ['gap']);
  // a gate in a fence has the same ground on both sides, as it should
  assert.deepEqual(check([START, on('fence', 4.5, 8), on('door', 5.5, 8), on('fence', 6.5, 8)]), []);
  // a door between rock holds without a wall
  const rock = { bg: 'solid', terrain: floor('cave', 1, 5, 8, 5) };
  assert.deepEqual(kinds(check([on('partystart', 1.5, 5.5), on('torch', 2.5, 5.5), on('door', 4, 5.5, 90)], rock)), []);
});

test('stairs: no link, a missing level, no way back, in rock', () => {
  const below = (objects) => ({ levels: { '-1': { bg: 'solid', terrain: floor('cave', 2, 2, 5, 5), objects } } });
  const back = on('stairsup', 4.5, 4.5, 0, to(0));
  const way = on('stairs', 4.5, 4.5, 0, to(-1));
  assert.deepEqual(check([START, way], below([back])), []);
  assert.deepEqual(kinds(check([START, way, on('trapdoor', 8.5, 8.5)], below([back]))), ['nolink']);
  const slope = check([START, way, on('stairs', 8.5, 8.5)], below([back]));
  assert.deepEqual([slope[0].kind, slope[0].weight], ['nolink', 'look'], 'outdoors they may be steps on a slope');
  assert.deepEqual(kinds(check([START, way, on('stairs', 8.5, 8.5, 0, to(-3))], below([back]))), ['nolevel']);
  assert.deepEqual(kinds(check([START, way], below([]))), ['noback']);
  assert.deepEqual(kinds(check([START, way], below([on('stairsup', 9.5, 9.5, 0, to(0))]))), ['rock']);
});

test('the Party start: missing, in rock, underground in the dark', () => {
  assert.deepEqual(kinds(check(room().concat([DOOR]))), ['nostart']);
  const cave = { bg: 'solid', terrain: floor('cave', 2, 2, 6, 6) };
  assert.deepEqual(kinds(check([on('partystart', 9.5, 9.5), on('stairs', 3.5, 3.5)], cave)), ['startrock']);
  assert.deepEqual(kinds(check([on('partystart', 3.5, 3.5)], cave)), ['dark']);
  assert.deepEqual(check([on('partystart', 3.5, 3.5), on('torch', 5.5, 5.5)], cave), []);
});

test('rooms nothing reaches: a window is no way in, a door is, and two shut rooms joined by a door are one', () => {
  const shut = [...room(), on('wall', 3, 4.5, 90)];
  const [closed] = check([START, ...shut]);
  assert.deepEqual([closed.kind, closed.weight, closed.x, closed.y], ['closed', 'look', 4.5 * C, 4.5 * C]);
  assert.deepEqual(kinds(check([START, ...room(), on('windowwall', 3, 4.5, 90)])), ['closed']);
  const pair = { bg: 'solid', terrain: { ...floor('cave', 1, 1, 3, 3), ...floor('cave', 6, 1, 11, 3) } };
  const cells = [on('partystart', 1.5, 1.5), on('torch', 2.5, 2.5), ...down(9, 1, 3, [2])];
  assert.deepEqual(kinds(check([...cells, on('door', 9, 2.5, 90)], pair)).filter((k) => k === 'closed'), []);
  const boxed = { bg: 'solid', terrain: { ...floor('cave', 1, 1, 3, 3), ...floor('cave', 6, 1, 10, 3) } };
  assert.deepEqual(kinds(check([...cells, on('door', 9, 2.5, 90)], boxed)), ['closed']);
});

test('off the map: only what no part of reaches it; traps all hidden or all in sight', () => {
  assert.deepEqual(check([START, on('oak', -0.2, 5)]), []);
  assert.deepEqual(kinds(check([START, on('barrel', -4, 5)])), ['off']);
  const traps = (n, type) => Array.from({ length: n }, (_, i) => on(type, 2.5 + i, 9.5));
  assert.deepEqual(kinds(check([START, ...traps(3, 'trap')])), ['traps']);
  assert.deepEqual(kinds(check([START, ...traps(3, 'spikes')])), ['traps']);
  assert.deepEqual(check([START, ...traps(3, 'trap'), on('spikes', 9.5, 9.5)]), []);
  assert.deepEqual(check([START, ...traps(2, 'trap')]), []);
});

test('mistakes come first, and an id stays with its thing when the map is saved, opened and changed elsewhere', () => {
  const map = open([START, on('door', 9.5, 9), ...room(), on('wall', 3, 4.5, 90)]);
  const found = checkMap(map, CHECK_FACTS);
  assert.deepEqual(kinds(found), ['loose', 'closed']);
  const again = loadMap(saveMap(map), mapCatalog).map;
  again.levels.get(0).objects.unshift({ ...again.levels.get(0).objects[0], id: 'zz99', type: 'barrel' });
  assert.deepEqual(checkMap(again, CHECK_FACTS).map((issue) => issue.id), found.map((issue) => issue.id));
});

test('the ignored list: in the file only when there is one, tidied on opening, and undone like any change', () => {
  const map = open([START]);
  assert.ok(!saveMap(map).includes('checkIgnored'));
  const history = createHistory(map);
  map.meta.checkIgnored = ['loose:0:ab12'];
  assert.ok(history.commit());
  assert.deepEqual(loadMap(saveMap(map), mapCatalog).map.meta.checkIgnored, ['loose:0:ab12']);
  history.undo();
  assert.equal(map.meta.checkIgnored, undefined);
  assert.equal(open([START], { checkIgnored: [5, null, 'x'.repeat(99)] }).meta.checkIgnored, undefined);
});
