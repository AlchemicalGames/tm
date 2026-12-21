// Stamp art: more stairs and ladders, opened chests, waterfall, double doors, DM-only markers, open tents.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import { artVars } from '../kit/art-vars.js';
import { TAU } from '../../terrain/art/texture-kit.js';
import { C, GOLD, L, P, RR, WOOD, doorFrame, doorLeaf } from '../kit/draw.js';
import { STAMPS, hx, rockShape } from './core-set.js';
import { fixed } from './cabin-town.js';
import { ANIM_STILL } from './animated.js';
import { blit41, spr41 } from './lairs-dungeon.js';
import { WFS, sprayFrame } from './flames-effects.js';
import { hash2 } from '../kit/tables.js';

/* ---------- v47: more stairs and ladders (all can lead up and/or down a level), and opened chests for the viewer ---------- */
export function sh47(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  let r = n >> 16,
    g = (n >> 8) & 255,
    b = n & 255;
  if (f >= 0) {
    r += (255 - r) * f;
    g += (255 - g) * f;
    b += (255 - b) * f;
  } else {
    r *= 1 + f;
    g *= 1 + f;
    b *= 1 + f;
  }
  return (
    '#' +
    [r, g, b]
      .map((c) =>
        Math.max(0, Math.min(255, Math.round(c)))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}
// an irregular slab between x0..x1, y0..y1 (jittered edge points)
export function slab47(x0, x1, y0, y1, j, sd) {
  const pts = [],
    n = 6;
  for (let i = 0; i <= n; i++) pts.push([x0 + ((x1 - x0) * i) / n, y0 + (hx(i, sd) - 0.5) * j]);
  pts.push([x1 + (hx(9, sd) - 0.5) * j, (y0 + y1) / 2]);
  for (let i = n; i >= 0; i--) pts.push([x0 + ((x1 - x0) * i) / n, y1 + (hx(i + 20, sd) - 0.5) * j]);
  pts.push([x0 + (hx(31, sd) - 0.5) * j, (y0 + y1) / 2]);
  return pts;
}
export function tuft47(g, x, y, s, col) {
  g.strokeStyle = col;
  g.lineWidth = 0.018;
  g.lineCap = 'round';
  g.beginPath();
  for (let k = 0; k < 5; k++) {
    const a = -Math.PI / 2 + (k - 2) * 0.38;
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s);
  }
  g.stroke();
}
/* outdoor stone path steps: the top of the stamp is the high end. Each step = flat stones whose front face (riser) shows as a darker band */
export function stone47(cx, cy, rx, ry, sd) {
  const pts = [],
    n = 12;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU,
      j = 0.84 + hx(k, sd) * 0.26,
      c = Math.cos(a),
      s = Math.sin(a);
    pts.push([
      cx + Math.sign(c) * Math.pow(Math.abs(c), 0.7) * rx * j,
      cy + Math.sign(s) * Math.pow(Math.abs(s), 0.7) * ry * j,
    ]);
  }
  return pts;
}
export function pathSteps47(g, v) {
  const P0 = [
    ['#b3ac9d', '#5f7d3b', '#8c8577'],
    ['#d6bf93', '#7d8c40', '#a58f68'],
    ['#7a7e86', '#4f6b3b', '#5b5f66'],
  ][v % 3];
  fixed(() => {
    const N = 4,
      d = 2.15 / N,
      INK = 'rgba(30,24,18,.9)';
    for (let i = 0; i < 7; i++) {
      const s = i % 2 ? 1 : -1;
      rockShape(
        g,
        s * (0.62 + hx(i, 4701) * 0.12),
        -1 + i * 0.33,
        0.06 + hx(i, 4702) * 0.05,
        4703 + i + v * 17,
        sh47(P0[2], (hx(i, 4704) - 0.5) * 0.2),
      );
    }
    for (let i = 0; i < N; i++) {
      const cy = 1.0 - i * d - d * 0.45,
        off = Math.sin(i * 1.9 + v) * 0.07,
        lift = i / (N - 1),
        n = hx(i, 4730) > 0.5 ? 2 : 3,
        ry = d * 0.36;
      const st = [];
      let x = -0.56 + off;
      for (let k = 0; k < n; k++) {
        const w = (1.12 / n) * (0.8 + hx(k + i * 5, 4731) * 0.4),
          x1 = k === n - 1 ? 0.56 + off : Math.min(0.56 + off, x + w);
        st.push([(x + x1) / 2, (x1 - x) / 2 - 0.02, (hx(k + i * 3, 4732) - 0.5) * 0.05]);
        x = x1;
      }
      // risers first (offset toward the low side), then the tread tops
      for (const [k, [sx, rx, dy]] of st.entries())
        P(g, stone47(sx, cy + dy + 0.13, rx, ry * 0.95, 4740 + i * 7 + k), sh47(P0[0], -0.5 + lift * 0.25), INK, 0.02);
      for (const [k, [sx, rx, dy]] of st.entries()) {
        const col = sh47(P0[0], -0.14 + lift * 0.32 + (hx(k, 4750 + i) - 0.5) * 0.08);
        P(g, stone47(sx, cy + dy, rx, ry, 4740 + i * 7 + k), col, INK, 0.02);
        L(g, sx - rx * 0.6, cy + dy - ry * 0.65, sx + rx * 0.5, cy + dy - ry * 0.7, 'rgba(255,255,255,.25)', 0.016);
        if (hx(k + i, 4760) > 0.6)
          L(g, sx - rx * 0.3, cy + dy - ry * 0.2, sx + rx * 0.2, cy + dy + ry * 0.3, 'rgba(40,30,20,.35)', 0.011);
      }
      for (let k = 0; k < 6; k++)
        C(
          g,
          -0.55 + off + hx(k + i * 9, 4780) * 1.1,
          cy + ry + 0.08 + (hx(k, 4781 + i) - 0.5) * 0.05,
          0.018 + hx(k, 4782) * 0.02,
          P0[1],
        ); // moss along the riser foot
      tuft47(g, -0.62 + off, cy + 0.05, 0.11, P0[1]);
      tuft47(g, 0.62 + off, cy - 0.05, 0.1, P0[1]);
      if (hx(i, 4790) > 0.5) tuft47(g, off + (hx(i, 4791) - 0.5) * 0.6, cy + ry + 0.06, 0.07, P0[1]);
    }
    for (let i = 0; i < 6; i++)
      C(g, (hx(i, 4795) - 0.5) * 1.3, (hx(i, 4796) - 0.5) * 2.2, 0.016 + hx(i, 4797) * 0.014, sh47(P0[2], 0.15));
  });
}
/* trail steps: packed earth held by log risers */
export function logSteps47(g, v) {
  const bark = ['#7a5232', '#5d4a32', '#d8d2c2'][v % 3],
    ring = ['#d9b483', '#a88f62', '#e6d6b0'][v % 3],
    earth = ['#8a6a48', '#76603f', '#8f7150'][v % 3];
  fixed(() => {
    const N = 5,
      H = 2.3,
      d = H / N;
    for (let i = 0; i < N; i++) {
      const yb = 1.15 - i * d,
        ya = yb - d,
        lift = (i / (N - 1)) * 0.18;
      P(
        g,
        slab47(-0.55, 0.55, ya + 0.05, yb - 0.06, 0.05, 4800 + i),
        sh47(earth, -0.15 + lift),
        'rgba(40,26,14,.7)',
        0.015,
      );
      for (let k = 0; k < 6; k++)
        C(
          g,
          -0.45 + hx(k + i * 7, 4810) * 0.9,
          ya + 0.1 + hx(k, 4811 + i) * (d - 0.22),
          0.015 + hx(k, 4812) * 0.012,
          sh47(earth, 0.2),
        ); // grit
      // the log riser at the front of the tread
      RR(g, -0.62, yb - 0.12, 1.24, 0.14, 0.06, sh47(bark, lift * 0.4), '#2a1a0c', 0.02);
      if (v === 2)
        for (let k = 0; k < 4; k++) L(g, -0.5 + k * 0.3, yb - 0.09, -0.42 + k * 0.3, yb - 0.09, '#3a3530', 0.02); // birch marks
      else
        for (let k = 0; k < 3; k++)
          L(g, -0.55 + k * 0.42, yb - 0.05, -0.3 + k * 0.42, yb - 0.05, 'rgba(30,18,8,.45)', 0.012);
      C(g, -0.62, yb - 0.05, 0.068, ring, '#2a1a0c', 0.016);
      C(g, 0.62, yb - 0.05, 0.068, ring, '#2a1a0c', 0.016);
      C(g, -0.62, yb - 0.05, 0.025, sh47(ring, -0.25));
      C(g, 0.62, yb - 0.05, 0.025, sh47(ring, -0.25));
      C(g, -0.7, yb + 0.03, 0.03, '#5a3a1e', '#2a1a0c', 0.01);
      C(g, 0.7, yb + 0.03, 0.03, '#5a3a1e', '#2a1a0c', 0.01); // stakes
      if (v === 1)
        for (let k = 0; k < 4; k++) C(g, -0.5 + hx(k + i, 4820) * 1, yb - 0.1, 0.02 + hx(k, 4821) * 0.02, '#5f7d3b');
      tuft47(g, -0.66, ya + 0.2, 0.1, '#5f7d3b');
      tuft47(g, 0.66, ya + 0.3, 0.08, '#5f7d3b');
    }
  });
}
/* steps cut into living rock */
export function cutSteps47(g, v) {
  const rock = ['#8d8880', '#a8664a', '#4a4b50'][v % 3];
  fixed(() => {
    const N = 5,
      H = 1.9,
      d = H / N;
    for (const s of [-1, 1])
      P(
        g,
        [
          [s * 0.6, -1],
          [s * 0.38, -1],
          [s * 0.42, -0.5],
          [s * 0.37, 0],
          [s * 0.43, 0.5],
          [s * 0.38, 1],
          [s * 0.6, 1],
        ],
        sh47(rock, -0.32),
        '#141210',
        0.025,
      );
    for (let i = 0; i < N; i++) {
      const yb = 0.95 - i * d,
        ya = yb - d,
        lift = (i / (N - 1)) * 0.3;
      P(
        g,
        slab47(-0.38, 0.38, yb - 0.08, yb + 0.01, 0.025, 4840 + i),
        sh47(rock, -0.45 + lift * 0.4),
        'rgba(20,16,12,.9)',
        0.018,
      );
      P(
        g,
        slab47(-0.38, 0.38, ya + 0.01, yb - 0.07, 0.035, 4850 + i),
        sh47(rock, -0.1 + lift),
        'rgba(20,16,12,.9)',
        0.018,
      );
      for (let k = 0; k < 4; k++)
        L(
          g,
          -0.3 + hx(k + i * 5, 4860) * 0.6,
          ya + 0.06 + hx(k, 4861) * 0.1,
          -0.26 + hx(k + i * 5, 4860) * 0.6,
          ya + 0.14 + hx(k, 4861) * 0.1,
          'rgba(20,16,12,.35)',
          0.01,
        ); // chisel marks
      if (hx(i, 4862) > 0.5)
        C(g, (hx(i, 4863) - 0.5) * 0.6, yb - 0.03, 0.04, sh47(rock, -0.2), 'rgba(20,16,12,.8)', 0.01);
    } // chipped edge
    for (let i = 0; i < 6; i++) {
      const s = i % 2 ? 1 : -1;
      rockShape(
        g,
        s * (0.5 + hx(i, 4870) * 0.06),
        -0.85 + i * 0.34,
        0.05 + hx(i, 4871) * 0.04,
        4872 + i,
        sh47(rock, -0.15),
      );
    }
  });
}
/* grand staircase with balustrades */
export function grandStairs47(g, v) {
  const st = ['#e4ded2', '#a6a097', '#55524e'][v % 3],
    rail = ['#cfc6b4', '#7d776d', '#2f2c29'][v % 3];
  fixed(() => {
    const N = 8,
      d = 1.9 / N;
    for (let i = 0; i < N; i++) {
      const yb = 0.95 - i * d,
        ya = yb - d,
        lift = (i / (N - 1)) * 0.28;
      RR(g, -0.82, ya, 1.64, d + 0.004, 0.01, sh47(st, -0.22 + lift));
      L(g, -0.82, yb - 0.012, 0.82, yb - 0.012, 'rgba(0,0,0,.4)', 0.022);
      L(g, -0.8, ya + 0.02, 0.8, ya + 0.02, 'rgba(255,255,255,.25)', 0.01);
    }
    if (v === 1) {
      RR(g, -0.42, -0.95, 0.84, 1.9, 0.01, '#8e2a26', '#3a0e0c', 0.015);
      L(g, -0.36, -0.95, -0.36, 0.95, '#c9a33a', 0.012);
      L(g, 0.36, -0.95, 0.36, 0.95, '#c9a33a', 0.012);
      for (let i = 0; i < N; i++) {
        const yb = 0.95 - i * d;
        L(g, -0.42, yb - 0.012, 0.42, yb - 0.012, 'rgba(0,0,0,.45)', 0.02);
        L(g, -0.46, yb - 0.03, 0.46, yb - 0.03, '#d8b84a', 0.016);
      }
    }
    if (v === 0)
      for (let i = 0; i < 5; i++)
        L(
          g,
          -0.6 + hx(i, 4880) * 1.2,
          -0.8 + hx(i, 4881) * 1.6,
          -0.5 + hx(i, 4882) * 1.2,
          -0.75 + hx(i, 4883) * 1.6,
          'rgba(120,110,100,.3)',
          0.008,
        ); // marble veins
    for (const s of [-1, 1]) {
      RR(g, s * 0.9 - 0.07, -0.98, 0.14, 1.9, 0.04, rail, '#141210', 0.02);
      for (let i = 0; i < 9; i++) C(g, s * 0.9, -0.88 + i * 0.21, 0.03, sh47(rail, 0.2));
      RR(g, s * 0.9 - 0.1, 0.78, 0.2, 0.2, 0.03, sh47(rail, -0.1), '#141210', 0.02);
      C(g, s * 0.9, 0.88, 0.05, sh47(rail, 0.25), '#141210', 0.012);
    }
  });
}
/* indoor wooden staircase */
export function woodStairs47(g, v) {
  const wd = ['#c49a62', '#6e4628', '#8a6a4a'][v % 3];
  fixed(() => {
    const N = 7,
      d = 1.9 / N;
    for (const s of [-1, 1]) RR(g, s * 0.44 - 0.06, -0.98, 0.12, 1.96, 0.03, sh47(wd, -0.3), '#24150a', 0.02);
    for (let i = 0; i < N; i++) {
      const yb = 0.95 - i * d,
        ya = yb - d,
        lift = (i / (N - 1)) * 0.25;
      if (v === 2 && i === 3) {
        RR(g, -0.38, ya + 0.02, 0.76, d - 0.02, 0.01, '#1a120a');
        L(g, -0.38, ya + 0.04, -0.1, ya + 0.09, sh47(wd, -0.1), 0.04);
        continue;
      } // a broken tread
      RR(g, -0.38, ya + 0.01, 0.76, d - 0.012, 0.015, sh47(wd, -0.08 + lift), '#24150a', 0.015);
      L(g, -0.36, yb - 0.015, 0.36, yb - 0.015, 'rgba(0,0,0,.45)', 0.018);
      L(g, -0.34, ya + 0.05, 0.34, ya + 0.05 + (hx(i, 4890) - 0.5) * 0.02, 'rgba(40,22,10,.3)', 0.008);
      C(g, -0.32, ya + d / 2, 0.012, '#2a1a0c');
      C(g, 0.32, ya + d / 2, 0.012, '#2a1a0c');
      if (v === 2 && hx(i, 4891) > 0.4) C(g, (hx(i, 4892) - 0.5) * 0.5, ya + d / 2, 0.05, 'rgba(60,40,20,.25)');
    }
  });
}
/* rope ladder hanging down a drop */
export function ropeLadder47(g, v) {
  const rope = ['#c9ad7a', '#4a3a2a', '#b39f7a'][v % 3],
    rung = ['#8a5c32', '#5a3a1e', '#7a6248'][v % 3];
  fixed(() => {
    RR(g, -0.4, -0.78, 0.8, 1.56, 0.06, 'rgba(10,8,6,.55)');
    const rx = (s) => (y) => s * 0.3 + Math.sin(y * 3.2 + s) * 0.025;
    for (let i = 0; i < 7; i++) {
      if (v === 2 && i === 4) continue;
      const y = -0.62 + i * 0.2,
        a = rx(-1)(y),
        b = rx(1)(y);
      RR(g, a - 0.02, y - 0.035, b - a + 0.04, 0.07, 0.02, sh47(rung, (hx(i, 4900) - 0.5) * 0.2), '#24150a', 0.014);
    }
    for (const s of [-1, 1]) {
      g.beginPath();
      for (let k = 0; k <= 24; k++) {
        const y = -0.75 + (k / 24) * 1.5,
          x = rx(s)(y);
        k ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.strokeStyle = '#2a1a0c';
      g.lineWidth = 0.06;
      g.lineCap = 'round';
      g.stroke();
      g.strokeStyle = rope;
      g.lineWidth = 0.035;
      g.stroke();
      for (let i = 0; i < 7; i++) {
        const y = -0.62 + i * 0.2;
        C(g, rx(s)(y), y, 0.035, sh47(rope, -0.15), '#2a1a0c', 0.01);
      }
      RR(g, s * 0.3 - 0.06, -0.8, 0.12, 0.07, 0.02, '#5a5c62', '#141518', 0.012);
    } // iron hooks at the lip
    if (v === 2)
      for (let k = 0; k < 5; k++)
        L(g, 0.3, 0.12, 0.3 + (hx(k, 4910) - 0.5) * 0.14, 0.18 + hx(k, 4911) * 0.08, rope, 0.01);
  });
}
/* iron rungs down a shaft */
export function ironRungs47(g, v) {
  const rim = ['#8d8880', '#9a5a42', '#6a6660'][v % 3],
    iron = ['#6a6e76', '#5a5e66', '#8a5a3a'][v % 3];
  fixed(() => {
    RR(g, -0.46, -0.46, 0.92, 0.92, 0.04, rim, '#141210', 0.03);
    if (v === 1)
      for (let r = 0; r < 4; r++)
        for (let c = 0; c < 4; c++)
          if (r === 0 || r === 3 || c === 0 || c === 3)
            RR(
              g,
              -0.44 + c * 0.22,
              -0.44 + r * 0.22,
              0.2,
              0.2,
              0.01,
              sh47(rim, (hx(r * 4 + c, 4920) - 0.5) * 0.2),
              'rgba(40,20,10,.7)',
              0.01,
            );
    const gr = g.createLinearGradient(0, -0.34, 0, 0.34);
    gr.addColorStop(0, '#2a2724');
    gr.addColorStop(1, '#050505');
    g.fillStyle = gr;
    g.fillRect(-0.34, -0.34, 0.68, 0.68);
    for (let i = 0; i < 4; i++) {
      const y = -0.24 + i * 0.17,
        k = 1 - i * 0.12,
        w = 0.2 * k;
      g.strokeStyle = sh47(iron, -i * 0.15);
      g.lineWidth = 0.04 * k;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(-w, y - 0.05);
      g.lineTo(-w, y);
      g.lineTo(w, y);
      g.lineTo(w, y - 0.05);
      g.stroke();
    }
    if (v === 2)
      for (let i = 0; i < 5; i++) C(g, (hx(i, 4930) - 0.5) * 0.5, (hx(i, 4931) - 0.5) * 0.5, 0.015, '#8a4a22');
  });
}
/* a long ladder leaning on a wall or loft edge (shadow on the floor) */
export function loftLadder47(g, v) {
  const wd = ['#a87c4a', '#6e4a2a', '#8a7a62'][v % 3];
  fixed(() => {
    for (const s of [-1, 1]) L(g, s * 0.28 + 0.08, -1, s * 0.28 + 0.12, 1.02, 'rgba(0,0,0,.28)', 0.08);
    for (let i = 0; i < 9; i++) {
      if (v === 2 && i === 5) continue;
      const y = -0.92 + i * 0.23;
      RR(g, -0.26, y - 0.03, 0.52, 0.06, 0.015, sh47(wd, (hx(i, 4940) - 0.5) * 0.15 - 0.05), '#24150a', 0.012);
    }
    for (const s of [-1, 1]) RR(g, s * 0.28 - 0.045, -1.05, 0.09, 2.1, 0.03, wd, '#24150a', 0.018);
    if (v === 2) {
      L(g, 0.28, 0.2, 0.32, 0.3, '#24150a', 0.012);
      C(g, -0.1, 0.24, 0.03, 'rgba(0,0,0,.3)');
    }
  });
}
/* opened chests (the viewer swaps these in when a chest is clicked open) */
export function chestInside47(g, x0, y0, w, h, v) {
  RR(g, x0, y0, w, h, 0.03, '#1e1108', '#120a04', 0.012);
  const cx = x0 + w / 2,
    cy = y0 + h / 2;
  if (v === 4) {
    for (let i = 0; i < 4; i++) C(g, x0 + w * hx(i, 4950), y0 + h * hx(i, 4951), 0.03, 'rgba(160,150,130,.35)');
    L(g, x0 + 0.03, y0 + 0.03, x0 + w * 0.4, y0 + h * 0.6, 'rgba(230,230,220,.4)', 0.006);
    return;
  } // empty, dusty
  if (v === 3) {
    RR(g, cx - w * 0.38, cy - h * 0.25, w * 0.45, h * 0.22, 0.03, '#e6d8b0', '#6a5a3a', 0.01);
    C(g, cx + w * 0.22, cy, 0.07, '#6a2a8a', '#24102e', 0.012);
    C(g, cx + w * 0.22, cy - 0.02, 0.025, 'rgba(255,255,255,.5)');
    RR(g, cx - w * 0.3, cy + h * 0.08, w * 0.32, h * 0.25, 0.02, '#7a3a24', '#2a1208', 0.01);
    return;
  } // scroll, potion, book
  for (let i = 0; i < 26; i++)
    C(
      g,
      x0 + 0.05 + hx(i, 4960) * (w - 0.1),
      y0 + 0.04 + hx(i, 4961) * (h - 0.08),
      0.042,
      i % 7 === 0 && v === 1 ? '#c0304a' : i % 9 === 0 && v === 1 ? '#2f7fd0' : '#e0bc4a',
      '#7a5a12',
      0.008,
    );
  if (v === 1) C(g, cx, cy, 0.055, '#e8e8f0', '#5a5a70', 0.01);
}
/* ---------- v42: waterfall without the flat top slab, animated (falling streaks, churning foam, spray) ---------- */
export function wfallRocks42(g, v) {
  const wd = WFS[v % 3];
  fixed(() => {
    for (let i = 0; i < 6; i++) {
      const s = i % 2 ? 1 : -1,
        x = s * (wd + 0.12 + hx(i, 1500) * 0.25);
      rockShape(
        g,
        x,
        -0.3 + (hx(i, 1501) - 0.5) * 0.4,
        0.14 + hx(i, 1502) * 0.1,
        1503 + i,
        ['#8a857c', '#9e988c', '#7a756c'][i % 3],
      );
    }
    if (v === 2)
      for (let i = 0; i < 3; i++)
        rockShape(g, (hx(i, 1508) - 0.5) * wd * 1.4, 0.0 + hx(i, 1509) * 0.3, 0.09, 1510 + i, '#8a857c');
  });
}
export function wfallFrame(g, v, t, sd) {
  v = (v || 0) % 3;
  const wd = WFS[v];
  // the falling sheet: fades in from nothing above the lip, so it sits on whatever water the river is painted with
  const gr = g.createLinearGradient(0, -0.62, 0, 0.62);
  gr.addColorStop(0, 'rgba(225,242,248,0)');
  gr.addColorStop(0.22, 'rgba(225,242,248,.55)');
  gr.addColorStop(0.35, 'rgba(238,248,252,.9)');
  gr.addColorStop(1, 'rgba(205,234,242,.92)');
  g.fillStyle = gr;
  g.beginPath();
  g.moveTo(-wd, -0.62);
  g.lineTo(wd, -0.62);
  g.lineTo(wd * 1.02, 0.6);
  g.quadraticCurveTo(0, 0.68, -wd * 1.02, 0.6);
  g.closePath();
  g.fill();
  // lip: a wobbling foamy line where the water tips over
  g.lineCap = 'round';
  g.strokeStyle = 'rgba(255,255,255,.85)';
  g.lineWidth = 0.035;
  g.beginPath();
  for (let i = 0; i <= 16; i++) {
    const x = -wd + (i / 16) * 2 * wd,
      y = -0.35 + Math.sin(t / 260 + i * 1.7 + sd) * 0.012;
    i ? g.lineTo(x, y) : g.moveTo(x, y);
  }
  g.stroke();
  g.strokeStyle = 'rgba(70,120,140,.28)';
  g.lineWidth = 0.014;
  g.beginPath();
  g.moveTo(-wd, -0.31);
  g.lineTo(wd, -0.31);
  g.stroke();
  // blue-grey ribbons sliding down the sheet
  for (let i = 0; i < Math.round(wd * 14); i++) {
    const h = hash2(i + sd * 5, 131),
      x = -wd + 0.06 + h * (2 * wd - 0.12),
      per = 900 + hash2(i, 132) * 700,
      e = (((t / per + h * 5) % 1) + 1) % 1,
      y = -0.33 + e * 0.9,
      l = 0.18 + hash2(i, 133) * 0.16;
    g.strokeStyle = `rgba(110,170,190,${(0.42 * Math.min(1, e * 4) * Math.min(1, (1 - e) * 4)).toFixed(3)})`;
    g.lineWidth = 0.016;
    g.beginPath();
    g.moveTo(x, Math.max(-0.33, y - l));
    g.lineTo(x + 0.006, y);
    g.stroke();
  }
  sprayFrame(g, v, t, sd);
  // churning foam at the foot
  for (let i = 0; i < 16; i++) {
    const a = hx(i, 1511) * Math.PI,
      d = 0.2 + hx(i, 1512) * 0.25,
      p = Math.sin(t / (380 + i * 37) + i * 2.1),
      x = (hx(i, 1513) - 0.5) * 2 * wd * 1.05 + p * 0.025,
      y = 0.6 + Math.sin(a) * d * 0.6 + Math.cos(t / 450 + i) * 0.02;
    C(g, x, y, (0.1 + hx(i, 1514) * 0.1) * (1 + 0.12 * p), 'rgba(255,255,255,.72)');
  }
  blit41(
    g,
    spr41('wfall42r' + v, 2.6, 1.4, (gg) => wfallRocks42(gg, v)),
  );
}
/* ---------- v24: double doors, 2 cells wide: wooden, castle gate, dungeon stone, iron ---------- */
export let DDOOR;
export function ddLeaf(g, v, hingeX, hy, len, ang) {
  const pal = DDOOR[v];
  if (v === 0 || v === 3) {
    doorLeaf(g, hingeX, hy, len, ang, pal.f, pal.s, v === 3 ? 1 : 0);
    return;
  }
  g.save();
  g.translate(hingeX, hy);
  g.rotate(ang);
  RR(g, 0, -0.09, len, 0.18, 0.02, pal.f, pal.s, 0.045);
  if (v === 1) {
    for (let x = len / 5; x < len - 0.04; x += len / 5) L(g, x, -0.075, x, 0.075, 'rgba(30,16,6,.55)', 0.018);
    for (const x of [0.16, len - 0.18]) {
      RR(g, x - 0.04, -0.095, 0.08, 0.19, 0.01, '#3b3e44', '#111214', 0.02);
      for (const y of [-0.05, 0.05]) C(g, x, y, 0.016, '#9aa0a8');
    }
  } else {
    L(g, 0.04, 0, len - 0.04, 0, 'rgba(30,28,25,.45)', 0.02);
    for (let x = len / 3; x < len - 0.05; x += len / 3) L(g, x, -0.08, x, 0.08, 'rgba(30,28,25,.5)', 0.02);
    C(g, len - 0.16, 0, 0.05, null, 'rgba(40,38,34,.7)', 0.015);
  }
  C(g, len - 0.1, 0.085, 0.035, v === 1 ? '#2c2e33' : '#6a665e', v === 1 ? '#0d0e10' : '#22201d', 0.012);
  g.restore();
}
export function ddFrame(g, v) {
  const pal = DDOOR[v];
  doorFrame(g, 1, pal.fr, pal.fs);
  if (v === 1 || v === 2) for (const k of [-1, 1]) RR(g, k > 0 ? 0.86 : -1.1, -0.2, 0.24, 0.4, 0.03, pal.fr, pal.fs, 0.04);
}
export function ddDraw(g, v, ang, closed) {
  v = (v || 0) % DDOOR.length;
  ddFrame(g, v);
  const hy = closed ? 0 : 0.04,
    len = v === 1 || v === 2 ? 0.88 : 0.86;
  const a1 = ang === undefined ? (v ? 0 : 0.42) : ang,
    a2 = ang === undefined ? (v ? 0 : 0.3) : ang;
  ddLeaf(g, v, -0.9, ang === undefined && !v ? 0.04 : hy, len, a1);
  g.save();
  g.scale(-1, 1);
  ddLeaf(g, v, -0.9, ang === undefined && !v ? 0.04 : hy, len, a2);
  g.restore();
}
/* ---------- v24: Known area (DM only): the room it sits in shows half-dark in the Viewer while it's out of sight,
   so the players know what's there (a courtyard behind the gate) but can't see who is in it. ---------- */
/* v32: Monster / NPC token (DM only). Placed while prepping in the editor; the viewer turns each one into a token
   the players see once its room is lit. Its name (o.nm) is set in the selected-object card. Size = Size slider. */
export function tokenDisc(g, col, ring, ch) {
  g.fillStyle = 'rgba(0,0,0,.35)';
  g.beginPath();
  g.arc(0.03, 0.05, 0.43, 0, TAU);
  g.fill();
  g.fillStyle = col;
  g.beginPath();
  g.arc(0, 0, 0.4, 0, TAU);
  g.fill();
  g.lineWidth = 0.06;
  g.strokeStyle = ring;
  g.stroke();
  g.lineWidth = 0.02;
  g.strokeStyle = '#14110c';
  g.beginPath();
  g.arc(0, 0, 0.44, 0, TAU);
  g.stroke();
  g.save();
  g.scale(0.01, 0.01);
  g.fillStyle = '#fff8ea';
  g.font = '700 40px system-ui,sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(ch, 0, 3);
  g.restore();
}

/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  for (const [k, d] of Object.entries({
    pathsteps: {
      name: 'Stone path steps (outdoor)',
      w: 1.6,
      h: 2.4,
      vn: ['Mossy fieldstone', 'Weathered sandstone', 'Dark slate'],
      f: pathSteps47,
    },
    logsteps: {
      name: 'Log & earth trail steps',
      w: 1.5,
      h: 2.4,
      vn: ['Fresh timber', 'Old & mossy', 'Birch logs'],
      f: logSteps47,
    },
    cutsteps: { name: 'Rock-cut steps', w: 1.3, h: 2, vn: ['Grey rock', 'Red sandstone', 'Dark basalt'], f: cutSteps47 },
    grandstairs: {
      name: 'Grand staircase',
      w: 2,
      h: 2,
      vn: ['White marble', 'Grey stone, red runner', 'Dark stone'],
      f: grandStairs47,
    },
    woodstairs: {
      name: 'Wooden staircase',
      w: 1,
      h: 2,
      vn: ['Light pine', 'Dark oak', 'Old & broken tread'],
      f: woodStairs47,
    },
    ropeladder: {
      name: 'Rope ladder',
      w: 0.9,
      h: 1.6,
      vn: ['Hemp', 'Tarred rope', 'Frayed, a rung missing'],
      f: ropeLadder47,
    },
    ironrungs: {
      name: 'Iron rungs (shaft)',
      w: 1,
      h: 1,
      vn: ['Stone shaft', 'Brick well', 'Rusty rungs'],
      f: ironRungs47,
    },
    loftladder: {
      name: 'Leaning ladder (tall)',
      w: 1,
      h: 2.2,
      vn: ['Pine', 'Dark wood', 'Old, a rung missing'],
      f: loftLadder47,
    },
  }))
    STAMPS[k] = {
      name: d.name,
      cat: 'Dungeon',
      w: d.w,
      h: d.h,
      sh: 'none',
      nv: 3,
      vn: d.vn,
      noGen: 1,
      draw(g) {
        d.f(g, artVars.VAR);
      },
    };
  STAMPS['chest~open'] = {
    name: 'Chest (open)',
    cat: '',
    w: 1,
    h: 1,
    sh: 'rect',
    nv: 5,
    noGen: 1,
    draw(g) {
      fixed(() => {
        const v = artVars.VAR % 5,
          wood = ['#7a4720', '#5e3a1c', '#7a4720', '#6a3a1a', '#5a4a3a'][v];
        RR(g, -0.42, -0.3, 0.84, 0.6, 0.05, wood, '#2a1708', 0.05);
        chestInside47(g, -0.35, -0.24, 0.7, 0.48, v);
        g.fillStyle = GOLD;
        g.fillRect(-0.28, 0.2, 0.07, 0.1);
        g.fillRect(0.21, 0.2, 0.07, 0.1);
        RR(g, -0.42, -0.5, 0.84, 0.18, 0.04, sh47(wood, -0.12), '#2a1708', 0.03);
        g.fillStyle = GOLD;
        g.fillRect(-0.28, -0.5, 0.07, 0.18);
        g.fillRect(0.21, -0.5, 0.07, 0.18);
        RR(g, -0.06, -0.36, 0.12, 0.06, 0.02, '#e2c25a', '#5a4312', 0.015);
      });
    },
  };
  STAMPS['trunk~open'] = {
    name: 'Travel trunk (open)',
    cat: '',
    w: 1.2,
    h: 0.7,
    sh: 'rect',
    nv: 4,
    noGen: 1,
    draw(g) {
      fixed(() => {
        const v = artVars.VAR % 4,
          c = ['#6b4524', '#3d5a32', '#2f4a6b', '#7a3a24'][v];
        RR(g, -0.58, -0.2, 1.16, 0.52, 0.05, c, '#1e1208', 0.04);
        RR(g, -0.5, -0.14, 1, 0.4, 0.03, '#2a1a10', '#120a04', 0.01);
        RR(g, -0.42, -0.1, 0.42, 0.3, 0.04, ['#c8b89a', '#8a3a3a', '#5a6a8a', '#d8ccb0'][v], 'rgba(30,20,10,.6)', 0.01);
        L(g, -0.42, 0.02, 0, 0.02, 'rgba(0,0,0,.2)', 0.01); // folded cloth
        RR(g, 0.06, -0.08, 0.3, 0.14, 0.02, '#7a5a3a', '#2a1a0c', 0.01);
        C(g, 0.3, 0.16, 0.05, '#e0bc4a', '#7a5a12', 0.01);
        C(g, 0.2, 0.18, 0.04, '#e0bc4a', '#7a5a12', 0.01);
        RR(g, -0.58, -0.42, 1.16, 0.2, 0.04, sh47(c, -0.15), '#1e1208', 0.03);
        for (const x of [-0.4, 0.32]) RR(g, x, -0.42, 0.08, 0.2, 0.01, '#c9a33a', '#5a4312', 0.01);
      });
    },
  };
  Object.assign(STAMPS.waterfall, {
    anim: 1,
    under: 1,
    stay: 1,
    sh: 'none',
    noOutline: true,
    af: wfallFrame,
    vn: ['Medium', 'Wide', 'Narrow'],
    draw(g) {
      wfallFrame(g, artVars.VAR, ANIM_STILL, 0);
    },
  });
  DDOOR = [
    { fr: '#5a3a1e', fs: '#24150a', f: WOOD, s: '#2f1c0c' },
    { fr: '#77716a', fs: '#22201d', f: '#6e4826', s: '#22140a' },
    { fr: '#5f5b55', fs: '#1c1b19', f: '#8d887d', s: '#2a2825' },
    { fr: '#4a4640', fs: '#1c1b19', f: '#4a4e55', s: '#141518' },
  ];
  STAMPS.token = {
    name: 'Monster / NPC token (DM only)',
    cat: 'Dungeon',
    dm: 1,
    legacy: 1,
    w: 1,
    h: 1,
    sh: 'none',
    noOutline: 1,
    noGen: 1,
    nv: 2,
    vn: ['Monster', 'NPC'],
    draw(g) {
      fixed(() => {
        if (artVars.VAR % 2) tokenDisc(g, '#3d6fb0', '#dbe8ff', 'N');
        else tokenDisc(g, '#a8352b', '#ffd9cf', 'M');
      });
    },
  };
}
