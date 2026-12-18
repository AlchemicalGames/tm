// The board: the state of the level on the table (open doors, found and sprung things, what the party has seen) and
// its rooms, buildings and roofs (worked out by src/rules/space/), the doors and windows a click opens, secret doors.
import { mapScene } from '../engine/scene/index.js';
import { CHESTS, OPENABLE } from '../engine/tile-base.js';
import { roomAt, roomsAround } from '../rules/space/room-at.js';
import { buildRooms } from '../rules/space/rooms.js';
import { CELL, JOINW, L, RR, SECRET_DOORS, SOLID, STAMPS, UNDER_BG, WOOD, artVars, ddDraw, doorFrame, doorLeaf, fixed, hash2 } from '../stamps/art/index.js';
import { pageRole } from './frame.js';

export { CHESTS, OPENABLE };
/* ---------- Viewer state ---------- */
export const V = {
  tokens: [],
  tpls: [],
  screens: 'own', // One screen (your screen) is the default; 'one' is the Shared screen (the old mirror)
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
/** The rooms of the level on the board (buildRegions), or null before a map opens. */
export const board = { rooms: null };
export const WINDOWS = new Set(['windowwall']);
export const CLICK = new Set([...OPENABLE, ...WINDOWS, 'caveentry']);
// v51: cave entrances open like doors   // things a click opens or closes
// v47: click to open / close (state in V.open with the doors)
export const keepOpen = (i) => {
  const t = (mapScene.objects[i] || {}).type;
  return CLICK.has(t) || CHESTS.has(t);
};
// walls you can see over or through: they don't make a room
export const SEE_THROUGH = new Set([
  'fence',
  'hedge',
  'ironbars',
  'picketfence',
  'railfence',
  'wattlefence',
  'drystone',
  'ropefence',
]);
export const blocksSight = (t) => {
  const d = STAMPS[t];
  return !!(d && d.wall && !SEE_THROUGH.has(t));
};
/* ---------- Door states: closed (leaf across the gap) and open (swung ~85° toward local +y) ---------- */
export const OPEN_A = 1.48;
export function doorDraws(type, ang, closed) {
  const hy = closed ? 0 : 0.04;
  if (type === 'door')
    return (g) => {
      doorFrame(g, 0.5, '#5a3a1e', '#24150a');
      doorLeaf(g, -0.4, hy, 0.8, ang, WOOD, '#2f1c0c', 0);
    };
  if (type === 'irondoor')
    return (g) => {
      doorFrame(g, 0.5, '#4a4640', '#1c1b19');
      doorLeaf(g, -0.4, hy, 0.8, ang, '#4a4e55', '#141518', 1);
    };
  return (g) => ddDraw(g, artVars.VAR, ang, closed);
}
for (const t of OPENABLE) {
  const b = STAMPS[t];
  STAMPS[t + '~shut'] = Object.assign({}, b, { draw: doorDraws(t, 0, true) });
  STAMPS[t + '~open'] = Object.assign({}, b, { h: 2.1, sh: 'none', draw: doorDraws(t, OPEN_A, false) });
}
// open window: glass gone, two shutters swung out toward local +y (flipped to face outdoors on buildings)
STAMPS['windowwall~open'] = {
  name: 'Open window',
  w: 1,
  h: 1.3,
  sh: 'none',
  nv: 3,
  draw(g) {
    fixed(() => {
      RR(g, -0.32, -0.055, 0.64, 0.11, 0.01, '#15100c');
      for (const k of [-1, 1]) {
        g.save();
        g.translate(k * 0.33, 0.12);
        g.rotate(k < 0 ? 2.55 : 0.59);
        RR(g, 0, -0.035, 0.3, 0.07, 0.01, '#7a5a36', '#2f1c0c', 0.02);
        L(g, 0.06, 0, 0.25, 0, 'rgba(40,22,8,.45)', 0.012);
        g.restore();
      }
    });
  },
};
// mask clones: same art with no soft ground halo, used to cut walls/doors/roofs out of the darkness cleanly
export const maskType = (t) => {
  const k = t + '~m';
  if (!STAMPS[k]) STAMPS[k] = Object.assign({}, STAMPS[t], { sh: 'none' });
  return k;
};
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
  board.rooms = rooms;
}
// region under a world point (or -1)
export const regionAt = (px, py) => (board.rooms ? roomAt(board.rooms, px, py) : -1);
export const isTree = (t) => {
  const d = STAMPS[t];
  return !!(d && d.cat === 'Trees & plants' && !d.decal && Math.max(d.w, d.h) >= 1.5);
};
// roofUp: the roof belongs on (building not entered yet); roofOn: it is drawn (not hidden by the mouse hovering it)
// V.roofs (DM: View → Roofs) shows or hides roofs on their own; unset (the TV) they follow dark rooms as before
export const roofsOn = () => (V.dark || V.roofs === true) && V.roofs !== false;
export const roofUp = (bi) => roofsOn() && !V.entered.has(bi);
export const roofOn = (bi) => roofUp(bi) && V.peekB !== bi && bldSeen(bi);
// v52: a roof only shows once the players can see some ground around it (a house inside a dark cave stays dark until
// the cave is lit). A building with no floor around it at all (boxed in by rock) keeps the old rule.
// the rooms around a building or a roof stamp (`what`), worked out the first time they're asked for
function ringOf(what, cellsOf) {
  const { rings } = board.rooms;
  if (!rings.has(what)) rings.set(what, roomsAround(board.rooms, cellsOf()));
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
  const b = board.rooms && board.rooms.buildings[bi];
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
    b = board.rooms && board.rooms.bOf.get(r);
  return b === undefined ? -1 : b;
};
// roof stamps outside any building (porches, lean-tos) keep the old rule: on unless the room under them is lit
export function stampRoofUp(o) {
  const bi = bldAt(o);
  if (bi >= 0) return roofUp(bi);
  const r = regionAt(o.x, o.y);
  if (r < 0 || board.rooms.outside.has(r)) return true;
  return !(V.vis && V.vis[r]);
}
export function stampRoofShown(o) {
  const bi = bldAt(o);
  if (bi >= 0) return roofOn(bi);
  return V.roofs !== false && o !== V.peekO && stampRoofUp(o) && stampSeen(o);
}
/* ---------- secret doors: they look like the wall they sit in until the DM reveals them ---------- */
export const SDOOR = new Set(['door', 'doubledoor', 'irondoor']);
export const secretHid = (i) => {
  const o = mapScene.objects[i];
  return !!(o && o.hid && !V.found.has(i));
};
export function secretDisguises() {
  const m = new Map();
  mapScene.objects.forEach((o, i) => {
    if (!o.hid || !SDOOR.has(o.type)) return;
    const d = STAMPS[o.type],
      len = (d.w || 1) * (o.len || 1) * o.scale,
      a = (o.rot * Math.PI) / 180,
      hx = (Math.cos(a) * len * CELL) / 2,
      hy = (Math.sin(a) * len * CELL) / 2,
      E = [
        [o.x - hx, o.y - hy],
        [o.x + hx, o.y + hy],
      ];
    let best = null,
      bd = CELL * 0.35;
    for (const w of mapScene.objects) {
      if (w === o || !blocksSight(w.type) || CLICK.has(w.type)) continue;
      const wd = STAMPS[w.type],
        wl = (wd.w || 1) * (w.len || 1) * w.scale,
        wa = (w.rot * Math.PI) / 180,
        wx = (Math.cos(wa) * wl * CELL) / 2,
        wy = (Math.sin(wa) * wl * CELL) / 2;
      for (const [px, py] of [
        [w.x - wx, w.y - wy],
        [w.x + wx, w.y + wy],
      ])
        for (const [ex, ey] of E) {
          const dd = Math.hypot(px - ex, py - ey);
          if (dd < bd) {
            bd = dd;
            best = w;
          }
        }
    }
    let type = 'wall',
      v = 0;
    if (best) {
      type = best.type;
      v = best.v || 0;
    } else {
      const cx = Math.floor(o.x / CELL),
        cy = Math.floor(o.y / CELL),
        t = String(mapScene.terrain[cx + ',' + cy] || mapScene.bg);
      if ((mapScene.bg === SOLID || /cave|rock/.test(t)) && STAMPS.cavewall) type = 'cavewall';
    }
    const nb = JOINW.has(type)
      ? mapScene.objects.filter(
          (w) => w.type === type && w !== o && Math.hypot(w.x - o.x, w.y - o.y) < CELL * (len / 2 + 1.2),
        )
      : [];
    m.set(i, { o: { type, x: o.x, y: o.y, rot: o.rot, scale: 1, flip: false, v, len }, nb });
  });
  return m;
}
// dark rooms dimmed, not black, on the DM's screen
export const peekDark = () => pageRole() === 'dm' && (V.screens === 'two' || V.screens === 'own');
