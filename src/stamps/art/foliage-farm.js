// Stamp art: more trees and plants, rocks and paths, farm; seasons.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import { artVars } from '../kit/art-vars.js';
import { TAU } from '../../terrain/art/texture-kit.js';
import { C, INK, INK_RGB, L, P, PAL, RR, bareCrown, foliage, mute, treeClumps } from '../kit/draw.js';
import { STAMPS, hx, rockShape } from './core-set.js';
import { fixed } from './cabin-town.js';
import { blob, twig } from './wear-details.js';

/* ---------- v12: more foliage, rocks & paths, farm; seasons ---------- */
// a tapered blade/frond: wide at the base, pointed tip, gently bent; filled with a fine ink edge
export const taper = (g, x, y, a, l, w, col, bend) => {
  const ex = x + Math.cos(a) * l,
    ey = y + Math.sin(a) * l,
    b = a + (bend || 0),
    mx = x + Math.cos(b) * l * 0.55,
    my = y + Math.sin(b) * l * 0.55,
    nx = -Math.sin(a) * w,
    ny = Math.cos(a) * w;
  g.beginPath();
  g.moveTo(x + nx, y + ny);
  g.quadraticCurveTo(mx + nx * 0.55, my + ny * 0.55, ex, ey);
  g.quadraticCurveTo(mx - nx * 0.55, my - ny * 0.55, x - nx, y - ny);
  g.closePath();
  g.fillStyle = mute(col);
  g.fill();
  g.strokeStyle = `rgba(${INK_RGB},.55)`;
  g.lineWidth = 0.007;
  g.stroke();
};
export const blades = (g, x, y, n, l0, l1, cols, sd, spread, dir, lw) => {
  lw = lw || 0.018;
  for (let i = 0; i < n; i++) {
    const a = dir === undefined ? hx(i, sd) * TAU : dir + (hx(i, sd) - 0.5) * spread,
      l = l0 + hx(i, sd + 1) * (l1 - l0);
    taper(g, x, y, a, l, lw * (0.75 + hx(i, sd + 3) * 0.6), cols[i % cols.length], (hx(i, sd + 2) - 0.5) * 0.6);
  }
};
export const crow = (g, x, y, a) => {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.beginPath();
  g.ellipse(0, 0, 0.09, 0.05, 0, 0, TAU);
  g.fillStyle = '#1e1c22';
  g.fill();
  P(
    g,
    [
      [0.08, -0.015],
      [0.13, 0],
      [0.08, 0.015],
    ],
    '#c9a33a',
  );
  P(
    g,
    [
      [-0.07, -0.04],
      [-0.01, -0.09],
      [0.03, -0.035],
    ],
    '#2a2830',
  );
  g.restore();
};
export const PAL_BIRCH = ['#6e8a2e', '#a2b84c', '#d6dc7a'];
export const STRAW = '#d6b864';

/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  Object.assign(STAMPS.deadtree, { nv: 4, noGen: 1 });
  STAMPS.flowers.draw = (g) => {
    foliage(
      g,
      [
        [0, 0, 0.2],
        [0.18, 0.1, 0.14],
        [-0.17, 0.12, 0.14],
        [0, -0.2, 0.14],
      ],
      PAL.bush,
    );
    if (artVars.SEASON === 'winter') return;
    const n = artVars.SEASON === 'autumn' ? 4 : 9;
    for (let i = 0; i < n; i++) {
      const a = hx(i, 11) * TAU,
        r = hx(i, 12) * 0.28;
      C(
        g,
        Math.cos(a) * r,
        Math.sin(a) * r,
        0.05,
        ['#e85d75', '#f2d14b', '#ffffff', '#b07ce0'][i % 4],
        'rgba(0,0,0,.3)',
        0.01,
      );
    }
  };
  Object.assign(STAMPS, {
    /* ----- Trees & plants ----- */
    weepingwillow: {
      name: 'Weeping willow',
      cat: 'Trees & plants',
      nat: 1,
      noOutline: 1,
      w: 3,
      h: 3,
      nv: 3,
      draw(g) {
        fixed(() => {
          const pal = [
            ['#4e6a24', '#7a9a34', '#a8c050', '#cad86e'],
            ['#3e5a20', '#5f7f2c', '#86a43e', '#aac25a'],
            ['#56664a', '#7c8c66', '#a2b088', '#c4ceaa'],
          ][artVars.VAR];
          if (artVars.SEASON === 'winter') {
            const b = [];
            for (let i = 0; i < 8; i++) {
              const a = (i / 8) * TAU + 0.2;
              b.push([Math.cos(a) * 0.6, Math.sin(a) * 0.6, 0.35]);
            }
            bareCrown(g, b);
            for (let i = 0; i < 110; i++) {
              const a = hx(i, 610) * TAU,
                r0 = 0.3 + hx(i, 611) * 0.75;
              taper(
                g,
                Math.cos(a) * r0,
                Math.sin(a) * r0,
                a + (hx(i, 613) - 0.5) * 0.3,
                0.3 + hx(i, 612) * 0.35,
                0.008,
                '#b8a050',
                0.3,
              );
            }
            return;
          }
          // drooping fringe that hangs past the crown
          for (let i = 0; i < 150; i++) {
            const a = (i / 150) * TAU + hx(i, 618) * 0.08,
              r0 = 0.78 + hx(i, 619) * 0.22,
              sw = (hx(i, 620) - 0.5) * 0.9;
            taper(
              g,
              Math.cos(a) * r0,
              Math.sin(a) * r0,
              a + sw * 0.35,
              0.2 + hx(i, 621) * 0.2,
              0.03,
              pal[1 + (i % 2)],
              sw,
            );
          }
          foliage(g, treeClumps(0.98, 9, 61, 0.5), pal.slice(0, 3));
          // long hanging fronds over the crown, darker inside, lighter on the outer layers
          for (let k = 0; k < 3; k++) {
            const n = [60, 50, 34][k];
            for (let i = 0; i < n; i++) {
              const sd = i + k * 70,
                a = hx(sd, 610) * TAU,
                r0 = (0.15 + hx(sd, 611) * 0.55) * (1 - k * 0.2),
                l = 0.3 + hx(sd, 612) * 0.3;
              taper(
                g,
                Math.cos(a) * r0,
                Math.sin(a) * r0,
                a + (hx(sd, 613) - 0.5) * 0.3,
                l,
                0.038 - k * 0.006,
                pal[k + 1],
                0.4,
              );
            }
          }
        });
      },
    },
    deadsnag: {
      name: 'Dead snag',
      cat: 'Trees & plants',
      nat: 1,
      w: 1.1,
      h: 1.1,
      nv: 4,
      noGen: 1,
      draw(g) {
        const bark = ['#7a6a58', '#3a302a', '#6a6448', '#7a6a58'][artVars.VAR];
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * TAU + 0.3 + hx(i, 630) * 0.4;
          L(g, Math.cos(a) * 0.2, Math.sin(a) * 0.2, Math.cos(a) * 0.48, Math.sin(a) * 0.48, '#4a3a2a', 0.07);
        }
        for (const [a, l] of [
          [0.8, 0.32],
          [3.6, 0.26],
        ])
          L(g, Math.cos(a) * 0.2, Math.sin(a) * 0.2, Math.cos(a) * (0.2 + l), Math.sin(a) * (0.2 + l), '#6a5440', 0.05);
        const pts = [];
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * TAU,
            r = 0.3 * (i % 2 ? 0.84 : 1) * (0.9 + hx(i, 631) * 0.15);
          pts.push([Math.cos(a) * r, Math.sin(a) * r]);
        }
        P(g, pts, bark, '#2a1f15', 0.035);
        P(
          g,
          [
            [-0.16, -0.02],
            [-0.06, -0.14],
            [0, -0.04],
            [0.1, -0.16],
            [0.16, 0],
            [0.06, 0.12],
            [-0.1, 0.12],
          ],
          artVars.VAR === 1 ? '#2a2420' : '#c8b08a',
          '#3a2a1a',
          0.015,
        );
        fixed(() => {
          if (artVars.VAR === 2)
            for (let i = 0; i < 9; i++) C(g, -0.18 + hx(i, 632) * 0.2, -0.15 + hx(i, 633) * 0.3, 0.035, '#6f8a3a');
          if (artVars.VAR === 3) {
            for (let i = 0; i < 5; i++) C(g, (hx(i, 634) - 0.5) * 0.42, (hx(i, 635) - 0.5) * 0.42, 0.025, '#1a120c');
            crow(g, 0.32, -0.3, -0.6);
          }
        });
      },
    },
    fallentree: {
      name: 'Fallen tree',
      cat: 'Trees & plants',
      nat: 1,
      w: 3.4,
      h: 1.4,
      nv: 4,
      draw(g) {
        const snap = artVars.VAR === 3,
          x0 = snap ? -1.45 : -1.2;
        if (!snap) {
          g.save();
          g.translate(-1.38, 0);
          g.beginPath();
          g.ellipse(0, 0, 0.2, 0.62, 0, 0, TAU);
          g.fillStyle = mute('#6a5236');
          g.fill();
          g.strokeStyle = INK;
          g.lineWidth = 0.03;
          g.stroke();
          for (let i = 0; i < 9; i++) {
            const y = -0.55 + i * 0.14;
            L(g, 0.02, y * 0.9, -0.15 - hx(i, 640) * 0.12, y + (hx(i, 641) - 0.5) * 0.1, '#6a5440', 0.03);
          }
          for (let i = 0; i < 5; i++)
            rockShape(g, -0.04 + (hx(i, 642) - 0.5) * 0.16, (hx(i, 643) - 0.5) * 0.9, 0.04, i + 640, '#a8a296');
          g.restore();
        }
        const br = [
          [-0.6, 0.7],
          [0.55, 0.65],
          [-0.15, 0.78],
          [0.95, 0.45],
          [-1.05, 0.45],
        ];
        for (const [a, l] of br) {
          const ex = 0.85 + Math.cos(a) * l,
            ey = Math.sin(a) * l;
          L(g, 0.8, 0, ex, ey, '#5a3d22', 0.06);
          twig(g, (0.8 + ex) / 2, ey / 2, a + 0.7, l * 0.45);
        }
        RR(g, x0, -0.17, 0.98 - x0, 0.34, 0.17, '#6b4a2b', '#2e1d0e', 0.04);
        for (const [x, y, l] of [
          [-0.9, -0.07, 0.5],
          [-0.3, 0.06, 0.6],
          [0.25, -0.08, 0.45],
          [-0.6, 0.09, 0.35],
        ])
          L(g, x, y, x + l, y, 'rgba(0,0,0,.3)', 0.022);
        if (snap)
          P(
            g,
            [
              [x0 + 0.02, -0.17],
              [x0 - 0.14, -0.1],
              [x0 + 0.03, -0.03],
              [x0 - 0.12, 0.05],
              [x0 + 0.02, 0.17],
              [x0 + 0.12, 0.08],
              [x0 + 0.06, -0.02],
              [x0 + 0.13, -0.1],
            ],
            '#c8b08a',
            '#3a2a1a',
            0.015,
          );
        if (artVars.VAR === 0 || snap)
          foliage(
            g,
            [
              [1.15, -0.32, 0.3],
              [1.35, 0.12, 0.32],
              [1.0, 0.33, 0.24],
              [1.48, -0.12, 0.2],
              [0.92, -0.3, 0.22],
              [1.25, 0.42, 0.18],
            ],
            PAL.oak,
          );
        if (artVars.VAR === 2)
          fixed(() => {
            for (let i = 0; i < 14; i++) C(g, x0 + 0.1 + hx(i, 644) * 1.6, -0.1 + hx(i, 645) * 0.12, 0.045, '#6f8a3a');
            for (const x of [-0.5, -0.35, 0.1]) {
              g.beginPath();
              g.ellipse(x, 0.18, 0.09, 0.05, 0, 0, Math.PI);
              g.closePath();
              g.fillStyle = mute('#d8a050');
              g.fill();
              g.strokeStyle = INK;
              g.lineWidth = 0.012;
              g.stroke();
            }
          });
      },
    },
    berrybush: {
      name: 'Berry bush',
      cat: 'Trees & plants',
      nat: 1,
      w: 1.1,
      h: 1.1,
      nv: 4,
      draw(g) {
        fixed(() => foliage(g, treeClumps(0.4, 6, 71, 0.5), PAL.bush));
        if (artVars.SEASON === 'winter') return;
        fixed(() => {
          const c = [
            ['#b8282e', '#f07068'],
            ['#3a4a8a', '#7a8ac0'],
            ['#1e1626', '#5a4a6a'],
            ['#e07a20', '#f6b060'],
          ][artVars.VAR];
          for (let i = 0; i < 9; i++) {
            const a = hx(i, 700) * TAU,
              d = Math.sqrt(hx(i, 701)) * 0.32,
              x = Math.cos(a) * d,
              y = Math.sin(a) * d;
            for (let k = 0; k < 3; k++) {
              const bx = x + (k - 1) * 0.036,
                by = y + (k % 2) * 0.03;
              C(g, bx, by, 0.028, c[0], INK, 0.008);
              C(g, bx - 0.009, by - 0.009, 0.009, c[1]);
            }
          }
        });
      },
    },
    bramble: {
      name: 'Bramble thicket',
      cat: 'Trees & plants',
      nat: 1,
      w: 1.6,
      h: 1.4,
      nv: 3,
      draw(g) {
        fixed(() => {
          const dead = artVars.VAR === 2;
          foliage(
            g,
            [
              [-0.35, 0.05, 0.3],
              [0.3, -0.1, 0.32],
              [0, 0.25, 0.26],
              [0.05, -0.3, 0.24],
              [0.5, 0.22, 0.2],
              [-0.55, -0.2, 0.2],
            ],
            dead ? ['#5a4a32', '#7a6644', '#9a8858'] : ['#3e5a26', '#5c7a34', '#8a9c48'],
          );
          g.lineCap = 'round';
          for (let i = 0; i < 14; i++) {
            const a = hx(i, 710) * TAU,
              r = 0.15 + hx(i, 711) * 0.3,
              cx = Math.cos(a) * r * 0.8,
              cy = Math.sin(a) * r * 0.6,
              b = a + 1.6 + (hx(i, 712) - 0.5),
              ex = cx + Math.cos(b) * 0.45,
              ey = cy + Math.sin(b) * 0.35;
            g.beginPath();
            g.moveTo(cx, cy);
            g.quadraticCurveTo(cx + Math.cos(b - 0.8) * 0.35, cy + Math.sin(b - 0.8) * 0.3, ex, ey);
            g.strokeStyle = INK;
            g.lineWidth = 0.03;
            g.stroke();
            g.strokeStyle = mute(dead ? '#6a5038' : '#6a3a3a');
            g.lineWidth = 0.016;
            g.stroke();
            for (let k = 1; k < 4; k++) {
              const t = k / 4,
                px = cx + (ex - cx) * t,
                py = cy + (ey - cy) * t;
              L(g, px, py, px + 0.03, py - 0.03, '#3a2020', 0.008);
            }
          }
          if (!dead && artVars.SEASON !== 'winter')
            fixed(() => {
              for (let i = 0; i < 10; i++) {
                const x = (hx(i, 713) - 0.5) * 1.2,
                  y = (hx(i, 714) - 0.5) * 0.9;
                if (artVars.VAR === 0) {
                  C(g, x, y, 0.036, '#1e1626', INK, 0.008);
                  C(g, x - 0.01, y - 0.01, 0.011, '#6a5a7a');
                } else {
                  for (let k = 0; k < 5; k++) {
                    const a = (k / 5) * TAU;
                    C(g, x + Math.cos(a) * 0.025, y + Math.sin(a) * 0.025, 0.018, '#f4ecdc');
                  }
                  C(g, x, y, 0.012, '#e0c040');
                }
              }
            });
        });
      },
    },
    flowerbush: {
      name: 'Flowering shrub',
      cat: 'Trees & plants',
      nat: 1,
      w: 1.3,
      h: 1.3,
      nv: 4,
      draw(g) {
        fixed(() => foliage(g, treeClumps(0.46, 6, 75, 0.5), PAL.hedge));
        if (artVars.SEASON === 'autumn' || artVars.SEASON === 'winter') return;
        fixed(() => {
          const c = [
            ['#e88aa8', '#f4c0d0'],
            ['#9a7ad0', '#c8b0ec'],
            ['#f4f0e4', '#ffffff'],
            ['#e8c030', '#f6e080'],
          ][artVars.VAR];
          for (let i = 0; i < 14; i++) {
            const a = hx(i, 720) * TAU,
              d = Math.sqrt(hx(i, 721)) * 0.4,
              x = Math.cos(a) * d,
              y = Math.sin(a) * d;
            blob(g, x, y, 0.07, 722 + i, mute(c[0]), `rgba(${INK_RGB},.5)`, 0.008);
            C(g, x - 0.02, y - 0.02, 0.025, c[1]);
          }
        });
      },
    },
    firtree: {
      name: 'Fir tree',
      cat: 'Trees & plants',
      nat: 1,
      w: 2.2,
      h: 2.2,
      nv: 3,
      draw(g) {
        fixed(() => {
          const pal = [
            ['#2f4a2a', '#3e5a32', '#4f6e3c', '#66844a'],
            ['#2e4a44', '#3c5c56', '#4e7068', '#6a8a80'],
            ['#344a24', '#46602e', '#5a763a', '#76904a'],
          ][artVars.VAR];
          for (let k = 0; k < 4; k++) {
            const r = 1.02 - k * 0.24,
              pts = [],
              n = 22;
            for (let i = 0; i < n; i++) {
              const a = (i / n) * TAU + k * 0.13,
                rr = (i % 2 ? r * 0.68 : r) * (0.92 + hx(i + k * 30, 730) * 0.12);
              pts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
            }
            P(g, pts, pal[k], INK, 0.03);
          }
          for (let i = 0; i < 14; i++) {
            const a = (i / 14) * TAU;
            L(g, 0, 0, Math.cos(a) * 0.7, Math.sin(a) * 0.7, 'rgba(20,35,15,.35)', 0.012);
          }
          C(g, 0, 0, 0.08, '#5a3a1e');
          if (artVars.VAR === 2)
            for (let i = 0; i < 9; i++) {
              const a = hx(i, 731) * TAU,
                d = 0.3 + hx(i, 732) * 0.5;
              g.save();
              g.translate(Math.cos(a) * d, Math.sin(a) * d);
              g.rotate(a);
              g.beginPath();
              g.ellipse(0, 0, 0.07, 0.035, 0, 0, TAU);
              g.fillStyle = mute('#8a5a32');
              g.fill();
              g.strokeStyle = INK;
              g.lineWidth = 0.01;
              g.stroke();
              g.restore();
            }
        });
      },
    },
    birch: {
      name: 'Birch',
      cat: 'Trees & plants',
      nat: 1,
      bark: '#e4ded0',
      w: 1.7,
      h: 1.7,
      nv: 5,
      draw(g) {
        foliage(g, treeClumps(0.66, 8, 81, 0.55), PAL_BIRCH);
      },
    },
    reedbed: {
      name: 'Reed bed',
      cat: 'Trees & plants',
      nat: 1,
      noOutline: 1,
      sh: 'none',
      w: 2,
      h: 1.4,
      nv: 3,
      draw(g) {
        fixed(() => {
          const n = artVars.VAR === 2 ? 7 : 12,
            cols = ['#86a846', '#a2bc56', '#b8b868', '#6f9a3c'];
          blob(g, 0, 0, 0.62, 749, 'rgba(60,70,30,.3)', null, 0, 0.62);
          for (let j = 0; j < n; j++) {
            const x = (hx(j, 740) - 0.5) * 1.45,
              y = (hx(j, 741) - 0.5) * 0.85;
            blades(g, x, y, 16, 0.2, 0.44, cols, 742 + j * 5, undefined, undefined, 0.02);
          }
          if (artVars.VAR === 1)
            for (let i = 0; i < 14; i++) {
              const x = (hx(i, 743) - 0.5) * 1.6,
                y = (hx(i, 744) - 0.5) * 1.05,
                a = hx(i, 745) * TAU;
              g.save();
              g.translate(x, y);
              g.rotate(a);
              RR(g, -0.075, -0.028, 0.15, 0.056, 0.028, '#6a4024', INK, 0.01);
              g.restore();
            }
          if (artVars.VAR === 2)
            for (let i = 0; i < 6; i++) {
              const x = (hx(i, 746) - 0.5) * 1.4,
                y = (hx(i, 747) - 0.5) * 0.8;
              L(g, x, y, x + 0.28, y + 0.08, '#c4be72', 0.02);
            }
        });
      },
    },
    grassclump: {
      name: 'Long grass clump',
      cat: 'Trees & plants',
      nat: 1,
      noOutline: 1,
      sh: 'none',
      w: 1.6,
      h: 1.6,
      nv: 3,
      draw(g) {
        const flat = artVars.VAR === 2;
        C(g, 0, 0, 0.16, 'rgba(40,60,20,.35)');
        fixed(() => {
          blades(
            g,
            0,
            0,
            flat ? 28 : 40,
            0.35,
            0.72,
            ['#86b048', '#9ac456', '#b0cc62', '#6f9a3c'],
            750,
            flat ? 1.2 : undefined,
            flat ? 0.6 : undefined,
            0.04,
          );
          blades(g, 0.05, 0.04, 18, 0.18, 0.4, ['#b0cc62', '#c2d470'], 755, undefined, undefined, 0.024);
        });
        if (artVars.VAR === 1)
          for (let i = 0; i < 9; i++) {
            const a = hx(i, 756) * TAU,
              d = 0.45 + hx(i, 757) * 0.22;
            g.save();
            g.translate(Math.cos(a) * d, Math.sin(a) * d);
            g.rotate(a);
            g.beginPath();
            g.ellipse(0, 0, 0.06, 0.02, 0, 0, TAU);
            g.fillStyle = mute('#c8b46a');
            g.fill();
            g.strokeStyle = `rgba(${INK_RGB},.6)`;
            g.lineWidth = 0.008;
            g.stroke();
            g.restore();
          }
      },
    },
    pampas: {
      name: 'Plume grass',
      cat: 'Trees & plants',
      nat: 1,
      noOutline: 1,
      sh: 'none',
      w: 1.3,
      h: 1.3,
      nv: 3,
      draw(g) {
        fixed(() => blades(g, 0, 0, 32, 0.3, 0.6, ['#86b048', '#9ac456', '#a8b860'], 760, undefined, undefined, 0.024));
        if (artVars.VAR === 2) return;
        fixed(() => {
          const c = artVars.VAR ? '#e8c8c0' : '#efe6cc';
          for (let i = 0; i < 7; i++) {
            const a = hx(i, 761) * TAU,
              d = 0.3 + hx(i, 762) * 0.25;
            g.save();
            g.translate(Math.cos(a) * d, Math.sin(a) * d);
            g.rotate(a);
            L(g, -d * 0.6, 0, 0, 0, '#b8a878', 0.012);
            g.beginPath();
            g.ellipse(0, 0, 0.13, 0.045, 0, 0, TAU);
            g.fillStyle = mute(c);
            g.fill();
            g.strokeStyle = `rgba(${INK_RGB},.55)`;
            g.lineWidth = 0.01;
            g.stroke();
            for (let k = -2; k <= 2; k++)
              L(g, k * 0.04 - 0.03, -0.02, k * 0.04 + 0.02, 0.02, 'rgba(150,130,90,.6)', 0.006);
            g.restore();
          }
        });
      },
    },
    wildgrass: {
      name: 'Wild grass sweep',
      cat: 'Trees & plants',
      nat: 1,
      noOutline: 1,
      sh: 'none',
      w: 2,
      h: 1.2,
      nv: 3,
      draw(g) {
        const cols = artVars.VAR === 2 ? ['#c8b468', '#b8a458', '#d8c47a'] : ['#86b048', '#9ac456', '#b0cc62', '#6f9a3c'];
        fixed(() => {
          for (let j = 0; j < 10; j++) {
            const x = -0.82 + j * 0.18 + (hx(j, 770) - 0.5) * 0.1,
              y = 0.12 + (hx(j, 771) - 0.5) * 0.6;
            blades(g, x, y, 14, 0.14, 0.32 + hx(j, 772) * 0.2, cols, 773 + j * 3, 1.8, -Math.PI / 2, 0.02);
          }
        });
        if (artVars.VAR === 1)
          fixed(() => {
            for (let i = 0; i < 12; i++)
              C(
                g,
                (hx(i, 774) - 0.5) * 1.7,
                (hx(i, 775) - 0.5) * 0.9,
                0.03,
                ['#f2d14b', '#f4f0e0', '#c9a6e8', '#e85d75'][i % 4],
                `rgba(${INK_RGB},.5)`,
                0.006,
              );
          });
      },
    },
  });
}
