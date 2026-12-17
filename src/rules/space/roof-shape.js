// The shape of one joined roof over a whole building. Pure geometry, in cells.
//
// Each rectangular wing gets a hipped roof (all slopes the same pitch), and wherever two wings overlap the higher roof
// surface is the one you see, the way real roof framing works. So an L, T or stepped building gets one roof whose wings
// meet in valleys, instead of separate roofs lying on top of each other. Heights: a facet's height at a point is its
// distance in from that facet's eave, so every facet is a plane, and the visible part of each facet is its own polygon
// minus the (convex) areas where another wing is higher.
const EAVES = 0.15; // how far a roof sticks out past its walls

/** A wing's roof with its eaves: [x, y, w, h]. */
export const withEaves = (r) => [r.x - EAVES, r.y - EAVES, r.w + 2 * EAVES, r.h + 2 * EAVES];

const evL = (f, p) => f[0] * p[0] + f[1] * p[1] + f[2];
const subL = (f, h) => [f[0] - h[0], f[1] - h[1], f[2] - h[2]];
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
const polyArea = (P) => {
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
const hipPlanes = (R) => [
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
        const found = [];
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
          if (Q.length >= 3 && polyArea(Q) > 1e-5) found.push(Q);
        });
        return found;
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
function topPlane(boxes, PL, t) {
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
function inConvex(Q, p) {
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
