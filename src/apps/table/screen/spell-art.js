// Size: the art of every lasting spell area that stays still (FXSTATIC), and the small shapes it is drawn with.
import { TAU } from '../../../stamps/art/index.js';

export const sh42 = (i, s) => {
  let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(s + 7, 0xc2b2ae35);
  h ^= h >>> 13;
  h = Math.imul(h, 0x27d4eb2f);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
};
export function scarJag(g, x, y, len, a, w, col, sd, branch) {
  g.strokeStyle = col;
  g.lineWidth = w;
  g.beginPath();
  g.moveTo(x, y);
  let cx = x,
    cy = y;
  const n = 5;
  for (let k = 1; k <= n; k++) {
    const aa = a + (sh42(k, sd) - 0.5) * 0.9;
    cx += (Math.cos(aa) * len) / n;
    cy += (Math.sin(aa) * len) / n;
    g.lineTo(cx, cy);
    if (branch && sh42(k, sd + 3) < 0.3) {
      g.stroke();
      scarJag(g, cx, cy, len * 0.4, aa + (sh42(k, sd + 5) < 0.5 ? -0.8 : 0.8), w * 0.6, col, sd + k * 11, false);
      g.strokeStyle = col;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(cx, cy);
    }
  }
  g.stroke();
}
/* ---------- drawing (units: 1 = one square) ---------- */
export const FXC = new Map();
export const fr = (i, c, k) => sh42(i, c.sd + k);
export function fxBlob(g, x, y, r, a, b) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, a);
  gr.addColorStop(1, b);
  g.fillStyle = gr;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
}
export function fxEach(c, f) {
  c.cells.forEach((q, i) =>
    f(
      q[0] + 0.5,
      q[1] + 0.5,
      i,
      !c.set.has(q[0] + 1 + ',' + q[1]) ||
        !c.set.has(q[0] - 1 + ',' + q[1]) ||
        !c.set.has(q[0] + ',' + (q[1] + 1)) ||
        !c.set.has(q[0] + ',' + (q[1] - 1)),
    ),
  );
}
export function fxRoot(g, x, y, a, l, w, col, sd) {
  const b = a + (sh42(1, sd) - 0.5) * 1.4,
    bend = (sh42(2, sd) - 0.5) * l * 0.7,
    mx = x + Math.cos(a) * l * 0.5 - Math.sin(a) * bend,
    my = y + Math.sin(a) * l * 0.5 + Math.cos(a) * bend,
    ex = x + Math.cos(b) * l,
    ey = y + Math.sin(b) * l;
  g.beginPath();
  g.moveTo(x, y);
  g.quadraticCurveTo(mx, my, ex, ey);
  g.strokeStyle = 'rgba(18,12,5,.55)';
  g.lineWidth = w * 1.6;
  g.stroke();
  g.strokeStyle = col;
  g.lineWidth = w;
  g.stroke();
  g.strokeStyle = 'rgba(175,135,80,.45)';
  g.lineWidth = w * 0.3;
  g.stroke();
}
export function fxLeaf(g, x, y, a, r, col) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.fillStyle = col;
  g.beginPath();
  g.ellipse(0, 0, r, r * 0.45, 0, 0, TAU);
  g.fill();
  g.strokeStyle = 'rgba(25,40,10,.6)';
  g.lineWidth = r * 0.12;
  g.stroke();
  g.beginPath();
  g.moveTo(-r, 0);
  g.lineTo(r * 0.8, 0);
  g.stroke();
  g.restore();
}
// a writhing tapered stalk (vine, tentacle); returns its points
export function fxStalk(g, x, y, a0, l, w, t, ph, col, amp) {
  const n = 8,
    pts = [[x, y]];
  let px = x,
    py = y;
  for (let k = 1; k <= n; k++) {
    const u = k / n,
      a = a0 + Math.sin(t / 650 + ph + u * 3.4) * (amp || 1.1) * u + u * 0.9 * Math.sin(ph * 1.7);
    px += (Math.cos(a) * l) / n;
    py += (Math.sin(a) * l) / n;
    pts.push([px, py]);
  }
  for (const pass of [0, 1])
    for (let k = 1; k <= n; k++) {
      const u = k / n;
      g.strokeStyle = pass ? col : 'rgba(10,8,4,.6)';
      g.lineWidth = w * (1 - u * 0.8) * (pass ? 1 : 1.45);
      g.beginPath();
      g.moveTo(pts[k - 1][0], pts[k - 1][1]);
      g.lineTo(pts[k][0], pts[k][1]);
      g.stroke();
    }
  return pts;
}
export function fxThorns(g, x, y, a, l, col) {
  g.strokeStyle = 'rgba(20,14,6,.6)';
  g.lineWidth = 0.05;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
  g.stroke();
  g.strokeStyle = col;
  g.lineWidth = 0.03;
  g.stroke();
  for (let k = 1; k < 5; k++) {
    const u = (k / 5) * l,
      px = x + Math.cos(a) * u,
      py = y + Math.sin(a) * u,
      s = k % 2 ? 1 : -1,
      ta = a + s * 1.0;
    g.fillStyle = '#d8c8a0';
    g.beginPath();
    g.moveTo(px - Math.cos(a) * 0.02, py - Math.sin(a) * 0.02);
    g.lineTo(px + Math.cos(ta) * 0.07, py + Math.sin(ta) * 0.07);
    g.lineTo(px + Math.cos(a) * 0.02, py + Math.sin(a) * 0.02);
    g.fill();
  }
}
export function fxFlame(g, px, py, hgt, w, f, f2) {
  for (const [k, col, ww] of [
    [1, 'rgba(255,96,20,.92)', w],
    [0.62, 'rgba(255,215,90,.95)', w * 0.55],
  ]) {
    const hh = hgt * k,
      W = ww * (0.9 + 0.2 * f2),
      sw = (f - 0.5) * 0.05;
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(px - W, py);
    g.quadraticCurveTo(px - W, py - hh * 0.55, px + sw, py - hh);
    g.quadraticCurveTo(px + W, py - hh * 0.55, px + W, py);
    g.quadraticCurveTo(px, py + W * 0.6, px - W, py);
    g.fill();
  }
}
// wall geometry: the line (u along, v across) or the ring
export function fxWallPath(g, c, grow) {
  const T = c.T,
    O = c.O,
    L = T.ft / 5,
    a = T.ang || 0,
    w = ((T.w || 5) / 5) * 0.82 + (grow || 0);
  g.beginPath();
  if (T.sh === 'ring') {
    g.arc(O.x, O.y, L + w / 2, 0, TAU);
    g.moveTo(O.x + Math.max(0.05, L - w / 2), O.y);
    g.arc(O.x, O.y, Math.max(0.05, L - w / 2), 0, TAU, true);
    return;
  }
  const C = Math.cos(a),
    S = Math.sin(a),
    P = (u, v) => [O.x + u * C - v * S, O.y + u * S + v * C];
  [
    [0, -w / 2],
    [L, -w / 2],
    [L, w / 2],
    [0, w / 2],
  ].forEach((q, i) => {
    const p = P(q[0], q[1]);
    i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]);
  });
  g.closePath();
}
// points along the wall's middle, every `step` squares, with the direction of the wall there
export function fxWallPts(c, step) {
  const T = c.T,
    O = c.O,
    L = T.ft / 5,
    out = [];
  if (T.sh === 'ring') {
    const n = Math.max(6, Math.round((TAU * L) / step));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU;
      out.push([O.x + Math.cos(a) * L, O.y + Math.sin(a) * L, a + Math.PI / 2, k]);
    }
    return out;
  }
  const a = T.ang || 0,
    n = Math.max(1, Math.round(L / step));
  for (let k = 0; k <= n; k++) {
    const u = (k / n) * L;
    out.push([O.x + Math.cos(a) * u, O.y + Math.sin(a) * u, a, k]);
  }
  return out;
}
export const FXSTATIC = {
  entangle(g, c) {
    fxEach(c, (x, y, i, e) =>
      fxBlob(
        g,
        x + (fr(i, c, 1) - 0.5) * 0.3,
        y + (fr(i, c, 2) - 0.5) * 0.3,
        e ? 0.62 : 0.85,
        'rgba(46,60,20,' + (e ? 0.42 : 0.58) + ')',
        'rgba(46,60,20,0)',
      ),
    );
    fxEach(c, (x, y, i) => {
      for (let k = 0; k < 4; k++) {
        const j = i * 4 + k;
        fxRoot(
          g,
          x + (fr(j, c, 5) - 0.5) * 0.75,
          y + (fr(j, c, 6) - 0.5) * 0.75,
          fr(j, c, 3) * TAU,
          0.35 + fr(j, c, 4) * 0.4,
          0.05 + fr(j, c, 9) * 0.03,
          k % 2 ? 'rgba(84,58,30,.95)' : 'rgba(70,82,34,.95)',
          j + c.sd,
        );
      }
      for (let k = 0; k < 5; k++) {
        const j = i * 5 + k;
        fxLeaf(
          g,
          x + (fr(j, c, 7) - 0.5) * 0.9,
          y + (fr(j, c, 8) - 0.5) * 0.9,
          fr(j, c, 10) * TAU,
          0.06 + fr(j, c, 11) * 0.05,
          k % 2 ? '#5f8f34' : '#7aab46',
        );
      }
    });
  },
  spikes(g, c) {
    fxEach(c, (x, y, i, e) =>
      fxBlob(g, x, y, e ? 0.6 : 0.8, 'rgba(88,74,38,' + (e ? 0.28 : 0.38) + ')', 'rgba(88,74,38,0)'),
    );
    fxEach(c, (x, y, i) => {
      for (let k = 0; k < 2; k++) {
        const j = i * 2 + k;
        fxRoot(
          g,
          x + (fr(j, c, 1) - 0.5) * 0.7,
          y + (fr(j, c, 2) - 0.5) * 0.7,
          fr(j, c, 3) * TAU,
          0.4 + fr(j, c, 4) * 0.3,
          0.035,
          'rgba(74,84,40,.9)',
          c.sd + j,
        );
      }
      for (let k = 0; k < 3; k++) {
        const j = i * 3 + k,
          cx = x + (fr(j, c, 5) - 0.5) * 0.8,
          cy = y + (fr(j, c, 6) - 0.5) * 0.8,
          n = 5 + ((fr(j, c, 7) * 3) | 0);
        for (let m = 0; m < n; m++) {
          const a = (m / n) * TAU + fr(j, c, 8) * 3,
            l = 0.09 + fr(j * 9 + m, c, 9) * 0.1,
            bx = Math.cos(a + 1.57) * 0.025,
            by = Math.sin(a + 1.57) * 0.025;
          g.fillStyle = 'rgba(70,48,26,.95)';
          g.beginPath();
          g.moveTo(cx + bx, cy + by);
          g.lineTo(cx + Math.cos(a) * l, cy + Math.sin(a) * l);
          g.lineTo(cx - bx, cy - by);
          g.fill();
          g.fillStyle = 'rgba(220,205,170,.9)';
          g.beginPath();
          g.arc(cx + Math.cos(a) * l, cy + Math.sin(a) * l, 0.008, 0, TAU);
          g.fill();
        }
      }
    });
  },
  grease(g, c) {
    fxEach(c, (x, y, i, e) =>
      fxBlob(
        g,
        x + (fr(i, c, 1) - 0.5) * 0.2,
        y + (fr(i, c, 2) - 0.5) * 0.2,
        e ? 0.62 : 0.85,
        'rgba(28,24,12,' + (e ? 0.42 : 0.6) + ')',
        'rgba(28,24,12,0)',
      ),
    );
    fxEach(c, (x, y, i) => {
      for (let k = 0; k < 2; k++) {
        const j = i * 2 + k,
          px = x + (fr(j, c, 3) - 0.5) * 0.6,
          py = y + (fr(j, c, 4) - 0.5) * 0.6,
          r = 0.12 + fr(j, c, 5) * 0.16;
        g.fillStyle = 'rgba(70,58,24,.5)';
        g.beginPath();
        g.ellipse(px, py, r, r * 0.7, fr(j, c, 6) * 3, 0, TAU);
        g.fill();
        g.strokeStyle = 'rgba(255,248,215,.32)';
        g.lineWidth = 0.022;
        g.beginPath();
        g.arc(px - r * 0.15, py - r * 0.15, r * 0.6, 3.5, 4.9);
        g.stroke();
      }
    });
  },
  web(g, c) {
    fxEach(c, (x, y) => fxBlob(g, x, y, 0.75, 'rgba(236,236,230,.2)', 'rgba(236,236,230,0)'));
    g.lineCap = 'round';
    const C = c.cells;
    C.forEach((q, i) => {
      if (fr(i, c, 1) < 0.6) {
        const o = C[(fr(i, c, 2) * C.length) | 0];
        if (o && o !== q && Math.abs(o[0] - q[0]) + Math.abs(o[1] - q[1]) < 5) {
          g.strokeStyle = 'rgba(244,244,238,.6)';
          g.lineWidth = 0.018;
          g.beginPath();
          g.moveTo(q[0] + fr(i, c, 3), q[1] + fr(i, c, 4));
          g.lineTo(o[0] + fr(i, c, 5), o[1] + fr(i, c, 6));
          g.stroke();
        }
      }
    });
    fxEach(c, (x, y, i) => {
      if (fr(i, c, 7) > 0.7) return;
      const cx = x + (fr(i, c, 8) - 0.5) * 0.4,
        cy = y + (fr(i, c, 9) - 0.5) * 0.4,
        R = 0.45 + fr(i, c, 10) * 0.35,
        n = 7 + ((fr(i, c, 11) * 3) | 0),
        a0 = fr(i, c, 12) * TAU,
        sp = [];
      for (let k = 0; k < n; k++) {
        const a = a0 + (k / n) * TAU,
          r = R * (0.8 + fr(i * 11 + k, c, 13) * 0.3);
        sp.push([a, r]);
      }
      g.strokeStyle = 'rgba(250,250,245,.85)';
      g.lineWidth = 0.02;
      g.beginPath();
      for (const [a, r] of sp) {
        g.moveTo(cx, cy);
        g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      }
      g.stroke();
      g.strokeStyle = 'rgba(250,250,245,.72)';
      g.lineWidth = 0.015;
      for (let m = 1; m <= 5; m++) {
        const f = m / 5.6;
        g.beginPath();
        sp.forEach(([a, r], k) => {
          const px = cx + Math.cos(a) * r * f,
            py = cy + Math.sin(a) * r * f;
          k ? g.lineTo(px, py) : g.moveTo(px, py);
        });
        g.closePath();
        g.stroke();
      }
      if (fr(i, c, 14) < 0.22) {
        const px = cx + Math.cos(a0) * R * 0.45,
          py = cy + Math.sin(a0) * R * 0.45;
        g.fillStyle = 'rgba(235,230,215,.9)';
        g.beginPath();
        g.ellipse(px, py, 0.05, 0.08, a0, 0, TAU);
        g.fill();
        g.strokeStyle = 'rgba(150,140,120,.7)';
        g.lineWidth = 0.008;
        g.stroke();
      }
    });
  },
  sleet(g, c) {
    fxEach(c, (x, y, i, e) =>
      fxBlob(
        g,
        x + (fr(i, c, 1) - 0.5) * 0.3,
        y + (fr(i, c, 2) - 0.5) * 0.3,
        e ? 0.62 : 0.85,
        'rgba(210,234,250,' + (e ? 0.42 : 0.58) + ')',
        'rgba(210,234,250,0)',
      ),
    );
    fxEach(c, (x, y, i) => {
      if (fr(i, c, 3) < 0.5)
        scarJag(
          g,
          x + (fr(i, c, 4) - 0.5) * 0.5,
          y + (fr(i, c, 5) - 0.5) * 0.5,
          0.5 + fr(i, c, 6) * 0.4,
          fr(i, c, 7) * TAU,
          0.02,
          'rgba(255,255,255,.75)',
          c.sd + i * 7,
          true,
        );
      for (let k = 0; k < 3; k++) {
        const j = i * 3 + k;
        g.fillStyle = 'rgba(255,255,255,.7)';
        g.beginPath();
        g.arc(x + (fr(j, c, 8) - 0.5) * 0.9, y + (fr(j, c, 9) - 0.5) * 0.9, 0.012 + fr(j, c, 10) * 0.02, 0, TAU);
        g.fill();
      }
    });
  },
  tentacles(g, c) {
    fxEach(c, (x, y, i, e) =>
      fxBlob(g, x, y, e ? 0.62 : 0.85, 'rgba(16,9,22,' + (e ? 0.45 : 0.62) + ')', 'rgba(16,9,22,0)'),
    );
    fxEach(c, (x, y, i) => {
      const px = x + (fr(i, c, 1) - 0.5) * 0.4,
        py = y + (fr(i, c, 2) - 0.5) * 0.4,
        r = 0.1 + fr(i, c, 3) * 0.05;
      fxBlob(g, px, py, r * 2.2, 'rgba(110,60,150,.35)', 'rgba(110,60,150,0)');
      g.fillStyle = '#07040a';
      g.beginPath();
      g.ellipse(px, py, r, r * 0.7, fr(i, c, 4) * 3, 0, TAU);
      g.fill();
    });
  },
  wallfire(g, c) {
    fxEach(c, (x, y) => fxBlob(g, x, y, 0.8, 'rgba(20,12,6,.55)', 'rgba(20,12,6,0)'));
  },
  wallice(g, c) {
    g.save();
    fxWallPath(g, c, 0.06);
    g.fillStyle = 'rgba(30,60,80,.35)';
    g.fill('evenodd');
    fxWallPath(g, c);
    const gr = g.createLinearGradient(c.O.x - 1, c.O.y - 1, c.O.x + 1, c.O.y + 1);
    gr.addColorStop(0, 'rgba(232,248,255,.92)');
    gr.addColorStop(1, 'rgba(160,214,240,.9)');
    g.fillStyle = gr;
    g.fill('evenodd');
    g.strokeStyle = 'rgba(80,140,180,.95)';
    g.lineWidth = 0.035;
    g.stroke();
    g.clip('evenodd');
    g.lineCap = 'round';
    for (const [x, y, a, k] of fxWallPts(c, 0.5)) {
      const s = sh42(k, c.sd);
      g.strokeStyle = 'rgba(255,255,255,.75)';
      g.lineWidth = 0.02;
      g.beginPath();
      g.moveTo(x + Math.cos(a + 1.2 + s) * 0.4, y + Math.sin(a + 1.2 + s) * 0.4);
      g.lineTo(x - Math.cos(a + 1.2) * 0.35, y - Math.sin(a + 1.2) * 0.35);
      g.stroke();
      g.strokeStyle = 'rgba(110,170,210,.5)';
      g.lineWidth = 0.015;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a - 1.9 + s) * 0.4, y + Math.sin(a - 1.9 + s) * 0.4);
      g.stroke();
    }
    g.restore();
  },
  wallstone(g, c) {
    const T = c.T,
      O = c.O,
      L = T.ft / 5,
      w = ((T.w || 5) / 5) * 0.82;
    g.save();
    fxWallPath(g, c, 0.1);
    g.fillStyle = 'rgba(15,12,8,.45)';
    g.fill('evenodd');
    fxWallPath(g, c);
    g.fillStyle = '#8f877a';
    g.fill('evenodd');
    g.save();
    g.clip('evenodd');
    g.strokeStyle = 'rgba(40,34,26,.7)';
    g.lineWidth = 0.025;
    if (T.sh === 'ring') {
      for (const rr of [L - w / 6, L + w / 6]) {
        g.beginPath();
        g.arc(O.x, O.y, rr, 0, TAU);
        g.stroke();
      }
      const n = Math.max(8, Math.round((TAU * L) / 0.55));
      for (let k = 0; k < n; k++) {
        const a = (k / n) * TAU,
          row = k % 2 ? [L - w / 2, L - w / 6] : [L - w / 6, L + w / 6];
        g.beginPath();
        g.moveTo(O.x + Math.cos(a) * row[0], O.y + Math.sin(a) * row[0]);
        g.lineTo(O.x + Math.cos(a) * row[1], O.y + Math.sin(a) * row[1]);
        g.stroke();
        const a2 = a + TAU / n / 2;
        g.beginPath();
        g.moveTo(O.x + Math.cos(a2) * (L + w / 6), O.y + Math.sin(a2) * (L + w / 6));
        g.lineTo(O.x + Math.cos(a2) * (L + w / 2), O.y + Math.sin(a2) * (L + w / 2));
        g.stroke();
      }
    } else {
      g.translate(O.x, O.y);
      g.rotate(T.ang || 0);
      for (const v of [-w / 6, w / 6]) {
        g.beginPath();
        g.moveTo(0, v);
        g.lineTo(L, v);
        g.stroke();
      }
      for (let r = 0; r < 3; r++) {
        const v0 = -w / 2 + (r * w) / 3,
          off = r % 2 ? 0.27 : 0;
        for (let u = off; u < L; u += 0.55) {
          g.beginPath();
          g.moveTo(u, v0);
          g.lineTo(u, v0 + w / 3);
          g.stroke();
        }
      }
      for (let k = 0; k < L * 6; k++) {
        g.fillStyle = k % 2 ? 'rgba(255,250,235,.12)' : 'rgba(30,24,16,.14)';
        g.fillRect(sh42(k, c.sd) * L, (sh42(k, c.sd + 1) - 0.5) * w, 0.12, 0.06);
      }
    }
    g.restore();
    g.strokeStyle = 'rgba(30,24,16,.9)';
    g.lineWidth = 0.04;
    fxWallPath(g, c);
    g.stroke();
    g.restore();
  },
  wallthorns(g, c) {
    fxEach(c, (x, y) => fxBlob(g, x, y, 0.75, 'rgba(28,40,14,.6)', 'rgba(28,40,14,0)'));
    g.lineCap = 'round';
    for (const [x, y, a, k] of fxWallPts(c, 0.22)) {
      for (let m = 0; m < 2; m++) {
        const j = k * 2 + m,
          px = x + (sh42(j, c.sd) - 0.5) * 0.5,
          py = y + (sh42(j, c.sd + 1) - 0.5) * 0.5;
        fxRoot(
          g,
          px,
          py,
          a + (sh42(j, c.sd + 2) - 0.5) * 2.4 + (m ? Math.PI : 0),
          0.35 + sh42(j, c.sd + 3) * 0.3,
          0.04,
          m ? 'rgba(74,58,30,.95)' : 'rgba(58,84,34,.95)',
          c.sd + j,
        );
      }
      fxThorns(
        g,
        x + (sh42(k, c.sd + 4) - 0.5) * 0.4,
        y + (sh42(k, c.sd + 5) - 0.5) * 0.4,
        sh42(k, c.sd + 6) * TAU,
        0.25,
        '#4a5a2a',
        c.sd + k,
      );
      fxLeaf(
        g,
        x + (sh42(k, c.sd + 7) - 0.5) * 0.6,
        y + (sh42(k, c.sd + 8) - 0.5) * 0.6,
        sh42(k, c.sd + 9) * TAU,
        0.07,
        k % 2 ? '#4f7f2c' : '#6a9a3e',
      );
    }
  },
};
