// The viewer state (V), and the rooms of the level on the board with their roofs (worked out by src/rules/space/).
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import './basics.js'; // load order: this file's code runs after the one before it, as in v63
import { vs } from './vars.js';
import { CLICK, WINDOWS, blocksSight } from './basics.js';
import { secretDisguises } from './speed-2.js';
import { mapScene } from '../../../engine/scene/index.js';
import { roomAt, roomsAround } from '../../../rules/space/room-at.js';
import { buildRooms } from '../../../rules/space/rooms.js';
import { CELL, SECRET_DOORS, SOLID, STAMPS, UNDER_BG, hash2 } from '../../../stamps/art/index.js';

/* ---------- Viewer state ---------- */
export const V = {
  tokens: [],
  tpls: [],
  screens: 'own', // TM1.17.0 (F): One screen (your screen) is the default; 'one' is the Shared screen (the old mirror)
  lockTv: false,
  diag: '5',
  found: new Set(),
  loaded: false,
  name: '',
  raw: null,
  dark: true,
  sticky: true,
  hideUi: true,
  sprung: new Set(), // trap triggers that have gone off (their aftermath shows until re-armed or Reset)
  seed: new Map(), // trap index → animation seed (so the aftermath matches what played)
  anims: [], // traps playing now: {i,t0,seed,done}
  markers: false, // DM: show where the trap triggers are (T)
  open: new Set(), // indices into state.objects of open doors
  manual: new Set(), // regions revealed by hand / at start
  seen: new Set(), // regions the players have seen (sticky)
  entered: new Set(), // buildings whose roof has come off
  peekB: -1,
  peekO: null, // v20: roof hidden while the mouse is over it (building index, or a roof stamp outside buildings)
  vis: null,
};
// Uint8Array per region, current visibility
vs.RG = null;
// region graph for the loaded map

/* ---------- Rooms, buildings and roofs: worked out by rules/space/, here for the level on the board ---------- */
// what things are, for rules/space/
export const FACTS = {
  stamps: STAMPS,
  opens: CLICK,
  windows: WINDOWS,
  secretDoors: SECRET_DOORS,
  blocksSight,
  solid: SOLID,
  under: UNDER_BG,
  hash: hash2,
};
// a level's rooms are worked out once: coming back to it, or looking at it for a remote player on it, finds them ready
const ROOMS = new WeakMap(); // a level's objects -> its rooms
export function buildRegions() {
  let rooms = ROOMS.get(mapScene.objects);
  if (!rooms || rooms.terrain !== mapScene.terrain) {
    rooms = buildRooms(mapScene, FACTS);
    rooms.terrain = mapScene.terrain;
    rooms.disg = secretDisguises();
    rooms.rings = new Map();
    ROOMS.set(mapScene.objects, rooms);
  }
  vs.RG = rooms;
}
// region under a world point (or -1)
export const regionAt = (px, py) => (vs.RG ? roomAt(vs.RG, px, py) : -1);
export const isTree = (t) => {
  const d = STAMPS[t];
  return !!(d && d.cat === 'Trees & plants' && !d.decal && Math.max(d.w, d.h) >= 1.5);
};
// roofUp: the roof belongs on (building not entered yet); roofOn: it is drawn (not hidden by the mouse hovering it)
// TM1.25.1: V.roofs (DM: View → Roofs) shows or hides roofs on their own; unset (the TV) they follow dark rooms as before
export const roofsOn = () => (V.dark || V.roofs === true) && V.roofs !== false;
export const roofUp = (bi) => roofsOn() && !V.entered.has(bi);
export const roofOn = (bi) => roofUp(bi) && V.peekB !== bi && bldSeen(bi);
// v52: a roof only shows once the players can see some ground around it (a house inside a dark cave stays dark until
// the cave is lit). A building with no floor around it at all (boxed in by rock) keeps the old rule.
// the rooms around a building or a roof stamp (`what`), worked out the first time they're asked for
function ringOf(what, cellsOf) {
  const { rings } = vs.RG;
  if (!rings.has(what)) rings.set(what, roomsAround(vs.RG, cellsOf()));
  return rings.get(what);
}
function ringSeen(ring, ex) {
  if (!V.dark || !V.vis) return true;
  let n = 0;
  for (const r of ring) {
    if (ex && ex.has(r)) continue;
    n++;
    if (V.vis[r] || (V.dim && V.dim[r])) return true;
  }
  return n === 0;
}
export function bldSeen(bi) {
  const b = vs.RG && vs.RG.buildings[bi];
  return !b || ringSeen(ringOf(b, () => b.cells), b.regs);
}
export function stampSeen(o) {
  return ringSeen(ringOf(o, () => {
    const d = STAMPS[o.type],
      a = (o.rot * Math.PI) / 180,
      hw = (d.w * o.scale * CELL * (o.len || 1)) / 2,
      hh = (d.h * o.scale * CELL) / 2,
      cs = Math.abs(Math.cos(a)),
      sn = Math.abs(Math.sin(a)),
      ex = hw * cs + hh * sn,
      ey = hw * sn + hh * cs,
      cells = [];
    for (let y = Math.floor((o.y - ey) / CELL + 0.01); y < Math.ceil((o.y + ey) / CELL - 0.01); y++)
      for (let x = Math.floor((o.x - ex) / CELL + 0.01); x < Math.ceil((o.x + ex) / CELL - 0.01); x++)
        cells.push([x, y]);
    return cells;
  }));
}
export const bldAt = (o) => {
  const r = regionAt(o.x, o.y),
    b = vs.RG && vs.RG.bOf.get(r);
  return b === undefined ? -1 : b;
};
// roof stamps outside any building (porches, lean-tos) keep the old rule: on unless the room under them is lit
export function stampRoofUp(o) {
  const bi = bldAt(o);
  if (bi >= 0) return roofUp(bi);
  const r = regionAt(o.x, o.y);
  if (r < 0 || vs.RG.outside.has(r)) return true;
  return !(V.vis && V.vis[r]);
}
export function stampRoofShown(o) {
  const bi = bldAt(o);
  if (bi >= 0) return roofOn(bi);
  return V.roofs !== false && o !== V.peekO && stampRoofUp(o) && stampSeen(o);
}
