// Viewer state; rooms from walls and doors; buildings and joined roofs; shelters.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import './basics.js'; // load order: this file's code runs after the one before it, as in v63
import { vs } from './vars.js';
import { CLICK, WINDOWS, blocksSight } from './basics.js';
import { secretDisguises } from './speed-2.js';
import { inA, isSolidCell, mapScene } from '../../../engine/scene/index.js';
import { CELL, SOLID, STAMPS, UNDER_BG, hash2 } from '../../../stamps/art/index.js';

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

/* ---------- Rooms: cells joined unless a sight-blocking wall or a door sits between them ---------- */
export function objEdges(o) {
  const d = STAMPS[o.type];
  if (!d) return [];
  const L = (d.w || 1) * (o.len || 1) * o.scale,
    r = ((o.rot % 180) + 180) % 180,
    out = [];
  if (r < 15 || r > 165) {
    const y = Math.round(o.y / CELL);
    if (Math.abs(o.y / CELL - y) > 0.3) return out;
    const x0 = Math.round((o.x - (L * CELL) / 2) / CELL),
      x1 = Math.max(x0 + 1, Math.round((o.x + (L * CELL) / 2) / CELL));
    for (let x = x0; x < x1; x++) out.push(['h', x, y]);
  } else if (Math.abs(r - 90) < 15) {
    const x = Math.round(o.x / CELL);
    if (Math.abs(o.x / CELL - x) > 0.3) return out;
    const y0 = Math.round((o.y - (L * CELL) / 2) / CELL),
      y1 = Math.max(y0 + 1, Math.round((o.y + (L * CELL) / 2) / CELL));
    for (let y = y0; y < y1; y++) out.push(['v', x, y]);
  } else if (Math.abs(r - 45) < 15) out.push(['d', Math.floor(o.x / CELL), Math.floor(o.y / CELL), 45]);
  else if (Math.abs(r - 135) < 15) out.push(['d', Math.floor(o.x / CELL), Math.floor(o.y / CELL), 135]);
  return out;
}
// which half of a diagonally split cell owns each side: 45° (\) → A = top+right; 135° (/) → A = top+left
export const OWN = { 45: { T: 0, R: 0, L: 1, B: 1 }, 135: { T: 0, L: 0, R: 1, B: 1 } };
export function buildRegions() {
  const cols = mapScene.cols,
    rows = mapScene.rows,
    N = cols * rows,
    H = new Set(),
    Vb = new Set(),
    diag = new Map();
  const doorEdges = [],
    wallEdges = [];
  mapScene.objects.forEach((o, i) => {
    const d = STAMPS[o.type];
    if (CLICK.has(o.type)) {
      doorEdges.push([i, objEdges(o)]);
      return;
    }
    if (!blocksSight(o.type)) return;
    const es = objEdges(o);
    wallEdges.push([i, es]);
    for (const e of es) {
      if (e[0] === 'h') H.add(e[1] + ',' + e[2]);
      else if (e[0] === 'v') Vb.add(e[1] + ',' + e[2]);
      else diag.set(e[1] + ',' + e[2], e[3]);
    }
  });
  const DH = new Set(),
    DV = new Set();
  for (const [, es] of doorEdges)
    for (const e of es) {
      if (e[0] === 'h') DH.add(e[1] + ',' + e[2]);
      else if (e[0] === 'v') DV.add(e[1] + ',' + e[2]);
    }
  // node ids: cell y*cols+x, or N+2k / N+2k+1 for the halves of the k-th split cell
  const half = new Map();
  let k = 0;
  for (const key of diag.keys()) half.set(key, N + 2 * k++);
  const total = N + 2 * k,
    par = new Int32Array(total);
  for (let i = 0; i < total; i++) par[i] = i;
  const find = (a) => {
      while (par[a] !== a) {
        par[a] = par[par[a]];
        a = par[a];
      }
      return a;
    },
    uni = (a, b) => {
      a = find(a);
      b = find(b);
      if (a !== b) par[a] = b;
    };
  const solid = (x, y) => isSolidCell(x, y);
  const nodeAt = (x, y, side) => {
    const key = x + ',' + y,
      h = half.get(key);
    if (h === undefined) return y * cols + x;
    return h + OWN[diag.get(key)][side];
  };
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      if (solid(x, y)) continue;
      if (x + 1 < cols && !solid(x + 1, y)) {
        const e = x + 1 + ',' + y;
        if (!Vb.has(e) && !DV.has(e)) uni(nodeAt(x, y, 'R'), nodeAt(x + 1, y, 'L'));
      }
      if (y + 1 < rows && !solid(x, y + 1)) {
        const e = x + ',' + (y + 1);
        if (!H.has(e) && !DH.has(e)) uni(nodeAt(x, y, 'B'), nodeAt(x, y + 1, 'T'));
      }
    }
  // compact region ids
  const reg = new Int32Array(total).fill(-1),
    map = new Map();
  let nR = 0;
  const live = (i) => {
    if (i < N) {
      const x = i % cols,
        y = (i / cols) | 0;
      return !solid(x, y) && !half.has(x + ',' + y);
    }
    return true;
  };
  for (let i = 0; i < total; i++) {
    if (!live(i)) continue;
    const r = find(i);
    let id = map.get(r);
    if (id === undefined) {
      id = nR++;
      map.set(r, id);
    }
    reg[i] = id;
  }
  // regions that reach the map edge through an open side are "outside" (lit from the start)
  const outside = new Set();
  const edgeSide = (x, y, side, key) => {
    if (solid(x, y)) return;
    if (side === 'T' || side === 'B' ? H.has(key) : Vb.has(key)) return;
    if ((side === 'T' || side === 'B' ? DH : DV).has(key)) return;
    const r = reg[nodeAt(x, y, side)];
    if (r >= 0) outside.add(r);
  };
  for (let x = 0; x < cols; x++) {
    edgeSide(x, 0, 'T', x + ',0');
    edgeSide(x, rows - 1, 'B', x + ',' + rows);
  }
  for (let y = 0; y < rows; y++) {
    edgeSide(0, y, 'L', '0,' + y);
    edgeSide(cols - 1, y, 'R', cols + ',' + y);
  }
  // the two regions on either side of an edge
  const sides = (e) => {
    const out = [];
    if (e[0] === 'h') {
      const x = e[1],
        y = e[2];
      if (x < 0 || x >= cols) return out;
      if (y - 1 >= 0 && !solid(x, y - 1)) out.push(reg[nodeAt(x, y - 1, 'B')]);
      if (y < rows && !solid(x, y)) out.push(reg[nodeAt(x, y, 'T')]);
    } else if (e[0] === 'v') {
      const x = e[1],
        y = e[2];
      if (y < 0 || y >= rows) return out;
      if (x - 1 >= 0 && !solid(x - 1, y)) out.push(reg[nodeAt(x - 1, y, 'R')]);
      if (x < cols && !solid(x, y)) out.push(reg[nodeAt(x, y, 'L')]);
    } else {
      const key = e[1] + ',' + e[2],
        h = half.get(key);
      if (h !== undefined) {
        out.push(reg[h], reg[h + 1]);
      }
    }
    return out.filter((r) => r >= 0);
  };
  const doors = new Map(),
    links = Array.from({ length: nR }, () => []);
  for (const [i, es] of doorEdges) {
    const rs = new Set();
    for (const e of es) for (const r of sides(e)) rs.add(r);
    const arr = [...rs];
    doors.set(i, arr);
    for (let a = 0; a < arr.length; a++)
      for (let b = 0; b < arr.length; b++) if (a !== b) links[arr[a]].push([i, arr[b]]);
  }
  const walls = new Map();
  for (const [i, es] of wallEdges) {
    const rs = new Set();
    for (const e of es) for (const r of sides(e)) rs.add(r);
    walls.set(i, [...rs]);
  }
  // v51: cave entrance barriers. The side that looks like cave (cave floors, rock close by) is never "outside", so a cave that
  // runs off the map edge still starts dark until the DM clicks the entrance. A side holding the Party start is always the outside.
  {
    const ps = mapScene.objects.find((o) => o.type === 'partystart');
    let psR = -1;
    if (ps) {
      const x = Math.floor(ps.x / CELL),
        y = Math.floor(ps.y / CELL);
      if (x >= 0 && y >= 0 && x < cols && y < rows && !solid(x, y) && !half.has(x + ',' + y)) psR = reg[y * cols + x];
    }
    const cvT = (x, y) => {
      if (x < 0 || y < 0 || x >= cols || y >= rows) return 0;
      const t = mapScene.terrain[x + ',' + y] || mapScene.bg;
      if (t === SOLID) return 0.4;
      if (UNDER_BG[t]) return 1;
      return /grass|meadow|lush|forest|field|flower|sand|snow|tilled|road|path|cobble|setts|garden|farm|wood|plank/.test(
        t,
      )
        ? -1
        : 0;
    };
    for (const [i, es] of doorEdges) {
      const o = mapScene.objects[i];
      if (o.type !== 'caveentry') continue;
      let sa = 0,
        sb = 0;
      const RA = new Set(),
        RB = new Set();
      for (const e of es) {
        if (e[0] === 'd') continue;
        const hz = e[0] === 'h',
          x = e[1],
          y = e[2];
        for (let d = 0; d < 4; d++) {
          const w = 1 - d * 0.2;
          sa += cvT(hz ? x : x - 1 - d, hz ? y - 1 - d : y) * w;
          sb += cvT(hz ? x : x + d, hz ? y + d : y) * w;
        }
        if (hz) {
          if (x >= 0 && x < cols) {
            if (y - 1 >= 0 && !solid(x, y - 1)) RA.add(reg[nodeAt(x, y - 1, 'B')]);
            if (y < rows && !solid(x, y)) RB.add(reg[nodeAt(x, y, 'T')]);
          }
        } else if (y >= 0 && y < rows) {
          if (x - 1 >= 0 && !solid(x - 1, y)) RA.add(reg[nodeAt(x - 1, y, 'R')]);
          if (x < cols && !solid(x, y)) RB.add(reg[nodeAt(x, y, 'L')]);
        }
      }
      RA.delete(-1);
      RB.delete(-1);
      let inner;
      if (psR >= 0 && RA.has(psR)) inner = RB;
      else if (psR >= 0 && RB.has(psR)) inner = RA;
      else if (Math.abs(sa - sb) > 0.01) inner = sa > sb ? RA : RB;
      else {
        const r = ((Math.round(o.rot) % 360) + 360) % 360;
        inner = r >= 45 && r < 225 ? RA : RB;
      } // no clue from the ground: the stamp's local +y side
      for (const r of inner) if (!(RA.has(r) && RB.has(r))) outside.delete(r);
    }
  }
  vs.RG = { cols, rows, N, half, diag, reg, nR, outside, doors, links, walls, nodeAt };
  buildBuildings();
  vs.RG.disg = secretDisguises();
}
// region under a world point (or -1)
export function regionAt(px, py) {
  if (!vs.RG) return -1;
  const x = Math.floor(px / CELL),
    y = Math.floor(py / CELL);
  if (x < 0 || y < 0 || x >= vs.RG.cols || y >= vs.RG.rows || isSolidCell(x, y)) return -1;
  const key = x + ',' + y,
    h = vs.RG.half.get(key);
  if (h === undefined) return vs.RG.reg[y * vs.RG.cols + x];
  const u = px / CELL - x,
    v = py / CELL - y;
  return vs.RG.reg[h + (inA({ r: vs.RG.diag.get(key) }, u, v) ? 0 : 1)];
}
/* ---------- Buildings and roofs ----------
   A building = walls, doors and windows joined end to end that close off some floor. Its rooms (grouped by the doors
   and windows between them) share one roof. The roof is on until any of its rooms is seen (an outside door or window
   opens, or the DM reveals a room), then stays off until Reset. No roof for: underground maps, castle walls and
   palisades, ruined/cave walls, or a building with an open gap (floor boxed in by its walls but reachable from outside).
   Roof stamps placed in the editor are used for a building when it has any; otherwise a hipped roof is drawn. */
export const NOROOF_WALL = new Set(['castlewall', 'palisade']);
export const RUIN_WALL = new Set(['ruinwall', 'cavewall']);
export const WOOD_WALL = new Set(['woodwall', 'brokenplank', 'saggingwall']);
export const BRICK_WALL = new Set(['brickwall']);
export const HEARTH = new Set(['fireplace', 'stove']);
export const isTree = (t) => {
  const d = STAMPS[t];
  return !!(d && d.cat === 'Trees & plants' && !d.decal && Math.max(d.w, d.h) >= 1.5);
};
export const ROOF_O = 0.15;
// eaves overhang, cells
export function roofRects(cells) {
  let x0 = 1e9,
    y0 = 1e9,
    x1 = -1e9,
    y1 = -1e9;
  for (const [x, y] of cells) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  const W = x1 - x0 + 1,
    H = y1 - y0 + 1,
    A = new Uint8Array(W * H),
    U = new Uint8Array(W * H);
  for (const [x, y] of cells) {
    A[(y - y0) * W + x - x0] = 1;
    U[(y - y0) * W + x - x0] = 1;
  }
  const pre = (a) => {
    const P = new Int32Array((W + 1) * (H + 1));
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++)
        P[(y + 1) * (W + 1) + x + 1] =
          a[y * W + x] + P[y * (W + 1) + x + 1] + P[(y + 1) * (W + 1) + x] - P[y * (W + 1) + x];
    return P;
  };
  const sum = (P, a, b, c, d) =>
    P[(d + 1) * (W + 1) + c + 1] - P[b * (W + 1) + c + 1] - P[(d + 1) * (W + 1) + a] + P[b * (W + 1) + a];
  const PA = pre(A),
    out = [];
  let left = cells.length;
  while (left > 0 && out.length < 12) {
    const PU = pre(U);
    let best = null,
      bs = -1;
    for (let b = 0; b < H; b++)
      for (let a = 0; a < W; a++) {
        if (!A[b * W + a]) continue;
        for (let d = b; d < H; d++) {
          if (!A[d * W + a]) break;
          for (let c = a; c < W; c++) {
            const area = (c - a + 1) * (d - b + 1);
            if (sum(PA, a, b, c, d) !== area) break;
            const u = sum(PU, a, b, c, d);
            if (!u) continue;
            const sc = u * 10000 + area;
            if (sc > bs) {
              bs = sc;
              best = [a, b, c, d];
            }
          }
        }
      }
    if (!best) break;
    const [a, b, c, d] = best;
    for (let y = b; y <= d; y++)
      for (let x = a; x <= c; x++) {
        if (U[y * W + x]) {
          U[y * W + x] = 0;
          left--;
        }
      }
    out.push({ x: x0 + a, y: y0 + b, w: c - a + 1, h: d - b + 1 });
  }
  return out.sort((p, q) => p.w * p.h - q.w * q.h);
}
// small wings first, main roof drawn last (on top where level pieces overlap)
export function buildBuildings() {
  const B = [];
  vs.RG.buildings = B;
  vs.RG.bOf = new Map();
  vs.RG.winFlip = new Map();
  if (UNDER_BG[mapScene.bg]) return;
  const cols = mapScene.cols,
    rows = mapScene.rows,
    objs = mapScene.objects;
  // 1. join pieces that share an end point
  const pieces = [];
  objs.forEach((o, i) => {
    if ((CLICK.has(o.type) && o.type !== 'caveentry') || (blocksSight(o.type) && !NOROOF_WALL.has(o.type)))
      pieces.push(i);
  });
  const par = new Map(),
    find = (a) => {
      while (par.get(a) !== a) {
        par.set(a, par.get(par.get(a)));
        a = par.get(a);
      }
      return a;
    },
    at = new Map();
  for (const i of pieces) {
    par.set(i, i);
    const o = objs[i],
      d = STAMPS[o.type],
      hl = ((d.w || 1) * (o.len || 1) * o.scale * CELL) / 2,
      a = (o.rot * Math.PI) / 180;
    for (const sg of [-1, 1]) {
      const k =
          Math.round((o.x + Math.cos(a) * hl * sg) / CELL) + ',' + Math.round((o.y + Math.sin(a) * hl * sg) / CELL),
        j = at.get(k);
      if (j === undefined) at.set(k, i);
      else {
        const p = find(i),
          q = find(j);
        if (p !== q) par.set(p, q);
      }
    }
  }
  const comps = new Map();
  for (const i of pieces) {
    const r = find(i);
    if (!comps.has(r)) comps.set(r, []);
    comps.get(r).push(i);
  }
  for (const ids of comps.values()) {
    if (ids.length < 4 || ids.some((i) => RUIN_WALL.has(objs[i].type))) continue;
    // 2. what these walls close off: flood in from just outside their bounding box
    const H = new Set(),
      Vv = new Set(),
      Dg = new Set();
    let bx0 = 1e9,
      by0 = 1e9,
      bx1 = -1e9,
      by1 = -1e9;
    const grow = (x, y) => {
      bx0 = Math.min(bx0, x);
      by0 = Math.min(by0, y);
      bx1 = Math.max(bx1, x);
      by1 = Math.max(by1, y);
    };
    for (const i of ids)
      for (const e of objEdges(objs[i])) {
        if (e[0] === 'h') {
          H.add(e[1] + ',' + e[2]);
          grow(e[1], e[2] - 1);
          grow(e[1], e[2]);
        } else if (e[0] === 'v') {
          Vv.add(e[1] + ',' + e[2]);
          grow(e[1] - 1, e[2]);
          grow(e[1], e[2]);
        } else {
          Dg.add(e[1] + ',' + e[2]);
          grow(e[1], e[2]);
        }
      }
    if (bx0 > bx1) continue;
    const X0 = bx0 - 1,
      Y0 = by0 - 1,
      X1 = bx1 + 1,
      Y1 = by1 + 1,
      W = X1 - X0 + 1,
      Hh = Y1 - Y0 + 1,
      seen = new Uint8Array(W * Hh),
      q = [],
      ix = (x, y) => (y - Y0) * W + (x - X0);
    for (let x = X0; x <= X1; x++)
      for (const y of [Y0, Y1]) {
        if (!seen[ix(x, y)]) {
          seen[ix(x, y)] = 1;
          q.push([x, y]);
        }
      }
    for (let y = Y0; y <= Y1; y++)
      for (const x of [X0, X1]) {
        if (!seen[ix(x, y)]) {
          seen[ix(x, y)] = 1;
          q.push([x, y]);
        }
      }
    while (q.length) {
      const [x, y] = q.pop();
      for (const [dx, dy, k] of [
        [1, 0, 'v' + (x + 1) + ',' + y],
        [-1, 0, 'v' + x + ',' + y],
        [0, 1, 'h' + x + ',' + (y + 1)],
        [0, -1, 'h' + x + ',' + y],
      ]) {
        const nx = x + dx,
          ny = y + dy;
        if (nx < X0 || ny < Y0 || nx > X1 || ny > Y1 || seen[ix(nx, ny)]) continue;
        if ((k[0] === 'v' ? Vv : H).has(k.slice(1))) continue;
        if (Dg.has(nx + ',' + ny)) {
          seen[ix(nx, ny)] = 1;
          continue;
        }
        seen[ix(nx, ny)] = 1;
        q.push([nx, ny]);
      }
    }
    const inside = [];
    for (let y = by0; y <= by1; y++)
      for (let x = bx0; x <= bx1; x++)
        if (!seen[ix(x, y)] && !Dg.has(x + ',' + y) && x >= 0 && y >= 0 && x < cols && y < rows && !isSolidCell(x, y))
          inside.push([x, y]);
    if (inside.length < 2) continue;
    // 3. open gap? a reached cell walled in on all four sides by this building
    const blockedRay = (x, y, dx, dy) => {
      for (let X = x, Y = y; ;) {
        const k = dx ? 'v' + (dx > 0 ? X + 1 : X) + ',' + Y : 'h' + X + ',' + (dy > 0 ? Y + 1 : Y);
        if ((k[0] === 'v' ? Vv : H).has(k.slice(1))) return true;
        X += dx;
        Y += dy;
        if (X < bx0 || Y < by0 || X > bx1 || Y > by1) return false;
        if (Dg.has(X + ',' + Y)) return true;
      }
    };
    let gap = false;
    for (let y = by0; y <= by1 && !gap; y++)
      for (let x = bx0; x <= bx1; x++) {
        if (!seen[ix(x, y)] || Dg.has(x + ',' + y)) continue;
        if (blockedRay(x, y, 1, 0) && blockedRay(x, y, -1, 0) && blockedRay(x, y, 0, 1) && blockedRay(x, y, 0, -1)) {
          gap = true;
          break;
        }
      }
    if (gap) continue;
    // 4. split into buildings: rooms joined by doors/windows that lie inside the footprint
    const regs = new Set();
    for (const [x, y] of inside) {
      if (vs.RG.half.has(x + ',' + y)) continue;
      const r = vs.RG.reg[y * cols + x];
      if (r >= 0 && !vs.RG.outside.has(r)) regs.add(r);
    }
    if (!regs.size) continue;
    const rp = new Map();
    for (const r of regs) rp.set(r, r);
    const rf = (a) => {
      while (rp.get(a) !== a) a = rp.get(a);
      return a;
    };
    for (const [, rs] of vs.RG.doors)
      if (rs.length > 1 && rs.every((r) => regs.has(r)))
        for (let k = 1; k < rs.length; k++) {
          const a = rf(rs[0]),
            b = rf(rs[k]);
          if (a !== b) rp.set(a, b);
        }
    const groups = new Map();
    for (const r of regs) {
      const g = rf(r);
      if (!groups.has(g)) groups.set(g, new Set());
      groups.get(g).add(r);
    }
    let wood = 0,
      brick = 0;
    for (const i of ids) {
      const t = objs[i].type;
      if (WOOD_WALL.has(t)) wood++;
      else if (BRICK_WALL.has(t)) brick++;
    }
    const mat =
      wood > ids.length * 0.4
        ? hash2(ids[0], 77) < 0.25
          ? 'shake'
          : 'thatch'
        : brick > ids.length * 0.4
          ? 'shingle'
          : 'slate';
    for (const rs of groups.values()) {
      const bi = B.length,
        cells = inside.filter(([x, y]) => !vs.RG.half.has(x + ',' + y) && rs.has(vs.RG.reg[y * cols + x]));
      const b = { regs: rs, cells, mat, rects: roofRects(cells), manual: [], chim: [], wins: [] };
      B.push(b);
      for (const r of rs) vs.RG.bOf.set(r, bi);
    }
  }
  // roof stamps, chimneys over hearths, windows facing out
  objs.forEach((o, i) => {
    const r = regionAt(o.x, o.y),
      bi = vs.RG.bOf.get(r);
    if (STAMPS[o.type].roof) {
      if (bi !== undefined) B[bi].manual.push(i);
      return;
    }
    if (bi !== undefined && HEARTH.has(o.type) && B[bi].chim.length < 2) B[bi].chim.push([o.x / CELL, o.y / CELL]);
  });
  vs.RG.doors.forEach((rs, i) => {
    const o = objs[i];
    if (!WINDOWS.has(o.type)) return;
    const ins = rs.filter((r) => vs.RG.bOf.has(r)),
      out = rs.filter((r) => !vs.RG.bOf.has(r));
    if (!ins.length || !out.length) return;
    // which side is outdoors? test a point half a cell along local +y
    const a = (o.rot * Math.PI) / 180,
      px = o.x - Math.sin(a) * CELL * 0.5,
      py = o.y + Math.cos(a) * CELL * 0.5;
    vs.RG.winFlip.set(i, vs.RG.bOf.has(regionAt(px, py)));
    B[vs.RG.bOf.get(ins[0])].wins.push(i);
  });
}
// roofUp: the roof belongs on (building not entered yet); roofOn: it is drawn (not hidden by the mouse hovering it)
// TM1.25.1: V.roofs (DM: View → Roofs) shows or hides roofs on their own; unset (the TV) they follow dark rooms as before
export const roofsOn = () => (V.dark || V.roofs === true) && V.roofs !== false;
export const roofUp = (bi) => roofsOn() && !V.entered.has(bi);
export const roofOn = (bi) => roofUp(bi) && V.peekB !== bi && bldSeen(bi);
// v52: a roof only shows once the players can see some ground around it (a house inside a dark cave stays dark until
// the cave is lit). A building with no floor around it at all (boxed in by rock) keeps the old rule.
vs.RINGC = new Map();
vs.RINGSRC = null;
export function cellRing(cells) {
  if (vs.RINGSRC !== vs.RG) {
    vs.RINGC = new Map();
    vs.RINGSRC = vs.RG;
  }
  const inside = new Set(cells.map(([x, y]) => x + ',' + y)),
    out = new Set();
  for (const [x, y] of cells)
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx,
          Y = y + dy;
        if (
          (!dx && !dy) ||
          inside.has(X + ',' + Y) ||
          X < 0 ||
          Y < 0 ||
          X >= vs.RG.cols ||
          Y >= vs.RG.rows ||
          isSolidCell(X, Y)
        )
          continue;
        const r = regionAt((X + 0.5) * CELL, (Y + 0.5) * CELL);
        if (r >= 0) out.add(r);
      }
  return out;
}
export function ringSeen(ring, ex) {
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
  if (!b) return true;
  if (vs.RINGSRC !== vs.RG) {
    vs.RINGC = new Map();
    vs.RINGSRC = vs.RG;
  }
  let c = vs.RINGC.get(b);
  if (!c) {
    c = cellRing(b.cells);
    vs.RINGC.set(b, c);
  }
  return ringSeen(c, b.regs);
}
export function stampSeen(o) {
  if (vs.RINGSRC !== vs.RG) {
    vs.RINGC = new Map();
    vs.RINGSRC = vs.RG;
  }
  let c = vs.RINGC.get(o);
  if (!c) {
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
    c = cellRing(cells);
    vs.RINGC.set(o, c);
  }
  return ringSeen(c);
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
