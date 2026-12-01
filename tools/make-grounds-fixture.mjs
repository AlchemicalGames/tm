// Writes tests/fixtures/maps/grounds.json: a small map with every ground next to several others, raised
// ground on three heights, a few walls (one diagonal) and lights. The picture tests draw it in several looks
// (blended, hard edges, winter, night) and compare with v63. Run once; the result is kept in the repo.
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { seededRandom } from '../src/core/random.js';
import { terrainKeys } from '../src/terrain/registry.js';

const COLS = 47;
const ROWS = 32;
const BLOCK = 5;
const CELL = 60;

const random = seededRandom(20261201);
const grounds = terrainKeys().filter((key) => key !== 'grass');
for (let i = grounds.length - 1; i > 0; i--) { // seeded shuffle, so neighbours are mixed
  const j = Math.floor(random() * (i + 1));
  [grounds[i], grounds[j]] = [grounds[j], grounds[i]];
}
const terrain = {};
grounds.forEach((ground, index) => {
  const blockCol = index % 9;
  const blockRow = Math.floor(index / 9);
  for (let dy = 0; dy < BLOCK; dy++) {
    for (let dx = 0; dx < BLOCK; dx++) {
      // ragged block edges, so blended edges have something to do
      const onEdge = dx === 0 || dy === 0 || dx === BLOCK - 1 || dy === BLOCK - 1;
      if (onEdge && random() < 0.25) continue;
      terrain[`${1 + blockCol * BLOCK + dx},${1 + blockRow * BLOCK + dy}`] = ground;
    }
  }
});

const elev = {};
const raise = (x0, y0, x1, y1, height) => {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) elev[`${x},${y}`] = height;
};
raise(3, 3, 16, 12, 1);
raise(5, 5, 13, 10, 2);
raise(7, 6, 11, 9, 3);
raise(30, 18, 40, 27, 1);
raise(33, 20, 37, 24, 2);

const object = (type, col, row, extra = {}) => ({ type, x: col * CELL, y: row * CELL, rot: 0, scale: 1, flip: false, v: 0, ...extra });
const objects = [
  object('wall', 20.5, 14), object('wall', 21.5, 14), object('wall', 22.5, 14, { v: 1 }),
  object('wall', 23, 14.5, { rot: 90 }), object('wall', 23, 15.5, { rot: 90 }),
  object('wall', 23.5, 16.5, { rot: 45, len: 1.4142 }),
  object('door', 20, 14.5, { rot: 90 }),
  object('campfire', 25.5, 16.5), object('brazier', 9.5, 8.5), object('torchfx', 34.5, 22.5),
  object('tree', 43.5, 3.5, { v: 2 }), object('pine', 44.5, 8.5), object('rock', 42.5, 12.5, { v: 1 }),
  object('partystart', 21.5, 15.5),
];

const map = {
  cols: COLS, rows: ROWS, bg: 'grass', terrain, elev, smooth: true, shore: true, season: 'summer',
  paper: true, grain: true, coffee: true, roofs: true, mood: { type: 'none', strength: 1 },
  grid: { show: true, style: 'lines' }, objects,
};
const out = fileURLToPath(new URL('../tests/fixtures/maps/grounds.json', import.meta.url));
await writeFile(out, JSON.stringify(map) + '\n');
console.log(`grounds.json: ${COLS}x${ROWS}, ${grounds.length + 1} grounds, ${Object.keys(elev).length} raised squares, ${objects.length} objects`);
