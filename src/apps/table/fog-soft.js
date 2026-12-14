// Soft fog edges without a canvas blur filter. A blur filter on every fog tile build is slow (the tiles are built while
// the camera pans), so the soft part is filled on a small canvas, k times smaller, and drawn back up with smoothing:
// the scaling-up gives the edge a ramp about k pixels wide, close to the blur it replaces.

let scratch = null;

/**
 * Fill `paths` (Path2D in world units) with `styles` into g (a tile canvas whose world transform is s, ox, oy and whose
 * size is cw × ch), softened by about `bl` pixels.
 */
export function softFill(g, paths, styles, bl, { s, ox, oy, cw, ch }) {
  const k = Math.min(10, Math.round(bl * 2));
  if (k < 2) {
    paths.forEach((p, i) => {
      g.fillStyle = styles[i];
      g.fill(p);
    });
    return;
  }
  const w = Math.ceil(cw / k) + 2;
  const h = Math.ceil(ch / k) + 2;
  if (!scratch) scratch = document.createElement('canvas');
  if (scratch.width < w || scratch.height < h) {
    scratch.width = Math.max(w, scratch.width);
    scratch.height = Math.max(h, scratch.height);
  }
  const sg = scratch.getContext('2d');
  sg.setTransform(1, 0, 0, 1, 0, 0);
  sg.clearRect(0, 0, w, h);
  sg.setTransform(s / k, 0, 0, s / k, ox / k + 1, oy / k + 1);
  paths.forEach((p, i) => {
    sg.fillStyle = styles[i];
    sg.fill(p);
  });
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'medium';
  g.drawImage(scratch, 0, 0, w, h, -k, -k, w * k, h * k);
  g.restore();
}
