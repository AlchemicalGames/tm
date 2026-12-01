// Blend masks for each ground layer, the rough rim of solid rock, then painting the ground: hard cells or blended layers, raised ground and cliffs.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import './terrain-edges.js'; // load order: this file's code runs after the one before it, as in v63
import { newCanvas } from '../../core/canvas.js';
import { sceneVars } from './scene-vars.js';
import { CELL } from '../../terrain/art/texture-kit.js';
import { TERRAIN } from '../../terrain/art/grounds.js';
import { BUILT, FAMS, SHORE_WET, SOLID, VOLC, WET, blends } from '../../stamps/kit/tables.js';
import { mapScene } from './level.js';
import { MK, NOMUD, blur1, diagCells, diagKey, fxBuild, inA, marching, vnoise, worldPolys } from './terrain-edges.js';

sceneVars.maskCache = { key: null, masks: [] };
/* Sparse terrain masks (v17). The map is split into MCH×MCH-cell chunks. For each terrain layer a chunk is empty, full
   (every cell within MHALO cells is this layer or one drawn above it) or mixed. Only mixed chunks get mask pixels, computed
   in windows padded by MHALO cells so the blur matches a whole-map pass exactly; full chunks are plain rectangles.
   Same picture as the old whole-map masks at a fraction of the memory and time. */
export const MCH = 8;
export const MHALO = 5;
export const MNEAR = 2;
// MNEAR: a layer runs on under higher layers only within this many cells of its own cells
export const maskKey = () =>
  JSON.stringify([
    mapScene.cols,
    mapScene.rows,
    mapScene.bg,
    sceneVars.terrVer,
    diagKey(),
    mapScene.smooth,
    mapScene.season === 'winter',
  ]);
export function terrainMasks() {
  const key = maskKey();
  if (sceneVars.maskCache.key === key) return sceneVars.maskCache.masks;
  const it = maskSteps(key);
  let r;
  while (!(r = it.next()).done);
  return r.value;
}
/* the same work in steps (one per layer), so a caller can spread it over several frames: see runSliced */
export function* maskSteps(key) {
  const cols = mapScene.cols,
    rows = mapScene.rows,
    W = cols * MK,
    H = rows * MK,
    present = new Set(Object.values(mapScene.terrain)),
    diag = diagCells();
  for (const c of diag.values()) {
    present.add(c.A);
    present.add(c.B);
  }
  const types = Object.keys(TERRAIN).filter((t) => t !== mapScene.bg && t !== SOLID && present.has(t)),
    rank = {};
  types.forEach((t, i) => (rank[t] = i));
  const cellRank = new Int16Array(cols * rows).fill(-1);
  for (const k in mapScene.terrain) {
    const [x, y] = k.split(',').map(Number);
    if (x < cols && y < rows && rank[mapScene.terrain[k]] !== undefined)
      cellRank[y * cols + x] = rank[mapScene.terrain[k]];
  }
  const sRank = new Int16Array(W * H);
  for (let cy = 0; cy < rows; cy++)
    for (let cx = 0; cx < cols; cx++) {
      const c = diag.get(cx + ',' + cy);
      if (!c) {
        const r0 = cellRank[cy * cols + cx];
        for (let y = cy * MK; y < cy * MK + MK; y++) sRank.fill(r0, y * W + cx * MK, y * W + cx * MK + MK);
        continue;
      }
      for (let y = cy * MK; y < cy * MK + MK; y++)
        for (let x = cx * MK; x < cx * MK + MK; x++) {
          const t = inA(c, (x + 0.5) / MK - cx, (y + 0.5) / MK - cy) ? c.A : c.B;
          sRank[y * W + x] = rank[t] === undefined ? -1 : rank[t];
        }
    }
  /* Underground (bg solid): floor layers share the rock edge with the carve layer, so floor texture always reaches the rock wall.
     Rock cells within 3 cells of the floor take the layer of their nearest floor cell (the floor layers run on under the rock),
     then each layer's alpha is clipped by the carve layer's floor/rock field. Edges between two floor types keep their own blur. */
  const cd = mapScene.bg === SOLID ? carveData() : null,
    carve = cd && !cd.all && cd.F ? cd : null;
  if (carve) {
    const near = new Int16Array(cols * rows).fill(-2),
      q = [];
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const c = y * cols + x;
        if ((mapScene.terrain[x + ',' + y] || mapScene.bg) !== SOLID) {
          near[c] = cellRank[c];
          q.push(c);
        }
      }
    for (let d = 0; d < 3; d++) {
      const nq = [];
      for (const c of q) {
        const x = c % cols,
          y = (c / cols) | 0;
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
          [1, 1],
          [1, -1],
          [-1, 1],
          [-1, -1],
        ]) {
          const X = x + dx,
            Y = y + dy;
          if (X < 0 || Y < 0 || X >= cols || Y >= rows) continue;
          const n = Y * cols + X;
          if (near[n] === -2) {
            near[n] = near[c];
            nq.push(n);
          }
        }
      }
      q.length = 0;
      q.push(...nq);
    }
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const c = ((y / MK) | 0) * cols + ((x / MK) | 0);
        if (near[c] !== -2 && (mapScene.terrain[(c % cols) + ',' + ((c / cols) | 0)] || mapScene.bg) === SOLID)
          sRank[y * W + x] = near[c];
      }
  }
  // per cell: lowest and highest layer among its samples, and whether it holds open water / something else (for the riverbank)
  const shW = types.map((t) => SHORE_WET.has(t)),
    cMin = new Int16Array(cols * rows),
    cMax = new Int16Array(cols * rows),
    cSh = new Uint8Array(cols * rows);
  for (let cy = 0; cy < rows; cy++)
    for (let cx = 0; cx < cols; cx++) {
      let mn = 32767,
        mx = -32768,
        sh = 0;
      for (let y = cy * MK; y < cy * MK + MK; y++)
        for (let x = cx * MK; x < cx * MK + MK; x++) {
          const r0 = sRank[y * W + x];
          if (r0 < mn) mn = r0;
          if (r0 > mx) mx = r0;
          sh |= r0 >= 0 && shW[r0] ? 1 : 2;
        }
      const c = cy * cols + cx;
      cMin[c] = mn;
      cMax[c] = mx;
      cSh[c] = sh;
    }
  // per chunk, over the chunk plus its halo
  const NX = Math.ceil(cols / MCH),
    NY = Math.ceil(rows / MCH),
    kMin = new Int16Array(NX * NY),
    kMax = new Int16Array(NX * NY),
    kSh = new Uint8Array(NX * NY);
  for (let ky = 0; ky < NY; ky++)
    for (let kx = 0; kx < NX; kx++) {
      let mn = 32767,
        mx = -32768,
        sh = 0;
      for (let y = Math.max(0, ky * MCH - MHALO); y < Math.min(rows, (ky + 1) * MCH + MHALO); y++)
        for (let x = Math.max(0, kx * MCH - MHALO); x < Math.min(cols, (kx + 1) * MCH + MHALO); x++) {
          const c = y * cols + x;
          if (cMin[c] < mn) mn = cMin[c];
          if (cMax[c] > mx) mx = cMax[c];
          sh |= cSh[c];
        }
      const k = ky * NX + kx;
      kMin[k] = mn;
      kMax[k] = mx;
      kSh[k] = sh;
    }
  // value noise, filled in lazily per cell (only the cells some mask needs)
  const noise = new Float32Array(W * H),
    fnoise = new Float32Array(W * H),
    nDone = new Uint8Array(cols * rows);
  const needNoise = (x0, y0, x1, y1) => {
    for (let cy = y0; cy < y1; cy++)
      for (let cx = x0; cx < x1; cx++) {
        const ci = cy * cols + cx;
        if (nDone[ci]) continue;
        nDone[ci] = 1;
        for (let y = cy * MK; y < cy * MK + MK; y++)
          for (let x = cx * MK; x < cx * MK + MK; x++) {
            const px = (x + 0.5) / MK,
              py = (y + 0.5) / MK;
            noise[y * W + x] =
              (vnoise(px * 1.3, py * 1.3) - 0.5) * 0.24 + (vnoise(px * 3.2 + 17, py * 3.2 + 5) - 0.5) * 0.1;
            fnoise[y * W + x] =
              (vnoise(px * 4.3 + 11, py * 4.3 + 3) - 0.5) * 0.62 + (vnoise(px * 9 + 5, py * 9 + 29) - 0.5) * 0.25;
          }
      }
  };
  // chunk states (0 empty, 1 full, 2 mixed) → full rectangles + mixed components (padded windows that never overlap)
  const layout = (st) => {
    const fulls = [],
      seen = new Uint8Array(NX * NY);
    let comps = [];
    for (let ky = 0; ky < NY; ky++) {
      let run = -1;
      for (let kx = 0; kx <= NX; kx++) {
        const f = kx < NX && st[ky * NX + kx] === 1;
        if (f && run < 0) run = kx;
        else if (!f && run >= 0) {
          fulls.push([
            run * MCH,
            ky * MCH,
            Math.min(cols, kx * MCH) - run * MCH,
            Math.min(rows, (ky + 1) * MCH) - ky * MCH,
          ]);
          run = -1;
        }
      }
    }
    for (let k = 0; k < NX * NY; k++) {
      if (st[k] !== 2 || seen[k]) continue;
      const q = [k];
      seen[k] = 1;
      let x0 = 1e9,
        y0 = 1e9,
        x1 = -1,
        y1 = -1;
      while (q.length) {
        const c = q.pop(),
          cx = c % NX,
          cy = (c / NX) | 0;
        x0 = Math.min(x0, cx);
        y0 = Math.min(y0, cy);
        x1 = Math.max(x1, cx);
        y1 = Math.max(y1, cy);
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const X = cx + dx,
              Y = cy + dy;
            if (X < 0 || Y < 0 || X >= NX || Y >= NY) continue;
            const n = Y * NX + X;
            if (st[n] === 2 && !seen[n]) {
              seen[n] = 1;
              q.push(n);
            }
          }
      }
      comps.push([x0 * MCH, y0 * MCH, Math.min(cols, (x1 + 1) * MCH), Math.min(rows, (y1 + 1) * MCH)]);
    }
    // merge components whose 1-cell margins touch, so each mask pixel belongs to one component
    for (let again = true; again;) {
      again = false;
      for (let i = 0; i < comps.length && !again; i++)
        for (let j = i + 1; j < comps.length; j++) {
          const a = comps[i],
            b = comps[j];
          if (a[0] - 1 <= b[2] && b[0] - 1 <= a[2] && a[1] - 1 <= b[3] && b[1] - 1 <= a[3]) {
            comps[i] = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
            comps.splice(j, 1);
            again = true;
            break;
          }
        }
    }
    return { fulls, comps };
  };
  const bbOf = (L) => {
    let x0 = 1e9,
      y0 = 1e9,
      x1 = -1e9,
      y1 = -1e9;
    for (const r of L.fulls) {
      x0 = Math.min(x0, r[0]);
      y0 = Math.min(y0, r[1]);
      x1 = Math.max(x1, r[0] + r[2]);
      y1 = Math.max(y1, r[1] + r[3]);
    }
    for (const c of L.comps) {
      x0 = Math.min(x0, c.cx);
      y0 = Math.min(y0, c.cy);
      x1 = Math.max(x1, c.cx + c.cw);
      y1 = Math.max(y1, c.cy + c.ch);
    }
    L.bb = x1 > x0 ? [x0, y0, x1 - x0, y1 - y0] : null;
    return L;
  };
  const r = Math.round(MK * 0.5),
    wetB = WET.has(mapScene.bg),
    firstShore = types.find((x) => SHORE_WET.has(x));
  const F = new Float32Array(W * H),
    kwF = new Float32Array(W * H),
    act = new Uint8Array(cols * rows),
    masks = [];
  // run fn over each component's padded window; fn gets the window and the canvas region (core + 1 cell)
  const eachWindow = (comps, fn) =>
    comps.map(([cx0, cy0, cx1, cy1]) => {
      const wx0 = Math.max(0, cx0 - MHALO),
        wy0 = Math.max(0, cy0 - MHALO),
        wx1 = Math.min(cols, cx1 + MHALO),
        wy1 = Math.min(rows, cy1 + MHALO);
      const rx0 = Math.max(0, cx0 - 1),
        ry0 = Math.max(0, cy0 - 1),
        rx1 = Math.min(cols, cx1 + 1),
        ry1 = Math.min(rows, cy1 + 1);
      needNoise(rx0, ry0, rx1, ry1);
      for (let y = cy0; y < cy1; y++) act.fill(1, y * cols + cx0, y * cols + cx1);
      const Ww = (wx1 - wx0) * MK,
        Hw = (wy1 - wy0) * MK,
        ox = wx0 * MK,
        oy = wy0 * MK,
        Wc = (rx1 - rx0) * MK,
        Hc = (ry1 - ry0) * MK;
      const out = fn({
        Ww,
        Hw,
        ox,
        oy,
        wx0,
        wy0,
        rx0,
        ry0,
        Wc,
        Hc,
        each: (f) => {
          for (let y = ry0 * MK; y < ry1 * MK; y++)
            for (let x = rx0 * MK; x < rx1 * MK; x++)
              f(y * W + x, (y - oy) * Ww + (x - ox), ((y - ry0 * MK) * Wc + (x - rx0 * MK)) * 4, x, y);
        },
      });
      return Object.assign(out, {
        x: rx0,
        y: ry0,
        w: rx1 - rx0,
        h: ry1 - ry0,
        cx: cx0,
        cy: cy0,
        cw: cx1 - cx0,
        ch: cy1 - cy0,
      });
    });
  const blur4 = (a, b, Ww, Hw, rr) => {
    blur1(a, b, Ww, Hw, rr, true);
    blur1(b, a, Ww, Hw, rr, false);
    blur1(a, b, Ww, Hw, rr, true);
    blur1(b, a, Ww, Hw, rr, false);
  };
  const canvases = (Wc, Hc) => {
    const c = newCanvas();
    c.width = Wc;
    c.height = Hc;
    return c;
  };
  const cov = new Uint8Array(cols * rows),
    cAll = new Uint8Array(cols * rows),
    cAny = new Uint8Array(cols * rows);
  for (let i = 0; i < types.length; i++) {
    const t = types[i];
    yield;
    // cells this layer covers: its own, plus cells of higher layers within MNEAR cells of its own (so no gap shows between two textures)
    cov.fill(0);
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const c = y * cols + x;
        if (cMin[c] > i || cMax[c] < i) continue;
        for (let Y = Math.max(0, y - MNEAR); Y <= Math.min(rows - 1, y + MNEAR); Y++)
          for (let X = Math.max(0, x - MNEAR); X <= Math.min(cols - 1, x + MNEAR); X++) {
            const n = Y * cols + X;
            if (cov[n]) continue;
            if (Math.abs(X - x) <= 1 && Math.abs(Y - y) <= 1) {
              cov[n] = 1;
              continue;
            }
            const r2 = cellRank[n],
              tj = r2 < 0 ? mapScene.bg : types[r2];
            if (!FAMS[tj] || blends(t, tj)) cov[n] = 1;
          }
      }
    for (let c = 0; c < cols * rows; c++) {
      cAny[c] = cov[c] && cMax[c] >= i ? 1 : 0;
      cAll[c] = cov[c] && cMin[c] >= i ? 1 : 0;
    }
    const st = new Uint8Array(NX * NY);
    for (let ky = 0; ky < NY; ky++)
      for (let kx = 0; kx < NX; kx++) {
        let any = 0,
          all = 1;
        for (let y = Math.max(0, ky * MCH - MHALO); y < Math.min(rows, (ky + 1) * MCH + MHALO) && (all || !any); y++)
          for (let x = Math.max(0, kx * MCH - MHALO); x < Math.min(cols, (kx + 1) * MCH + MHALO); x++) {
            const c = y * cols + x;
            if (cAny[c]) any = 1;
            if (!cAll[c]) all = 0;
          }
        st[ky * NX + kx] = !any ? 0 : all ? (carve ? 2 : 1) : 2;
      }
    const lay = layout(st),
      wet = !!FAMS[t],
      liq = WET.has(t);
    act.fill(0);
    if (wet) kwF.fill(0);
    const comps = eachWindow(lay.comps, (wn) => {
      const { Ww, Hw, ox, oy, Wc, Hc } = wn,
        N = Ww * Hw,
        a = new Float32Array(N),
        b = new Float32Array(N);
      // each layer also covers cells of layers drawn above it, so nothing shows through between two painted textures
      for (let y = 0; y < Hw; y++) {
        const s0 = (y + oy) * W + ox,
          d0 = y * Ww,
          cr = (((y + oy) / MK) | 0) * cols;
        for (let x = 0; x < Ww; x++) a[d0 + x] = sRank[s0 + x] >= i && cov[cr + (((x + ox) / MK) | 0)] ? 1 : 0;
      }
      blur4(a, b, Ww, Hw, r);
      // liquids: kw = how close this pixel is to a lower liquid layer (1 at the shared edge); there the mask uses a wide, soft fade instead of the inked edge
      let kw = null,
        soft = null,
        hb = null,
        blA = null;
      if (wet) {
        kw = new Float32Array(N);
        soft = new Float32Array(N);
        hb = new Float32Array(N);
        blA = new Float32Array(N);
        const c2 = new Float32Array(N);
        let any = 0;
        for (let y = 0; y < Hw; y++)
          for (let x = 0; x < Ww; x++) {
            const q = y * Ww + x,
              r0 = sRank[(y + oy) * W + x + ox],
              own = r0 >= i && cov[(((y + oy) / MK) | 0) * cols + (((x + ox) / MK) | 0)],
              bl = !own && r0 < i && blends(t, r0 < 0 ? mapScene.bg : types[r0]);
            soft[q] = own ? 1 : 0;
            if (bl) {
              kw[q] = 1;
              blA[q] = 1;
              any = 1;
            }
          }
        if (any) {
          const rs = Math.round(MK * (liq ? 1.1 : 0.8));
          blur4(soft, c2, Ww, Hw, rs);
          blur4(blA, c2, Ww, Hw, rs);
          // share of this layer among itself and its family neighbours only (anything else doesn't thin the fade); hb = this layer or family, for the hard cut toward anything else
          for (let q = 0; q < N; q++) {
            const d = soft[q] + blA[q];
            hb[q] = d;
            soft[q] = d > 0.02 ? soft[q] / d : 0;
          }
          const rk = Math.round(MK * 0.9);
          blur1(kw, c2, Ww, Hw, rk, true);
          blur1(c2, kw, Ww, Hw, rk, false);
          for (let q = 0; q < N; q++) kw[q] = Math.min(1, kw[q] * 3);
        } else {
          kw = null;
          soft = null;
          hb = null;
          blA = null;
        }
      }
      const fill = canvases(Wc, Hc),
        edge = canvases(Wc, Hc),
        fi = fill.getContext('2d').createImageData(Wc, Hc),
        ei = edge.getContext('2d').createImageData(Wc, Hc);
      wn.each((p, q, o, X, Y) => {
        const v = a[q] + noise[p] - 0.5,
          k = kw ? kw[q] : 0,
          al0 =
            Math.max(0, Math.min(1, (v + 0.07) / 0.14)) * (1 - k) +
            (k
              ? Math.min(
                  Math.max(0, Math.min(1, soft[q] + noise[p] * 0.45 + (liq ? 0 : fnoise[p]))),
                  Math.max(0, Math.min(1, (hb[q] + noise[p] - 0.5 + 0.07) / 0.14)),
                )
              : 0) *
              k,
          cf = carve ? Math.max(0, Math.min(1, (carve.F[p] + 0.09) / 0.03)) : 1,
          al = al0 * cf,
          sm = al * al * (3 - 2 * al);
        fi.data[o] = fi.data[o + 1] = fi.data[o + 2] = 255;
        fi.data[o + 3] = sm * 255;
        ei.data[o] = 95;
        ei.data[o + 1] = 55;
        ei.data[o + 2] = 25;
        ei.data[o + 3] = v > 0 && sRank[p] <= i ? Math.max(0, 1 - v / 0.17) * 75 * (1 - k) : 0;
        F[p] = v;
        if (kw) kwF[p] = k;
      });
      fill.getContext('2d').putImageData(fi, 0, 0);
      edge.getContext('2d').putImageData(ei, 0, 0);
      return { fill, edge };
    });
    const polys = worldPolys(marching(F, W, H, act, cols), F, W, H);
    // liquids: mark contour points next to a lower liquid (no ink line there)
    {
      const sc = CELL / MK;
      for (const pl of polys)
        for (const q of pl) {
          const x = Math.max(0, Math.min(W - 1, Math.round(q.x / sc - 0.5))),
            y = Math.max(0, Math.min(H - 1, Math.round(q.y / sc - 0.5)));
          q.wk = wet && kwF[y * W + x] > 0.45;
          // v18: no ink where a higher layer lies just inside this edge (that layer inks the edge itself; with soft family edges this one would show through)
          if (!q.wk) {
            const ix = Math.max(0, Math.min(W - 1, Math.round((q.x - q.nx * CELL * 0.45) / sc - 0.5))),
              iy = Math.max(0, Math.min(H - 1, Math.round((q.y - q.ny * CELL * 0.45) / sc - 0.5)));
            if (sRank[iy * W + ix] > i) q.wk = true;
          }
        }
    }
    // riverbank: a muddy, pebbly band of irregular width just outside open water
    let shore = null;
    if (t === firstShore && !SHORE_WET.has(mapScene.bg)) {
      const st2 = new Uint8Array(NX * NY);
      for (let k = 0; k < NX * NY; k++) st2[k] = !(kSh[k] & 1) ? 0 : !(kSh[k] & 2) ? 1 : 2;
      const lay2 = layout(st2);
      act.fill(0);
      // one bank around all open water together (shallows, water, deep water, dark sea, sunken ruins)
      const comps2 = eachWindow(lay2.comps, (wn) => {
        const { Ww, Hw, ox, oy, Wc, Hc } = wn,
          N = Ww * Hw,
          u = new Float32Array(N),
          c2 = new Float32Array(N),
          mu = new Float32Array(N),
          nm = new Float32Array(N);
        for (let y = 0; y < Hw; y++)
          for (let x = 0; x < Ww; x++) {
            const r0 = sRank[(y + oy) * W + x + ox],
              q = y * Ww + x;
            if (r0 >= 0 && shW[r0]) u[q] = 1;
            else if (NOMUD.has(r0 < 0 ? mapScene.bg : types[r0])) nm[q] = 1;
            else mu[q] = 1;
          }
        blur4(u, c2, Ww, Hw, r);
        blur4(mu, c2, Ww, Hw, MK);
        blur4(nm, c2, Ww, Hw, MK);
        const fill = canvases(Wc, Hc),
          si = fill.getContext('2d').createImageData(Wc, Hc);
        wn.each((p, q, o, X, Y) => {
          const x = X / MK,
            y = Y / MK,
            mw = mu[q] / (mu[q] + nm[q] + 1e-4),
            v =
              u[q] < 0.02
                ? -1
                : u[q] +
                  noise[p] -
                  0.5 +
                  0.34 +
                  (vnoise(x * 1.7 + 40, y * 1.7 + 9) - 0.5) * 0.26 -
                  (1 - mw * mw * (3 - 2 * mw)) * 0.95;
          F[p] = v;
          const al = Math.max(0, Math.min(1, (v + 0.05) / 0.1));
          si.data[o] = si.data[o + 1] = si.data[o + 2] = 255;
          si.data[o + 3] = al * al * (3 - 2 * al) * 255;
        });
        fill.getContext('2d').putImageData(si, 0, 0);
        return { fill };
      });
      shore = bbOf({ fulls: lay2.fulls, comps: comps2, polys: worldPolys(marching(F, W, H, act, cols), F, W, H) });
    }
    masks.push(bbOf({ t, fulls: lay.fulls, comps, shore, wet, polys }));
  }
  yield;
  masks.fx = yield* fxBuild({ sRank, types, rank, noise, needNoise, blur4, cols, rows, W, H });
  sceneVars.maskCache = { key, masks };
  return masks;
}
sceneVars.carveCache = { key: null, d: null };
export function carveData() {
  const key = JSON.stringify([mapScene.cols, mapScene.rows, mapScene.bg, sceneVars.terrVer, mapScene.smooth]);
  if (sceneVars.carveCache.key === key) return sceneVars.carveCache.d;
  const cols = mapScene.cols,
    rows = mapScene.rows,
    T = (x, y) => mapScene.terrain[x + ',' + y] || mapScene.bg,
    sol = new Uint8Array(cols * rows),
    blt = new Uint8Array(cols * rows),
    vol = new Uint8Array(cols * rows);
  let ns = 0;
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      const t = T(x, y),
        i = y * cols + x;
      if (t === SOLID) {
        sol[i] = 1;
        ns++;
      } else {
        if (BUILT[t]) blt[i] = 1;
        if (VOLC[t]) vol[i] = 1;
      }
    }
  if (!ns || ns === cols * rows) {
    sceneVars.carveCache = { key, d: ns ? { all: 1 } : null };
    return sceneVars.carveCache.d;
  }
  const W = cols * MK,
    H = rows * MK,
    a = new Float32Array(W * H),
    b = new Float32Array(W * H),
    w = new Float32Array(W * H),
    F = new Float32Array(W * H),
    hard = new Uint8Array(W * H),
    vl = new Float32Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const c = ((y / MK) | 0) * cols + ((x / MK) | 0),
        p = y * W + x;
      a[p] = hard[p] = sol[c];
      w[p] = blt[c];
      vl[p] = vol[c];
    }
  const r = Math.round(MK * 0.55);
  blur1(a, b, W, H, r, true);
  blur1(b, a, W, H, r, false);
  blur1(a, b, W, H, r, true);
  blur1(b, a, W, H, r, false);
  const rw = Math.round(MK * 0.7);
  blur1(w, b, W, H, rw, true);
  blur1(b, w, W, H, rw, false);
  blur1(vl, b, W, H, rw, true);
  blur1(b, vl, W, H, rw, false);
  const m = newCanvas(),
    cl = newCanvas();
  m.width = cl.width = W;
  m.height = cl.height = H;
  const id = m.getContext('2d').createImageData(W, H),
    ci = cl.getContext('2d').createImageData(W, H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const p = y * W + x,
        cx = (x + 0.5) / MK,
        cy = (y + 0.5) / MK,
        k = mapScene.smooth ? Math.min(1, w[p] * 2.4) : 1;
      const soft =
          0.5 -
          a[p] +
          (vnoise(cx * 1.5 + 31, cy * 1.5 + 3) - 0.5) * 0.36 +
          (vnoise(cx * 4.4 + 5, cy * 4.4 + 19) - 0.5) * 0.16,
        hv = hard[p] ? -0.5 : 0.5,
        v = soft * (1 - k) + hv * k;
      F[p] = v;
      w[p] = k;
      const al = Math.max(0, Math.min(1, (-v + 0.01) / 0.07));
      id.data[p * 4] = id.data[p * 4 + 1] = id.data[p * 4 + 2] = 255;
      id.data[p * 4 + 3] = al * al * (3 - 2 * al) * 255;
    }
  m.getContext('2d').putImageData(id, 0, 0);
  // chamfer distance (in samples) from the floor into the rock; the rim's lit face fades out with depth
  const D = new Float32Array(W * H);
  for (let p = 0; p < W * H; p++) D[p] = F[p] >= 0 ? 0 : 1e6;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const p = y * W + x;
      if (!D[p]) continue;
      let v = D[p];
      if (x) v = Math.min(v, D[p - 1] + 1);
      if (y) {
        v = Math.min(v, D[p - W] + 1);
        if (x) v = Math.min(v, D[p - W - 1] + 1.414);
        if (x < W - 1) v = Math.min(v, D[p - W + 1] + 1.414);
      }
      D[p] = v;
    }
  for (let y = H - 1; y >= 0; y--)
    for (let x = W - 1; x >= 0; x--) {
      const p = y * W + x;
      if (!D[p]) continue;
      let v = D[p];
      if (x < W - 1) v = Math.min(v, D[p + 1] + 1);
      if (y < H - 1) {
        v = Math.min(v, D[p + W] + 1);
        if (x < W - 1) v = Math.min(v, D[p + W + 1] + 1.414);
        if (x) v = Math.min(v, D[p + W - 1] + 1.414);
      }
      D[p] = v;
    }
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const p = y * W + x;
      if (F[p] >= 0) {
        ci.data[p * 4 + 3] = 0;
        continue;
      }
      const cx = (x + 0.5) / MK,
        cy = (y + 0.5) / MK,
        wd = MK * (0.44 * w[p] + (1 - w[p]) * (0.26 + 0.26 * vnoise(cx * 0.9 + 3, cy * 0.9 + 8))),
        t = Math.max(0, Math.min(1, (D[p] - wd * 0.4) / (wd * 0.7)));
      ci.data[p * 4] = ci.data[p * 4 + 1] = ci.data[p * 4 + 2] = 255;
      ci.data[p * 4 + 3] = (1 - t * t * (3 - 2 * t)) * 255;
    }
  cl.getContext('2d').putImageData(ci, 0, 0);
  const sc = CELL / MK,
    samp = (x, y) => F[Math.max(0, Math.min(H - 1, Math.round(y))) * W + Math.max(0, Math.min(W - 1, Math.round(x)))],
    wAt = (x, y) => w[Math.max(0, Math.min(H - 1, Math.round(y))) * W + Math.max(0, Math.min(W - 1, Math.round(x)))],
    vAt = (x, y) => vl[Math.max(0, Math.min(H - 1, Math.round(y))) * W + Math.max(0, Math.min(W - 1, Math.round(x)))];
  const polys = marching(F, W, H).map((pl) => {
    let pts = pl;
    const N = pts.length,
      closed = N > 6 && Math.hypot(pts[0][0] - pts[N - 1][0], pts[0][1] - pts[N - 1][1]) < 0.01;
    if (closed) {
      pts = pts.slice(0, -1);
    }
    const M = pts.length,
      ix = (i) => (closed ? ((i % M) + M) % M : Math.max(0, Math.min(M - 1, i)));
    const k = pts.map((q) => 1 - wAt(q[0], q[1]));
    for (let it = 0; it < 3; it++)
      pts = pts.map((q, i) => {
        const A = pts[ix(i - 1)],
          B = pts[ix(i + 1)],
          f = k[i];
        return [q[0] + f * ((A[0] + 2 * q[0] + B[0]) / 4 - q[0]), q[1] + f * ((A[1] + 2 * q[1] + B[1]) / 4 - q[1])];
      });
    if (closed) {
      pts.push(pts[0]);
      k.push(k[0]);
    }
    let vote = 0;
    const nn = pts.map((q, i) => {
      const A = pts[ix(i - 2)],
        B = pts[ix(i + 2)],
        tx = B[0] - A[0],
        ty = B[1] - A[1],
        l = Math.hypot(tx, ty) || 1,
        nx = -ty / l,
        ny = tx / l;
      vote += samp(q[0] + nx * 2, q[1] + ny * 2) < samp(q[0] - nx * 2, q[1] - ny * 2) ? 1 : -1;
      return [nx, ny];
    });
    const sg = vote >= 0 ? 1 : -1;
    return pts.map((q, i) => ({
      x: (q[0] + 0.5) * sc,
      y: (q[1] + 0.5) * sc,
      nx: nn[i][0] * sg,
      ny: nn[i][1] * sg,
      b: 1 - k[i],
      v: vAt(q[0], q[1]),
    }));
  });
  sceneVars.carveCache = { key, d: { mask: m, clip: cl, polys, F, W, H } };
  return sceneVars.carveCache.d;
}
