// The sample map behind "Sample map" on the welcome dialog (editor) and the start card (DM table).
//
// Moved from the frozen v63 app (its own code, reformatted).
import { CELL, STAMPS } from '../../stamps/art/index.js';

export function buildSample() {
  const s = {
    cols: 32,
    rows: 18,
    bg: 'grass',
    terrain: {},
    elev: {},
    objects: [],
    grid: { show: true, style: 'lines' },
  };
  const T = (x, y, t) => {
      s.terrain[x + ',' + y] = t;
    },
    O = (type, cx, cy, rot = 0, scale = 1) =>
      s.objects.push({ type, x: cx * CELL, y: cy * CELL, rot, scale, flip: false });
  for (let x = 1; x <= 5; x++)
    for (let y = 9; y <= 14; y++) if ((x - 3) ** 2 / 5 + (y - 11.5) ** 2 / 4 < 1) T(x, y, 'water');
  for (let x = 0; x < 16; x++) {
    const y = x < 11 ? 8 + Math.round(Math.sin(x / 2.2)) : 8;
    T(x, y, 'dirt');
    T(x, y + 1, 'dirt');
  }
  for (let x = 16; x <= 26; x++) for (let y = 4; y <= 12; y++) T(x, y, 'flagstone');
  for (let x = 0; x <= 8; x++) for (let y = 0; y <= 4; y++) if (!(x > 6 && y > 3)) s.elev[x + ',' + y] = 1;
  for (let x = 0; x <= 3; x++) for (let y = 0; y <= 1; y++) s.elev[x + ',' + y] = 2;
  O('rug', 22, 8.5, 90);
  for (let x = 16; x <= 26; x++) {
    O('wall', x + 0.5, 4);
    O('wall', x + 0.5, 13);
  }
  for (let y = 4; y <= 12; y++) {
    if (y !== 8) O('wall', 16, y + 0.5, 90);
    O('wall', 27, y + 0.5, 90);
  }
  O('door', 16, 8.5, 90);
  for (const [x, y] of [
    [16, 4],
    [27, 4],
    [16, 13],
    [27, 13],
  ])
    O('pillar', x, y, 0, 0.7);
  O('table', 22, 8.5);
  for (const x of [21.5, 22.5]) {
    O('chair', x, 7.6, 0, 0.9);
    O('chair', x, 9.4, 180, 0.9);
  }
  O('bed', 25.5, 6);
  O('chest', 25.5, 7.5);
  O('bookshelf', 19, 4.45);
  O('barrel', 17.5, 12.5);
  O('barrel', 18.45, 12.45, 0, 0.9);
  O('crate', 17.5, 11.5, 8);
  O('partystart', 11.5, 13.5);
  O('brazier', 19.5, 9.5);
  O('brazier', 24.5, 9.5);
  O('stairs', 26.5, 12.5);
  O('bones', 20.5, 6.4, 30);
  for (const [x, y, r] of [
    [4, 3, 10],
    [9, 2, 70],
    [3, 16, 200],
    [13, 16, 140],
    [30, 3, 40],
    [30, 15.5, 300],
    [12.5, 5.5, 250],
  ])
    O('tree', x, y, r);
  O('pine', 6.5, 5.5, 20);
  O('pine', 29.5, 8.5, 80);
  for (const [x, y] of [
    [7, 15.5],
    [14.5, 12.5],
    [29.5, 11.5],
    [6.5, 2.5],
  ])
    O('bush', x, y, (x * 53) % 360);
  O('rock', 9.5, 11.5, 40);
  O('rock', 1.5, 6.5, 200, 0.8);
  O('rock', 14.5, 2.5, 120, 1.2);
  O('fallencolumn', 11, 16.6, -15);
  O('ruinblocks', 2.5, 16.5, 10);
  O('campfire', 9.5, 13.5);
  O('log', 9.5, 15, 10);
  O('mushrooms', 5.5, 16.5, 60);
  O('well', 13.5, 10.5);
  s.objects.forEach((o, i) => (o.v = (i * 7 + 3) % (STAMPS[o.type].nv || 3)));
  return s;
}
