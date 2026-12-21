// Stamp art: waterfalls, islets, sunken statues and roofs.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import { artVars } from '../kit/art-vars.js';
import { TAU } from '../../terrain/art/texture-kit.js';
import { C, INK, L, P, PAL, RR, foliage, mute } from '../kit/draw.js';
import { STAMPS, hx, rockShape } from './core-set.js';
import { fixed } from './cabin-town.js';
import { blob } from './wear-details.js';
import { crow } from './foliage-farm.js';
import { SLATE, chimneyAt, coneRoof, foamRing, ridge, roofFacet, roofSet } from './ships-roofs-caves.js';

/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  Object.assign(STAMPS, {
    waterfall: {
      name: 'Waterfall',
      cat: 'Ships & water',
      w: 2,
      h: 2.2,
      nv: 3,
      noGen: 1,
      nojit: 1,
      draw(g) {
        const wd = [0.6, 0.9, 0.45][artVars.VAR];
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
          RR(g, -wd, -1.05, 2 * wd, 0.75, 0.05, '#6fb0c4', null);
          for (let i = 0; i < 5; i++)
            L(
              g,
              -wd + 0.1 + (i * (2 * wd - 0.2)) / 4,
              -1,
              -wd + 0.12 + (i * (2 * wd - 0.2)) / 4,
              -0.35,
              'rgba(255,255,255,.4)',
              0.02,
            );
          const gr = g.createLinearGradient(0, -0.35, 0, 0.6);
          gr.addColorStop(0, 'rgba(240,250,252,.95)');
          gr.addColorStop(1, 'rgba(200,232,240,.9)');
          RR(g, -wd, -0.35, 2 * wd, 0.95, 0.08, gr);
          g.lineCap = 'round';
          for (let i = 0; i < Math.round(wd * 18); i++) {
            const x = -wd + 0.05 + hx(i, 1505) * (2 * wd - 0.1);
            L(g, x, -0.33, x + (hx(i, 1506) - 0.5) * 0.05, 0.2 + hx(i, 1507) * 0.4, 'rgba(110,170,190,.55)', 0.015);
          }
          L(g, -wd, -0.35, wd, -0.35, INK, 0.035);
          if (artVars.VAR === 2)
            for (let i = 0; i < 3; i++)
              rockShape(g, (hx(i, 1508) - 0.5) * wd * 1.4, 0.0 + hx(i, 1509) * 0.3, 0.09, 1510 + i, '#8a857c');
          for (let i = 0; i < 16; i++) {
            const a = hx(i, 1511) * Math.PI,
              d = 0.2 + hx(i, 1512) * 0.25;
            blob(
              g,
              Math.cos(a) * (wd + 0.15) * 1.1 * (hx(i, 1513) - 0.5) * 2,
              0.6 + Math.sin(a) * d * 0.6,
              0.1 + hx(i, 1514) * 0.1,
              1515 + i,
              'rgba(255,255,255,.75)',
            );
          }
        });
      },
    },
    rockislet: {
      name: 'Rocky islet',
      cat: 'Ships & water',
      w: 3,
      h: 3,
      nv: 4,
      noGen: 1,
      draw(g) {
        foamRing(g, 1.15, 1.0, 1520 + artVars.VAR, 3);
        fixed(() => {
          const sd = 1530 + artVars.VAR * 7,
            col = ['#8f8a7e', '#9a9488', '#7f7b72', '#a39d90'][artVars.VAR];
          const pts = [];
          for (let i = 0; i < 14; i++) {
            const a = (i / 14) * TAU,
              r = (1 - 0.18 * hx(i, sd)) * 1.0;
            pts.push([Math.cos(a) * r, Math.sin(a) * r * 0.86]);
          }
          P(g, pts, col, INK, 0.045);
          const top = pts.map(([x, y]) => [x * 0.72 - 0.06, y * 0.72 - 0.08]);
          P(g, top, '#b4aea0', null);
          for (let i = 0; i < 14; i++) {
            const [x, y] = pts[i];
            L(g, x * 0.74 - 0.05, y * 0.74 - 0.07, x * 0.97, y * 0.97, 'rgba(40,30,20,.45)', 0.014);
          }
          P(g, top, null, 'rgba(40,30,20,.6)', 0.02);
          if (artVars.VAR !== 1) {
            foliage(
              g,
              [
                [-0.2, -0.2, 0.38],
                [0.25, -0.05, 0.3],
                [-0.05, 0.25, 0.28],
              ].slice(0, artVars.VAR === 3 ? 1 : 3),
              PAL.bush,
            );
          }
          if (artVars.VAR === 1)
            for (let i = 0; i < 3; i++)
              crow(g, (hx(i, sd + 3) - 0.5) * 0.8, (hx(i, sd + 4) - 0.5) * 0.6, hx(i, sd + 5) * TAU);
          if (artVars.VAR === 3) {
            g.save();
            g.translate(0.25, 0.2);
            g.rotate(0.3);
            RR(g, -0.4, -0.12, 0.8, 0.24, 0.02, '#b3ad9f', INK, 0.025);
            L(g, -0.1, -0.12, -0.1, 0.12, 'rgba(40,30,20,.5)', 0.012);
            L(g, 0.2, -0.12, 0.2, 0.12, 'rgba(40,30,20,.5)', 0.012);
            g.restore();
          }
        });
      },
    },
    statuehead: {
      name: 'Giant statue head',
      cat: 'Ships & water',
      w: 3,
      h: 3.2,
      nv: 4,
      noGen: 1,
      draw(g) {
        fixed(() => {
          const st = artVars.VAR === 3 ? '#8a9a88' : '#98a49c',
            dk = 'rgba(30,40,36,.55)';
          for (let i = 0; i < 11; i++) {
            const a = Math.PI + 0.15 + (i / 10) * (Math.PI - 0.3),
              r = 1.28;
            C(g, Math.cos(a) * r, -0.1 + Math.sin(a) * r * 0.95, 0.26, st, INK, 0.03);
            C(g, Math.cos(a) * r - 0.05, -0.15 + Math.sin(a) * r * 0.95, 0.12, null, dk, 0.015);
          }
          g.beginPath();
          g.ellipse(0, 0.15, 0.98, 1.32, 0, 0, TAU);
          g.fillStyle = mute(st);
          g.fill();
          g.strokeStyle = INK;
          g.lineWidth = 0.045;
          g.stroke();
          g.save();
          g.clip();
          const gr = g.createLinearGradient(-1, -1, 1, 1.4);
          gr.addColorStop(0, 'rgba(255,250,230,.25)');
          gr.addColorStop(1, 'rgba(20,30,40,.3)');
          g.fillStyle = gr;
          g.fillRect(-1.2, -1.3, 2.4, 2.9);
          g.restore();
          if (artVars.VAR === 0) {
            g.beginPath();
            g.ellipse(0, -0.35, 1.02, 0.5, 0, Math.PI * 1.05, Math.PI * 1.95);
            g.strokeStyle = INK;
            g.lineWidth = 0.13;
            g.stroke();
            g.strokeStyle = mute('#c9a33a');
            g.lineWidth = 0.09;
            g.stroke();
            for (let i = 0; i < 5; i++) {
              const a = Math.PI * 1.15 + i * 0.17 * Math.PI;
              C(g, Math.cos(a) * 1.02, -0.35 + Math.sin(a) * 0.5, 0.045, '#e8cf6a', INK, 0.01);
            }
          }
          for (const s of [-1, 1]) {
            g.beginPath();
            g.ellipse(s * 0.38, -0.05, 0.24, 0.1, s * 0.08, 0, TAU);
            g.fillStyle = 'rgba(60,70,66,.35)';
            g.fill();
            g.beginPath();
            g.ellipse(s * 0.38, -0.06, 0.22, 0.06, s * 0.08, 0, Math.PI);
            g.strokeStyle = INK;
            g.lineWidth = 0.03;
            g.stroke();
            g.beginPath();
            g.arc(s * 0.38, -0.26, 0.26, Math.PI * 1.2, Math.PI * 1.8);
            g.strokeStyle = dk;
            g.lineWidth = 0.03;
            g.stroke();
          }
          g.beginPath();
          g.moveTo(-0.04, -0.05);
          g.quadraticCurveTo(-0.12, 0.35, -0.14, 0.5);
          g.quadraticCurveTo(0, 0.6, 0.14, 0.5);
          g.strokeStyle = INK;
          g.lineWidth = 0.03;
          g.stroke();
          g.beginPath();
          g.moveTo(-0.3, 0.82);
          g.quadraticCurveTo(0, 0.74, 0.3, 0.82);
          g.quadraticCurveTo(0, 0.98, -0.3, 0.82);
          g.fillStyle = 'rgba(90,100,96,.5)';
          g.fill();
          g.strokeStyle = INK;
          g.lineWidth = 0.028;
          g.stroke();
          if (artVars.VAR === 0)
            for (const s of [-1, 1]) {
              L(g, s * 0.5, 0.2, s * 0.55, 0.55, 'rgba(80,160,190,.65)', 0.03);
            }
          for (let i = 0; i < (artVars.VAR === 2 ? 6 : 3); i++) {
            let x = (hx(i, 1540) - 0.5) * 1.2,
              y = (hx(i, 1541) - 0.5) * 1.6;
            g.strokeStyle = 'rgba(30,30,30,.6)';
            g.lineWidth = 0.018;
            g.beginPath();
            g.moveTo(x, y);
            for (let k = 0; k < 3; k++) {
              x += (hx(i + k, 1542) - 0.5) * 0.3;
              y += 0.12 + hx(i + k, 1543) * 0.1;
              g.lineTo(x, y);
            }
            g.stroke();
          }
          if (artVars.VAR === 1 || artVars.VAR === 3)
            for (let i = 0; i < (artVars.VAR === 3 ? 18 : 9); i++) {
              const a = hx(i, 1545) * TAU,
                d = 0.6 + hx(i, 1546) * 0.6;
              blob(
                g,
                Math.cos(a) * d * 0.9,
                Math.sin(a) * d * 1.1,
                0.08 + hx(i, 1547) * 0.1,
                1548 + i,
                'rgba(90,130,50,.8)',
              );
            }
          if (artVars.VAR === 3)
            foliage(
              g,
              [
                [-0.85, -0.9, 0.3],
                [0.9, 0.95, 0.26],
              ],
              PAL.bush,
            );
          if (artVars.VAR === 2) {
            blob(g, 0.75, 0.6, 0.5, 1550, '#27302c', INK, 0.03);
            for (let i = 0; i < 7; i++)
              rockShape(g, 1.0 + hx(i, 1551) * 0.4, 0.3 + hx(i, 1552) * 1, 0.08 + hx(i, 1553) * 0.08, 1554 + i, st);
          }
        });
      },
    },
    giantsword: {
      name: 'Giant sword',
      cat: 'Ships & water',
      w: 2,
      h: 5.4,
      nv: 3,
      noGen: 1,
      draw(g) {
        fixed(() => {
          const bl = artVars.VAR === 1 ? '#8a6a5a' : '#a8b0ac';
          g.save();
          const blade = (y0, y1, tip) => {
            const pts = tip
              ? [
                  [-0.3, y1],
                  [-0.3, y0 + 0.6],
                  [0, y0],
                  [0.3, y0 + 0.6],
                  [0.3, y1],
                ]
              : [
                  [-0.3, y1],
                  [-0.3, y0 + 0.1],
                  [-0.1, y0],
                  [0.05, y0 + 0.15],
                  [0.3, y0 + 0.05],
                  [0.3, y1],
                ];
            P(g, pts, bl, INK, 0.04);
            L(g, 0, y0 + 0.4, 0, y1 - 0.05, 'rgba(40,50,50,.5)', 0.03);
            L(g, -0.18, y0 + 0.6, -0.18, y1 - 0.1, 'rgba(255,255,255,.35)', 0.02);
          };
          if (artVars.VAR === 2) {
            blade(-0.3, 1.1, 0);
            g.save();
            g.translate(0.35, -1.6);
            g.rotate(0.35);
            blade(-1, 0.4, 1);
            g.restore();
            for (let i = 0; i < 6; i++)
              rockShape(g, (hx(i, 1560) - 0.5) * 0.6, -0.45 + hx(i, 1561) * 0.3, 0.05, 1562 + i, bl);
          } else blade(-2.6, 1.1, 1);
          for (let i = 0; i < (artVars.VAR === 1 ? 14 : 5); i++)
            blob(
              g,
              (hx(i, 1565) - 0.5) * 0.5,
              -2 + hx(i, 1566) * 3,
              0.04 + hx(i, 1567) * 0.05,
              1568 + i,
              artVars.VAR === 1 ? 'rgba(150,70,30,.7)' : 'rgba(255,255,255,.3)',
            );
          RR(g, -0.95, 1.1, 1.9, 0.24, 0.1, artVars.VAR === 1 ? '#6a4a30' : '#8a8a7a', INK, 0.035);
          for (const s of [-1, 1]) C(g, s * 0.95, 1.22, 0.14, '#c9a33a', INK, 0.02);
          RR(g, -0.13, 1.34, 0.26, 0.95, 0.05, '#5a3a2a', INK, 0.025);
          for (let y = 1.42; y < 2.25; y += 0.12) L(g, -0.12, y, 0.12, y + 0.06, 'rgba(30,20,10,.6)', 0.014);
          C(g, 0, 2.42, 0.2, '#c9a33a', INK, 0.025);
          C(g, 0, 2.42, 0.09, '#7a2431', INK, 0.012);
          g.restore();
        });
      },
    },
    seashells: {
      name: 'Starfish & coral',
      cat: 'Ships & water',
      nat: 1,
      w: 1,
      h: 1,
      nv: 4,
      noGen: 1,
      draw(g) {
        fixed(() => {
          const star = (x, y, r, c, a) => {
            const p = [];
            for (let i = 0; i < 10; i++) {
              const t = a + (i / 10) * TAU,
                rr = i % 2 ? r * 0.42 : r;
              p.push([x + Math.cos(t) * rr, y + Math.sin(t) * rr]);
            }
            P(g, p, c, INK, 0.015);
            C(g, x, y, r * 0.15, 'rgba(255,255,255,.4)');
          };
          const coral = (x, y, c) => {
            for (let i = 0; i < 5; i++) {
              const a = -Math.PI / 2 + (i - 2) * 0.5;
              L(g, x, y, x + Math.cos(a) * 0.2, y + Math.sin(a) * 0.22, c, 0.04);
              L(
                g,
                x + Math.cos(a) * 0.12,
                y + Math.sin(a) * 0.13,
                x + Math.cos(a + 0.4) * 0.25,
                y + Math.sin(a + 0.4) * 0.26,
                c,
                0.03,
              );
            }
          };
          const urchin = (x, y, r) => {
            for (let i = 0; i < 16; i++) {
              const a = (i / 16) * TAU;
              L(g, x, y, x + Math.cos(a) * r, y + Math.sin(a) * r, '#3a2030', 0.012);
            }
            C(g, x, y, r * 0.45, '#8a3a4a', INK, 0.012);
          };
          if (artVars.VAR === 0) {
            star(-0.1, -0.05, 0.22, '#e07a3a', 0.3);
            star(0.25, 0.25, 0.12, '#d0603a', 1);
          }
          if (artVars.VAR === 1) {
            coral(-0.15, 0.15, '#c8503a');
            coral(0.2, 0.05, '#e08060');
          }
          if (artVars.VAR === 2) {
            urchin(-0.15, -0.1, 0.16);
            urchin(0.2, 0.15, 0.13);
            urchin(-0.05, 0.28, 0.1);
          }
          if (artVars.VAR === 3) {
            star(-0.2, -0.15, 0.15, '#e07a3a', 0.5);
            coral(0.2, 0.1, '#c8503a');
            urchin(-0.15, 0.25, 0.1);
          }
        });
      },
    },
    /* ===== roofs ===== */
    roofslate: {
      name: 'Slate roof',
      cat: 'Buildings & town',
      roof: 1,
      w: 2,
      h: 2,
      sh: 'rect',
      nv: 4,
      noGen: 1,
      draw(g) {
        fixed(() => {
          roofFacet(
            g,
            [
              [-1, -1],
              [1, -1],
              [1, 0],
              [-1, 0],
            ],
            'slate',
            [0, -1],
            1,
          );
          roofFacet(
            g,
            [
              [-1, 0],
              [1, 0],
              [1, 1],
              [-1, 1],
            ],
            'slate',
            [0, 1],
            2,
          );
          ridge(
            g,
            [
              [-1, 0],
              [1, 0],
            ],
            'slate',
          );
          if (artVars.VAR === 1) chimneyAt(g, 0.55, -0.5, 0, 1);
          if (artVars.VAR === 2)
            for (let i = 0; i < 12; i++)
              blob(
                g,
                (hx(i, 1580) - 0.5) * 1.7,
                (hx(i, 1581) - 0.5) * 1.7,
                0.05 + hx(i, 1582) * 0.06,
                1583 + i,
                'rgba(95,130,50,.75)',
              );
          if (artVars.VAR === 3) {
            RR(g, -0.35, 0.25, 0.7, 0.55, 0.03, SLATE, INK, 0.025);
            P(
              g,
              [
                [-0.35, 0.25],
                [0, 0.05],
                [0.35, 0.25],
              ],
              '#4e5660',
              INK,
              0.02,
            );
            RR(g, -0.2, 0.42, 0.4, 0.3, 0.02, '#2a2620', INK, 0.015);
            L(g, 0, 0.42, 0, 0.72, '#8a6a44', 0.02);
          }
        });
      },
    },
    roofhip: {
      name: 'Hipped roof',
      cat: 'Buildings & town',
      roof: 1,
      w: 3,
      h: 2,
      sh: 'rect',
      nv: 6,
      noGen: 1,
      draw(g) {
        roofSet(
          g,
          [
            [
              [
                [-1.5, -1],
                [1.5, -1],
                [0.5, 0],
                [-0.5, 0],
              ],
              [0, -1],
            ],
            [
              [
                [-1.5, 1],
                [-0.5, 0],
                [0.5, 0],
                [1.5, 1],
              ],
              [0, 1],
            ],
            [
              [
                [-1.5, -1],
                [-0.5, 0],
                [-1.5, 1],
              ],
              [-1, 0],
            ],
            [
              [
                [1.5, -1],
                [1.5, 1],
                [0.5, 0],
              ],
              [1, 0],
            ],
          ],
          [
            [
              [-1.5, -1],
              [-0.5, 0],
              [0.5, 0],
              [1.5, -1],
            ],
            [
              [-1.5, 1],
              [-0.5, 0],
            ],
            [
              [0.5, 0],
              [1.5, 1],
            ],
          ],
          [[0.9, 0.45]],
        );
      },
    },
    roofl: {
      name: 'L-shaped roof',
      cat: 'Buildings & town',
      roof: 1,
      w: 3,
      h: 3,
      nv: 6,
      noGen: 1,
      draw(g) {
        roofSet(
          g,
          [
            [
              [
                [-1.5, -1.5],
                [1.5, -1.5],
                [0.8, -0.8],
                [-0.8, -0.8],
              ],
              [0, -1],
            ],
            [
              [
                [1.5, -1.5],
                [1.5, 1.5],
                [0.8, 0.8],
                [0.8, -0.8],
              ],
              [1, 0],
            ],
            [
              [
                [-1.5, -1.5],
                [-0.8, -0.8],
                [-1.5, -0.1],
              ],
              [-1, 0],
            ],
            [
              [
                [0.1, 1.5],
                [1.5, 1.5],
                [0.8, 0.8],
              ],
              [0, 1],
            ],
            [
              [
                [-1.5, -0.1],
                [-0.8, -0.8],
                [0.8, -0.8],
                [0.1, -0.1],
              ],
              [0, 1],
            ],
            [
              [
                [0.1, -0.1],
                [0.8, -0.8],
                [0.8, 0.8],
                [0.1, 1.5],
              ],
              [-1, 0],
            ],
          ],
          [
            [
              [-1.5, -1.5],
              [-0.8, -0.8],
              [0.8, -0.8],
              [0.8, 0.8],
              [0.1, 1.5],
            ],
            [
              [-1.5, -0.1],
              [-0.8, -0.8],
            ],
            [
              [0.8, 0.8],
              [1.5, 1.5],
            ],
            [
              [1.5, -1.5],
              [0.8, -0.8],
              [0.1, -0.1],
            ],
          ],
          [[-0.6, -1.1]],
        );
      },
    },
    rooft: {
      name: 'T-shaped roof',
      cat: 'Buildings & town',
      roof: 1,
      w: 4,
      h: 3,
      nv: 6,
      noGen: 1,
      draw(g) {
        roofSet(
          g,
          [
            [
              [
                [-2, -1.5],
                [2, -1.5],
                [1.3, -0.8],
                [-1.3, -0.8],
              ],
              [0, -1],
            ],
            [
              [
                [-2, -1.5],
                [-1.3, -0.8],
                [-2, -0.1],
              ],
              [-1, 0],
            ],
            [
              [
                [2, -1.5],
                [2, -0.1],
                [1.3, -0.8],
              ],
              [1, 0],
            ],
            [
              [
                [-2, -0.1],
                [-1.3, -0.8],
                [0, -0.8],
                [-0.7, -0.1],
              ],
              [0, 1],
            ],
            [
              [
                [0.7, -0.1],
                [0, -0.8],
                [1.3, -0.8],
                [2, -0.1],
              ],
              [0, 1],
            ],
            [
              [
                [-0.7, -0.1],
                [0, -0.8],
                [0, 0.8],
                [-0.7, 1.5],
              ],
              [-1, 0],
            ],
            [
              [
                [0.7, -0.1],
                [0.7, 1.5],
                [0, 0.8],
                [0, -0.8],
              ],
              [1, 0],
            ],
            [
              [
                [-0.7, 1.5],
                [0.7, 1.5],
                [0, 0.8],
              ],
              [0, 1],
            ],
          ],
          [
            [
              [-2, -1.5],
              [-1.3, -0.8],
              [1.3, -0.8],
              [2, -1.5],
            ],
            [
              [-2, -0.1],
              [-1.3, -0.8],
            ],
            [
              [2, -0.1],
              [1.3, -0.8],
            ],
            [
              [0, -0.8],
              [0, 0.8],
            ],
            [
              [-0.7, -0.1],
              [0, -0.8],
              [0.7, -0.1],
            ],
            [
              [-0.7, 1.5],
              [0, 0.8],
              [0.7, 1.5],
            ],
          ],
          [[1.4, -1.15]],
        );
      },
    },
    roofcone: {
      name: 'Cone roof',
      cat: 'Buildings & town',
      roof: 1,
      w: 2,
      h: 2,
      nv: 4,
      noGen: 1,
      draw(g) {
        coneRoof(g, 0.98, ['slate', 'shingle', 'thatch', 'shake'][artVars.VAR], 1590);
      },
    },
    chimney: {
      name: 'Chimney',
      cat: 'Buildings & town',
      roof: 1,
      w: 0.6,
      h: 0.6,
      nv: 3,
      noGen: 1,
      draw(g) {
        fixed(() => {
          g.save();
          g.scale(1.6, 1.6);
          chimneyAt(g, 0, 0, artVars.VAR === 1, artVars.VAR === 2);
          g.restore();
        });
      },
    },
  });
}
