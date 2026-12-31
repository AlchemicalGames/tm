// Stamp sprites (cached), drawing one stamp, the joined wall network, the grid, the static scene (ground, decals, grid, stamps, tents and roofs on top) and the fog of war mask.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import { newCanvas } from '../../core/canvas.js';
import { sceneVars } from './scene-vars.js';
import { CELL, INK, JOINW, P, SOLID, STAMPS, TAU, artVars, hash2, inkify, mulberry, plumeFrame } from '../../stamps/art/index.js';
import { mapScene, visibleObjects } from './level.js';
import { blur1, isSolidCell, vnoise } from './terrain-edges.js';
import { paintTerrain, viewWorld } from './terrain-paint.js';

/* Stamp sprites are cached per type/variant/resolution. The cache is capped by memory (least recently used go first),
   so zooming around a big map can't fill the GPU. Its counters and the editor's time budget are in scene-vars.js. */
export const spriteCache = new Map();
export const SPRITE_BUDGET = 160e6;
export const spriteAny = new Map();
export function spriteKeep(key, sp) {
  sp.bytes = 0;
  for (const c of [sp.c, sp.ink, sp.art]) if (c) sp.bytes += c.width * c.height * 4;
  spriteCache.set(key, sp);
  sceneVars.spriteBytes += sp.bytes;
  for (const [k, o] of spriteCache) {
    if (sceneVars.spriteBytes <= SPRITE_BUDGET || k === key) break;
    spriteCache.delete(k);
    sceneVars.spriteBytes -= o.bytes;
  }
  return sp;
}
// The silhouette of `art` grown by the ink line's width (t), heavier toward the bottom-right, onto sg.
const WALL_DIRS = [
  [0, 1],
  [0, -1],
  [0, 0.55],
  [0, -0.55],
];
const ROUND_DIRS = Array.from({ length: 16 }, (_, i) => [Math.cos((i / 16) * TAU), Math.sin((i / 16) * TAU)]);
function growInk(sg, art, t, wall) {
  for (const [dx, dy] of wall ? WALL_DIRS : ROUND_DIRS) {
    const bias = wall ? (dy > 0 ? 1.3 : 0.8) : 1 + 0.55 * Math.max(0, Math.cos(Math.atan2(dy, dx) - Math.PI / 4));
    sg.drawImage(art, dx * t * bias, dy * t * bias);
  }
}
/** The points of the ink line itself (outside the stamp's own drawing), every second pixel. */
function inkRing(sg, ag, W, H) {
  const sd = sg.getImageData(0, 0, W, H).data,
    ad = ag.getImageData(0, 0, W, H).data,
    ring = [];
  for (let y = 0; y < H; y += 2)
    for (let x = 0; x < W; x += 2) {
      const i = (y * W + x) * 4 + 3;
      if (sd[i] > 140 && ad[i] < 30) ring.push([x, y]);
    }
  return ring;
}
// Reading a big stamp's pixels back froze the page for 20 to 80 ms (it has to be drawn in software first). So past
// RING_MAX pixels the ink line is found on a small copy, once per stamp whatever the zoom, and scaled up.
const RING_MAX = 384;
const RING_COPY = 256;
const smallRings = new Map(); // stamp (type, variant, season, length) -> { ring, W, H }
function ringOf(ak, d, res, W, H, line) {
  let R = smallRings.get(ak);
  if (!R) {
    const f = RING_COPY / Math.max(W, H),
      w = Math.ceil(W * f),
      h = Math.ceil(H * f);
    const [ag, sg] = [0, 0].map(() => newCanvas(w, h).getContext('2d', { willReadFrequently: true }));
    ag.setTransform(res * f, 0, 0, res * f, w / 2, h / 2);
    artVars.NOGLOW = true;
    d.draw(ag);
    artVars.NOGLOW = false;
    growInk(sg, ag.canvas, Math.max(1, line * f), d.wall); // under a pixel wide the line would be too faint to find
    R = { ring: inkRing(sg, ag, w, h), W: w, H: h };
    smallRings.set(ak, R);
  }
  return R.ring.map(([x, y]) => [(x * W) / R.W, (y * H) / R.H]);
}
export function sprite(type, res, v, sk, jl) {
  v = v || 0;
  sk = sk || '';
  jl = jl || 0;
  const key = type + '@' + res + '#' + v + (sk ? '~' + sk : '') + (jl ? '|' + jl.toFixed(3) : '');
  let sp = spriteCache.get(key);
  if (sp) {
    spriteCache.delete(key);
    spriteCache.set(key, sp);
    return sp;
  }
  const ak = type + '#' + v + (sk ? '~' + sk : '') + (jl ? '|' + jl.toFixed(3) : '');
  if (performance.now() > sceneVars.spriteDeadline && sceneVars.spriteFloor <= 0) {
    sceneVars.spriteDeferred = true;
    return spriteAny.get(ak) || null;
  }
  sceneVars.spriteFloor--;
  const d = STAMPS[type],
    pad = (d.light ? 1.8 : 0.35) + 0.25,
    W = Math.ceil((d.w * (jl || 1) + 2 * pad) * res),
    H = Math.ceil((d.h + 2 * pad) * res);
  const mk = (rf) => {
      const c = newCanvas();
      c.width = W;
      c.height = H;
      if (rf) c.getContext('2d', { willReadFrequently: true });
      return c;
    },
    big = Math.max(W, H) > RING_MAX,
    slip = hash2([...type].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7) & 0xffff, v * 13 + 5) < 0.22;
  artVars.VAR = v;
  artVars.VSTR = d.wall ? 0.45 : 1;
  artVars.SEASON = sk ? sk.slice(0, -1) : '';
  artVars.STONE = sk ? +sk.slice(-1) : 0;
  artVars.EVER = !!d.ever;
  artVars.GRASSY = !!d.grassy;
  artVars.BARK = d.bark || '#7a6048';
  artVars.JL = jl;
  const out = mk(),
    og = out.getContext('2d');
  let inkC = null;
  if (!d.noOutline) {
    const art = mk(slip && !big), // read back below
      ag = art.getContext('2d');
    ag.setTransform(res, 0, 0, res, W / 2, H / 2);
    artVars.NOGLOW = true;
    d.draw(ag);
    artVars.NOGLOW = false;
    // outer ink line: dilate the silhouette; heavier toward the bottom-right, and heavier for bigger pieces
    const t = (0.013 + 0.0085 * Math.sqrt(d.w * d.h)) * res * (d.wall ? 0.9 : 1),
      sil = mk(slip && !big),
      sg = sil.getContext('2d');
    growInk(sg, art, t, d.wall);
    sg.globalCompositeOperation = 'source-in';
    sg.fillStyle = INK;
    sg.fillRect(0, 0, W, H);
    sg.globalCompositeOperation = 'source-over';
    // ~1 in 5 variants gets small pen slips: a couple of gaps in the outline and a stroke that overshoots
    const seed = [...type].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7);
    if (slip) {
      const R = mulberry(seed + v * 977),
        ring = big ? ringOf(ak, d, res, W, H, t) : inkRing(sg, ag, W, H);
      if (ring.length > 20) {
        sg.globalCompositeOperation = 'destination-out';
        for (let k = 0, n = 1 + ((R() * 2) | 0); k < n; k++) {
          const [x, y] = ring[(R() * ring.length) | 0];
          sg.beginPath();
          sg.arc(x, y, Math.max(1.5, t * (1.3 + R() * 0.8)), 0, TAU);
          sg.fill();
        }
        sg.globalCompositeOperation = 'source-over';
        sg.strokeStyle = INK;
        sg.lineCap = 'round';
        for (let k = 0, n = 1 + (R() < 0.5 ? 1 : 0); k < n; k++) {
          const [x, y] = ring[(R() * ring.length) | 0];
          let tx, ty;
          if (d.wall) {
            tx = 1;
            ty = 0;
          } else {
            const dx = x - W / 2,
              dy = y - H / 2,
              l = Math.hypot(dx, dy) || 1;
            tx = -dy / l;
            ty = dx / l;
          }
          const L0 = t * (3 + R() * 5),
            dir = R() < 0.5 ? -1 : 1,
            ox = x - W / 2,
            oy = y - H / 2,
            ol = Math.hypot(ox, oy) || 1,
            push = t * 0.5;
          sg.lineWidth = Math.max(1, t * 0.55);
          sg.beginPath();
          sg.moveTo(x + (ox / ol) * push, y + (oy / ol) * push);
          sg.lineTo(
            x + (ox / ol) * push + tx * L0 * dir + (ox / ol) * t * 0.6,
            y + (oy / ol) * push + ty * L0 * dir + (oy / ol) * t * 0.6,
          );
          sg.stroke();
        }
      }
    }
    // ambient occlusion: a soft dark halo where the piece meets the ground
    if (d.sh !== 'none') {
      og.save();
      og.shadowColor = 'rgba(28,16,40,.38)';
      og.shadowBlur = Math.max(2, 0.09 * res);
      og.drawImage(sil, 0, 0);
      og.restore();
    } else og.drawImage(sil, 0, 0);
    // done with: given back now. Left to the browser, hundreds of them were cleared up at once, a pause of up to 300 ms
    art.width = sil.width = 0;
  }
  if (jl) {
    inkC = mk();
    inkC.getContext('2d').drawImage(out, 0, 0);
    og.clearRect(0, 0, W, H);
  }
  og.setTransform(res, 0, 0, res, W / 2, H / 2);
  d.draw(og);
  if (artVars.SEASON === 'winter' && artVars.EVER) {
    const R = mulberry(type.length * 97 + v * 13),
      n = Math.round(d.w * d.h * 11) + 5,
      rr = Math.min(d.w, d.h) * 0.4;
    og.save();
    og.globalCompositeOperation = 'source-atop';
    og.fillStyle = 'rgba(246,248,250,.85)';
    for (let i = 0; i < n; i++) {
      const a = R() * TAU,
        q = Math.sqrt(R()) * rr,
        r = 0.025 + R() * 0.045;
      og.beginPath();
      og.ellipse(Math.cos(a) * q - r * 0.3, Math.sin(a) * q - r * 0.4, r * 1.4, r, -0.6, 0, TAU);
      og.fill();
    }
    og.restore();
  }
  artVars.VAR = 0;
  artVars.VSTR = 1;
  artVars.SEASON = '';
  artVars.STONE = 0;
  artVars.EVER = false;
  artVars.GRASSY = false;
  artVars.JL = 0;
  sp = { c: out, w: W / res, h: H / res };
  if (inkC) {
    sp.ink = inkC;
    sp.art = out;
    const cc = mk(),
      cg = cc.getContext('2d');
    cg.drawImage(inkC, 0, 0);
    cg.drawImage(out, 0, 0);
    sp.c = cc;
  }
  spriteAny.set(ak, sp);
  return spriteKeep(key, sp);
}
export function drawObj(g, o, alpha, pxPerCell) {
  const d = STAMPS[o.type],
    len = o.len || 1;
  if (d.anim) {
    g.save();
    g.globalAlpha = alpha;
    g.translate(o.x, o.y);
    g.rotate((o.rot * Math.PI) / 180);
    const ka = o.scale * CELL;
    g.scale(ka * (o.flip ? -1 : 1), ka);
    artVars.WIND_O = o;
    (d.af || plumeFrame)(g, o.v || 0, sceneVars.ANIM_T, Math.round(o.x * 3 + o.y * 7) % 997);
    artVars.WIND_O = null;
    g.restore();
    return;
  }
  g.save();
  g.globalAlpha = alpha;
  g.translate(o.x, o.y);
  // the DM table's swaying trees (v63 viewer): the table sets sceneVars.SWAY_ON / SWAY_LIVE / SWAYK / SWAY_XF; elsewhere they are unset.
  // in a tile only the trees in its sway set (sceneVars.SWAYSET, see tile-base.js swayedSteps) leave their crown out
  const swk = sceneVars.SWAY_LIVE
    ? sceneVars.SWAYK.has(o.type)
    : !!(sceneVars.SWAY_ON && sceneVars.SWAYSET && sceneVars.SWAYSET.has(o));
  if (swk && sceneVars.SWAY_LIVE) {
    g.translate(sceneVars.SWAY_XF.dx, sceneVars.SWAY_XF.dy);
    g.rotate(sceneVars.SWAY_XF.r);
  }
  const r = (o.rot * Math.PI) / 180,
    k = o.scale * CELL,
    bare = mapScene.season === 'winter' && d.seasonal && !d.ever;
  if (d.sh !== 'none' && !(swk && sceneVars.SWAY_LIVE)) {
    g.save();
    if (bare) g.globalAlpha = alpha * 0.4;
    g.translate(CELL * 0.1 * o.scale, CELL * 0.13 * o.scale);
    g.rotate(r);
    g.scale(k * len, k);
    if (d.sh === 'rect') {
      g.beginPath();
      g.roundRect(-d.w / 2, -d.h / 2, d.w, d.h, 0.08);
      g.fillStyle = 'rgba(35,22,70,.3)';
      g.fill();
    } else {
      g.scale((d.w / 2) * 1.06, (d.h / 2) * 1.06);
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      gr.addColorStop(0, 'rgba(35,22,70,.5)');
      gr.addColorStop(0.7, 'rgba(35,22,70,.34)');
      gr.addColorStop(1, 'rgba(35,22,70,0)');
      g.beginPath();
      g.arc(0, 0, 1, 0, TAU);
      g.fillStyle = gr;
      g.fill();
    }
    g.restore();
  }
  if (swk && !sceneVars.SWAY_LIVE) {
    g.restore();
    return;
  }
  const jw = JOINW.has(o.type);
  g.rotate(r);
  g.scale(k * (jw ? 1 : len) * (o.flip ? -1 : 1), k);
  const need = (pxPerCell || CELL) * o.scale * (jw ? 1 : Math.max(1, len)),
    res = Math.max(16, Math.min(512, 2 ** Math.ceil(Math.log2(need))));
  const se = mapScene.season,
    sk =
      d.seasonal && se && se !== 'summer' && (!d.ever || se === 'winter')
        ? se + ((hash2(Math.round(o.x), Math.round(o.y)) * 4) | 0)
        : '';
  const sp = sprite(o.type, res, o.v || 0, sk, jw ? len * o.scale : 0);
  if (sp) g.drawImage(sp.c, -sp.w / 2, -sp.h / 2, sp.w, sp.h);
  g.restore();
}
export function wallNet(ws) {
  const nodes = new Map(),
    key = (x, y) => Math.round(x) + ',' + Math.round(y);
  for (const o of ws) {
    const d = STAMPS[o.type],
      len = (o.len || 1) * o.scale,
      a = (o.rot * Math.PI) / 180,
      ux = Math.cos(a),
      uy = Math.sin(a),
      hl = (len * CELL) / 2,
      sg = { o, d, t: (d.h * o.scale * CELL) / 2 };
    for (const sd of [-1, 1]) {
      const x = o.x + sd * ux * hl,
        y = o.y + sd * uy * hl,
        k = key(x, y);
      let n = nodes.get(k);
      if (!n) nodes.set(k, (n = { x, y, arms: [] }));
      n.arms.push({ sg, ux: -sd * ux, uy: -sd * uy, t: sg.t });
    }
  }
  const joints = [],
    caps = [];
  for (const n of nodes.values()) {
    const A = n.arms;
    if (A.length === 1) {
      caps.push({ n, a: A[0] });
      continue;
    }
    if (A.length === 2 && A[0].sg.o.type === A[1].sg.o.type && A[0].ux * A[1].ux + A[0].uy * A[1].uy < -0.999) continue; // straight run of one wall type: seamless already
    A.sort((p, q) => Math.atan2(p.uy, p.ux) - Math.atan2(q.uy, q.ux));
    const pts = [];
    for (let i = 0; i < A.length; i++) {
      const a = A[i],
        b = A[(i + 1) % A.length],
        na = [-a.uy, a.ux],
        nb = [-b.uy, b.ux],
        ea = a.t * 1.15;
      pts.push([a.ux * ea - na[0] * a.t, a.uy * ea - na[1] * a.t], [a.ux * ea + na[0] * a.t, a.uy * ea + na[1] * a.t]);
      // mitre point between a's left edge and b's right edge
      const p0 = [na[0] * a.t, na[1] * a.t],
        p1 = [-nb[0] * b.t, -nb[1] * b.t],
        den = a.ux * b.uy - a.uy * b.ux;
      if (Math.abs(den) > 1e-6) {
        const sv = ((p1[0] - p0[0]) * b.uy - (p1[1] - p0[1]) * b.ux) / den,
          mx = p0[0] + a.ux * sv,
          my = p0[1] + a.uy * sv,
          lim = Math.max(a.t, b.t) * 2.2;
        if (Math.hypot(mx, my) < lim) pts.push([mx, my]);
        else
          pts.push(
            [p0[0] + a.ux * a.t * 0.4, p0[1] + a.uy * a.t * 0.4],
            [p1[0] + b.ux * b.t * 0.4, p1[1] + b.uy * b.t * 0.4],
          );
      }
    }
    let ar = 0;
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i],
        [x2, y2] = pts[(i + 1) % pts.length];
      ar += x1 * y2 - x2 * y1;
    }
    if (ar < 0) pts.reverse();
    const top = A.reduce((p, q) => (q.t > p.t ? q : p));
    joints.push({ n, pts, sg: top.sg });
  }
  return { joints, caps };
}
export function wallLayer(g, o, layer, ppc) {
  const len = (o.len || 1) * o.scale,
    k = o.scale * CELL;
  g.save();
  g.translate(o.x, o.y);
  g.rotate((o.rot * Math.PI) / 180);
  g.scale(k * (o.flip ? -1 : 1), k);
  const need = (ppc || CELL) * o.scale,
    res = Math.max(16, Math.min(512, 2 ** Math.ceil(Math.log2(need)))),
    sp = sprite(o.type, res, o.v || 0, '', len);
  if (sp) g.drawImage(sp[layer], -sp.w / 2, -sp.h / 2, sp.w, sp.h);
  g.restore();
}
export function drawWallNet(g, ws, ppc) {
  if (!ws.length) return;
  const { joints, caps } = wallNet(ws);
  // 1. one merged shadow, so overlaps don't double up
  const polys = [];
  for (const o of ws) {
    const d = STAMPS[o.type];
    if (d.sh === 'none') continue;
    const a = (o.rot * Math.PI) / 180,
      ux = Math.cos(a),
      uy = Math.sin(a),
      hl = ((o.len || 1) * o.scale * CELL) / 2,
      t = (d.h * o.scale * CELL) / 2;
    polys.push(
      [
        [-hl, -t],
        [hl, -t],
        [hl, t],
        [-hl, t],
      ].map(([p, q]) => [o.x + ux * p - uy * q, o.y + uy * p + ux * q]),
    );
  }
  for (const j of joints) polys.push(j.pts.map(([x, y]) => [j.n.x + x, j.n.y + y]));
  g.save();
  g.translate(CELL * 0.1, CELL * 0.13);
  g.beginPath();
  for (const P0 of polys) {
    let ar = 0;
    for (let i = 0; i < P0.length; i++) {
      const [x1, y1] = P0[i],
        [x2, y2] = P0[(i + 1) % P0.length];
      ar += x1 * y2 - x2 * y1;
    }
    const pp = ar < 0 ? P0.slice().reverse() : P0;
    pp.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
  }
  g.fillStyle = 'rgba(35,22,70,.3)';
  g.fill('nonzero');
  g.restore();
  // 2. ink outlines (segments, then corner pieces with the same soft ground halo)
  for (const o of ws) wallLayer(g, o, 'ink', ppc);
  g.save();
  g.shadowColor = 'rgba(28,16,40,.38)';
  g.shadowBlur = Math.max(2, 0.09 * (ppc || CELL));
  g.fillStyle = g.strokeStyle = INK;
  g.lineJoin = 'round';
  g.lineWidth = CELL * 0.045;
  for (const j of joints) {
    g.beginPath();
    j.pts.forEach(([x, y], i) =>
      i ? g.lineTo(j.n.x + x, j.n.y + y + CELL * 0.006) : g.moveTo(j.n.x + x, j.n.y + y + CELL * 0.006),
    );
    g.closePath();
    g.fill();
    g.stroke();
  }
  g.restore();
  // 3. wall bodies, then corner pieces on top (outer edges inked, inner edges blend into the walls)
  for (const o of ws) wallLayer(g, o, 'art', ppc);
  for (const j of joints) {
    const d = j.sg.d,
      v = j.sg.o.v || 0;
    g.save();
    g.translate(j.n.x, j.n.y);
    g.scale(CELL, CELL);
    artVars.VAR = v;
    artVars.VSTR = 0.45;
    const pc = j.pts.map(([x, y]) => [x / CELL, y / CELL]);
    P(g, pc, d.jf || '#4a4640');
    if (d.jdraw) d.jdraw(g, pc);
    const nv = d.js === null ? 0 : pc.length;
    g.strokeStyle = inkify(d.js || '#1c1b19');
    g.lineWidth = 0.036;
    g.lineCap = 'round';
    for (let i = 0; i < nv; i++) {
      const p = pc[i],
        q = pc[(i + 1) % nv],
        mx = (p[0] + q[0]) / 2,
        my = (p[1] + q[1]) / 2;
      // skip the edges that cross into a wall arm (those blend into the segment body)
      let inner = false;
      for (const a of j.n.arms) {
        const along = mx * a.ux + my * a.uy,
          across = Math.abs(-mx * a.uy + my * a.ux);
        if (along > (a.t / CELL) * 0.9 && across < (a.t / CELL) * 0.98) {
          inner = true;
          break;
        }
      }
      if (!inner) {
        g.beginPath();
        g.moveTo(p[0], p[1]);
        g.lineTo(q[0], q[1]);
        g.stroke();
      }
    }
    artVars.VAR = 0;
    artVars.VSTR = 1;
    g.restore();
  }
  // 4. squared ink caps on free ends
  g.save();
  g.strokeStyle = INK;
  g.lineCap = 'butt';
  for (const { n, a } of caps) {
    const t = a.t,
      nx = -a.uy,
      ny = a.ux;
    g.lineWidth = CELL * 0.04;
    g.beginPath();
    g.moveTo(n.x + nx * t - a.ux * CELL * 0.004, n.y + ny * t - a.uy * CELL * 0.004);
    g.lineTo(n.x - nx * t - a.ux * CELL * 0.004, n.y - ny * t - a.uy * CELL * 0.004);
    g.stroke();
  }
  g.restore();
}
export function drawGrid(g, s, px) {
  const G = mapScene.grid,
    L = sceneVars.gridLook,
    W = mapScene.cols * CELL,
    H = mapScene.rows * CELL,
    lw = (L.width * px) / s;
  g.save();
  // no grid over unseen solid rock: clip to the open cells (row runs)
  if (mapScene.bg === SOLID || Object.values(mapScene.terrain).includes(SOLID)) {
    g.beginPath();
    for (let y = 0; y < mapScene.rows; y++) {
      let x0 = -1;
      for (let x = 0; x <= mapScene.cols; x++) {
        const open = x < mapScene.cols && !isSolidCell(x, y);
        if (open && x0 < 0) x0 = x;
        else if (!open && x0 >= 0) {
          g.rect(x0 * CELL, y * CELL, (x - x0) * CELL, CELL);
          x0 = -1;
        }
      }
    }
    g.clip();
  }
  g.globalAlpha = L.opacity;
  g.strokeStyle = L.color;
  g.fillStyle = L.color;
  if (G.style === 'dots') {
    const r = Math.max(lw * 1.6, 1.2 / s);
    for (let x = 0; x <= mapScene.cols; x++)
      for (let y = 0; y <= mapScene.rows; y++) {
        g.beginPath();
        g.arc(x * CELL, y * CELL, r, 0, TAU);
        g.fill();
      }
  } else {
    g.lineWidth = lw;
    if (G.style === 'dashed') g.setLineDash([CELL / 8, CELL / 8]);
    g.beginPath();
    for (let x = 0; x <= mapScene.cols; x++) {
      g.moveTo(x * CELL, 0);
      g.lineTo(x * CELL, H);
    }
    for (let y = 0; y <= mapScene.rows; y++) {
      g.moveTo(0, y * CELL);
      g.lineTo(W, y * CELL);
    }
    g.stroke();
  }
  g.restore();
}
/* ---------- Scene drawing ----------
   Base = terrain, floor decals, grid and every stamp, skipping stamps off the edge of the canvas. On screen the base is
   kept in an offscreen canvas per target (sceneCache) and reused until a stamp, the terrain, the grid or the view changes;
   while the view is moving the old image is scaled into place and redrawn sharp ~150 ms after it stops. The stamp being
   dragged is left out of the cache and drawn on top, so dragging only redraws that one stamp. */
export const objReach = (o) => {
  const d = STAMPS[o.type];
  return ((Math.max(d.w * (o.len || 1), d.h) / 2) * 1.45 + (d.light ? 1.8 : 0.6)) * o.scale * CELL;
};
export const objInView = (o, vr, pad) => {
  const R = objReach(o) + (pad || 0);
  return o.x + R >= vr.x0 && o.x - R <= vr.x1 && o.y + R >= vr.y0 && o.y - R <= vr.y1;
};
export function drawSceneBase(g, { s, ox, oy, grid, px, ground }, skip, part) {
  part = part | 0;
  const W = mapScene.cols * CELL,
    H = mapScene.rows * CELL;
  g.setTransform(s, 0, 0, s, ox, oy);
  g.save();
  g.beginPath();
  g.rect(0, 0, W, H);
  g.clip();
  if (part !== 2) {
    // a screen that keeps the ground in cached tiles (the editor) passes `ground` to paint it from them
    if (ground) ground(g, s, ox, oy);
    else paintTerrain(g, s, ox, oy);
    g.setTransform(s, 0, 0, s, ox, oy);
  }
  const ppc = s * CELL,
    vr = viewWorld(g, s, ox, oy);
  const vis = visibleObjects().filter(
    (o) =>
      o !== skip && !STAMPS[o.type].dm && !STAMPS[o.type].anim && objInView(o, vr, JOINW.has(o.type) ? CELL * 2 : 0),
  );
  if (part !== 2) for (const o of vis) if (STAMPS[o.type].decal) drawObj(g, o, 1, ppc); // flat decals always sit under objects
  if (part === 1) {
    g.restore();
    return;
  } // v27: water ripples/surf go between this layer and the stamps
  if (grid && mapScene.grid.show) drawGrid(g, s, px); // grid sits on the ground: over terrain and floor decals, under every stamp
  const jws = vis.filter((o) => JOINW.has(o.type));
  let jDone = false;
  const shl = [],
    tops = [];
  for (const o of vis) {
    const D = STAMPS[o.type];
    if (D.decal) continue;
    if (D.top) {
      tops.push(o);
      continue;
    }
    if (D.shelter || D.shOpen) {
      shl.push(o);
      continue;
    }
    if (JOINW.has(o.type)) {
      if (!jDone) {
        drawWallNet(g, jws, ppc);
        jDone = true;
      }
      continue;
    }
    drawObj(g, o, 1, ppc);
  }
  for (const o of shl) drawObj(g, o, 1, ppc); // v33: tents and huts go over what's placed under them
  for (const o of tops) drawObj(g, o, 1, ppc); // v44: windmills sit over everything (often placed on a roof)
  g.restore();
}
/* ---------- Fog of war ---------- */
export function fogMask() {
  if (
    sceneVars.fogC.ver === sceneVars.fogVer &&
    sceneVars.fogC.c &&
    sceneVars.fogC.c.width === mapScene.cols * 8 &&
    sceneVars.fogC.c.height === mapScene.rows * 8
  )
    return sceneVars.fogC.c;
  const FK = 8,
    cols = mapScene.cols,
    rows = mapScene.rows,
    W = cols * FK,
    H = rows * FK,
    a = new Float32Array(W * H),
    b = new Float32Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) a[y * W + x] = sceneVars.fogRev.has(((x / FK) | 0) + ',' + ((y / FK) | 0)) ? 0 : 1;
  const r = Math.round(FK * 0.45);
  blur1(a, b, W, H, r, true);
  blur1(b, a, W, H, r, false);
  blur1(a, b, W, H, r, true);
  blur1(b, a, W, H, r, false);
  const c = sceneVars.fogC.c || newCanvas();
  c.width = W;
  c.height = H;
  const g = c.getContext('2d'),
    id = g.createImageData(W, H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const p = y * W + x,
        v = a[p] + (vnoise((x / FK) * 2.1 + 7, (y / FK) * 2.1) - 0.5) * 0.22,
        al = Math.max(0, Math.min(1, (v - 0.55) / 0.32));
      id.data[p * 4] = 4;
      id.data[p * 4 + 1] = 3;
      id.data[p * 4 + 2] = 6;
      id.data[p * 4 + 3] = al * al * (3 - 2 * al) * 255;
    }
  g.putImageData(id, 0, 0);
  sceneVars.fogC = { ver: sceneVars.fogVer, c };
  return c;
}
