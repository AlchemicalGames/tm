// Small things drawn over the map on every table screen: measure lines and rulers (players' rulers in PRUL), pings,
// sparkles, and the black edge round the map.
import { measureTxt } from './spell-areas.js';
import { dmOn } from './state.js';
import { linkShown } from './tags.js';
import { mapScene, sceneVars } from '../../../engine/scene/index.js';
import { CELL, TAU } from '../../../stamps/art/index.js';
import { draw } from '../../../viewer/frame.js';
import { cam, view } from '../../../viewer/view.js';

export const PRUL = new Map();
export const PINGS = [];
/* ---------- ping ---------- */
export function addPing(x, y, c = '') {
  PINGS.push({ x, y, t0: performance.now(), c: /^#[0-9a-f]{6}$/i.test(c) ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)).join(',') : '' });
  draw();
}
export function drawPings(g, s) {
  const now = performance.now();
  for (let i = PINGS.length - 1; i >= 0; i--) {
    const P = PINGS[i],
      t = (now - P.t0) / 1700;
    if (t >= 1) {
      PINGS.splice(i, 1);
      continue;
    }
    for (const k of [0, 0.3]) {
      const u = (t - k) / 0.7;
      if (u < 0 || u > 1) continue;
      g.strokeStyle = 'rgba(' + (P.c || '255,214,110') + ',' + ((1 - u) * 0.95).toFixed(3) + ')';
      g.lineWidth = (5 * (1 - u) + 1.5) / s;
      g.beginPath();
      g.arc(P.x, P.y, CELL * (0.25 + u * 1.5), 0, TAU);
      g.stroke();
    }
    g.fillStyle = 'rgba(' + (P.c || '255,214,110') + ',' + (1 - t).toFixed(3) + ')';
    g.beginPath();
    g.arc(P.x, P.y, CELL * 0.13, 0, TAU);
    g.fill();
  }
  if (PINGS.length) draw();
}
export function drawMeasure(g, s, pts, col, plain, TXT, part) {
  if (pts.length < 2) return;
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  // a path drawn in two parts (within / beyond the speed) shades only its own end square and labels once
  const ends = !part ? [pts[0], pts[pts.length - 1]] : part.endAt === 'start' ? [pts[0]] : [pts[pts.length - 1]];
  for (const p of ends) {
    g.fillStyle = /^#[0-9a-f]{6}$/i.test(col) ? col + '29' : 'rgba(255,214,110,.16)'; // the end squares in the line's colour
    g.fillRect(p[0] - CELL / 2, p[1] - CELL / 2, CELL, CELL);
  }
  const path = () => {
    g.beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
  };
  path();
  g.strokeStyle = 'rgba(0,0,0,.6)';
  g.lineWidth = 7 / s;
  g.stroke();
  path();
  g.strokeStyle = col;
  g.lineWidth = 3.5 / s;
  g.setLineDash([12 / s, 7 / s]);
  g.stroke();
  g.setLineDash([]);
  for (const p of pts) {
    g.fillStyle = col;
    g.beginPath();
    g.arc(p[0], p[1], 4.5 / s, 0, TAU);
    g.fill();
  }
  if (part && part.label === false) {
    g.restore();
    return;
  }
  const e = pts[pts.length - 1],
    txt = TXT || measureTxt(pts, plain);
  g.font = '700 ' + (15 / s).toFixed(3) + 'px "IBM Plex Sans",system-ui,sans-serif';
  g.textBaseline = 'middle';
  g.textAlign = 'left';
  const w = g.measureText(txt).width + 14 / s,
    h = 24 / s,
    bx = e[0] + 12 / s,
    by = e[1] - h - 10 / s;
  g.fillStyle = 'rgba(22,24,30,.94)';
  g.strokeStyle = col;
  g.lineWidth = 1.5 / s;
  g.beginPath();
  g.roundRect(bx, by, w, h, 6 / s);
  g.fill();
  g.stroke();
  g.fillStyle = '#fff4d6';
  g.fillText(txt, bx + 7 / s, by + h / 2 + 0.5 / s);
  g.restore();
}
export function rulerPts(R) {
  return R.done ? R.pts : R.pts.concat([R.cur]);
}
/* v36: reveal sparkle. Gold glints + a soft glow over whatever was just found, with a chime (DM computer only; S = sounds off).
   The TV shows it too, unless that spot is dark or fogged for the players. */
export const SPARKS = [];
export const SPARK_MS = 1500;
export const GLINT_MS = 900;
export function drawSparks(g, now, s) {
  for (const sp of SPARKS) if (sp.t0 === null) sp.t0 = now;
  for (let k = SPARKS.length - 1; k >= 0; k--)
    if (now - SPARKS[k].t0 > (SPARKS[k].small ? GLINT_MS : SPARK_MS)) SPARKS.splice(k, 1);
  if (!SPARKS.length) return;
  g.save();
  g.globalCompositeOperation = 'lighter';
  sceneVars.additive = 1; // TM0.7.2: a glow (see drawFrame)
  for (const sp of SPARKS) {
    if (now < sp.t0 || (!dmOn() && !linkShown(sp))) continue;
    if (sp.small) {
      const t = (now - sp.t0) / GLINT_MS,
        k = Math.sin(Math.min(1, t) * Math.PI),
        R = sp.r,
        a = (sp.seed % 628) / 100,
        x = sp.x + Math.cos(a) * R * 0.28,
        y = sp.y - R * 0.18 - Math.abs(Math.sin(a)) * R * 0.12 - t * R * 0.08,
        z = R * 0.3 * k;
      const gr = g.createRadialGradient(x, y, 0, x, y, z * 1.7);
      gr.addColorStop(0, 'rgba(255,236,170,' + k * 0.32 + ')');
      gr.addColorStop(1, 'rgba(255,200,90,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x, y, z * 1.7, 0, TAU);
      g.fill();
      g.save();
      g.translate(x, y);
      g.rotate(t * 0.7);
      g.fillStyle = 'rgba(255,240,190,' + k * 0.9 + ')';
      g.beginPath();
      g.moveTo(0, -z);
      g.quadraticCurveTo(z * 0.12, -z * 0.12, z, 0);
      g.quadraticCurveTo(z * 0.12, z * 0.12, 0, z);
      g.quadraticCurveTo(-z * 0.12, z * 0.12, -z, 0);
      g.quadraticCurveTo(-z * 0.12, -z * 0.12, 0, -z);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,' + k * 0.85 + ')';
      g.beginPath();
      g.arc(0, 0, z * 0.18, 0, TAU);
      g.fill();
      g.restore();
      continue;
    }
    const t = (now - sp.t0) / SPARK_MS,
      R = sp.r;
    let q = sp.seed;
    const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647;
    // soft glow that blooms then fades
    const ga = Math.sin(Math.min(1, t * 1.6) * Math.PI) * 0.55,
      gr = g.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, R * (1 + t * 0.6));
    gr.addColorStop(0, 'rgba(255,236,160,' + ga + ')');
    gr.addColorStop(0.5, 'rgba(255,200,90,' + ga * 0.4 + ')');
    gr.addColorStop(1, 'rgba(255,190,80,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(sp.x, sp.y, R * (1 + t * 0.6), 0, TAU);
    g.fill();
    // expanding ring
    if (t < 0.6) {
      g.strokeStyle = 'rgba(255,240,190,' + (1 - t / 0.6) * 0.7 + ')';
      g.lineWidth = Math.max((1.5 / s) * 2, R * 0.05);
      g.beginPath();
      g.arc(sp.x, sp.y, R * (0.3 + t * 1.4), 0, TAU);
      g.stroke();
    }
    // twinkling four-point stars, each pops at its own moment and drifts up
    for (let n = 0; n < 16; n++) {
      const a = rnd() * TAU,
        dist = Math.sqrt(rnd()) * R * 1.05,
        st = rnd() * 0.55,
        life = 0.3 + rnd() * 0.3,
        lt = (t - st) / life;
      const sz = R * (0.1 + rnd() * 0.14);
      if (lt < 0 || lt > 1) continue;
      const x = sp.x + Math.cos(a) * dist,
        y = sp.y + Math.sin(a) * dist - lt * R * 0.25,
        k = Math.sin(lt * Math.PI),
        z = sz * k;
      g.save();
      g.translate(x, y);
      g.rotate(lt * 0.8);
      g.fillStyle = 'rgba(255,' + (225 + ((n * 7) % 30)) + ',' + (150 + ((n * 13) % 90)) + ',' + k + ')';
      g.beginPath();
      g.moveTo(0, -z);
      g.quadraticCurveTo(z * 0.12, -z * 0.12, z, 0);
      g.quadraticCurveTo(z * 0.12, z * 0.12, 0, z);
      g.quadraticCurveTo(-z * 0.12, z * 0.12, -z, 0);
      g.quadraticCurveTo(-z * 0.12, -z * 0.12, 0, -z);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,' + k * 0.9 + ')';
      g.beginPath();
      g.arc(0, 0, z * 0.18, 0, TAU);
      g.fill();
      g.restore();
    }
  }
  g.restore();
  draw();
}
/* ---------- v61: trees, roofs and anything else that hangs over the map edge are trimmed at the border ---------- */
export function edgeMask(g, s, dpr, shx, shy) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  const x0 = cam.panX * dpr + shx,
    y0 = cam.panY * dpr + shy,
    x1 = x0 + mapScene.cols * CELL * s,
    y1 = y0 + mapScene.rows * CELL * s,
    W = view.width,
    H = view.height;
  g.globalAlpha = 1;
  g.fillStyle = '#000';
  if (x0 > 0) g.fillRect(0, 0, x0, H);
  if (x1 < W) g.fillRect(x1, 0, W - x1, H);
  if (y0 > 0) g.fillRect(0, 0, W, y0);
  if (y1 < H) g.fillRect(0, y1, W, H - y1);
}
