// Ground outlines: marching squares, ink edges, riverbanks, diagonal half cells and the meeting-point effects.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import './level.js'; // load order: this file's code runs after the one before it, as in v63
import { newCanvas } from '../../core/canvas.js';
import { CELL } from '../../terrain/art/texture-kit.js';
import { TERRAIN } from '../../terrain/art/grounds.js';
import { INK, INK_RGB } from '../../stamps/kit/draw.js';
import { STAMPS } from '../../stamps/art/core-set.js';
import { SHORE_WET, SOLID, WET, hash2 } from '../../stamps/kit/tables.js';
import { pat } from './paper.js';
import { mapScene } from './level.js';
import { MCH } from './terrain-blend.js';
import { cellsIn, devCells } from './terrain-blend-2.js';

/* ---------- Rendering ---------- */
/* ---------- Terrain compositing: grid-painted cells -> blended organic edges ---------- */
export const MK = 12;
export function vnoise(x, y) {
  const xi = Math.floor(x),
    yi = Math.floor(y),
    xf = x - xi,
    yf = y - yi,
    u = xf * xf * (3 - 2 * xf),
    v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi),
    b = hash2(xi + 1, yi),
    c = hash2(xi, yi + 1),
    d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function blur1(src, dst, W, H, r, horiz) {
  const n = horiz ? W : H,
    m = horiz ? H : W,
    st = horiz ? 1 : W,
    ls = horiz ? W : 1,
    k = 1 / (2 * r + 1);
  for (let j = 0; j < m; j++) {
    const base = j * ls;
    let sum = 0;
    for (let i = -r; i <= r; i++) sum += src[base + Math.min(n - 1, Math.max(0, i)) * st];
    for (let i = 0; i < n; i++) {
      dst[base + i * st] = sum * k;
      sum += src[base + Math.min(n - 1, i + r + 1) * st] - src[base + Math.max(0, i - r) * st];
    }
  }
}
/* Marching squares: zero-level contour of a field, chained into polylines (sample coords). */
export function marching(F, W, H, act, cols) {
  const segs = [],
    I = (a, b) => a / (a - b);
  for (let y = 0; y < H - 1; y++) {
    const ar = act ? ((y / MK) | 0) * cols : 0;
    for (let x = 0; x < W - 1; x++) {
      if (act && !act[ar + ((x / MK) | 0)]) continue;
      const a = F[y * W + x],
        b = F[y * W + x + 1],
        c = F[(y + 1) * W + x + 1],
        d = F[(y + 1) * W + x],
        k = (a > 0 ? 8 : 0) | (b > 0 ? 4 : 0) | (c > 0 ? 2 : 0) | (d > 0 ? 1 : 0);
      if (k === 0 || k === 15) continue;
      const T = () => [x + I(a, b), y],
        R = () => [x + 1, y + I(b, c)],
        B = () => [x + I(d, c), y + 1],
        Lf = () => [x, y + I(a, d)];
      switch (k) {
        case 1:
        case 14:
          segs.push([Lf(), B()]);
          break;
        case 2:
        case 13:
          segs.push([B(), R()]);
          break;
        case 3:
        case 12:
          segs.push([Lf(), R()]);
          break;
        case 4:
        case 11:
          segs.push([T(), R()]);
          break;
        case 6:
        case 9:
          segs.push([T(), B()]);
          break;
        case 7:
        case 8:
          segs.push([Lf(), T()]);
          break;
        case 5:
          segs.push([Lf(), T()], [B(), R()]);
          break;
        case 10:
          segs.push([T(), R()], [Lf(), B()]);
          break;
      }
    }
  }
  const key = (q) => Math.round(q[0] * 512) + ',' + Math.round(q[1] * 512),
    map = new Map();
  segs.forEach((sg, i) => {
    for (const e of [0, 1]) {
      const kk = key(sg[e]);
      if (!map.has(kk)) map.set(kk, []);
      map.get(kk).push(i);
    }
  });
  const used = new Uint8Array(segs.length),
    polys = [];
  for (let i = 0; i < segs.length; i++) {
    if (used[i]) continue;
    used[i] = 1;
    const fwd = [segs[i][1]],
      back = [segs[i][0]];
    for (const arr of [fwd, back]) {
      for (;;) {
        const end = arr[arr.length - 1],
          ek = key(end),
          j = (map.get(ek) || []).find((n) => !used[n]);
        if (j === undefined) break;
        used[j] = 1;
        const sg = segs[j];
        arr.push(key(sg[0]) === ek ? sg[1] : sg[0]);
      }
    }
    const line = back.reverse().concat(fwd);
    if (line.length > 4) polys.push(line);
  }
  return polys;
}
/* Smooth a contour, convert to world units, attach outward normals (pointing to the lower side of F). */
export function worldPolys(polys, F, W, H) {
  const sc = CELL / MK,
    samp = (x, y) => F[Math.max(0, Math.min(H - 1, Math.round(y))) * W + Math.max(0, Math.min(W - 1, Math.round(x)))];
  return polys.map((pl) => {
    let pts = pl;
    for (let it = 0; it < 3; it++)
      pts = pts.map((q, i) => {
        const a = pts[Math.max(0, i - 1)],
          b = pts[Math.min(pts.length - 1, i + 1)];
        return [(a[0] + 2 * q[0] + b[0]) / 4, (a[1] + 2 * q[1] + b[1]) / 4];
      });
    let vote = 0;
    const nn = pts.map((q, i) => {
      const a = pts[Math.max(0, i - 2)],
        b = pts[Math.min(pts.length - 1, i + 2)],
        tx = b[0] - a[0],
        ty = b[1] - a[1],
        l = Math.hypot(tx, ty) || 1,
        nx = -ty / l,
        ny = tx / l;
      vote += samp(q[0] + nx * 2, q[1] + ny * 2) < samp(q[0] - nx * 2, q[1] - ny * 2) ? 1 : -1;
      return [nx, ny];
    });
    const sg = vote >= 0 ? 1 : -1;
    return pts.map((q, i) => ({ x: (q[0] + 0.5) * sc, y: (q[1] + 0.5) * sc, nx: nn[i][0] * sg, ny: nn[i][1] * sg }));
  });
}
export const isSolidCell = (x, y) =>
  x >= 0 &&
  y >= 0 &&
  x < mapScene.cols &&
  y < mapScene.rows &&
  (mapScene.terrain[x + ',' + y] || mapScene.bg) === SOLID;
/* Hand-inked border: a jittery main ink line, a broken second line just inside it, and grass tufts poking outward. */
export function inkEdge(g, pl, tufts, seed) {
  if (pl.length < 4) return;
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  if (tufts) {
    // soft shade on the outside of the edge (the bank), then short hatch strokes along the inside
    g.strokeStyle = 'rgba(50,40,20,.09)';
    g.lineWidth = 12;
    g.beginPath();
    pl.forEach((q, i) => {
      const x = q.x + q.nx * 7,
        y = q.y + q.ny * 7;
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    });
    g.stroke();
    g.strokeStyle = `rgba(${INK_RGB},.38)`;
    g.lineWidth = 1.1;
    g.beginPath();
    for (let i = 1; i < pl.length - 1; i++) {
      if (hash2(i, seed + 21) > 0.42) continue;
      const q = pl[i],
        tx = -q.ny,
        ty = q.nx,
        a = 3 + hash2(i, seed + 22) * 3,
        l = a + 4 + hash2(i, seed + 23) * 8,
        sl = (hash2(i, seed + 24) - 0.5) * 4;
      g.moveTo(q.x - q.nx * a, q.y - q.ny * a);
      g.lineTo(q.x - q.nx * l + tx * sl, q.y - q.ny * l + ty * sl);
    }
    g.stroke();
    g.strokeStyle = `rgba(${INK_RGB},.3)`;
    g.lineWidth = 1;
    g.beginPath(); // hatched grass shading just outside the bank
    for (let i = 1; i < pl.length - 1; i += 2) {
      if (hash2(i, seed + 31) > 0.35) continue;
      const q = pl[i],
        tx = -q.ny,
        ty = q.nx;
      for (let k = 0; k < 3; k++) {
        const o = 6 + k * 3.2;
        g.moveTo(q.x + q.nx * o + tx * 3, q.y + q.ny * o + ty * 3);
        g.lineTo(q.x + q.nx * (o + 5) - tx * 2, q.y + q.ny * (o + 5) - ty * 2);
      }
    }
    g.stroke();
  }
  g.strokeStyle = `rgba(${INK_RGB},.6)`;
  g.lineWidth = 1.5;
  g.beginPath();
  let pen = false;
  pl.forEach((q, i) => {
    if (hash2((i / 7) | 0, seed + 11) < 0.28) {
      pen = false;
      return;
    }
    const off = 7.5 + 3 * Math.sin(i * 0.31 + seed);
    const x = q.x - q.nx * off,
      y = q.y - q.ny * off;
    if (pen) g.lineTo(x, y);
    else {
      g.moveTo(x, y);
      pen = true;
    }
  });
  g.stroke();
  if (tufts) {
    g.strokeStyle = `rgba(${INK_RGB},.45)`;
    g.lineWidth = 1.1;
    g.beginPath();
    pl.forEach((q, i) => {
      if (i % 9 || hash2(i, seed + 13) < 0.5) return;
      const off = 14 + hash2(i, seed + 4) * 6,
        x = q.x - q.nx * off,
        y = q.y - q.ny * off,
        tx = -q.ny,
        ty = q.nx;
      g.moveTo(x - tx * 6, y - ty * 6);
      g.quadraticCurveTo(x + q.nx * 2, y + q.ny * 2, x + tx * 7, y + ty * 7);
    });
    g.stroke();
  }
  g.strokeStyle = INK;
  g.lineWidth = 2.8;
  g.beginPath();
  pl.forEach((q, i) => {
    const j = (hash2(i, seed) - 0.5) * 1.6,
      x = q.x + q.nx * j,
      y = q.y + q.ny * j;
    i ? g.lineTo(x, y) : g.moveTo(x, y);
  });
  g.stroke();
  if (tufts) {
    g.lineWidth = 1.5;
    g.beginPath();
    for (let i = 2; i < pl.length - 2; i += 2) {
      if (hash2(i, seed + 3) > 0.5) continue;
      const q = pl[i],
        tx = -q.ny,
        ty = q.nx,
        Ln = 3.5 + hash2(i, seed + 5) * 6;
      for (const k of [-1, 0, 1]) {
        if (k && hash2(i + k, seed + 9) < 0.4) continue;
        const bx = q.x + tx * k * 2.4,
          by = q.y + ty * k * 2.4,
          l = Ln * (k ? 0.65 : 1);
        g.moveTo(bx, by);
        g.lineTo(bx + q.nx * l + tx * k * 2, by + q.ny * l + ty * k * 2);
      }
    }
    g.stroke();
  }
  g.restore();
}
/* Top of a riverbank: a broken ink line with grass tufts hanging over onto the mud. */
export function bankEdge(g, pl, seed) {
  if (pl.length < 4) return;
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = 'rgba(60,45,20,.14)';
  g.lineWidth = 9;
  g.beginPath();
  pl.forEach((q, i) => {
    const x = q.x - q.nx * 4.5,
      y = q.y - q.ny * 4.5;
    i ? g.lineTo(x, y) : g.moveTo(x, y);
  });
  g.stroke();
  g.strokeStyle = `rgba(${INK_RGB},.6)`;
  g.lineWidth = 1.5;
  g.beginPath();
  let pen = false;
  pl.forEach((q, i) => {
    if (hash2((i / 9) | 0, seed + 2) < 0.2) {
      pen = false;
      return;
    }
    const j = (hash2(i, seed) - 0.5) * 1.4,
      x = q.x + q.nx * j,
      y = q.y + q.ny * j;
    if (pen) g.lineTo(x, y);
    else {
      g.moveTo(x, y);
      pen = true;
    }
  });
  g.stroke();
  g.strokeStyle = `rgba(${INK_RGB},.6)`;
  g.lineWidth = 1.3;
  g.beginPath();
  for (let i = 2; i < pl.length - 2; i += 2) {
    if (hash2(i, seed + 3) > 0.5) continue;
    const q = pl[i],
      tx = -q.ny,
      ty = q.nx,
      Ln = 3.5 + hash2(i, seed + 5) * 5;
    for (const k of [-1, 0, 1]) {
      if (k && hash2(i + k, seed + 9) < 0.35) continue;
      const bx = q.x + q.nx * 2.5 + tx * k * 2.4,
        by = q.y + q.ny * 2.5 + ty * k * 2.4,
        l = Ln * (k ? 0.65 : 1);
      g.moveTo(bx, by);
      g.lineTo(bx - q.nx * l + tx * k * 1.6, by - q.ny * l + ty * k * 1.6);
    }
  }
  g.stroke();
  g.restore();
}
/* Cells crossed by a 45° wall are split along the wall: each half takes the ground of the neighbours on its side. */
export function diagCells() {
  const out = new Map(),
    cols = mapScene.cols,
    rows = mapScene.rows,
    T = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows ? null : mapScene.terrain[x + ',' + y] || mapScene.bg);
  for (const o of mapScene.objects) {
    const d = STAMPS[o.type];
    if (!d.wall) continue;
    const r = ((Math.round(o.rot) % 180) + 180) % 180;
    if (r !== 45 && r !== 135) continue;
    const cx = Math.floor(o.x / CELL),
      cy = Math.floor(o.y / CELL);
    if (cx < 0 || cy < 0 || cx >= cols || cy >= rows) continue;
    const own = T(cx, cy),
      up = T(cx, cy - 1),
      dn = T(cx, cy + 1),
      lf = T(cx - 1, cy),
      rt = T(cx + 1, cy);
    // r=45 runs top-left→bottom-right: halves are top-right (up/right) and bottom-left (left/down); r=135: top-left (up/left) and bottom-right (right/down)
    const pick = (a, b, o1, o2) => {
      const c = [a, b].filter(Boolean);
      if (!c.length) return own;
      if (c.length === 1 || c[0] === c[1]) return c[0];
      return c[0] !== o1 && c[0] !== o2 ? c[0] : c[1];
    };
    let A, B;
    if (r === 45) {
      A = pick(up, rt, lf, dn);
      B = pick(lf, dn, up, rt);
    } else {
      A = pick(up, lf, rt, dn);
      B = pick(rt, dn, up, lf);
    }
    out.set(cx + ',' + cy, { x: cx, y: cy, r, A, B });
  }
  return out;
}
export const diagKey = () => {
  const m = diagCells();
  return [...m.values()].map((c) => c.x + ',' + c.y + c.r + c.A + c.B).join('|');
};
// which half of a split cell a point (u,v in 0..1) falls in
export const inA = (c, u, v) => (c.r === 45 ? u > v : u + v < 1);
export function drawDiagHalves(g) {
  for (const c of diagCells().values()) {
    const X = c.x * CELL,
      Y = c.y * CELL,
      C0 = CELL;
    const tri = (pts, t) => {
      g.beginPath();
      pts.forEach(([u, v], i) => (i ? g.lineTo(X + u * C0, Y + v * C0) : g.moveTo(X + u * C0, Y + v * C0)));
      g.closePath();
      g.fillStyle = pat(g, t);
      g.fill();
    };
    if (c.r === 45) {
      tri(
        [
          [0, 0],
          [1, 0],
          [1, 1],
        ],
        c.A,
      );
      tri(
        [
          [0, 0],
          [0, 1],
          [1, 1],
        ],
        c.B,
      );
    } else {
      tri(
        [
          [0, 0],
          [1, 0],
          [0, 1],
        ],
        c.A,
      );
      tri(
        [
          [1, 0],
          [1, 1],
          [0, 1],
        ],
        c.B,
      );
    }
  }
}
/* ---------- v18: meeting-point bands ----------
   Where two particular terrains meet, a band is added on one side, following the same wavy edge as the textures:
   lava cools to a black crust against water, ground next to lava is scorched, sand gets wet sand and a foam line against
   open water (instead of the muddy bank), stone and cave floors look wet beside water and pools, water freezes along its
   banks in winter (or next to snow), sewer sludge stains the stone around it, grass creeps into the outer joints of paving
   next to it and loose cobbles spill onto the ground beside a cobbled road. Built sparsely (8×8-cell chunks) with the masks. */
export const NOMUD = new Set([
  'sand',
  'shore',
  'dunegrass',
  'snow',
  'patchysnow',
  'ice',
  'flagstone',
  'dtiles',
  'cobble',
  'wood',
  'marble',
  'setts',
  'brick',
  'stonepath',
  'mossflag',
  'cave',
  'damp',
  'scree',
  'fungus',
  'gravel',
  'volcanic',
  'basalt',
  'lavacracks',
  'lava',
  'void',
  'solid',
  'sunken',
  'open',
]);
export function fxRules() {
  const S_ = (a) => new Set(a),
    LIQ = S_(['water', 'pool', 'shallows', 'deepwater', 'abyss', 'sunken']),
    OPEN = SHORE_WET,
    SANDY = S_(['sand', 'shore', 'dunegrass']),
    STONEF = S_([
      'flagstone',
      'dtiles',
      'cobble',
      'marble',
      'setts',
      'brick',
      'stonepath',
      'mossflag',
      'cave',
      'damp',
      'scree',
      'gravel',
      'basalt',
      'volcanic',
      'stonydirt',
    ]),
    NATG = S_([
      'grass',
      'lush',
      'meadow',
      'forest',
      'patchy',
      'stonygrass',
      'dunegrass',
      'patchysnow',
      'dirt',
      'dirtdark',
      'dirtred',
      'dirtgrey',
      'cracked',
      'mud',
      'stonydirt',
      'tilled',
      'cropfield',
      'wheatfield',
      'sand',
      'shore',
      'snow',
      'pathsand',
    ]),
    LAND = S_(Object.keys(TERRAIN).filter((t) => !WET.has(t) && t !== 'lava' && t !== 'void' && t !== SOLID)),
    GREEN = S_(['grass', 'lush', 'meadow', 'forest', 'patchy', 'stonygrass', 'patchysnow']),
    EARTH = S_([
      'dirt',
      'dirtdark',
      'dirtred',
      'dirtgrey',
      'cracked',
      'mud',
      'patchy',
      'stonydirt',
      'grass',
      'lush',
      'meadow',
      'stonygrass',
      'pathsand',
      'forest',
    ]);
  return [
    { on: S_(['lava']), by: WET, w: 1, tex: 'fx_crust', a: 1, n: 0.35 },
    { on: NATG, by: S_(['lava']), w: 1.1, tex: 'fx_scorch', a: 0.92, n: 0.45 },
    { on: SANDY, by: OPEN, w: 0.65, col: [96, 74, 46], a: 0.5, n: 0.3 },
    { on: STONEF, by: LIQ, w: 0.55, col: [22, 24, 32], a: 0.45, n: 0.3 },
    {
      on: S_([...OPEN, 'pool']),
      by: mapScene.season === 'winter' ? LAND : S_(['snow', 'patchysnow']),
      w: 1,
      tex: 'fx_ice',
      a: 0.96,
      n: 0.4,
      crisp: 1,
    },
    { on: OPEN, by: SANDY, foam: 1, w: 0.9, col: [255, 255, 252], a: 0.9 },
    { on: STONEF, by: S_(['sludge']), w: 0.95, tex: 'fx_grime', a: 0.72, n: 0.6 },
    {
      on: S_(['flagstone', 'cobble', 'setts', 'stonepath', 'brick', 'mossflag']),
      by: GREEN,
      w: 0.65,
      tex: 'fx_weeds',
      a: 1,
      n: 0.6,
    },
    { on: EARTH, by: S_(['cobble', 'setts', 'stonepath']), w: 0.9, tex: 'fx_pebbles', a: 1, n: 0.6 },
  ];
}
export function* fxBuild({ sRank, types, rank, noise, needNoise, blur4, cols, rows, W, H }) {
  const out = [];
  if (!mapScene.smooth) return out;
  const typeAt = (r0) => (r0 < 0 ? mapScene.bg : types[r0]),
    cellT = new Array(cols * rows);
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) cellT[y * cols + x] = mapScene.terrain[x + ',' + y] || mapScene.bg;
  const present = new Set(cellT),
    HALO = 2;
  for (const R of fxRules()) {
    if (![...R.on].some((t) => present.has(t)) || ![...R.by].some((t) => present.has(t))) continue;
    // cells of the "on" terrain with a "by" terrain within reach → chunks to build
    const rad = Math.ceil(R.w) + 1,
      P = new Int32Array((cols + 1) * (rows + 1));
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++)
        P[(y + 1) * (cols + 1) + x + 1] =
          (R.by.has(cellT[y * cols + x]) ? 1 : 0) +
          P[y * (cols + 1) + x + 1] +
          P[(y + 1) * (cols + 1) + x] -
          P[y * (cols + 1) + x];
    const box = (x0, y0, x1, y1) => {
      x0 = Math.max(0, x0);
      y0 = Math.max(0, y0);
      x1 = Math.min(cols, x1);
      y1 = Math.min(rows, y1);
      return P[y1 * (cols + 1) + x1] - P[y0 * (cols + 1) + x1] - P[y1 * (cols + 1) + x0] + P[y0 * (cols + 1) + x0];
    };
    const NX = Math.ceil(cols / MCH),
      NY = Math.ceil(rows / MCH),
      hit = new Uint8Array(NX * NY);
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++)
        if (R.on.has(cellT[y * cols + x]) && box(x - rad, y - rad, x + rad + 1, y + rad + 1))
          hit[((y / MCH) | 0) * NX + ((x / MCH) | 0)] = 1;
    let mxB = -2;
    for (const t of R.by) {
      const rr = t === mapScene.bg ? -1 : rank[t];
      if (rr !== undefined && rr > mxB) mxB = rr;
    }
    const wins = [];
    for (let ky = 0; ky < NY; ky++)
      for (let kx = 0; kx < NX; kx++) {
        if (!hit[ky * NX + kx]) continue;
        const cx0 = kx * MCH,
          cy0 = ky * MCH,
          cx1 = Math.min(cols, cx0 + MCH),
          cy1 = Math.min(rows, cy0 + MCH),
          wx0 = Math.max(0, cx0 - HALO - 1),
          wy0 = Math.max(0, cy0 - HALO - 1),
          wx1 = Math.min(cols, cx1 + HALO + 1),
          wy1 = Math.min(rows, cy1 + HALO + 1);
        const rx0 = Math.max(0, cx0 - 1),
          ry0 = Math.max(0, cy0 - 1),
          rx1 = Math.min(cols, cx1 + 1),
          ry1 = Math.min(rows, cy1 + 1);
        needNoise(rx0, ry0, rx1, ry1);
        const Ww = (wx1 - wx0) * MK,
          Hw = (wy1 - wy0) * MK,
          ox = wx0 * MK,
          oy = wy0 * MK,
          N = Ww * Hw,
          nb = new Float32Array(N),
          on = new Float32Array(N),
          wide = new Float32Array(N),
          tmp = new Float32Array(N),
          rk = new Int16Array(N);
        for (let y = 0; y < Hw; y++)
          for (let x = 0; x < Ww; x++) {
            const r0 = sRank[(y + oy) * W + x + ox],
              t = typeAt(r0),
              q = y * Ww + x;
            rk[q] = r0;
            if (R.by.has(t)) nb[q] = wide[q] = 1;
            else if (R.on.has(t)) on[q] = 1;
          }
        blur4(nb, tmp, Ww, Hw, Math.round(MK * 0.5));
        blur4(on, tmp, Ww, Hw, Math.round(MK * 0.5));
        blur4(wide, tmp, Ww, Hw, Math.max(2, Math.round(MK * R.w * 0.55)));
        const Wc = (rx1 - rx0) * MK,
          Hc = (ry1 - ry0) * MK,
          c = newCanvas();
        c.width = Wc;
        c.height = Hc;
        const cg = c.getContext('2d'),
          id = cg.createImageData(Wc, Hc),
          d = id.data,
          col = R.col || [255, 255, 255];
        let any = 0;
        for (let Y = ry0 * MK; Y < ry1 * MK; Y++)
          for (let X = rx0 * MK; X < rx1 * MK; X++) {
            const q = (Y - oy) * Ww + (X - ox),
              p = Y * W + X,
              o = ((Y - ry0 * MK) * Wc + (X - rx0 * MK)) * 4;
            if (on[q] < 0.02) continue;
            const nz = noise[p],
              e = nb[q] - 0.5 + (mxB > rk[q] ? nz : -nz),
              inside = Math.max(0, Math.min(1, (-e - 0.025) / 0.06)),
              onV = Math.max(0, Math.min(1, (on[q] + nz - 0.5 + 0.07) / 0.14));
            if (!inside || !onV) continue;
            const cx = X / MK,
              cy = Y / MK,
              f = vnoise(cx * 3.1 + R.w * 17, cy * 3.1 + 7) - 0.5,
              f2 = vnoise(cx * 7.3 + 3, cy * 7.3 + R.w * 11) - 0.5;
            let b;
            if (R.foam) {
              const v = wide[q];
              b =
                Math.max(0, Math.min(1, (v - 0.3) / 0.07)) * Math.max(0, Math.min(1, (f + f2 * 0.6 + 0.12) / 0.12)) +
                Math.max(0, 1 - Math.abs(v - 0.13) / 0.025) * Math.max(0, Math.min(1, (f2 + f * 0.5) / 0.1)) * 0.8;
            } else if (R.crisp) {
              const v = wide[q] * (1 + f * 2 * R.n + f2 * 0.5);
              b = Math.max(0, Math.min(1, (v - 0.19) / 0.03));
            } else {
              const v = wide[q] * (1 + f * 2 * R.n + f2 * 0.6);
              b = Math.max(0, Math.min(1, (v - 0.05) / 0.26));
              b = b * b * (3 - 2 * b);
            }
            const al = inside * onV * b * R.a;
            if (al <= 0.004) continue;
            any = 1;
            d[o] = col[0];
            d[o + 1] = col[1];
            d[o + 2] = col[2];
            d[o + 3] = al * 255;
          }
        yield;
        if (!any) continue;
        cg.putImageData(id, 0, 0);
        wins.push({ x: rx0, y: ry0, w: rx1 - rx0, h: ry1 - ry0, cx: cx0, cy: cy0, cw: cx1 - cx0, ch: cy1 - cy0, c });
      }
    if (wins.length) out.push({ tex: R.tex, wins });
  }
  return out;
}
export function drawFx(g, lg, fx, s, ox, oy, vr) {
  if (!fx || !fx.length) return;
  const cw = g.canvas.width,
    ch = g.canvas.height;
  for (const F of fx)
    for (const w of F.wins) {
      if (!cellsIn(w.cx, w.cy, w.cw, w.ch, vr)) continue;
      const d = devCells(w.cx, w.cy, w.cw, w.ch, s, ox, oy, cw, ch);
      if (!d) continue;
      if (!F.tex) {
        g.save();
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.beginPath();
        g.rect(d.x, d.y, d.w, d.h);
        g.clip();
        g.setTransform(s, 0, 0, s, ox, oy);
        g.drawImage(w.c, w.x * CELL, w.y * CELL, w.w * CELL, w.h * CELL);
        g.restore();
        continue;
      }
      lg.save();
      lg.globalCompositeOperation = 'source-over';
      lg.setTransform(1, 0, 0, 1, 0, 0);
      lg.clearRect(d.x, d.y, d.w, d.h);
      lg.beginPath();
      lg.rect(d.x, d.y, d.w, d.h);
      lg.clip();
      lg.setTransform(s, 0, 0, s, ox, oy);
      lg.fillStyle = pat(lg, F.tex);
      lg.fillRect(w.cx * CELL, w.cy * CELL, w.cw * CELL, w.ch * CELL);
      lg.globalCompositeOperation = 'destination-in';
      lg.drawImage(w.c, w.x * CELL, w.y * CELL, w.w * CELL, w.h * CELL);
      lg.restore();
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(lg.canvas, d.x, d.y, d.w, d.h, d.x, d.y, d.w, d.h);
      g.restore();
    }
}
