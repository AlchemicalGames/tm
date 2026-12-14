// Glow sprites. A canvas shadowBlur costs a blur pass every time it is drawn; rings that glow on every frame (whose turn
// it is, auras, lasting status rings) are drawn once per colour and size into a small canvas and stamped with
// drawImage after that. Sizes are rounded to steps of about 4% so a zoom makes only a few new sprites.

const cache = new Map();
const MAX = 96;
const step = (v) => Math.max(1, Math.round(Math.log(Math.max(v, 1)) / 0.04)); // log steps of ~4%
const fromStep = (n) => Math.exp(n * 0.04);

function sprite(stroke, shadow, rPx, wPx, blur) {
  const key = stroke + '|' + shadow + '|' + step(rPx) + '|' + Math.round(wPx * 2) + '|' + Math.round(blur);
  let c = cache.get(key);
  if (c) {
    cache.delete(key); // most recently used last
    cache.set(key, c);
    return c;
  }
  const r = fromStep(step(rPx));
  const pad = Math.ceil(wPx / 2 + blur * 1.5 + 2);
  const half = Math.ceil(r + pad);
  c = document.createElement('canvas');
  c.width = c.height = half * 2;
  const g = c.getContext('2d');
  g.shadowColor = shadow;
  g.shadowBlur = blur;
  g.strokeStyle = stroke;
  g.lineWidth = wPx;
  g.beginPath();
  g.arc(half, half, r, 0, Math.PI * 2);
  g.stroke();
  c.r = r;
  cache.set(key, c);
  if (cache.size > MAX) cache.delete(cache.keys().next().value);
  return c;
}

/**
 * A glowing ring at (x, y) of radius r and line width w in g's own units; `blur` is in screen pixels like shadowBlur.
 * Looks like stroking an arc with shadowColor = shadow and shadowBlur = blur, at a fraction of the cost.
 */
export function glowRing(g, x, y, r, { stroke, shadow = stroke, w = 2, blur = 10 }) {
  const m = g.getTransform();
  const sc = Math.hypot(m.a, m.b) || 1;
  const c = sprite(stroke, shadow, r * sc, w * sc, blur);
  const k = r / c.r; // the sprite's own radius, back in g's units
  const half = (c.width / 2) * k;
  g.drawImage(c, x - half, y - half, c.width * k, c.height * k);
}

/** For tests: how many sprites are kept. */
export const glowCount = () => cache.size;
