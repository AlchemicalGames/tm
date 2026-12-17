// What part of the map looks different after a door, a lit room or a hovered roof changed, so that only the tiles there
// are drawn again (refreshFrames in v63/screen.js). Take shownNow before the change and after it; changedAreas compares.
import { objR } from '../../engine/tile-base.js';
import { roomAt } from '../../rules/space/room-at.js';
import { CELL } from '../../stamps/art/index.js';

const AROUND_CELL = 1.25 * CELL; // rock beside a room is lit with it, and the dark has a soft edge

/** What the tiles show now, as far as doors, rooms and roofs decide it. `roofOn`, `stampOn`: is that roof drawn? */
export function shownNow({ V, rooms, objects, fogVer, roofStamps, roofOn, stampOn }) {
  return {
    rooms,
    objects,
    vis: V.vis,
    open: new Set(V.open),
    peek: V.peekS === undefined ? -1 : V.peekS,
    roofs: rooms ? rooms.buildings.map((_, bi) => roofOn(bi)) : [],
    stamps: roofStamps.map((i) => [i, stampOn(objects[i])]),
    // anything else that differs changes the whole picture
    rest: [V.dark, V.roofs, V.peekM || null, fogVer, [...V.found].join(), [...V.sprung].join()],
  };
}

const around = (o) => {
  const r = objR(o);
  return { x: o.x - r, y: o.y - r, w: 2 * r, h: 2 * r };
};
const cellsRect = (x, y, w, h) => ({ x: x * CELL - AROUND_CELL, y: y * CELL - AROUND_CELL, w: w * CELL + 2 * AROUND_CELL, h: h * CELL + 2 * AROUND_CELL });

/** The rooms' cells as rectangles: runs along each row, joined with the same run in the row above. */
function roomRects(rooms, changed) {
  const { cols, rows, reg, half } = rooms;
  const splits = new Set();
  for (const [key, h] of half) if (changed.has(reg[h]) || changed.has(reg[h + 1])) splits.add(key);
  const out = [];
  let above = new Map();
  for (let y = 0; y < rows; y++) {
    const here = new Map();
    for (let x = 0; x < cols; x++) {
      const from = x;
      while (x < cols && (changed.has(reg[y * cols + x]) || (splits.size && splits.has(x + ',' + y)))) x++;
      if (x === from) continue;
      const key = from + ',' + x;
      const run = above.get(key) || { x: from, y, w: x - from, h: 0 };
      if (!run.h) out.push(run);
      run.h++;
      here.set(key, run);
    }
    above = here;
  }
  return out.map((r) => cellsRect(r.x, r.y, r.w, r.h));
}

/** The map areas ({ x, y, w, h }, map pixels) that look different between two shownNow; null when it may be anywhere. */
export function changedAreas(was, now) {
  const { rooms, objects } = now;
  if (!rooms || was.rooms !== rooms || was.objects !== objects || !was.vis || !now.vis) return null;
  if (was.rest.some((v, i) => v !== now.rest[i])) return null;
  const out = [];
  const changed = new Set();
  for (let r = 0; r < rooms.nR; r++) if (was.vis[r] !== now.vis[r]) changed.add(r);
  if (changed.size) {
    out.push(...roomRects(rooms, changed));
    // a wall or door shows as a whole when any room beside it is lit, also where it runs on past that room
    for (const list of [rooms.walls, rooms.doors]) for (const [i, beside] of list) if (beside.some((r) => changed.has(r))) out.push(around(objects[i]));
    // swaying trees are left out of the tiles only where the players can see them
    for (const o of objects) if (changed.has(roomAt(rooms, o.x, o.y))) out.push(around(o));
  }
  const turned = new Set([...was.open, ...now.open].filter((i) => was.open.has(i) !== now.open.has(i)));
  if (was.peek !== now.peek) turned.add(was.peek).add(now.peek);
  for (const i of turned) {
    const o = objects[i];
    if (!o) continue;
    const area = around(o);
    out.push(area);
    if (rooms.doors.has(i)) continue;
    for (const q of objects) if (q !== o && touches([area], { x: q.x, y: q.y, w: 0, h: 0 })) out.push(around(q)); // a tree in a tent
  }
  now.roofs.forEach((on, bi) => {
    if (on === was.roofs[bi]) return;
    const b = rooms.buildings[bi];
    out.push(...b.rects.map((r) => cellsRect(r.x, r.y, r.w, r.h)), ...b.manual.map((i) => around(objects[i])));
  });
  now.stamps.forEach(([i, on], k) => {
    if (on !== was.stamps[k][1]) out.push(around(objects[i]));
  });
  return out;
}

/** Does any of these areas reach into rectangle `r`? */
export const touches = (areas, r) => areas.some((a) => a.x + a.w >= r.x && a.x <= r.x + r.w && a.y + a.h >= r.y && a.y <= r.y + r.h);
