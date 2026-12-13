// Viewer state; rooms from walls and doors; buildings and joined roofs; shelters.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import './rooms.js'; // load order: this file's code runs after the one before it, as in v63
import { vs } from './vars.js';
import {
  ROOF_O,
  V,
  bldAt,
  bldSeen,
  regionAt,
  roofOn,
  roofUp,
  stampRoofShown,
  stampRoofUp,
  stampSeen,
} from './rooms.js';
import { draw } from './screen-2.js';
import { VC, refreshFrames } from './screen.js';
import { linkBadge } from './session-2.js';
import { mapScene } from '../../../engine/scene/index.js';
import {
  CELL,
  INK,
  P,
  ROOFMAT,
  STAMPS,
  TAU,
  chimneyAt,
  fixed,
  mulberry,
  mute,
  ridge,
  shelterGeo,
  tracePts,
} from '../../../stamps/art/index.js';

// a facet of a big roof: the editor's roofFacet, with the course lines long enough for any roof size
export function roofFacetL(g, pts, mat, dir, sd, Lx, noEdge) {
  const M = ROOFMAT[mat],
    dx = dir[0],
    dy = dir[1],
    tx = -dy,
    ty = dx;
  let s0 = 1e9,
    s1 = -1e9;
  for (const [x, y] of pts) {
    const s = x * dx + y * dy;
    s0 = Math.min(s0, s);
    s1 = Math.max(s1, s);
  }
  tracePts(g, pts, true);
  g.fillStyle = mute(M.c);
  g.fill();
  g.save();
  g.clip();
  g.lineCap = 'round';
  const R = mulberry(sd * 131 + 7);
  let j = 0;
  for (let s = s1; s > s0 - 0.01; s -= M.rh, j++) {
    const ax = dx * s,
      ay = dy * s;
    if (mat === 'thatch') {
      g.strokeStyle = M.ink;
      g.lineWidth = 0.018;
      g.beginPath();
      for (let u = -Lx; u <= Lx; u += 0.1) {
        const w = 0.025 * Math.sin(u * 9 + j),
          x = ax + tx * u + dx * w,
          y = ay + ty * u + dy * w;
        u > -Lx ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.stroke();
      g.strokeStyle = 'rgba(110,80,30,.4)';
      g.lineWidth = 0.01;
      g.beginPath();
      for (let k = 0; k < Lx * 20; k++) {
        const u = -Lx + R() * 2 * Lx,
          o = R() * M.rh;
        g.moveTo(ax + tx * u - dx * o, ay + ty * u - dy * o);
        g.lineTo(ax + tx * u - dx * (o - 0.09), ay + ty * u - dy * (o - 0.09));
      }
      g.stroke();
      continue;
    }
    g.strokeStyle = M.ink;
    g.lineWidth = 0.016;
    g.beginPath();
    g.moveTo(ax - tx * Lx, ay - ty * Lx);
    g.lineTo(ax + tx * Lx, ay + ty * Lx);
    g.stroke();
    g.lineWidth = 0.011;
    g.beginPath();
    const off = ((j % 2) * M.tw) / 2;
    for (let u = -Lx + off; u < Lx; u += M.tw * (0.8 + R() * 0.4)) {
      g.moveTo(ax + tx * u, ay + ty * u);
      g.lineTo(ax + tx * u - dx * M.rh, ay + ty * u - dy * M.rh);
      if (R() < 0.1) {
        const c = mute(R() < 0.5 ? M.hi : '#3a3f46');
        g.save();
        g.fillStyle = c;
        g.globalAlpha = 0.45;
        g.beginPath();
        g.moveTo(ax + tx * u, ay + ty * u);
        g.lineTo(ax + tx * (u + M.tw * 0.8), ay + ty * (u + M.tw * 0.8));
        g.lineTo(ax + tx * (u + M.tw * 0.8) - dx * M.rh, ay + ty * (u + M.tw * 0.8) - dy * M.rh);
        g.lineTo(ax + tx * u - dx * M.rh, ay + ty * u - dy * M.rh);
        g.fill();
        g.restore();
      }
    }
    g.stroke();
  }
  const sh = dx * -0.6 + dy * -0.8;
  g.fillStyle = sh > 0 ? `rgba(255,246,220,${0.16 * sh})` : `rgba(28,20,44,${0.34 * -sh})`;
  g.fillRect(-Lx - 2, -Lx - 2, 2 * Lx + 4, 2 * Lx + 4);
  g.restore();
  if (!noEdge) P(g, pts, null, INK, 0.03);
}
export const rectOut = (r) => [r.x - ROOF_O, r.y - ROOF_O, r.w + 2 * ROOF_O, r.h + 2 * ROOF_O];
// in cells

/* ---------- v20: one joined roof over the whole building ----------
   Each rectangular wing gets a hipped roof (all slopes the same pitch), and wherever two wings overlap the higher roof
   surface is the one you see, the way real roof framing works. So an L, T or stepped building gets one roof whose
   wings meet in valleys, instead of separate roofs lying on top of each other. Heights: a facet's height at a point is
   its distance in from that facet's eave, so every facet is a plane and the visible part of each facet is its own
   polygon minus the (convex) areas where another wing is higher. */
export const evL = (f, p) => f[0] * p[0] + f[1] * p[1] + f[2];
export const subL = (f, h) => [f[0] - h[0], f[1] - h[1], f[2] - h[2]];
// keep the part of a polygon where the linear function f is >= 0
export function clipHalf(poly, f) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i],
      q = poly[(i + 1) % poly.length],
      a = evL(f, p),
      b = evL(f, q);
    if (a >= 0) out.push(p);
    if (a >= 0 !== b >= 0) {
      const t = a / (a - b);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  }
  return out;
}
export const polyArea = (P) => {
  let s = 0;
  for (let i = 0; i < P.length; i++) {
    const p = P[i],
      q = P[(i + 1) % P.length];
    s += p[0] * q[1] - q[0] * p[1];
  }
  return Math.abs(s) / 2;
};
export const boxPts = (R) => [
  [R[0], R[1]],
  [R[2], R[1]],
  [R[2], R[3]],
  [R[0], R[3]],
];
// the four facets of a hipped box [x0,y0,x1,y1]: [height plane, outward direction]
export const hipPlanes = (R) => [
  [
    [0, 1, -R[1]],
    [0, -1],
  ],
  [
    [0, -1, R[3]],
    [0, 1],
  ],
  [
    [1, 0, -R[0]],
    [-1, 0],
  ],
  [
    [-1, 0, R[2]],
    [1, 0],
  ],
];
export function roofPieces(boxes, eps) {
  const PL = boxes.map(hipPlanes),
    out = [];
  boxes.forEach((R, i) =>
    PL[i].forEach(([h, dir], k) => {
      let F = boxPts(R);
      for (let m = 0; m < 4 && F.length; m++) if (m !== k) F = clipHalf(F, subL(PL[i][m][0], h));
      if (F.length < 3 || polyArea(F) < 1e-4) return;
      // where another wing is higher than this facet. Level, same-facing pieces of two wings both draw (they overlap
      // seamlessly); holes are grown by eps so no hairline of a hidden facet shows along their edges.
      const holesAt = (e) => {
        const out = [];
        boxes.forEach((S, j) => {
          if (j === i) return;
          let Q = boxPts([S[0] - e, S[1] - e, S[2] + e, S[3] + e]);
          for (let m = 0; m < 4 && Q.length; m++) {
            const d = subL(PL[j][m][0], h);
            if (Math.abs(d[0]) < 1e-9 && Math.abs(d[1]) < 1e-9) {
              if (d[2] <= 1e-6) Q = [];
              continue;
            }
            Q = clipHalf(Q, [d[0], d[1], d[2] + e * Math.hypot(d[0], d[1])]);
          }
          if (Q.length >= 3 && polyArea(Q) > 1e-5) out.push(Q);
        });
        return out;
      };
      const exact = holesAt(0),
        holes = holesAt(eps); // exact: for the lines; grown: for clipping the facet
      if (exact.some((Q) => F.every((p) => inConvex(Q, p)))) return; // completely under another wing
      // crease lines: edges of this facet or of its holes where the roof surface on the other side slopes another way
      // (hips, ridges, valleys). Edges between level, same-facing pieces of two wings are left out so they join seamlessly.
      const lines = [],
        edges = (P, inward) => {
          let cx = 0,
            cy = 0;
          for (const p of P) {
            cx += p[0] / P.length;
            cy += p[1] / P.length;
          }
          for (let n = 0; n < P.length; n++) {
            const a = P[n],
              b = P[(n + 1) % P.length];
            if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.02) continue;
            const mx = (a[0] + b[0]) / 2,
              my = (a[1] + b[1]) / 2,
              dl = Math.hypot(cx - mx, cy - my) || 1,
              sg = inward ? 0.02 : -0.02,
              f = topPlane(boxes, PL, [mx + ((cx - mx) / dl) * sg, my + ((cy - my) / dl) * sg]);
            const v = [mx - ((cx - mx) / dl) * sg, my - ((cy - my) / dl) * sg]; // a point on the visible side of the edge: it must show this facet
            if (!inConvex(F, v) || exact.some((Q) => inConvex(Q, v))) continue;
            if (f && (Math.abs(f[0] - h[0]) > 1e-9 || Math.abs(f[1] - h[1]) > 1e-9))
              lines.push([a, b, inward ? P : null]);
          }
        };
      edges(F, false);
      exact.forEach((Q) => edges(Q, true));
      out.push({ F, dir, holes, exact, lines, i, k });
    }),
  );
  return out;
}
// the plane of the roof surface seen at point t (the highest wing there), or null outside every wing
export function topPlane(boxes, PL, t) {
  let best = null,
    bv = -1e9;
  boxes.forEach((R, j) => {
    if (t[0] < R[0] || t[0] > R[2] || t[1] < R[1] || t[1] > R[3]) return;
    let mf = null,
      mv = 1e9;
    for (const [f] of PL[j]) {
      const v = evL(f, t);
      if (v < mv) {
        mv = v;
        mf = f;
      }
    }
    if (mv > bv + 1e-9) {
      bv = mv;
      best = mf;
    }
  });
  return best;
}
// the stretch [t0,t1] of segment a→b inside convex polygon Q (null if it misses)
export function segInConvex(Q, a, b) {
  let cx = 0,
    cy = 0;
  for (const p of Q) {
    cx += p[0] / Q.length;
    cy += p[1] / Q.length;
  }
  let t0 = 0,
    t1 = 1;
  for (let n = 0; n < Q.length; n++) {
    const p = Q[n],
      q = Q[(n + 1) % Q.length];
    let nx = q[1] - p[1],
      ny = p[0] - q[0];
    if (nx * (cx - p[0]) + ny * (cy - p[1]) < 0) {
      nx = -nx;
      ny = -ny;
    }
    const fa = nx * (a[0] - p[0]) + ny * (a[1] - p[1]),
      fb = nx * (b[0] - p[0]) + ny * (b[1] - p[1]);
    if (fa < 0 && fb < 0) return null;
    if (fa < 0) t0 = Math.max(t0, fa / (fa - fb));
    else if (fb < 0) t1 = Math.min(t1, fa / (fa - fb));
  }
  return t1 > t0 ? [t0, t1] : null;
}
// is p inside (or on the edge of) a convex polygon?
export function inConvex(Q, p) {
  let sg = 0;
  for (let n = 0; n < Q.length; n++) {
    const a = Q[n],
      b = Q[(n + 1) % Q.length],
      c = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    if (Math.abs(c) < 1e-6 * Math.max(1, Math.hypot(b[0] - a[0], b[1] - a[1]))) continue;
    const s = c > 0 ? 1 : -1;
    if (sg && s !== sg) return false;
    sg = s;
  }
  return true;
}
export function joinedRoof(g, b, bi) {
  const bx = b.rects.map((r) => {
    const [x, y, w, h] = rectOut(r);
    return [x, y, x + w, y + h];
  });
  let X0 = 1e9,
    Y0 = 1e9,
    X1 = -1e9,
    Y1 = -1e9;
  for (const R of bx) {
    X0 = Math.min(X0, R[0]);
    Y0 = Math.min(Y0, R[1]);
    X1 = Math.max(X1, R[2]);
    Y1 = Math.max(Y1, R[3]);
  }
  const cx = (X0 + X1) / 2,
    cy = (Y0 + Y1) / 2,
    Lx = Math.max(X1 - X0, Y1 - Y0) / 2 + 1,
    big = Lx + 3,
    loc = bx.map((R) => [R[0] - cx, R[1] - cy, R[2] - cx, R[3] - cy]);
  const trace = (P) => {
    P.forEach((p, j) => (j ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
    g.closePath();
  };
  const cutOut = (P) => {
    g.beginPath();
    g.rect(-big, -big, 2 * big, 2 * big);
    trace(P);
    g.clip('evenodd');
  };
  g.save();
  g.translate(cx, cy);
  const tk = Math.abs(g.getTransform().a) || 1,
    pieces = roofPieces(loc, Math.min(0.02, Math.max(0.002, 0.9 / tk)));
  for (const pc of pieces) {
    const R = loc[pc.i],
      F = pc.F;
    g.save();
    g.beginPath();
    trace(F);
    g.clip();
    pc.holes.forEach(cutOut);
    roofFacetL(g, F, b.mat, pc.dir, bi * 13 + pc.i * 7 + pc.k, Lx, true);
    g.restore();
  }
  // hips, ridges and valleys go on after every facet (not clipped, so no hairline gaps): only their visible stretches
  for (const pc of pieces)
    for (const [a, b2, own] of pc.lines) {
      let t0 = 0,
        t1 = 1;
      if (own) {
        const iv = segInConvex(pc.F, a, b2);
        if (!iv) continue;
        [t0, t1] = iv;
      }
      for (const Q of pc.exact) {
        if (Q === own) continue;
        const iv = segInConvex(Q, a, b2);
        if (!iv) continue;
        if (iv[0] <= t0 + 1e-6 && iv[1] >= t1 - 1e-6) {
          t0 = 1;
          t1 = 0;
          break;
        }
        if (iv[0] <= t0 + 1e-6) t0 = Math.max(t0, iv[1]);
        else if (iv[1] >= t1 - 1e-6) t1 = Math.min(t1, iv[0]);
      }
      if (t1 - t0 > 0.002) {
        const P0 = [a[0] + (b2[0] - a[0]) * t0, a[1] + (b2[1] - a[1]) * t0],
          P1 = [a[0] + (b2[0] - a[0]) * t1, a[1] + (b2[1] - a[1]) * t1];
        if (Math.hypot(P1[0] - P0[0], P1[1] - P0[1]) > 0.02) ridge(g, [P0, P1], b.mat);
      }
    }
  // ink outline round the whole roof (each wing's eaves, minus the parts inside other wings)
  loc.forEach((R, i) => {
    g.save();
    loc.forEach((S, j) => {
      if (j !== i) cutOut(boxPts(S));
    });
    g.beginPath();
    g.rect(R[0], R[1], R[2] - R[0], R[3] - R[1]);
    g.strokeStyle = INK;
    g.lineWidth = 0.035;
    g.stroke();
    g.restore();
  });
  g.restore();
}
export function drawBuildingRoof(g, b, bi) {
  g.save();
  g.scale(CELL, CELL);
  fixed(() => {
    // shadow on the ground, then the joined roof, then chimneys
    g.save();
    g.translate(0.1, 0.13);
    g.fillStyle = 'rgba(35,22,70,.3)';
    g.beginPath();
    for (const r of b.rects) g.rect(...rectOut(r));
    g.fill();
    g.restore();
    joinedRoof(g, b, bi);
    for (const [x, y] of b.chim) {
      g.save();
      g.translate(x, y);
      g.scale(1.7, 1.7);
      chimneyAt(g, 0, 0, b.mat === 'shingle' || b.mat === 'slate', false);
      g.restore();
    }
  });
  g.restore();
}
// outline of every roof currently on (for trees on top and for cutting roofs out of the darkness)
export function roofPath(g, trees) {
  g.beginPath();
  let any = false;
  if (trees)
    for (const i of shelterList()) {
      if (shelterShut(i) && V.peekS !== i) {
        shelterPath(g, mapScene.objects[i]);
        any = true;
      }
    }
  vs.RG.buildings.forEach((b, bi) => {
    if (!roofOn(bi)) return;
    if (b.manual.length)
      b.manual.forEach((i) => {
        stampPath(g, mapScene.objects[i]);
        any = true;
      });
    else
      for (const r of b.rects) {
        const [x, y, w, h] = rectOut(r);
        g.rect(x * CELL, y * CELL, w * CELL, h * CELL);
        any = true;
      }
  });
  mapScene.objects.forEach((o) => {
    if (STAMPS[o.type].roof && bldAt(o) < 0 && stampRoofShown(o)) {
      stampPath(g, o);
      any = true;
    }
  });
  return any;
}
export function stampPath(g, o) {
  const d = STAMPS[o.type],
    a = (o.rot * Math.PI) / 180,
    hw = (d.w * o.scale * CELL * (o.len || 1)) / 2,
    hh = (d.h * o.scale * CELL) / 2,
    c = Math.cos(a),
    s = Math.sin(a);
  [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ].forEach(([x, y], k) => {
    const X = o.x + x * c - y * s,
      Y = o.y + x * s + y * c;
    k ? g.lineTo(X, Y) : g.moveTo(X, Y);
  });
  g.closePath();
}
/* v20: hover a roof and it comes off while the mouse stays over it. The rooms under it stay dark (only the walls show),
   so nothing is spoiled on the players' screen. */
export function inStamp(o, p) {
  const d = STAMPS[o.type],
    a = (-o.rot * Math.PI) / 180,
    dx = p.x - o.x,
    dy = p.y - o.y,
    lx = dx * Math.cos(a) - dy * Math.sin(a),
    ly = dx * Math.sin(a) + dy * Math.cos(a);
  return Math.abs(lx) <= (d.w * o.scale * CELL * (o.len || 1)) / 2 && Math.abs(ly) <= (d.h * o.scale * CELL) / 2;
}
export function roofAt(p) {
  if (!vs.RG || !(V.dark || V.roofs === true)) return null;
  {
    const si = shelterPeekAt(p);
    if (si >= 0) return { s: si };
  }
  const x = p.x / CELL,
    y = p.y / CELL;
  for (let bi = 0; bi < vs.RG.buildings.length; bi++) {
    if (!roofUp(bi) || !bldSeen(bi)) continue;
    const b = vs.RG.buildings[bi];
    if (
      b.manual.length
        ? b.manual.some((i) => inStamp(mapScene.objects[i], p))
        : b.rects.some((r) => {
            const [rx, ry, rw, rh] = rectOut(r);
            return x >= rx && y >= ry && x <= rx + rw && y <= ry + rh;
          })
    )
      return { b: bi };
  }
  for (let i = mapScene.objects.length - 1; i >= 0; i--) {
    const o = mapScene.objects[i];
    if (STAMPS[o.type].roof && bldAt(o) < 0 && stampRoofUp(o) && stampSeen(o) && inStamp(o, p)) return { o };
  }
  return null;
}
/* v44: hovering a windmill hides it until the mouse leaves it, so the building under it can be seen */
export function millPeek(p) {
  let m = null;
  if (p)
    for (let i = mapScene.objects.length - 1; i >= 0; i--) {
      const o = mapScene.objects[i];
      if (STAMPS[o.type].top && (!o.hid || V.found.has(i)) && inStamp(o, p)) {
        m = o;
        break;
      }
    }
  if (m === (V.peekM || null)) return;
  V.peekM = m;
  if (V.loaded && VC.ov) refreshFrames(false);
  draw();
}
export function setPeek(r) {
  const b = r && r.b !== undefined ? r.b : -1,
    o = (r && r.o) || null,
    si = r && r.s !== undefined ? r.s : -1;
  if (b === V.peekB && o === V.peekO && si === (V.peekS === undefined ? -1 : V.peekS)) return;
  V.peekB = b;
  V.peekO = o;
  V.peekS = si;
  if (V.loaded && VC.ov) refreshFrames(false);
  draw();
}
/* v33: shelters in the viewer — tents and round huts keep their roof on until the curtain is opened (V.open, like doors).
   Hovering a closed one lifts the roof (V.peekS) and shows the inside dark; tokens inside a closed one are hidden from players. */
export const shelterShut = (i) => V.dark && !V.open.has(i);
export function shelterShown(o) {
  if (!V.dark || !vs.RG || !V.vis) return true;
  const r = regionAt(o.x, o.y);
  return r < 0 || !!V.vis[r];
}
export function shelterObj(o, i) {
  return shelterShut(i) ? (V.peekS === i ? { ...o, type: o.type + '~dark' } : o) : { ...o, type: o.type + '~open' };
}
export function shLocal(o, p) {
  const a = (-o.rot * Math.PI) / 180,
    dx = p.x - o.x,
    dy = p.y - o.y,
    k = o.scale * CELL;
  return [(dx * Math.cos(a) - dy * Math.sin(a)) / k, (dx * Math.sin(a) + dy * Math.cos(a)) / k];
}
export function inShelter(o, p) {
  const G = shelterGeo(o.type),
    [x, y] = shLocal(o, p);
  return G.rect ? Math.abs(x) <= G.hw && Math.abs(y) <= G.hh : x * x + y * y <= G.r * G.r;
}
export function nearCurtain(o, p) {
  const G = shelterGeo(o.type),
    [x, y] = shLocal(o, p),
    fy = G.rect ? G.hh : G.r,
    pad = Math.max(0.1, 10 / (vs.zoom * o.scale * CELL));
  return Math.abs(x) <= G.dw + pad && Math.abs(y - fy) <= 0.2 + pad;
}
vs.SHL = null;
vs.SHLsrc = null;
vs.SHLn = -1;
export function shelterList() {
  if (vs.SHLsrc !== mapScene.objects || vs.SHLn !== mapScene.objects.length) {
    vs.SHLsrc = mapScene.objects;
    vs.SHLn = mapScene.objects.length;
    vs.SHL = [];
    mapScene.objects.forEach((o, i) => {
      if (STAMPS[o.type] && STAMPS[o.type].shelter) vs.SHL.push(i);
    });
  }
  return vs.SHL;
}
// click target: the curtain of any shelter, or anywhere on a closed one
export function shelterAt(p) {
  if (!V.dark) return -1;
  const L = shelterList();
  for (let k = L.length - 1; k >= 0; k--) {
    const i = L[k],
      o = mapScene.objects[i];
    if (!shelterShown(o)) continue;
    if (nearCurtain(o, p) || (shelterShut(i) && inShelter(o, p))) return i;
  }
  return -1;
}
export function shelterPeekAt(p) {
  const L = shelterList();
  for (let k = L.length - 1; k >= 0; k--) {
    const i = L[k],
      o = mapScene.objects[i];
    if (shelterShut(i) && shelterShown(o) && inShelter(o, p)) return i;
  }
  return -1;
}
export function inShutShelter(x, y) {
  const L = shelterList();
  for (const i of L) {
    if (shelterShut(i) && inShelter(mapScene.objects[i], { x, y })) return true;
  }
  return false;
}
export function shelterPath(g, o) {
  const G = shelterGeo(o.type),
    k = o.scale * CELL;
  g.save();
  g.translate(o.x, o.y);
  g.rotate((o.rot * Math.PI) / 180);
  g.scale(k, k);
  if (G.rect) {
    g.moveTo(-G.hw, -G.hh);
    g.lineTo(G.hw, -G.hh);
    g.lineTo(G.hw, G.hh);
    g.lineTo(-G.hw, G.hh);
    g.closePath();
  } else {
    g.moveTo(G.r, 0);
    g.arc(0, 0, G.r, 0, TAU);
    g.closePath();
  }
  g.restore();
}
export function shelterHover(vg, o, i, s, dpr) {
  const G = shelterGeo(o.type),
    fy = G.rect ? G.hh : G.r,
    k = o.scale * CELL;
  vg.setTransform(s, 0, 0, s, vs.panX * dpr, vs.panY * dpr);
  vg.translate(o.x, o.y);
  vg.rotate((o.rot * Math.PI) / 180);
  vg.strokeStyle = 'rgba(243,220,171,.85)';
  vg.lineWidth = 2 / s;
  vg.setLineDash([5 / s, 4 / s]);
  vg.strokeRect(-(G.dw + 0.1) * k, (fy - 0.16) * k, (G.dw + 0.1) * 2 * k, 0.34 * k);
  vg.setLineDash([]);
  vg.setTransform(1, 0, 0, 1, 0, 0);
  const a = (o.rot * Math.PI) / 180,
    wx = o.x - Math.sin(a) * fy * k,
    wy = o.y + Math.cos(a) * fy * k;
  linkBadge(
    vg,
    (vs.panX + wx * vs.zoom) * dpr,
    (vs.panY + wy * vs.zoom) * dpr,
    dpr,
    V.open.has(i) ? 'Close curtain' : 'Open curtain',
  );
}
export function computeVisible() {
  const vis = new Uint8Array(vs.RG.nR),
    q = [];
  const add = (r) => {
    if (r >= 0 && r < vs.RG.nR && !vis[r]) {
      vis[r] = 1;
      q.push(r);
    }
  };
  V.manual.forEach(add);
  if (V.sticky) V.seen.forEach(add);
  while (q.length) {
    const r = q.pop();
    for (const [i, o] of vs.RG.links[r]) if (V.open.has(i)) add(o);
  }
  if (V.sticky) for (let r = 0; r < vs.RG.nR; r++) if (vis[r]) V.seen.add(r);
  V.vis = vis;
  const dim = new Uint8Array(vs.RG.nR);
  mapScene.objects.forEach((o) => {
    if (o.type === 'knownarea') {
      const r = regionAt(o.x, o.y);
      if (r >= 0) dim[r] = 1;
    }
  });
  V.dim = dim;
  if (V.dark)
    vs.RG.buildings.forEach((b, bi) => {
      for (const r of b.regs)
        if (vis[r]) {
          V.entered.add(bi);
          break;
        }
    });
}
export function doorShown(i) {
  const rs = vs.RG.doors.get(i) || [];
  return !V.dark || !rs.length || rs.some((r) => V.vis[r] || (V.dim && V.dim[r]));
}
export function doorLit(i) {
  const rs = vs.RG.doors.get(i) || [];
  return !V.dark || !rs.length || rs.some((r) => V.vis[r]);
}
