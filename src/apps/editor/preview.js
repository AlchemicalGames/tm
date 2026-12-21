// TM1.23.0 (B): the map's little picture, made after each save in the editor: the whole map fitted in 240 × 150, as
// the players see it (no grid, no fog, and none of the DM's markers: hidden traps, secret doors, DM-only stamps, party
// start), kept beside the map in the library (library/previews.js).
import { drawScene } from './tools/index.js';
import { mapScene } from '../../engine/scene/index.js';
import { CELL } from '../../stamps/art/index.js';
import { PREVIEW_H, PREVIEW_W, savePreview } from '../../library/previews.js';

/** The picture as a canvas. */
export function previewCanvas(W = PREVIEW_W, H = PREVIEW_H) {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#14171c';
  g.fillRect(0, 0, W, H);
  const mw = mapScene.cols * CELL,
    mh = mapScene.rows * CELL,
    s = Math.min(W / mw, H / mh);
  drawScene(g, { s, ox: (W - mw * s) / 2, oy: (H - mh * s) / 2, grid: false, px: H / 1080, fog: 0, dm: false });
  g.setTransform(1, 0, 0, 1, 0, 0);
  return c;
}

/** The picture as WebP (JPEG where the browser can't write WebP). */
export async function previewBlob() {
  const c = previewCanvas();
  const blob = await new Promise((r) => c.toBlob(r, 'image/webp', 0.82));
  return blob && blob.type === 'image/webp' ? blob : new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
}

/** Make and keep map `id`'s picture; never throws (a picture that couldn't be saved waits for the next save). */
export async function keepPreview(library, id) {
  try {
    return await savePreview(library, id, await previewBlob());
  } catch (e) {
    console.warn('map preview not saved', e);
    return false;
  }
}
