// Stamp art: wear and decals, lived-in details, yard and water's edge.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import { artVars } from '../kit/art-vars.js';
import { TAU } from '../../terrain/art/texture-kit.js';
import { C, INK_RGB, L, P, RR, mute } from '../kit/draw.js';
import { STAMPS, hx, rockShape } from './core-set.js';
import { fixed } from './cabin-town.js';

/* ---------- v11: wear & decals, lived-in details, yard & water's edge ---------- */
// soft irregular blob (smooth closed curve), filled/stroked directly so decals stay translucent
export const blob = (g, x, y, r, sd, f, s, lw, sq) => {
  const n = 14,
    p = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU,
      rr = r * (0.72 + hx(i, sd) * 0.42);
    p.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr * (sq || 1)]);
  }
  const m = (i) => {
    const a = p[(i + n) % n],
      b = p[(i + 1 + n) % n];
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  };
  g.beginPath();
  g.moveTo(...m(-1));
  for (let i = 0; i < n; i++) {
    const q = m(i);
    g.quadraticCurveTo(p[i][0], p[i][1], q[0], q[1]);
  }
  g.closePath();
  if (f) {
    g.fillStyle = f;
    g.fill();
  }
  if (s) {
    g.strokeStyle = s;
    g.lineWidth = lw || 0.012;
    g.stroke();
  }
};
export const leaf = (g, x, y, a, s, c) => {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.beginPath();
  g.moveTo(-s, 0);
  g.quadraticCurveTo(0, -s * 0.55, s, 0);
  g.quadraticCurveTo(0, s * 0.55, -s, 0);
  g.fillStyle = mute(c);
  g.fill();
  g.strokeStyle = `rgba(${INK_RGB},.55)`;
  g.lineWidth = 0.008;
  g.stroke();
  g.beginPath();
  g.moveTo(-s, 0);
  g.lineTo(s * 0.8, 0);
  g.stroke();
  g.restore();
};
export const bootPrint = (g, x, y, a, c, s) => {
  s = s || 1;
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.fillStyle = c;
  g.beginPath();
  g.ellipse(0, -0.035 * s, 0.034 * s, 0.05 * s, 0, 0, TAU);
  g.fill();
  g.beginPath();
  g.ellipse(0, 0.055 * s, 0.028 * s, 0.026 * s, 0, 0, TAU);
  g.fill();
  g.restore();
};
export const twig = (g, x, y, a, l) => {
  const ex = x + Math.cos(a) * l,
    ey = y + Math.sin(a) * l;
  L(g, x, y, ex, ey, '#5a4028', 0.018);
  L(
    g,
    x + (ex - x) * 0.5,
    y + (ey - y) * 0.5,
    x + (ex - x) * 0.5 + Math.cos(a + 0.7) * l * 0.35,
    y + (ey - y) * 0.5 + Math.sin(a + 0.7) * l * 0.35,
    '#5a4028',
    0.012,
  );
};
export const BOARD = ['#b98a55', '#c4945e', '#ad7e4b'];
export const DARK = '#1a120c';
export const MUD = 'rgba(78,56,32,.55)';
export const boards = (g, cols) => {
  for (let j = 0; j < 2; j++)
    RR(g, -0.5, -0.5 + j * 0.5, 1, 0.5, 0.0, cols[j % cols.length], `rgba(${INK_RGB},.8)`, 0.02);
};
export const ROPE = '#c8b080';

/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  Object.assign(STAMPS, {
    /* ----- Wear & decals (flat: no outline, drawn under everything else) ----- */
    floorboards: {
      name: 'Broken boards',
      cat: 'Wear & decals',
      decal: 1,
      w: 1,
      h: 1,
      nv: 3,
      draw(g) {
        fixed(() => {
          if (artVars.VAR === 0) {
            boards(g, BOARD);
            L(g, -0.45, -0.3, 0.1, -0.22, DARK, 0.02);
            L(g, 0.1, -0.22, 0.4, -0.28, DARK, 0.014);
            L(g, -0.2, 0.2, 0.35, 0.28, DARK, 0.018);
            for (const [x, y] of [
              [0.1, -0.22],
              [-0.2, 0.2],
            ])
              L(g, x, y, x + 0.06, y - 0.07, DARK, 0.012);
          } else if (artVars.VAR === 1) {
            boards(g, BOARD);
            P(
              g,
              [
                [-0.32, -0.02],
                [-0.2, -0.06],
                [-0.05, 0],
                [0.08, -0.05],
                [0.25, 0.02],
                [0.36, -0.03],
                [0.36, 0.46],
                [0.2, 0.4],
                [0.05, 0.47],
                [-0.12, 0.41],
                [-0.32, 0.46],
              ],
              DARK,
            );
            for (let i = 0; i < 5; i++) {
              const x = -0.3 + i * 0.16;
              L(g, x, 0, x + 0.05, 0.1, '#8a6238', 0.025);
            }
            C(g, 0, 0.25, 0.06, 'rgba(120,95,60,.5)');
          } else {
            boards(g, BOARD);
            g.save();
            g.translate(0.03, 0.2);
            g.rotate(-0.12);
            RR(g, -0.5, -0.22, 1, 0.44, 0.0, 'rgba(20,12,6,.35)');
            g.translate(-0.03, -0.04);
            RR(g, -0.5, -0.22, 1, 0.44, 0.01, '#c99c66', `rgba(${INK_RGB},.9)`, 0.02);
            for (const x of [-0.42, 0.42]) C(g, x, 0, 0.018, DARK);
            g.restore();
          }
        });
      },
    },
    floorhole: {
      name: 'Hole in floor',
      cat: 'Wear & decals',
      decal: 1,
      w: 1,
      h: 1,
      nv: 3,
      draw(g) {
        fixed(() => {
          const r = artVars.VAR === 1 ? 0.42 : 0.3;
          const pts = [];
          for (let i = 0; i < 16; i++) {
            const a = (i / 16) * TAU,
              rr = r * (i % 2 ? 0.72 : 1) * (0.85 + hx(i, 500) * 0.3);
            pts.push([Math.cos(a) * rr, Math.sin(a) * rr * 0.85]);
          }
          P(
            g,
            pts.map(([x, y]) => [x * 1.12, y * 1.12]),
            '#3a2612',
          );
          P(g, pts, '#6e5a3e', `rgba(${INK_RGB},.9)`, 0.02);
          for (let i = 0; i < 30; i++)
            C(g, (hx(i, 501) - 0.5) * r * 1.3, (hx(i, 502) - 0.5) * r * 1.1, 0.012, 'rgba(40,25,10,.6)');
          for (let i = 0; i < 16; i += 2) {
            const [x, y] = pts[i];
            L(g, x, y, x * 1.25, y * 1.25, '#8a6238', 0.02);
          }
          if (artVars.VAR === 2) {
            for (let i = 0; i < 5; i++)
              rockShape(
                g,
                (hx(i, 503) - 0.5) * 0.35,
                (hx(i, 504) - 0.5) * 0.3,
                0.04 + hx(i, 505) * 0.03,
                i + 510,
                '#9a948a',
              );
            L(g, -0.2, -0.1, 0.15, 0.12, '#6b4a2b', 0.025);
            L(g, 0.15, 0.12, 0.22, -0.05, '#6b4a2b', 0.018);
          }
        });
      },
    },
    floorpatch: {
      name: 'Patched floor',
      cat: 'Wear & decals',
      decal: 1,
      w: 1,
      h: 1,
      nv: 3,
      draw(g) {
        fixed(() => {
          if (artVars.VAR === 0) {
            for (let i = 0; i < 3; i++) {
              RR(
                g,
                -0.42,
                -0.42 + i * 0.28,
                0.84,
                0.26,
                0.01,
                ['#d8b07a', '#cfa56e', '#e0ba84'][i],
                `rgba(${INK_RGB},.85)`,
                0.016,
              );
              for (const x of [-0.36, 0.36]) C(g, x, -0.29 + i * 0.28, 0.016, '#3a3d42');
            }
          } else if (artVars.VAR === 1) {
            RR(g, -0.32, -0.28, 0.64, 0.56, 0.02, '#6a6e76', `rgba(${INK_RGB},.9)`, 0.02);
            for (const [x, y] of [
              [-0.26, -0.22],
              [0.26, -0.22],
              [-0.26, 0.22],
              [0.26, 0.22],
              [0, -0.22],
              [0, 0.22],
            ])
              C(g, x, y, 0.02, '#3a3d42');
            RR(g, -0.28, -0.24, 0.56, 0.08, 0.02, 'rgba(255,255,255,.12)');
          } else {
            for (let i = 0; i < 4; i++)
              RR(
                g,
                -0.4 + i * 0.2,
                -0.36,
                0.19,
                0.72,
                0.01,
                ['#8a5a32', '#7a4e2a', '#956238', '#6e4626'][i],
                `rgba(${INK_RGB},.85)`,
                0.016,
              );
            for (let i = 0; i < 4; i++) for (const y of [-0.3, 0.3]) C(g, -0.3 + i * 0.2, y, 0.014, '#2a1a0c');
          }
        });
      },
    },
    stain: {
      name: 'Floor stain',
      cat: 'Wear & decals',
      decal: 1,
      nat: 1,
      w: 1,
      h: 1,
      nv: 4,
      draw(g) {
        if (artVars.VAR === 0) {
          for (let k = 0; k < 3; k++)
            blob(g, 0, 0, 0.38 - k * 0.1, 520 + k, k ? null : 'rgba(85,105,120,.16)', 'rgba(70,90,105,.35)', 0.012, 0.8);
        } else if (artVars.VAR === 1) {
          const gr = g.createRadialGradient(0, 0, 0, 0, 0, 0.45);
          gr.addColorStop(0, 'rgba(18,14,12,.7)');
          gr.addColorStop(0.6, 'rgba(25,20,18,.35)');
          gr.addColorStop(1, 'rgba(25,20,18,0)');
          blob(g, 0, 0, 0.45, 530, gr);
          for (let i = 0; i < 14; i++)
            C(g, (hx(i, 531) - 0.5) * 0.8, (hx(i, 532) - 0.5) * 0.8, 0.01 + hx(i, 533) * 0.02, 'rgba(20,15,12,.5)');
        } else if (artVars.VAR === 2) {
          blob(g, 0.05, 0.05, 0.3, 540, 'rgba(110,20,45,.55)', 'rgba(70,10,25,.6)', 0.01, 0.7);
          for (let i = 0; i < 8; i++)
            blob(
              g,
              (hx(i, 541) - 0.5) * 0.8,
              (hx(i, 542) - 0.5) * 0.6,
              0.03 + hx(i, 543) * 0.04,
              550 + i,
              'rgba(110,20,45,.5)',
            );
        } else {
          blob(g, 0, 0, 0.34, 560, 'rgba(160,110,40,.4)', 'rgba(110,70,20,.45)', 0.01, 0.75);
          blob(g, 0.12, -0.05, 0.12, 561, 'rgba(255,235,180,.25)');
        }
      },
    },
    dust: {
      name: 'Dust drift',
      cat: 'Wear & decals',
      decal: 1,
      w: 1,
      h: 1,
      nv: 4,
      draw(g) {
        const k = [1, 1.5, 1, 0.6][artVars.VAR],
          DU = 'rgba(214,198,160,.42)';
        for (let i = 0; i < 7; i++) {
          const a = (hx(i, 570) * Math.PI) / 2,
            d = hx(i, 571) * 0.35 * k;
          blob(g, -0.5 + Math.cos(a) * d, -0.5 + Math.sin(a) * d, 0.16 + hx(i, 572) * 0.14 * k, 575 + i, DU);
        }
        if (artVars.VAR === 1) {
          for (let i = 0; i < 5; i++) {
            blob(g, -0.5 + hx(i, 573) * 0.9, -0.46, 0.1, 580 + i, DU);
            blob(g, -0.46, -0.5 + hx(i, 574) * 0.9, 0.1, 590 + i, DU);
          }
        }
        for (let i = 0; i < 40 * k; i++)
          C(
            g,
            -0.5 + Math.pow(hx(i, 576), 2) * 0.8,
            -0.5 + Math.pow(hx(i, 577), 2) * 0.8,
            0.006 + hx(i, 578) * 0.01,
            'rgba(110,95,70,.55)',
          );
        if (artVars.VAR === 2) {
          for (let i = 0; i < 9; i++) C(g, -0.2 + hx(i, 579) * 0.4, -0.25 + hx(i, 580) * 0.35, 0.01, 'rgba(30,22,15,.8)');
          for (let i = 0; i < 6; i++) {
            const t = i / 5;
            C(g, -0.4 + t * 0.6, -0.3 + t * 0.5 + (i % 2 ? 0.02 : -0.02), 0.012, 'rgba(90,75,55,.6)');
          }
        }
      },
    },
    straw: {
      name: 'Scattered straw',
      cat: 'Wear & decals',
      decal: 1,
      nat: 1,
      w: 1,
      h: 1,
      nv: 3,
      draw(g) {
        const n = [45, 80, 30][artVars.VAR];
        g.lineCap = 'round';
        for (let i = 0; i < n; i++) {
          const x = (hx(i, 600) - 0.5) * 0.85,
            y = (hx(i, 601) - 0.5) * 0.85,
            a = hx(i, 602) * TAU,
            l = 0.06 + hx(i, 603) * 0.1;
          g.strokeStyle = ['#d6b864', '#c4a050', '#e4cc80', '#a8884a'][i % 4];
          g.lineWidth = 0.018;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
          g.stroke();
        }
        if (artVars.VAR === 2)
          for (let i = 0; i < 12; i++) C(g, (hx(i, 604) - 0.5) * 0.6, (hx(i, 605) - 0.5) * 0.6, 0.012, '#e0c070');
      },
    },
    leavesdoor: {
      name: 'Blown-in leaves',
      cat: 'Wear & decals',
      decal: 1,
      w: 1,
      h: 1.5,
      nv: 3,
      draw(g) {
        const pal = [
          ['#c97a2a', '#a8452a', '#d8a83a'],
          ['#8a6a3a', '#6e5230', '#a08050'],
          ['#9aa83a', '#c9a23a', '#6f8a3a'],
        ][artVars.VAR];
        for (let i = 0; i < 26; i++) {
          const t = Math.pow(hx(i, 610), 1.6),
            x = (hx(i, 611) - 0.5) * (0.5 + t * 0.6),
            y = -0.7 + t * 1.35;
          leaf(g, x, y, hx(i, 612) * TAU, 0.06 + hx(i, 613) * 0.03, pal[i % 3]);
        }
        if (artVars.VAR === 1)
          for (let i = 0; i < 4; i++) twig(g, (hx(i, 614) - 0.5) * 0.6, -0.5 + hx(i, 615) * 0.9, hx(i, 616) * TAU, 0.12);
      },
    },
    footprints: {
      name: 'Muddy footprints',
      cat: 'Wear & decals',
      decal: 1,
      w: 1,
      h: 2,
      nv: 3,
      draw(g) {
        const track = (ox, curve, c) => {
          for (let i = 0; i < 9; i++) {
            const t = i / 8,
              y = -0.9 + t * 1.8,
              x = ox + (i % 2 ? 0.06 : -0.06) + Math.sin(t * Math.PI) * curve,
              a = Math.cos(t * Math.PI) * curve * 1.6;
            bootPrint(g, x, y, a, c.replace('A', (0.85 - t * 0.4).toFixed(2)), 1.25);
          }
        };
        if (artVars.VAR === 0) track(0, 0, 'rgba(78,56,32,A)');
        else if (artVars.VAR === 1) track(-0.05, 0.25, 'rgba(78,56,32,A)');
        else {
          track(-0.18, 0, 'rgba(78,56,32,A)');
          track(0.18, 0.08, 'rgba(60,45,28,A)');
        }
      },
    },
    mould: {
      name: 'Rot & mould',
      cat: 'Wear & decals',
      decal: 1,
      w: 1,
      h: 1,
      nv: 4,
      draw(g) {
        const spots =
          artVars.VAR === 0
            ? [
                [-0.4, -0.4, 0.3],
                [-0.2, -0.42, 0.18],
                [-0.42, -0.18, 0.2],
                [-0.25, -0.25, 0.14],
              ]
            : artVars.VAR === 1
              ? [
                  [-0.35, -0.42, 0.16],
                  [-0.1, -0.44, 0.13],
                  [0.15, -0.42, 0.17],
                  [0.38, -0.44, 0.12],
                ]
              : [
                  [0, 0, 0.3],
                  [0.2, 0.12, 0.15],
                  [-0.18, 0.15, 0.12],
                ];
        if (artVars.VAR === 3)
          spots.push(
            ...[
              [-0.4, -0.4, 0.3],
              [-0.2, -0.42, 0.18],
            ],
          );
        spots.forEach(([x, y, r], i) => {
          blob(g, x, y, r * 1.25, 620 + i, 'rgba(40,62,36,.28)');
          blob(g, x, y, r * 0.8, 630 + i, 'rgba(22,30,22,.38)');
        });
        for (let i = 0; i < 40; i++) {
          const [x, y, r] = spots[i % spots.length];
          C(
            g,
            x + (hx(i, 640) - 0.5) * r * 2,
            y + (hx(i, 641) - 0.5) * r * 2,
            0.006 + hx(i, 642) * 0.012,
            i % 3 ? 'rgba(20,28,20,.55)' : 'rgba(90,120,70,.5)',
          );
        }
        if (artVars.VAR === 3)
          for (let i = 0; i < 4; i++)
            C(g, -0.3 + hx(i, 643) * 0.2, -0.32 + hx(i, 644) * 0.2, 0.035, '#c8b48a', '#4a3a22', 0.01);
      },
    },
    trail: {
      name: 'Worn-grass trail',
      cat: 'Wear & decals',
      decal: 1,
      w: 1.3,
      h: 1,
      nv: 3,
      draw(g) {
        const pts =
            artVars.VAR === 2
              ? [
                  [-0.65, 0.2],
                  [-0.3, 0.12],
                  [0, 0],
                  [0.12, -0.25],
                  [0.2, -0.5],
                ]
              : [
                  [-0.65, 0],
                  [-0.32, 0.03],
                  [0, -0.02],
                  [0.32, 0.02],
                  [0.65, 0],
                ],
          wd = artVars.VAR === 1 ? 0.36 : 0.27;
        pts.forEach(([x, y]) => {
          const gr = g.createRadialGradient(x, y, 0, x, y, wd);
          gr.addColorStop(0, 'rgba(200,176,112,.6)');
          gr.addColorStop(0.65, 'rgba(194,172,112,.32)');
          gr.addColorStop(1, 'rgba(190,170,110,0)');
          g.fillStyle = gr;
          g.fillRect(x - wd, y - wd, wd * 2, wd * 2);
        });
        for (let i = 0; i < 40; i++) {
          const [x, y] = pts[i % pts.length];
          C(
            g,
            x + (hx(i, 650) - 0.5) * wd,
            y + (hx(i, 651) - 0.5) * wd * 0.9,
            0.008 + hx(i, 652) * 0.012,
            artVars.VAR === 1 ? 'rgba(90,65,35,.5)' : 'rgba(140,110,60,.45)',
          );
        }
        if (artVars.VAR === 1)
          for (let i = 0; i < 3; i++)
            blob(g, pts[i + 1][0] + (hx(i, 653) - 0.5) * 0.2, pts[i + 1][1], 0.07, 655 + i, 'rgba(95,85,70,.4)');
      },
    },
    leaflitter: {
      name: 'Leaf litter',
      cat: 'Wear & decals',
      decal: 1,
      nat: 1,
      w: 2,
      h: 2,
      nv: 4,
      draw(g) {
        const pal = [
          ['#6f8a3a', '#8a6a3a', '#a08050'],
          ['#c97a2a', '#a8452a', '#d8a83a'],
          ['#8a6a3a', '#6e5230', '#7a7a3a'],
          ['#8a6a3a', '#6e5230', '#7a7a3a'],
        ][artVars.VAR];
        if (artVars.VAR === 3) {
          g.lineCap = 'round';
          for (let i = 0; i < 140; i++) {
            const x = (hx(i, 660) - 0.5) * 1.7,
              y = (hx(i, 661) - 0.5) * 1.7,
              a = hx(i, 662) * TAU;
            g.strokeStyle = pal[i % 3];
            g.lineWidth = 0.01;
            g.beginPath();
            g.moveTo(x, y);
            g.lineTo(x + Math.cos(a) * 0.07, y + Math.sin(a) * 0.07);
            g.stroke();
          }
        } else
          for (let i = 0; i < (artVars.VAR === 2 ? 30 : 55); i++) {
            const a = hx(i, 663) * TAU,
              d = Math.sqrt(hx(i, 664)) * 0.85;
            leaf(g, Math.cos(a) * d, Math.sin(a) * d, hx(i, 665) * TAU, 0.06 + hx(i, 666) * 0.03, pal[i % 3]);
          }
        for (let i = 0; i < (artVars.VAR === 2 ? 10 : 4); i++) {
          const a = hx(i, 667) * TAU,
            d = Math.sqrt(hx(i, 668)) * 0.7;
          twig(g, Math.cos(a) * d, Math.sin(a) * d, hx(i, 669) * TAU, 0.12 + hx(i, 670) * 0.12);
        }
      },
    },
    mudflat: {
      name: 'Mud flat',
      cat: 'Wear & decals',
      decal: 1,
      nat: 1,
      w: 2,
      h: 1.5,
      nv: 3,
      draw(g) {
        blob(g, 0, 0, 0.85, 680, 'rgba(98,82,58,.75)', 'rgba(60,45,28,.6)', 0.012, 0.72);
        blob(g, -0.1, 0.05, 0.55, 681, 'rgba(80,66,46,.5)', null, 0, 0.7);
        if (artVars.VAR === 0)
          for (let i = 0; i < 7; i++)
            bootPrint(
              g,
              -0.6 + i * 0.2,
              (i % 2 ? 0.06 : -0.06) + Math.sin(i) * 0.05,
              Math.PI / 2,
              'rgba(45,32,18,.6)',
              0.9,
            );
        if (artVars.VAR === 1)
          for (let i = 0; i < 8; i++) {
            const x = -0.6 + i * 0.17,
              y = i % 2 ? 0.1 : -0.05;
            g.save();
            g.translate(x, y);
            g.rotate(Math.PI / 2);
            for (const a of [-0.5, 0, 0.5])
              L(g, 0, 0, Math.sin(a) * 0.06, -Math.cos(a) * 0.06, 'rgba(45,32,18,.7)', 0.01);
            g.restore();
          }
        if (artVars.VAR === 2) {
          for (let i = 0; i < 3; i++)
            blob(
              g,
              -0.4 + i * 0.4,
              (hx(i, 682) - 0.5) * 0.3,
              0.1 + hx(i, 683) * 0.06,
              690 + i,
              'rgba(95,156,184,.55)',
              'rgba(40,70,90,.5)',
              0.01,
              0.7,
            );
          for (let i = 0; i < 10; i++) {
            const x = (hx(i, 684) - 0.5) * 1.4,
              y = (hx(i, 685) - 0.5) * 0.8;
            L(g, x, y, x + 0.02, y - 0.12, '#6f8f3a', 0.015);
          }
        }
      },
    },
    clover: {
      name: 'Clover patch',
      cat: 'Trees & plants',
      decal: 1,
      nat: 1,
      w: 1,
      h: 1,
      nv: 3,
      draw(g) {
        fixed(() => {
          const cs = ['#a6cc62', '#8fbc50', '#b8d672'];
          for (let i = 0; i < 26; i++) {
            const a = hx(i, 700) * TAU,
              d = Math.sqrt(hx(i, 701)) * 0.4,
              x = Math.cos(a) * d,
              y = Math.sin(a) * d,
              s = 0.034 + hx(i, 702) * 0.014,
              r0 = hx(i, 703) * TAU;
            for (let k = 0; k < 3; k++) {
              const b = r0 + (k * TAU) / 3;
              C(g, x + Math.cos(b) * s, y + Math.sin(b) * s, s * 1.1, 'rgba(40,60,20,.45)');
              C(g, x + Math.cos(b) * s, y + Math.sin(b) * s, s, cs[(i + k) % 3]);
            }
            C(g, x, y, 0.008, 'rgba(40,60,20,.7)');
          }
          if (artVars.VAR !== 2)
            for (let i = 0; i < (artVars.VAR === 1 ? 7 : 3); i++)
              C(
                g,
                (hx(i, 704) - 0.5) * 0.6,
                (hx(i, 705) - 0.5) * 0.6,
                0.03,
                artVars.VAR === 1 ? '#e8c8d8' : '#f4f0e0',
                'rgba(90,70,60,.5)',
                0.008,
              );
        });
      },
    },
  });
}
