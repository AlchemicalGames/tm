// @ts-check
// A speech bubble's outline: one pen line, slightly uneven, round the words and out into the tail. Pure.
import { seededRandom } from '../../core/random.js';

/**
 * The path of a bubble `w` by `h` px whose tail leaves it at `tx` and points down (`up`: the bubble is above its speaker)
 * or up. The same seed draws the same line.
 * @param {{ k: string, w: number, h: number, tx: number, up: boolean, seed: number }} o
 */
export function balloonPath({ k, w, h, tx, up, seed }) {
  const R = seededRandom(seed), z = (a = 1) => (R() - 0.5) * 2 * a;
  const P = ([x, y]) => `${x.toFixed(1)},${(up ? y : h - y).toFixed(1)}`;
  const q = [];
  if (k === 'shout') {
    const side = (x1, y1, x2, y2, nx, ny, n) => {
      for (let i = 0; i < n; i++) {
        const a = i / n, b = (i + 0.5) / n, o = 8 + R() * 13;
        q.push([x1 + (x2 - x1) * a + z(), y1 + (y2 - y1) * a + z()], [x1 + (x2 - x1) * b + nx * o + z(), y1 + (y2 - y1) * b + ny * o + z()]);
      }
    };
    const a = Math.max(4, Math.round(w / 30)), b = Math.max(2, Math.round(h / 30));
    side(4, 5, w - 4, 5, 0, -1, a);
    side(w - 4, 5, w - 4, h - 5, 1, 0, b);
    side(w - 4, h - 5, 4, h - 5, 0, 1, a);
    side(4, h - 5, 4, 5, -1, 0, b);
    // the spike nearest the speaker grows into the tail
    let at = 1, best = Infinity;
    q.forEach((p, i) => {
      const far = Math.hypot(p[0] - tx, p[1] - h - 10);
      if (i % 2 && far < best) (best = far), (at = i);
    });
    q[at] = [tx + z(), h + 28];
    return 'M' + q.map(P).join('L') + 'z';
  }
  const r = Math.min(h / 2, 24);
  const edge = (x1, y1, x2, y2, nx, ny) => {
    const n = Math.max(1, Math.round(Math.hypot(x2 - x1, y2 - y1) / 26));
    for (let i = 0; i <= n; i++) {
      const t = i / n, bow = Math.sin(t * Math.PI) * 3.5;
      q.push([x1 + (x2 - x1) * t + nx * bow + z(), y1 + (y2 - y1) * t + ny * bow + z()]);
    }
  };
  const turn = (cx, cy, quarter) => {
    for (const d of [0.33, 0.67]) {
      const t = ((quarter + d) * Math.PI) / 2;
      q.push([cx + Math.cos(t) * r + z(), cy + Math.sin(t) * r + z()]);
    }
  };
  edge(tx - 9, h, Math.min(r, tx - 9), h, 0, 0);
  turn(r, h - r, 1);
  edge(0, h - r, 0, r, -0.5, 0);
  turn(r, r, 2);
  edge(r, 0, w - r, 0, 0, -1);
  turn(w - r, r, 3);
  edge(w, r, w, h - r, 0.5, 0);
  turn(w - r, h - r, 0);
  edge(Math.max(w - r, tx + 9), h, tx + 9, h, 0, 0);
  let d = 'M' + P(q[0]);
  for (let i = 1; i < q.length - 1; i++) d += `Q${P(q[i])} ${P([(q[i][0] + q[i + 1][0]) / 2, (q[i][1] + q[i + 1][1]) / 2])}`;
  return d + `L${P(q[q.length - 1])}Q${P([tx + 7, h + 13])} ${P([tx - 4 + z(), h + 25])}Q${P([tx - 6, h + 11])} ${P(q[0])}z`;
}
