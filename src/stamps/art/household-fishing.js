// Stamp art: household odds and ends, bedroom pieces, fishing gear and ferns.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import { artVars } from '../kit/art-vars.js';
import { TAU } from '../../terrain/art/texture-kit.js';
import { C, GOLD, INK, INK_RGB, L, P, RR, WOOD, WOOD_D, book, candle, mute } from '../kit/draw.js';
import { STAMPS, glowC, hx } from './core-set.js';
import { fixed } from './cabin-town.js';
import { ROPE, blob } from './wear-details.js';

/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  Object.assign(STAMPS, {
    trophy: {
      name: 'Mounted trophy',
      cat: 'Clutter & details',
      hug: 1,
      w: 1,
      h: 0.5,
      sh: 'none',
      nv: 3,
      noGen: 1,
      draw(g) {
        if (artVars.VAR === 0) {
          RR(g, -0.12, -0.25, 0.24, 0.14, 0.03, '#6b4524', INK, 0.015);
          for (const s of [-1, 1]) {
            const pts = [
              [s * 0.06, -0.15],
              [s * 0.3, -0.02],
              [s * 0.42, 0.12],
            ];
            L(g, pts[0][0], pts[0][1], pts[1][0], pts[1][1], '#e0d4b8', 0.035);
            L(g, pts[1][0], pts[1][1], pts[2][0], pts[2][1], '#e0d4b8', 0.025);
            L(g, s * 0.22, -0.07, s * 0.2, 0.12, '#e0d4b8', 0.02);
            L(g, s * 0.34, 0.04, s * 0.46, -0.06, '#e0d4b8', 0.018);
          }
          C(g, 0, -0.1, 0.07, '#8a6a4a', INK, 0.012);
        } else {
          for (const s of [-1, 1]) L(g, s * -0.38, 0.15, s * 0.38, -0.2, '#b8bcc2', 0.025);
          fixed(() => {
            C(g, 0, 0, 0.2, artVars.VAR === 1 ? '#7a2431' : '#2f4a6b', INK, 0.02);
            C(g, 0, 0, 0.2, null, '#c9a33a', 0.02);
            C(g, 0, 0, 0.05, '#c9a33a', INK, 0.01);
            if (artVars.VAR === 2) {
              L(g, 0, -0.17, 0, 0.17, '#c9a33a', 0.02);
              L(g, -0.17, 0, 0.17, 0, '#c9a33a', 0.02);
            }
          });
        }
      },
    },
    lanternhook: {
      name: 'Lantern on hook',
      cat: 'Clutter & details',
      hug: 1,
      w: 0.6,
      h: 0.5,
      sh: 'none',
      nv: 3,
      noGen: 1,
      light: { r: 2.3, c: '255,200,110', off: [1] },
      draw(g) {
        if (artVars.VAR !== 1) glowC(g, 0.6, 0.3, '255,200,110');
        L(g, 0, -0.25, 0, -0.06, '#2a2a2c', 0.025);
        L(g, -0.06, -0.24, 0.06, -0.24, '#2a2a2c', 0.03);
        C(g, 0, 0.06, 0.12, '#2f2f2f', '#0d0d0d', 0.02);
        C(g, 0, 0.06, 0.075, artVars.VAR === 1 ? '#4a4a40' : '#ffd76a');
        if (artVars.VAR === 2) {
          C(g, 0.2, 0, 0.08, null, ROPE, 0.025);
          C(g, 0.2, 0, 0.04, null, ROPE, 0.02);
        }
      },
    },
    choppingboard: {
      name: 'Chopping board',
      cat: 'Clutter & details',
      w: 0.8,
      h: 0.5,
      sh: 'none',
      nv: 3,
      noGen: 1,
      draw(g) {
        RR(g, -0.34, -0.2, 0.68, 0.4, 0.05, '#c49a62', INK, 0.015);
        L(g, -0.1, 0.24, 0.32, 0.12, '#b8bcc2', 0.025);
        L(g, -0.24, 0.28, -0.1, 0.24, '#5a3a1e', 0.035);
        fixed(() => {
          if (artVars.VAR === 0) {
            for (let i = 0; i < 3; i++) {
              g.save();
              g.translate(-0.18 + i * 0.08, -0.06);
              g.rotate(0.3);
              RR(g, -0.015, -0.09, 0.03, 0.18, 0.015, '#d8742a', INK, 0.008);
              g.restore();
            }
            for (let i = 0; i < 5; i++) C(g, 0.06 + i * 0.045, 0.05, 0.02, '#d8742a', INK, 0.006);
            C(g, 0.2, -0.08, 0.06, '#e8dcc0', INK, 0.01);
            C(g, 0.2, -0.08, 0.035, null, 'rgba(160,120,160,.6)', 0.008);
          } else if (artVars.VAR === 1) {
            g.beginPath();
            g.ellipse(0, 0, 0.2, 0.07, 0, 0, TAU);
            g.fillStyle = '#9aa4a8';
            g.fill();
            g.strokeStyle = INK;
            g.lineWidth = 0.01;
            g.stroke();
            P(
              g,
              [
                [0.18, 0],
                [0.27, -0.07],
                [0.27, 0.07],
              ],
              '#9aa4a8',
              INK,
              0.008,
            );
            blob(g, -0.05, 0.1, 0.06, 760, 'rgba(140,30,30,.45)');
          } else {
            g.beginPath();
            g.ellipse(-0.1, 0, 0.13, 0.08, 0, 0, TAU);
            g.fillStyle = '#c8904a';
            g.fill();
            g.strokeStyle = INK;
            g.lineWidth = 0.01;
            g.stroke();
            P(
              g,
              [
                [0.06, -0.1],
                [0.26, -0.02],
                [0.06, 0.08],
              ],
              '#e8cc60',
              INK,
              0.01,
            );
          }
        });
      },
    },
    potrack: {
      name: 'Hanging pot rack',
      cat: 'Clutter & details',
      w: 2,
      h: 1,
      sh: 'none',
      nv: 3,
      noGen: 1,
      draw(g) {
        RR(g, -0.9, -0.35, 1.8, 0.7, 0.04, null, '#2a2a2c', 0.035);
        for (const [x, y] of [
          [-0.9, -0.35],
          [0.9, -0.35],
          [-0.9, 0.35],
          [0.9, 0.35],
        ])
          L(g, x, y, x * 0.85, y * 0.6, 'rgba(30,30,32,.5)', 0.012);
        const cu = artVars.VAR === 1;
        for (let i = 0; i < 5; i++) {
          const x = -0.72 + i * 0.36,
            y = i % 2 ? 0.33 : -0.33;
          if (artVars.VAR === 2 && i % 2) {
            C(g, x, y + (y > 0 ? 0.1 : -0.1), 0.12, '#2a2a2c', INK, 0.015);
            continue;
          }
          C(g, x, y, 0.12, cu ? '#c27a3a' : '#3a3a3e', INK, 0.015);
          C(g, x, y, 0.07, cu ? '#8a4a20' : '#1e1e22');
        }
        if (artVars.VAR === 2)
          fixed(() => {
            for (let i = 0; i < 3; i++)
              P(
                g,
                [
                  [-0.55 + i * 0.55, -0.03],
                  [-0.5 + i * 0.55, -0.03],
                  [-0.46 + i * 0.55, 0.14],
                  [-0.6 + i * 0.55, 0.14],
                ],
                '#6f8a3a',
                INK,
                0.01,
              );
          });
      },
    },
    bucket: {
      name: 'Water bucket',
      cat: 'Clutter & details',
      w: 0.6,
      h: 0.6,
      nv: 3,
      noGen: 1,
      draw(g) {
        C(g, 0, 0, 0.22, '#8a5a2c', '#2f1c0c', 0.025);
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * TAU;
          L(
            g,
            Math.cos(a) * 0.16,
            Math.sin(a) * 0.16,
            Math.cos(a) * 0.22,
            Math.sin(a) * 0.22,
            'rgba(47,28,12,.5)',
            0.008,
          );
        }
        C(g, 0, 0, 0.2, null, '#4b4b4b', 0.02);
        fixed(() => {
          C(g, 0, 0, 0.16, artVars.VAR === 1 ? '#3a2410' : '#5f9cb8');
          if (artVars.VAR !== 1) L(g, -0.08, -0.04, 0.06, -0.04, 'rgba(255,255,255,.6)', 0.01);
        });
        L(g, -0.22, 0, 0.22, 0, 'rgba(60,60,64,.0)', 0.01);
        g.beginPath();
        g.arc(0, 0, 0.22, Math.PI * 1.1, Math.PI * 1.9);
        g.strokeStyle = '#3a3a3e';
        g.lineWidth = 0.012;
        g.stroke();
        if (artVars.VAR === 2) {
          L(g, 0.05, 0.02, 0.32, 0.3, '#5a3a1e', 0.03);
          C(g, 0.05, 0.02, 0.05, '#8a8d92', INK, 0.01);
        }
      },
    },
    washtub: {
      name: 'Washtub',
      cat: 'Clutter & details',
      w: 1,
      h: 1,
      nv: 3,
      noGen: 1,
      draw(g) {
        C(g, 0, 0, 0.42, '#8a5a2c', '#2f1c0c', 0.04);
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * TAU;
          L(
            g,
            Math.cos(a) * 0.34,
            Math.sin(a) * 0.34,
            Math.cos(a) * 0.42,
            Math.sin(a) * 0.42,
            'rgba(47,28,12,.5)',
            0.012,
          );
        }
        C(g, 0, 0, 0.39, null, '#4b4b4b', 0.025);
        fixed(() => {
          C(g, 0, 0, 0.33, '#8fb8c8');
          for (let i = 0; i < 12; i++)
            C(
              g,
              (hx(i, 770) - 0.5) * 0.5,
              (hx(i, 771) - 0.5) * 0.5,
              0.02 + hx(i, 772) * 0.03,
              'rgba(255,255,255,.75)',
              'rgba(90,120,130,.5)',
              0.005,
            );
          if (artVars.VAR === 1) {
            blob(g, -0.08, 0.05, 0.13, 773, '#c9a234', INK, 0.012);
            blob(g, 0.1, -0.08, 0.1, 774, '#7a2431', INK, 0.012);
          }
        });
        if (artVars.VAR === 2) {
          g.save();
          g.translate(0.2, 0.05);
          g.rotate(0.2);
          RR(g, -0.1, -0.3, 0.2, 0.5, 0.02, '#b8915e', INK, 0.015);
          for (let y = -0.25; y < 0.15; y += 0.05) L(g, -0.08, y, 0.08, y, 'rgba(60,40,20,.5)', 0.01);
          g.restore();
        }
      },
    },
    nightstand: {
      name: 'Nightstand',
      cat: 'Furniture',
      w: 0.7,
      h: 0.7,
      sh: 'rect',
      nv: 3,
      noGen: 1,
      draw(g) {
        if (artVars.VAR === 2) RR(g, -0.22, 0.2, 0.44, 0.18, 0.02, '#7a4e2a', WOOD_D, 0.02);
        RR(g, -0.3, -0.3, 0.6, 0.6, 0.04, WOOD, WOOD_D, 0.035);
        RR(g, -0.26, -0.26, 0.52, 0.06, 0.03, 'rgba(255,255,255,.08)');
        if (artVars.VAR === 0) candle(g, 0.08, -0.04);
        if (artVars.VAR === 1) {
          book(g, -0.08, 0.02, 0.3, '#2f4a6b');
          C(g, 0.14, -0.1, 0.06, '#8a5a32', INK, 0.01);
        }
        if (artVars.VAR === 2) {
          C(g, 0, 0.3, 0.02, GOLD);
          candle(g, -0.1, -0.1);
        }
      },
    },
    chamberpot: {
      name: 'Chamber pot',
      cat: 'Furniture',
      w: 0.5,
      h: 0.5,
      nv: 3,
      noGen: 1,
      draw(g) {
        const c = artVars.VAR === 2 ? '#a8572e' : '#e8e2d0';
        RR(g, 0.14, -0.03, 0.08, 0.06, 0.03, c, INK, 0.01);
        C(g, 0, 0, 0.16, c, INK, 0.018);
        if (artVars.VAR === 0) {
          C(g, 0, 0, 0.12, c, `rgba(${INK_RGB},.5)`, 0.01);
          C(g, 0, 0, 0.03, '#8a8d92', INK, 0.008);
        } else {
          C(g, 0, 0, 0.11, '#4a4a30');
          C(g, -0.03, -0.03, 0.03, 'rgba(255,255,255,.18)');
        }
      },
    },
    trunk: {
      name: 'Travel trunk',
      cat: 'Furniture',
      w: 1.2,
      h: 0.7,
      sh: 'rect',
      nv: 4,
      noGen: 1,
      draw(g) {
        fixed(() => {
          const c = ['#6b4524', '#3d5a32', '#2f4a6b', '#7a3a24'][artVars.VAR];
          if (artVars.VAR === 3) {
            RR(g, -0.55, -0.52, 1.1, 0.2, 0.05, c, INK, 0.02);
          }
          RR(g, -0.55, -0.3, 1.1, 0.6, 0.08, c, INK, 0.03);
          if (artVars.VAR === 3) {
            RR(g, -0.47, -0.22, 0.94, 0.44, 0.04, '#3a2410');
            blob(g, -0.15, 0, 0.16, 780, '#efe6d0', INK, 0.01);
            blob(g, 0.18, -0.02, 0.14, 781, '#7a2431', INK, 0.01);
          } else {
            for (const x of [-0.28, 0.28]) RR(g, x - 0.05, -0.3, 0.1, 0.6, 0.01, '#3a2410', INK, 0.01);
            for (const [x, y] of [
              [-0.55, -0.3],
              [0.55, -0.3],
              [-0.55, 0.3],
              [0.55, 0.3],
            ])
              C(g, x * 0.92, y * 0.85, 0.035, '#c9a33a', INK, 0.008);
            RR(g, -0.05, -0.06, 0.1, 0.12, 0.02, '#c9a33a', INK, 0.01);
            L(g, -0.5, 0, 0.5, 0, 'rgba(0,0,0,.2)', 0.012);
          }
        });
      },
    },
    hammock: {
      name: 'Hammock',
      cat: 'Furniture',
      w: 1,
      h: 2.4,
      sh: 'none',
      nv: 3,
      noGen: 1,
      draw(g) {
        for (const s of [-1, 1]) {
          L(g, 0, s * 1.18, -0.22, s * 0.9, ROPE, 0.012);
          L(g, 0, s * 1.18, 0.22, s * 0.9, ROPE, 0.012);
          L(g, 0, s * 1.18, 0, s * 0.9, ROPE, 0.012);
          RR(g, -0.26, s * 0.9 - 0.025, 0.52, 0.05, 0.02, '#6b4524', INK, 0.012);
        }
        fixed(() => {
          const pts = [
            [-0.25, -0.88],
            [0.25, -0.88],
            [0.36, 0],
            [0.25, 0.88],
            [-0.25, 0.88],
            [-0.36, 0],
          ];
          if (artVars.VAR === 2) {
            P(g, pts, 'rgba(200,176,128,.25)', ROPE, 0.015);
            for (let i = -5; i <= 5; i++) {
              L(g, -0.3, i * 0.16, 0.3, i * 0.16 + 0.2, 'rgba(200,176,128,.7)', 0.006);
              L(g, 0.3, i * 0.16, -0.3, i * 0.16 + 0.2, 'rgba(200,176,128,.7)', 0.006);
            }
            blob(g, 0.02, 0.2, 0.22, 790, '#7a2431', INK, 0.012);
          } else {
            P(g, pts, '#d8ccb0', INK, 0.02);
            if (artVars.VAR === 1)
              for (const x of [-0.2, 0, 0.2])
                (L(g, x, -0.86, x * 1.3, 0, '#a8452a', 0.04), L(g, x * 1.3, 0, x, 0.86, '#a8452a', 0.04));
            L(g, -0.3, 0.1, 0.3, 0.12, 'rgba(0,0,0,.18)', 0.012);
          }
        });
      },
    },
    nets: {
      name: 'Fishing nets',
      cat: 'Travel & camp',
      nat: 1,
      w: 1,
      h: 1,
      sh: 'none',
      nv: 3,
      noGen: 1,
      draw(g) {
        fixed(() => {
          const net = (x0, y0, x1, y1) => {
            for (let x = x0; x <= x1 + 1e-6; x += 0.07)
              L(g, x, y0, x + (hx((x * 100) | 0, 800) - 0.5) * 0.04, y1, 'rgba(150,125,85,.8)', 0.006);
            for (let y = y0; y <= y1 + 1e-6; y += 0.07)
              L(g, x0, y, x1, y + (hx((y * 100) | 0, 801) - 0.5) * 0.04, 'rgba(150,125,85,.8)', 0.006);
          };
          if (artVars.VAR === 1) {
            net(-0.42, -0.42, 0.42, 0.42);
            for (let i = 0; i < 6; i++) C(g, -0.42 + i * 0.168, -0.42, 0.035, '#c8a06a', INK, 0.008);
          } else {
            blob(g, 0, 0, 0.38, 810, 'rgba(180,150,100,.4)', INK, 0.014);
            net(-0.3, -0.28, 0.3, 0.28);
            for (let i = 0; i < 5; i++)
              C(g, (hx(i, 811) - 0.5) * 0.6, (hx(i, 812) - 0.5) * 0.6, 0.035, '#c8a06a', INK, 0.008);
            if (artVars.VAR === 2) {
              g.beginPath();
              g.ellipse(0.05, 0.05, 0.13, 0.05, 0.4, 0, TAU);
              g.fillStyle = '#9aa4a8';
              g.fill();
              g.strokeStyle = INK;
              g.lineWidth = 0.01;
              g.stroke();
            }
          }
        });
      },
    },
    rods: {
      name: 'Fishing rods',
      cat: 'Travel & camp',
      w: 1,
      h: 1,
      sh: 'none',
      nv: 3,
      noGen: 1,
      draw(g) {
        const rod = (a, l) => {
          const ex = -0.45 + Math.cos(a) * l,
            ey = -0.45 + Math.sin(a) * l;
          L(g, -0.45, -0.45, ex, ey, '#8a6238', 0.022);
          C(g, -0.45 + Math.cos(a) * 0.2, -0.45 + Math.sin(a) * 0.2, 0.04, '#5a5a5e', INK, 0.008);
          L(g, ex, ey, ex + 0.03, ey + 0.08, 'rgba(230,230,230,.7)', 0.005);
        };
        rod(0.55, 0.85);
        rod(0.95, 0.8);
        if (artVars.VAR === 1) {
          rod(0.75, 0.9);
          C(g, 0.2, 0.25, 0.15, '#8a5a2c', '#2f1c0c', 0.02);
          C(g, 0.2, 0.25, 0.11, '#5f9cb8');
        }
        if (artVars.VAR === 2) {
          L(g, -0.45, -0.45, 0.2, -0.1, '#8a6238', 0.022);
          C(g, 0.28, -0.06, 0.12, null, 'rgba(150,125,85,.9)', 0.012);
          C(g, 0.28, -0.06, 0.12, 'rgba(180,150,100,.25)');
        }
      },
    },
    gutting: {
      name: 'Fish-gutting table',
      cat: 'Travel & camp',
      w: 2,
      h: 1,
      sh: 'rect',
      nv: 3,
      noGen: 1,
      draw(g) {
        RR(g, -0.92, -0.42, 1.84, 0.84, 0.05, '#9a7a52', WOOD_D, 0.05);
        for (const y of [-0.14, 0.14]) L(g, -0.88, y, 0.88, y, 'rgba(40,22,8,.35)', 0.02);
        fixed(() => {
          blob(g, -0.1, 0.05, 0.22, 820, 'rgba(140,30,30,.35)');
          for (const [x, y, a] of [
            [-0.45, -0.1, 0.2],
            [0.3, 0.12, -0.3],
          ]) {
            g.save();
            g.translate(x, y);
            g.rotate(a);
            g.beginPath();
            g.ellipse(0, 0, 0.2, 0.07, 0, 0, TAU);
            g.fillStyle = '#9aa4a8';
            g.fill();
            g.strokeStyle = INK;
            g.lineWidth = 0.012;
            g.stroke();
            P(
              g,
              [
                [0.18, 0],
                [0.28, -0.08],
                [0.28, 0.08],
              ],
              '#9aa4a8',
              INK,
              0.01,
            );
            C(g, -0.13, -0.01, 0.012, '#151515');
            g.restore();
          }
          L(g, 0, -0.25, 0.32, -0.3, '#b8bcc2', 0.025);
          L(g, -0.14, -0.23, 0, -0.25, '#5a3a1e', 0.035);
          if (artVars.VAR === 2)
            for (let i = 0; i < 30; i++)
              C(g, (hx(i, 821) - 0.5) * 1.6, (hx(i, 822) - 0.5) * 0.7, 0.012, 'rgba(220,230,235,.8)');
        });
        if (artVars.VAR === 1) {
          C(g, 0.75, 0.55, 0.18, '#8a5a2c', '#2f1c0c', 0.02);
          C(g, 0.75, 0.55, 0.13, '#6a2a20');
        }
      },
    },
    /* ----- Outdoors ----- */
    fern: {
      name: 'Fern',
      cat: 'Trees & plants',
      nat: 1,
      noOutline: 1,
      w: 1,
      h: 1,
      sh: 'none',
      nv: 4,
      draw(g) {
        const n = 6 + (artVars.VAR % 2);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + hx(i, 830) * 0.4,
            l = 0.34 + hx(i, 831) * 0.12;
          g.save();
          g.rotate(a);
          g.beginPath();
          g.moveTo(0, 0);
          g.quadraticCurveTo(l * 0.45, -l * 0.2, l, 0);
          g.quadraticCurveTo(l * 0.45, l * 0.2, 0, 0);
          g.fillStyle = mute(['#5f8a32', '#6f9a3c', '#7aa443'][i % 3]);
          g.fill();
          g.strokeStyle = `rgba(${INK_RGB},.75)`;
          g.lineWidth = 0.014;
          g.stroke();
          g.strokeStyle = mute('#3e5a1e');
          g.lineWidth = 0.008;
          g.beginPath();
          g.moveTo(0, 0);
          g.lineTo(l * 0.95, 0);
          for (let k = 1; k < 8; k++) {
            const t = k / 8,
              x = l * t,
              w = l * 0.17 * Math.sin(Math.PI * Math.min(1, t * 1.15));
            g.moveTo(x - 0.02, 0);
            g.lineTo(x + 0.03, -w);
            g.moveTo(x - 0.02, 0);
            g.lineTo(x + 0.03, w);
          }
          g.stroke();
          g.restore();
        }
      },
    },
  });
}
