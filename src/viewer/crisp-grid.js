// Crisp grid lines on a stretched picture. The grid is part of each finished picture (under the stamps, lit and fogged
// with the ground), so a picture shown at another zoom than it was drawn at, while the sharp one is made, has soft grid
// lines. Each line is laid again from that same picture at its own size, pixel for pixel across and stretched only along
// it: whatever stands on the line, its light and its fog come with it. The soft edges the stretching left beside the
// line are first covered with the ground next to it.
import { mapScene, sceneVars } from '../engine/scene/index.js';
import { CELL } from '../stamps/art/index.js';
import { vDpr } from './view.js';

/** Is this picture's grid laid again when it is shown at screen scale `s`? */
export const gridStretched = (k, s) => mapScene.grid.show && mapScene.grid.style !== 'dots' && Math.abs(s / k - 1) >= 0.002 && s * CELL >= SMALLEST;
const SMALLEST = 12; // device pixels a square: with a finer grid than this, the lines would touch

/**
 * @param {CanvasRenderingContext2D} g the screen (its transform is left at one pixel to one)
 * @param {{ c: CanvasImageSource, k: number, ox: number, oy: number, x: number, y: number, w: number, h: number }} pic
 *   the picture: canvas, its scale, the map's corner on it (px), and the part of the map it holds
 * @param {number} s the screen's scale, with the map's corner at `ox`, `oy` (px)
 * @param {{ x: number, y: number, w: number, h: number }} v the part of the map on the screen
 * @param {boolean} [clean] what is on the screen has no grid at all (the overview's twin): no soft edges to cover
 * @param {boolean} [wipe] the picture is see-through (a tile's stamp layer): what is under each strip goes first
 */
export function crispGrid(g, pic, s, ox, oy, v, clean, wipe) {
  if (!gridStretched(pic.k, s)) return;
  const f = s / pic.k;
  const x0 = Math.max(0, pic.x, v.x),
    y0 = Math.max(0, pic.y, v.y),
    x1 = Math.min(mapScene.cols * CELL, pic.x + pic.w, v.x + v.w),
    y1 = Math.min(mapScene.rows * CELL, pic.y + pic.h, v.y + v.h);
  if (x1 <= x0 || y1 <= y0) return;
  const half = (sceneVars.gridLook.width * vDpr()) / 2 + 0.25;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1;
  g.imageSmoothingEnabled = true;
  const lay = (sx, sy, sw, sh, dx, dy, dw, dh) => {
    if (wipe) g.clearRect(dx, dy, dw, dh);
    g.drawImage(pic.c, sx, sy, sw, sh, dx, dy, dw, dh);
  };
  /** @type {(from: number, n: number, to: number, m: number) => void} */
  const down = (from, n, to, m) => lay(from, y0 * pic.k + pic.oy, n, (y1 - y0) * pic.k, to, y0 * s + oy, m, (y1 - y0) * s);
  /** @type {(from: number, n: number, to: number, m: number) => void} */
  const across = (from, n, to, m) => lay(x0 * pic.k + pic.ox, from, (x1 - x0) * pic.k, n, x0 * s + ox, to, (x1 - x0) * s, m);
  const sets = [
    { put: down, first: Math.ceil(x0 / CELL), last: Math.floor(x1 / CELL), at: pic.ox, to: ox, min: Math.max(0, Math.floor(pic.x * pic.k + pic.ox)), max: Math.ceil((pic.x + pic.w) * pic.k + pic.ox) },
    { put: across, first: Math.ceil(y0 / CELL), last: Math.floor(y1 / CELL), at: pic.oy, to: oy, min: Math.max(0, Math.floor(pic.y * pic.k + pic.oy)), max: Math.ceil((pic.y + pic.h) * pic.k + pic.oy) },
  ];
  // the soft edges of every line first, then the lines, so that no line's edge is laid over another line
  for (const lines of clean ? [true] : [false, true])
    for (const q of sets)
      for (let i = q.first; i <= q.last; i++) {
        const c = i * CELL * pic.k + q.at, // the line's middle on the picture, and on the screen
          C = i * CELL * s + q.to,
          a = Math.max(q.min, Math.floor(c - half)),
          b = Math.min(q.max, Math.ceil(c + half)),
          A = Math.round(C + a - c),
          B = A + b - a;
        if (b <= a) continue;
        if (lines) {
          q.put(a, b - a, A, b - a);
          continue;
        }
        const left = A - Math.floor(C - (c - a + 0.5) * f),
          right = Math.ceil(C + (b - c + 0.5) * f) - B,
          sl = left / f,
          sr = right / f;
        // each side from the ground beyond it; at the picture's own edge, from the other side
        if (left > 0) q.put(a - sl >= q.min ? a - 0.5 - sl : b + 0.5, sl, A - left, left);
        if (right > 0) q.put(b + sr <= q.max ? b + 0.5 : a - 0.5 - sr, sr, B, right);
      }
}
