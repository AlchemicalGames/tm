// Writes tests/fixtures/speed/forest-speed.json (TM1.0.3): a made-up forest for the camera speed tests and tools/perf-bench.mjs.
// About 50×40 squares with 600+ trees of the swaying kinds, overcast mood light, a river with two bridges and flowing
// water, and a few lights (a camp with a fire, lanterns, lamp posts). Run once; the result is kept in the repo.
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { seededRandom } from '../src/core/random.js';

const COLS = 50;
const ROWS = 40;
const CELL = 60;
const random = seededRandom(20261204);

// the river: a winding band across the map, three squares wide, shallows at its edges
const riverY = (x) => Math.round(20 + Math.sin(x / 7) * 4 + Math.sin(x / 3.1) * 1.2);
const terrain = {};
for (let x = 0; x < COLS; x++) {
  const y = riverY(x);
  for (let d = -2; d <= 2; d++) terrain[`${x},${y + d}`] = Math.abs(d) === 2 ? 'shallows' : 'water';
}
const wet = (col, row) => Boolean(terrain[`${Math.floor(col)},${Math.floor(row)}`]);

const object = (type, col, row, extra = {}) => ({ type, x: col * CELL, y: row * CELL, rot: 0, scale: 1, flip: false, v: 0, ...extra });
const objects = [];
// flowing water along the river
for (let x = 1; x < COLS; x += 3) objects.push(object('river', x + 0.5, riverY(x) + 0.5, { scale: 2 }));
// two bridges and the camp clearing in the middle of the woods
const bridges = [12, 36];
for (const x of bridges) objects.push(object('bridge', x + 0.5, riverY(x) + 0.5, { rot: 0, scale: 1.4 }));
const camp = { x: 24, y: 9 };
const clear = (col, row) =>
  Math.hypot(col - camp.x, row - camp.y) < 4.5 || bridges.some((x) => Math.abs(col - x - 0.5) < 2.2 && Math.abs(row - riverY(x)) < 5);
// trees: jittered grid, every kind that sways, a few big ones; some undergrowth under them
const KINDS = ['tree', 'tree', 'pine', 'pine', 'firtree', 'darktree', 'bigtree', 'canopytree', 'leaningtree', 'hollowtree', 'roottree'];
let trees = 0;
for (let row = 1; row < ROWS; row += 1.45) {
  for (let col = 1; col < COLS; col += 1.45) {
    const c = col + (random() - 0.5) * 1.1;
    const r = row + (random() - 0.5) * 1.1;
    if (wet(c, r) || wet(c, r + 1) || wet(c, r - 1) || clear(c, r) || random() < 0.12) continue;
    const kind = KINDS[Math.floor(random() * KINDS.length)];
    objects.push(object(kind, c, r, { v: Math.floor(random() * 3), rot: Math.round(random() * 359), scale: +(0.8 + random() * 0.5).toFixed(2) }));
    trees++;
    if (random() < 0.3) objects.push(object(random() < 0.5 ? 'bush' : 'berrybush', c + 0.6, r + 0.5, { scale: 0.7 }));
  }
}
// lights
objects.push(object('campfire', camp.x + 0.5, camp.y + 0.5));
objects.push(object('lantern', camp.x - 2, camp.y + 1.5), object('lantern', camp.x + 3, camp.y - 1));
for (const x of bridges) objects.push(object('lamppost', x - 1, riverY(x) - 3), object('lamppost', x + 2, riverY(x) + 3.5));
objects.push(object('partystart', camp.x + 1.5, camp.y + 2.5));

const map = {
  cols: COLS, rows: ROWS, bg: 'grass', terrain, smooth: true, shore: true, season: 'summer', paper: true, grain: true,
  coffee: false, roofs: true, mood: { type: 'overcast', strength: 1 }, grid: { show: true, style: 'lines' }, windMax: 3, objects,
};
const out = fileURLToPath(new URL('../tests/fixtures/speed/forest-speed.json', import.meta.url));
await writeFile(out, JSON.stringify(map) + '\n');
console.log(`forest-speed.json: ${COLS}x${ROWS}, ${trees} trees, ${objects.length} objects`);
