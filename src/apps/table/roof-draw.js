// Draws the roof of a building (the table, the TV and players' pages): its shadow, the joined roof, the chimneys.
import { boxPts, roofPieces, segInConvex, withEaves } from '../../rules/space/roof-shape.js';
import { CELL, INK, P, ROOFMAT, chimneyAt, fixed, mulberry, mute, ridge, tracePts } from '../../stamps/art/index.js';

// a facet of a big roof: the editor's roofFacet, with the course lines long enough for any roof size
function roofFacetL(g, pts, mat, dir, sd, Lx, noEdge) {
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
function joinedRoof(g, b, bi) {
  const bx = b.rects.map((r) => {
    const [x, y, w, h] = withEaves(r);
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
  const trace = (pts) => {
    pts.forEach((p, j) => (j ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
    g.closePath();
  };
  const cutOut = (pts) => {
    g.beginPath();
    g.rect(-big, -big, 2 * big, 2 * big);
    trace(pts);
    g.clip('evenodd');
  };
  g.save();
  g.translate(cx, cy);
  const tk = Math.abs(g.getTransform().a) || 1,
    pieces = roofPieces(loc, Math.min(0.02, Math.max(0.002, 0.9 / tk)));
  for (const pc of pieces) {
    g.save();
    g.beginPath();
    trace(pc.F);
    g.clip();
    pc.holes.forEach(cutOut);
    roofFacetL(g, pc.F, b.mat, pc.dir, bi * 13 + pc.i * 7 + pc.k, Lx, true);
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
    for (const r of b.rects) g.rect(...withEaves(r));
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
