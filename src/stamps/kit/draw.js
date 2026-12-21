// The stamp drawing kit: ink, wash, muted colours, hatching, material textures and the shape helpers P, C, RR and L.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import { artVars } from './art-vars.js';
import { TAU, hsl2rgb, mulberry, paintMap, recolor, rgb2hsl } from '../../terrain/art/texture-kit.js';
import { hash2 } from './tables.js';

/* ---------- Stamp art (drawn as vectors in cell units, so they stay sharp at any export size) ---------- */
/* Hand-inked look: shapes get a gentle low-frequency wobble, dark outlines become brown ink,
   and solid fills get a soft watercolour wash (light top-left, shaded bottom-right). */
export const INK = '#4a2216';
export const INK_RGB = '74,34,22';
export function inkify(s) {
  if (typeof s !== 'string') return s;
  if (s[0] === '#' && s.length === 7) {
    const r = parseInt(s.slice(1, 3), 16),
      gg = parseInt(s.slice(3, 5), 16),
      b = parseInt(s.slice(5, 7), 16);
    if (r * 0.3 + gg * 0.59 + b * 0.11 < 80) return INK;
  }
  if (s.startsWith('rgba(0,0,0,')) return `rgba(${INK_RGB},` + s.slice(11);
  return s;
}
export const WA = 0.0035;
export function dfm(x, y, a) {
  a = a === undefined ? WA : a;
  return [
    x + a * Math.sin(y * 6.3 + x * 1.7 + 1.3 + artVars.VAR * 2.1),
    y + a * Math.sin(x * 5.9 - y * 1.3 + 0.7 + artVars.VAR * 1.3),
  ];
}
export function tracePts(g, pts, closed) {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  if (closed) g.closePath();
}
export function wash(g, x0, y0, x1, y1) {
  if (x1 - x0 < 0.06 && y1 - y0 < 0.06) return;
  g.save();
  g.clip();
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  gr.addColorStop(0, 'rgba(255,248,215,.24)');
  gr.addColorStop(0.5, 'rgba(255,255,255,0)');
  gr.addColorStop(1, 'rgba(45,22,55,.3)');
  g.fillStyle = gr;
  g.fillRect(x0, y0, x1 - x0, y1 - y0);
  g.restore();
}
/* Watercolour palette: every solid fill is pulled toward a warm grey (less saturation, a touch lighter). */
export const muteCache = {};
export function mute(hex) {
  if (typeof hex !== 'string' || hex[0] !== '#' || hex.length !== 7) return hex;
  const key =
    hex +
    artVars.VAR +
    '|' +
    artVars.VSTR +
    (artVars.SEASON
      ? '|' + artVars.SEASON + artVars.STONE + (artVars.GRASSY ? 'g' : '') + (artVars.EVER ? 'e' : '')
      : '');
  if (muteCache[key]) return muteCache[key];
  const o = [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)],
    rc = recolor(...o, artVars.VAR),
    [r, g, b] = paintMap(...(artVars.SEASON ? seasonRGB(o, rc) : rc));
  const c = (v) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, '0');
  return (muteCache[key] = '#' + c(r) + c(g) + c(b));
}
/* Pen-and-ink shading: diagonal hatching over the shadow side (bottom-right) of a shape, cross-hatched in the darkest corner.
   Assumes the shape's path is current; clips to it. */
export function hatch(g, x0, y0, x1, y1, k) {
  const w = x1 - x0,
    h = y1 - y0,
    sz = Math.max(w, h);
  if (sz < 0.14 || Math.min(w, h) < 0.05) return;
  k = k || 1;
  // irregular pen hatching: uneven spacing, slight tilt and bow, ragged starts/ends, the odd skipped line and flick-back stroke
  const R = mulberry((((x0 * 997 + y0 * 571 + x1 * 331 + y1 * 173) * 100) | 0) + artVars.VAR * 7919),
    sp0 = Math.max(0.038, Math.min(0.07, sz * 0.07)),
    mid = (x0 + x1 + y0 + y1) / 2,
    c1 = x1 + y1;
  g.save();
  g.clip();
  g.lineCap = 'round';
  g.strokeStyle = `rgba(${INK_RGB},${0.36 * k})`;
  g.lineWidth = 0.014;
  g.beginPath();
  for (let c = mid + sz * (0.04 + R() * 0.12); c < c1;) {
    const sp = sp0 * (0.6 + R() * 0.8),
      xa = Math.max(x0, c - y1),
      xb = Math.min(x1, c - y0);
    if (xb > xa && R() > 0.1) {
      const ax = xa + (xb - xa) * R() * 0.3,
        bx = xa + (xb - xa) * (1 - R() * 0.28),
        tilt = (R() - 0.5) * 0.22 * (bx - ax),
        ay = c - ax,
        by = c - bx + tilt;
      g.moveTo(ax, ay);
      g.quadraticCurveTo((ax + bx) / 2 + (R() - 0.5) * sp * 0.7, (ay + by) / 2 + (R() - 0.5) * sp * 0.7, bx, by);
      if (R() < 0.14) {
        g.lineTo(bx - (bx - ax) * 0.22, by + (bx - ax) * 0.2);
      }
    }
    c += sp;
  }
  g.stroke();
  const thr = c1 - sz * (0.36 + R() * 0.12);
  g.beginPath();
  g.moveTo(thr - y1, y1);
  g.lineTo(x1, thr - x1);
  g.lineTo(x1 + 1, y1 + 1);
  g.closePath();
  g.clip();
  g.strokeStyle = `rgba(${INK_RGB},${0.25 * k})`;
  g.lineWidth = 0.012;
  g.beginPath();
  for (let d = x0 - y1; d < x1 - y0;) {
    const sp = sp0 * (0.75 + R() * 0.8),
      xa = Math.max(x0, d + y0),
      xb = Math.min(x1, d + y1);
    if (xb > xa && R() > 0.15) {
      const ax = xa + (xb - xa) * R() * 0.2,
        bx = xb - (xb - xa) * R() * 0.2;
      g.moveTo(ax, ax - d + (R() - 0.5) * 0.02);
      g.lineTo(bx, bx - d + (R() - 0.5) * 0.03);
    }
    d += sp;
  }
  g.stroke();
  g.restore();
}
/* Texture marks inside a shape, chosen from its colour: wood grain, water ripples, sand dots, stone stipple. */
export function hsl(hex) {
  const r = parseInt(hex.slice(1, 3), 16) / 255,
    g = parseInt(hex.slice(3, 5), 16) / 255,
    b = parseInt(hex.slice(5, 7), 16) / 255,
    mx = Math.max(r, g, b),
    mn = Math.min(r, g, b),
    l = (mx + mn) / 2,
    d = mx - mn;
  let h = 0;
  if (d) {
    if (mx === r) h = ((g - b) / d + 6) % 6;
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
  }
  return [h * 60, mx ? d / mx : 0, l];
}
export function matTexture(g, x0, y0, x1, y1, hex) {
  const w = x1 - x0,
    h = y1 - y0;
  if (Math.min(w, h) < 0.1) return;
  const [hu, sa, li] = hsl(hex),
    R = mulberry((((x0 * 733 + y0 * 919 + w * 101) * 100) | 0) + artVars.VAR * 31);
  let kind = null;
  if (sa > 0.3 && hu >= 12 && hu <= 45 && li > 0.18 && li < 0.62) kind = 'wood';
  else if (sa > 0.25 && hu >= 175 && hu <= 235) kind = 'water';
  else if (li >= 0.6 && hu >= 25 && hu <= 65 && sa > 0.12) kind = 'sand';
  else if (sa < 0.2 && li > 0.25 && li < 0.85) kind = 'stone';
  if (!kind) return;
  g.save();
  g.clip();
  g.lineCap = 'round';
  if (kind === 'wood') {
    const horiz = w >= h,
      len = horiz ? w : h,
      sh = horiz ? h : w,
      n = Math.max(2, Math.round(sh / 0.07));
    g.strokeStyle = `rgba(${INK_RGB},.32)`;
    g.lineWidth = 0.011;
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const o = ((i + 0.3 + R() * 0.4) / n) * sh;
      let t = -R() * 0.2;
      while (t < len) {
        const l = 0.15 + R() * 0.4,
          wv = (R() - 0.5) * 0.02;
        const P0 = horiz ? [x0 + t, y0 + o] : [x0 + o, y0 + t],
          P1 = horiz ? [x0 + t + l, y0 + o + wv] : [x0 + o + wv, y0 + t + l],
          M = horiz ? [x0 + t + l / 2, y0 + o + (R() - 0.5) * 0.03] : [x0 + o + (R() - 0.5) * 0.03, y0 + t + l / 2];
        g.moveTo(...P0);
        g.quadraticCurveTo(...M, ...P1);
        t += l + 0.03 + R() * 0.08;
      }
    }
    g.stroke();
    if (R() < 0.6) {
      const kx = x0 + w * (0.2 + R() * 0.6),
        ky = y0 + h * (0.2 + R() * 0.6);
      g.beginPath();
      g.ellipse(kx, ky, horiz ? 0.035 : 0.018, horiz ? 0.018 : 0.035, 0, 0, TAU);
      g.stroke();
    }
  } else if (kind === 'water') {
    g.lineWidth = 0.012;
    const n = Math.round(w * h * 28) + 2;
    for (let i = 0; i < n; i++) {
      const x = x0 + R() * w,
        y = y0 + R() * h,
        l = 0.05 + R() * 0.08;
      g.strokeStyle = 'rgba(40,70,100,.35)';
      g.beginPath();
      g.moveTo(x - l, y);
      g.quadraticCurveTo(x, y - 0.025, x + l, y);
      g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.35)';
      g.beginPath();
      g.moveTo(x - l * 0.6, y - 0.02);
      g.quadraticCurveTo(x, y - 0.04, x + l * 0.5, y - 0.02);
      g.stroke();
    }
  } else {
    const n = Math.round(w * h * (kind === 'sand' ? 140 : 70)) + 4;
    g.fillStyle = `rgba(${INK_RGB},${kind === 'sand' ? 0.38 : 0.3})`;
    for (let i = 0; i < n; i++) {
      g.beginPath();
      g.arc(x0 + R() * w, y0 + R() * h, 0.005 + R() * 0.007, 0, TAU);
      g.fill();
    }
    if (kind === 'stone' && R() < 0.7) {
      g.strokeStyle = `rgba(${INK_RGB},.4)`;
      g.lineWidth = 0.011;
      g.beginPath();
      let x = x0 + w * (0.2 + R() * 0.5),
        y = y0 + h * (0.1 + R() * 0.3);
      g.moveTo(x, y);
      for (let k = 0; k < 3; k++) {
        x += (R() - 0.3) * w * 0.18;
        y += h * (0.08 + R() * 0.1);
        g.lineTo(x, y);
      }
      g.stroke();
    }
  }
  g.restore();
}
export function finish(g, f, s, lw, bb) {
  if (f) {
    const fc = mute(f);
    g.fillStyle = fc;
    g.fill();
    if (typeof f === 'string' && f[0] === '#' && bb) {
      wash(g, ...bb);
      if (artVars.rawPts) tracePts(g, artVars.rawPts, artVars.rawClosed);
      matTexture(g, ...bb, f);
      if (artVars.rawPts) tracePts(g, artVars.rawPts, artVars.rawClosed);
      hatch(g, ...bb);
      if (artVars.rawPts) tracePts(g, artVars.rawPts, artVars.rawClosed);
    }
  }
  if (s) {
    const ink = inkify(s),
      isInk = ink === INK,
      w = (lw || 0.04) * (isInk ? 0.8 : 1);
    g.strokeStyle = ink;
    g.lineWidth = w;
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.stroke();
    // second, slightly offset pass of the pen: the "sketched twice" look
    if (isInk && artVars.rawPts && w > 0.018) {
      const ph = 1.9;
      tracePts(
        g,
        artVars.rawPts.map(([x, y]) => [
          x + 0.003 * Math.sin(y * 9.1 + ph) + 0.005,
          y + 0.003 * Math.sin(x * 8.3 + ph * 2) + 0.004,
        ]),
        artVars.rawClosed,
      );
      g.strokeStyle = `rgba(${INK_RGB},.45)`;
      g.lineWidth = w * 0.42;
      g.stroke();
    }
  }
  artVars.rawPts = null;
}
export function ampFor(sz) {
  return Math.min(WA, 0.0015 + sz * 0.006);
}
export function C(g, x, y, r, f, s, lw) {
  if (typeof f !== 'string' && f && !s) {
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fillStyle = f;
    g.fill();
    return;
  }
  const n = Math.max(14, Math.min(64, Math.round(r * 90))),
    a = ampFor(r),
    pts = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * TAU,
      rr = r;
    pts.push(dfm(x + Math.cos(t) * rr, y + Math.sin(t) * rr, a));
  }
  tracePts(g, pts, true);
  artVars.rawPts = pts;
  artVars.rawClosed = true;
  finish(g, f, s, lw, [x - r, y - r, x + r, y + r]);
}
export function rrPts(x, y, w, h, r) {
  r = Math.max(0, Math.min(r || 0, w / 2, h / 2));
  const pts = [],
    step = 0.07;
  const edge = (x0, y0, x1, y1) => {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / step));
    for (let i = 0; i < n; i++) pts.push([x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n]);
  };
  const arc = (cx, cy, a0) => {
    if (r <= 0) {
      pts.push([cx, cy]);
      return;
    }
    for (let i = 0; i < 4; i++) {
      const t = a0 + ((i / 4) * Math.PI) / 2;
      pts.push([cx + Math.cos(t) * r, cy + Math.sin(t) * r]);
    }
  };
  edge(x + r, y, x + w - r, y);
  arc(x + w - r, y + r, -Math.PI / 2);
  edge(x + w, y + r, x + w, y + h - r);
  arc(x + w - r, y + h - r, 0);
  edge(x + w - r, y + h, x + r, y + h);
  arc(x + r, y + h - r, Math.PI / 2);
  edge(x, y + h - r, x, y + r);
  arc(x + r, y + r, Math.PI);
  return pts;
}
/* Doors are always drawn slightly ajar so they never read as wall: a dark opening between two jambs, and the leaf swung ~25° on its hinge toward +y (rotate 180° or flip to swing the other way). */
export function doorFrame(g, half, f, s) {
  RR(g, -half + 0.06, -0.11, 2 * half - 0.12, 0.22, 0.01, 'rgba(10,8,6,.55)');
  for (const k of [-1, 1]) RR(g, k > 0 ? half - 0.1 : -half, -0.15, 0.1, 0.3, 0.02, f, s, 0.035);
}
export function doorLeaf(g, hx, hy, len, ang, f, s, iron) {
  g.save();
  g.translate(hx, hy);
  g.rotate(ang);
  RR(g, 0, -0.07, len, 0.14, 0.02, f, s, 0.04);
  if (iron) {
    for (const x of [0.1, 0.3, 0.5, 0.7].filter((bx) => bx < len - 0.04)) C(g, x, 0, 0.018, '#8a9098');
    L(g, 0.03, 0, len - 0.03, 0, 'rgba(0,0,0,.4)', 0.02);
  } else {
    for (let x = len / 4; x < len - 0.05; x += len / 4) L(g, x, -0.055, x, 0.055, 'rgba(40,22,8,.5)', 0.02);
    RR(g, 0.03, -0.075, 0.1, 0.15, 0.01, '#3a3a3c');
  }
  C(g, len - 0.1, 0.075, 0.035, iron ? '#8a9098' : GOLD, iron ? '#141518' : '#4a3510', 0.012);
  g.restore();
}
export function RR(g, x, y, w, h, r, f, s, lw) {
  const a = ampFor(Math.min(w, h)),
    pts = rrPts(x, y, w, h, r).map(([px, py]) => dfm(px, py, a));
  tracePts(g, pts, true);
  artVars.rawPts = pts;
  artVars.rawClosed = true;
  finish(g, f, s, lw, [x, y, x + w, y + h]);
}
export function L(g, x1, y1, x2, y2, s, lw) {
  const n = Math.max(2, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 0.08)),
    pts = [];
  for (let i = 0; i <= n; i++) pts.push(dfm(x1 + ((x2 - x1) * i) / n, y1 + ((y2 - y1) * i) / n, WA * 0.7));
  tracePts(g, pts, false);
  const ink = inkify(s);
  g.strokeStyle = ink;
  g.lineWidth = lw * (ink === INK ? 1.25 : 1);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.stroke();
}
export function P(g, pts, f, s, lw) {
  const out = [];
  let x0 = 1e9,
    y0 = 1e9,
    x1 = -1e9,
    y1 = -1e9;
  for (let i = 0; i < pts.length; i++) {
    const [a, b] = pts[i],
      [c, d] = pts[(i + 1) % pts.length],
      n = Math.max(1, Math.ceil(Math.hypot(c - a, d - b) / 0.07));
    for (let k = 0; k < n; k++) out.push([a + ((c - a) * k) / n, b + ((d - b) * k) / n]);
    x0 = Math.min(x0, a);
    y0 = Math.min(y0, b);
    x1 = Math.max(x1, a);
    y1 = Math.max(y1, b);
  }
  const q = out.map(([x, y]) => dfm(x, y, ampFor(Math.min(x1 - x0, y1 - y0))));
  tracePts(g, q, true);
  artVars.rawPts = q;
  artVars.rawClosed = true;
  finish(g, f, s, lw, [x0, y0, x1, y1]);
}
// Canopies: overlapping scalloped blobs, inked only around the outside, with little curl marks for leaf texture.
// Tree canopies: bumpy cauliflower clumps, heavy outer ink, olive-to-yellow shading, inked clump edges and leaf scribbles.
export function lumpPath(g, x, y, r, seed, keep) {
  const n = Math.max(8, Math.round(r * 30));
  if (!keep) g.beginPath();
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * TAU,
      a1 = ((i + 1) / n) * TAU,
      am = (a0 + a1) / 2,
      r0 = r * (0.93 + 0.07 * hash2(i, seed)),
      r1 = r * (0.93 + 0.07 * hash2((i + 1) % n, seed)),
      b = r * (1.05 + 0.11 * hash2(i + 40, seed));
    if (!i) g.moveTo(x + Math.cos(a0) * r0, y + Math.sin(a0) * r0);
    g.quadraticCurveTo(x + Math.cos(am) * b, y + Math.sin(am) * b, x + Math.cos(a1) * r1, y + Math.sin(a1) * r1);
  }
  g.closePath();
}
export function lumpArc(g, x, y, r, seed, a0, a1) {
  const n = Math.max(4, Math.round((r * 30 * (a1 - a0)) / TAU));
  g.moveTo(x + Math.cos(a0) * r, y + Math.sin(a0) * r);
  for (let i = 0; i < n; i++) {
    const t0 = a0 + ((a1 - a0) * i) / n,
      t1 = a0 + ((a1 - a0) * (i + 1)) / n,
      tm = (t0 + t1) / 2,
      b = r * (1.05 + 0.1 * hash2(i + 70, seed));
    g.quadraticCurveTo(x + Math.cos(tm) * b, y + Math.sin(tm) * b, x + Math.cos(t1) * r, y + Math.sin(t1) * r);
  }
}
/* Seasons: greens in seasonal stamps are re-tinted from their original colour (so a summer "autumn variant" turns green in spring).
   Each object gets one of 4 tones from its position, so a wood in autumn mixes orange, gold, red and amber trees. */
export function seasonRGB(o, cur) {
  if (artVars.EVER) return cur;
  const [h, s, l] = rgb2hsl(...o);
  if (!(h > 52 && h < 172 && s > 0.1)) return cur;
  const t = artVars.STONE;
  let H, S, Lm;
  if (artVars.SEASON === 'spring') {
    H = h + [4, 10, -4, 8][t];
    S = s * 1.1;
    Lm = l * 1.06;
  } else if (artVars.SEASON === 'autumn') {
    if (artVars.GRASSY) {
      H = [46, 42, 50, 38][t] + (h - 90) * 0.15;
      S = s * 0.75;
      Lm = l * 1.08;
    } else {
      H = [18, 40, 4, 28][t] + (h - 75) * 0.15;
      S = s * 1.15;
      Lm = l * [1.04, 1.1, 0.94, 1][t];
    }
  } else {
    H = [38, 34, 42, 36][t];
    S = s * 0.3;
    Lm = l * (artVars.GRASSY ? 1.12 : 1.05);
  }
  return hsl2rgb((H + 360) % 360, Math.min(1, S), Math.min(0.92, Lm));
}
/* Winter: a deciduous canopy becomes its bare branches, reaching out to where each leaf clump was. */
export function bareCrown(g, b) {
  let cx = 0,
    cy = 0;
  b.forEach(([x, y]) => {
    cx += x;
    cy += y;
  });
  cx /= b.length;
  cy /= b.length;
  const R0 = Math.max(0.15, ...b.map(([x, y, r]) => Math.hypot(x - cx, y - cy) + r));
  g.lineCap = 'round';
  const br = (x1, y1, x2, y2, w) => {
    g.beginPath();
    g.moveTo(x1, y1);
    g.quadraticCurveTo((x1 + x2) / 2 + (y2 - y1) * 0.12, (y1 + y2) / 2 - (x2 - x1) * 0.12, x2, y2);
    g.strokeStyle = INK;
    g.lineWidth = w + 0.018;
    g.stroke();
    g.strokeStyle = artVars.BARK;
    g.lineWidth = w;
    g.stroke();
  };
  const w0 = Math.min(0.06, 0.014 + R0 * 0.038);
  b.forEach(([x, y, r], i) => {
    const a = Math.atan2(y - cy, x - cx) + (Math.hypot(x - cx, y - cy) < 0.05 ? i * 2.4 : 0),
      d = Math.hypot(x - cx, y - cy) + r * 0.75,
      ex = cx + Math.cos(a) * d,
      ey = cy + Math.sin(a) * d;
    br(cx, cy, ex, ey, w0);
    const mx = cx + Math.cos(a) * d * 0.55,
      my = cy + Math.sin(a) * d * 0.55;
    for (const s of [-0.65, 0.6]) {
      const l = r * 0.8 + 0.05,
        fx = mx + Math.cos(a + s) * l,
        fy = my + Math.sin(a + s) * l;
      br(mx, my, fx, fy, w0 * 0.55);
      for (const s2 of [-0.5, 0.45])
        br(fx, fy, fx + Math.cos(a + s + s2) * l * 0.45, fy + Math.sin(a + s + s2) * l * 0.45, w0 * 0.3);
    }
    for (const s2 of [-0.45, 0.4])
      br(ex, ey, ex + Math.cos(a + s2) * r * 0.4, ey + Math.sin(a + s2) * r * 0.4, w0 * 0.3);
  });
  if (R0 > 0.5) C(g, cx, cy, w0 * 1.4, artVars.BARK, INK, 0.02);
  for (let i = 0; i < Math.round(R0 * 6); i++) {
    const a = hash2(i, artVars.VAR + 71) * TAU,
      d = Math.sqrt(hash2(i + 5, artVars.VAR + 73)) * R0 * 0.8;
    C(g, cx + Math.cos(a) * d, cy + Math.sin(a) * d, 0.022, '#8a6a3a');
  }
}
export function foliage(g, b, pal) {
  if (artVars.SEASON === 'winter' && !artVars.EVER) {
    bareCrown(g, b);
    return;
  }
  const sd = (i) => i * 17 + 3 + artVars.VAR * 29;
  pal = pal.map(mute);
  b.forEach(([x, y, r], i) => {
    lumpPath(g, x, y, r + 0.05, sd(i));
    g.fillStyle = INK;
    g.fill();
  });
  b.forEach(([x, y, r], i) => {
    lumpPath(g, x, y, r, sd(i));
    g.fillStyle = pal[0];
    g.fill();
  });
  b.forEach(([x, y, r], i) => {
    lumpPath(g, x - r * 0.1, y - r * 0.13, r * 0.8, sd(i) + 5);
    g.fillStyle = pal[1];
    g.fill();
  });
  b.forEach(([x, y, r], i) => {
    lumpPath(g, x - r * 0.27, y - r * 0.31, r * 0.46, sd(i) + 9);
    g.fillStyle = pal[2];
    g.fill();
  });
  b.forEach(([x, y, r], i) => {
    lumpPath(g, x - r * 0.38, y - r * 0.42, r * 0.18, sd(i) + 13);
    g.fillStyle = 'rgba(255,250,190,.55)';
    g.fill();
  });
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = `rgba(${INK_RGB},.8)`;
  g.lineWidth = 0.026;
  g.beginPath();
  b.forEach(([x, y, r], i) => lumpArc(g, x - r * 0.04, y - r * 0.04, r * 0.96, sd(i) + 21, -0.35, 2.3));
  g.stroke();
  {
    let x0 = 1e9,
      y0 = 1e9,
      x1 = -1e9,
      y1 = -1e9;
    g.beginPath();
    b.forEach(([x, y, r], i) => {
      lumpPath(g, x, y, r, sd(i), true);
      x0 = Math.min(x0, x - r);
      y0 = Math.min(y0, y - r);
      x1 = Math.max(x1, x + r);
      y1 = Math.max(y1, y + r);
    });
    hatch(g, x0, y0, x1, y1, 1.2);
  }
  g.strokeStyle = `rgba(${INK_RGB},.4)`;
  g.lineWidth = 0.015;
  g.beginPath();
  b.forEach(([x, y, r], i) => {
    const n = Math.round(r * r * 26) + 2;
    for (let k = 0; k < n; k++) {
      const a = hash2(k, sd(i) + 31) * TAU,
        d = Math.sqrt(hash2(k + 99, sd(i))) * r * 0.82,
        cx = x + Math.cos(a) * d,
        cy = y + Math.sin(a) * d,
        cr = r * 0.09 + 0.012;
      g.moveTo(cx - cr, cy + cr * 0.3);
      g.quadraticCurveTo(cx, cy - cr * 1.1, cx + cr, cy + cr * 0.3);
    }
  });
  g.stroke();
}
export function treeClumps(R0, n, seed, spread) {
  seed += artVars.VAR * 37;
  const b = [[0, 0, R0 * 0.62]];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + hash2(i, seed) * 0.7,
      d = R0 * (spread + hash2(i + 9, seed) * 0.12),
      r = R0 * (0.36 + hash2(i + 19, seed) * 0.16);
    b.push([Math.cos(a) * d, Math.sin(a) * d, r]);
  }
  return b;
}
export const PAL = {
  oak: ['#4e5c1f', '#83922f', '#bcbd4f'],
  bush: ['#5f6e28', '#909f39', '#c8c95a'],
  willow: ['#6b7629', '#a1a641', '#d6d06c'],
  hedge: ['#53632a', '#82933a', '#b6bd55'],
  dark: ['#46561f', '#6d7f2b', '#a3ad44'],
};
export function glow(g, r, a) {
  if (artVars.NOGLOW) return;
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, r);
  gr.addColorStop(0, `rgba(255,180,70,${a})`);
  gr.addColorStop(1, 'rgba(255,150,50,0)');
  C(g, 0, 0, r, gr);
}
export function flame(g, r) {
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, r);
  gr.addColorStop(0, '#fff6c0');
  gr.addColorStop(0.4, '#ffb53b');
  gr.addColorStop(0.8, '#e0561b');
  gr.addColorStop(1, 'rgba(200,60,20,0)');
  C(g, 0, 0, r, gr);
}
export const WOOD = '#8a5c32';
export const WOOD_D = '#3a240f';
export const GOLD = '#c9a33a';

// a closed book and a lit candle, used as clutter on furniture and shelves
export const book = (g, x, y, a, c) => {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  RR(g, -0.08, -0.06, 0.16, 0.12, 0.01, c, '#2a0c10', 0.01);
  L(g, -0.06, 0, 0.06, 0, 'rgba(255,255,255,.5)', 0.008);
  g.restore();
};
export const candle = (g, x, y) => {
  C(g, x, y, 0.05, '#efe6d0', '#6a5a45', 0.01);
  C(g, x, y, 0.022, '#ffcf5a');
};
/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  artVars.rawPts = null;
  artVars.rawClosed = true;
}
