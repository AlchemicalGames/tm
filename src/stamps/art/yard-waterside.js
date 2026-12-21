// Stamp art: yard and water's edge (tall grass, saplings, river rocks, coops, veg patches).
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import { artVars } from '../kit/art-vars.js';
import { TAU } from '../../terrain/art/texture-kit.js';
import { C, INK, INK_RGB, L, P, PAL, RR, foliage, mute, treeClumps } from '../kit/draw.js';
import { STAMPS, hx, rockShape } from './core-set.js';
import { fixed } from './cabin-town.js';
import { ROPE, blob } from './wear-details.js';

/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  Object.assign(STAMPS, {
    tallgrass: {
      name: 'Tall grass',
      cat: 'Trees & plants',
      nat: 1,
      noOutline: 1,
      w: 1,
      h: 1,
      sh: 'none',
      nv: 3,
      draw(g) {
        g.lineCap = 'round';
        const cl = [
          [0, 0],
          [-0.2, 0.15],
          [0.2, 0.1],
          [0.05, -0.22],
        ].slice(0, 2 + artVars.VAR);
        for (const [cx, cy] of cl)
          for (let i = 0; i < 16; i++) {
            const a = -Math.PI / 2 + (hx((i + cx * 50) | 0, 840) - 0.5) * 2.6,
              l = 0.18 + hx(i, (841 + cy * 50) | 0) * 0.18,
              bx = cx + (hx(i, 842) - 0.5) * 0.05,
              by = cy + 0.05,
              ex = bx + Math.cos(a) * l,
              ey = by + Math.sin(a) * l;
            g.beginPath();
            g.moveTo(bx, by);
            g.quadraticCurveTo(bx + Math.cos(a) * l * 0.5 + 0.03, by + Math.sin(a) * l * 0.5, ex, ey);
            g.strokeStyle = `rgba(${INK_RGB},.7)`;
            g.lineWidth = 0.03;
            g.stroke();
            g.strokeStyle = mute(['#9ac456', '#b0cc62', '#86b048'][i % 3]);
            g.lineWidth = 0.018;
            g.stroke();
          }
      },
    },
    sapling: {
      name: 'Young sapling',
      cat: 'Trees & plants',
      nat: 1,
      w: 1,
      h: 1,
      nv: 5,
      draw(g) {
        foliage(g, treeClumps(0.34, 4, 31, 0.42), PAL.bush);
      },
    },
    leaningtree: {
      name: 'Leaning tree',
      cat: 'Trees & plants',
      nat: 1,
      w: 2.4,
      h: 2,
      nv: 5,
      draw(g) {
        L(g, -1, 0.75, -0.05, 0.05, INK, 0.17);
        L(g, -1, 0.75, -0.05, 0.05, '#6b4a2b', 0.12);
        L(g, -0.9, 0.68, -0.2, 0.18, 'rgba(255,235,190,.25)', 0.03);
        for (const [x, y, a] of [
          [-1, 0.75, 2.2],
          [-1, 0.75, 1.4],
          [-1, 0.75, 3],
        ])
          L(g, x, y, x + Math.cos(a) * 0.22, y + Math.sin(a) * 0.22, '#5a3d22', 0.05);
        g.save();
        g.translate(0.35, -0.2);
        foliage(g, treeClumps(0.72, 6, 33, 0.5), PAL.oak);
        g.restore();
      },
    },
    hollowtree: {
      name: 'Hollow tree',
      cat: 'Trees & plants',
      nat: 1,
      w: 2,
      h: 2,
      nv: 4,
      draw(g) {
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU + 0.3;
          L(g, Math.cos(a) * 0.4, Math.sin(a) * 0.4, Math.cos(a) * 0.75, Math.sin(a) * 0.75, '#5a3d22', 0.1);
        }
        const pts = [];
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * TAU,
            r = 0.55 * (i % 3 ? 1 : 0.86) * (0.92 + hx(i, 850) * 0.12);
          pts.push([Math.cos(a) * r, Math.sin(a) * r]);
        }
        P(g, pts, '#6b4a2b', '#2e1d0e', 0.04);
        for (let i = 0; i < 14; i++) {
          const a = hx(i, 851) * TAU;
          L(g, Math.cos(a) * 0.4, Math.sin(a) * 0.4, Math.cos(a) * 0.52, Math.sin(a) * 0.52, 'rgba(40,25,10,.5)', 0.012);
        }
        C(g, 0, 0, 0.34, '#1a120c', '#2e1d0e', 0.02);
        C(g, 0.05, 0.05, 0.24, '#0d0805');
        if (artVars.VAR === 1) {
          const b = [];
          for (let i = 0; i < 5; i++) {
            const a = (i / 5) * TAU + 0.5;
            b.push([Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0.22]);
          }
          fixed(() => foliage(g, b, PAL.oak));
        }
        if (artVars.VAR === 2) {
          for (let i = 0; i < 5; i++) C(g, Math.cos(i) * 0.5, Math.sin(i) * 0.5, 0.07, '#c8b48a', '#4a3a22', 0.012);
          for (let i = 0; i < 8; i++) C(g, Math.cos(i * 0.8) * 0.45, Math.sin(i * 0.8) * 0.45, 0.05, '#6f8a3a');
        }
        if (artVars.VAR === 3) {
          fixed(() => {
            for (const x of [-0.06, 0.06]) {
              C(g, x, -0.02, 0.035, '#f2d14b');
              C(g, x, -0.02, 0.015, '#151515');
            }
          });
        }
      },
    },
    riverrock: {
      name: 'River rock',
      cat: 'Rocks & caves',
      nat: 1,
      w: 1.2,
      h: 1.2,
      sh: 'none',
      nv: 4,
      noGen: 1,
      draw(g) {
        /* v34: water-worn oval stones. The old static white rings + foam dots are gone (the animated water ripple stamp does that now). */
        const SETS = [
          [[0, 0, 0.44, 0.29, 0.35, 0]],
          [
            [-0.1, 0.06, 0.38, 0.25, 0.45, 1],
            [0.27, -0.15, 0.19, 0.13, -0.6, 2],
          ],
          [[0, 0, 0.5, 0.21, 0.12, 3]],
          [
            [-0.17, 0.08, 0.25, 0.17, 0.7, 4],
            [0.2, 0.12, 0.21, 0.14, -0.35, 5],
            [0.03, -0.22, 0.17, 0.12, 1.15, 6],
          ],
        ][artVars.VAR];
        const COLS = ['#8f8a80', '#7c878a', '#9a9083', '#86807a'];
        const ov = (x, y, rx, ry, rot, k, sc) => {
          const n = 30,
            p1 = hx(k, 871) * TAU,
            p2 = hx(k, 872) * TAU,
            c = Math.cos(rot),
            s = Math.sin(rot),
            pts = [];
          for (let i = 0; i < n; i++) {
            const t = (i / n) * TAU,
              r = sc * (1 + 0.045 * Math.sin(2 * t + p1) + 0.025 * Math.sin(3 * t + p2)),
              u = Math.cos(t) * rx * r,
              v = Math.sin(t) * ry * r;
            pts.push([x + u * c - v * s, y + u * s + v * c]);
          }
          return pts;
        };
        // plain smooth fill (no ink, no paper texture) for washes, sheen and algae
        const F = (pts, f) => {
          g.beginPath();
          const m = pts.length;
          for (let i = 0; i < m; i++) {
            const [a, b] = pts[i],
              [c, d] = pts[(i + 1) % m],
              mx = (a + c) / 2,
              my = (b + d) / 2;
            if (!i) {
              const [pa, pb] = pts[m - 1];
              g.moveTo((pa + a) / 2, (pb + b) / 2);
            }
            g.quadraticCurveTo(a, b, mx, my);
          }
          g.closePath();
          g.fillStyle = f;
          g.fill();
        };
        for (const [x, y, rx, ry, rot, k] of SETS) {
          const col = COLS[(artVars.VAR + k) % 4];
          P(g, ov(x, y, rx, ry, rot, k, 1), col, '#34322e', Math.max(0.016, ry * 0.09));
          // shaded underside, lit top, wet sheen
          F(ov(x + rx * 0.08, y + ry * 0.14, rx * 0.88, ry * 0.8, rot, k, 1), 'rgba(20,22,26,.16)');
          F(ov(x - rx * 0.1, y - ry * 0.14, rx * 0.72, ry * 0.62, rot, k, 1), 'rgba(255,255,255,.08)');
          F(ov(x - rx * 0.26, y - ry * 0.32, rx * 0.36, ry * 0.24, rot, k, 1), 'rgba(255,255,255,.18)');
          F(ov(x - rx * 0.36, y - ry * 0.42, rx * 0.11, ry * 0.08, rot, k, 1), 'rgba(255,255,255,.5)');
          // quartz vein on some stones, algae at the waterline on others
          const c = Math.cos(rot),
            s = Math.sin(rot),
            q = (u, v) => [x + u * c - v * s, y + u * s + v * c];
          if (hx(k, 873) > 0.45) {
            const a = q(-rx * 0.55, ry * (hx(k, 874) - 0.5) * 0.8),
              b = q(rx * 0.15, -ry * 0.2),
              d = q(rx * 0.6, ry * (hx(k, 875) - 0.5) * 0.8);
            g.beginPath();
            g.moveTo(...a);
            g.quadraticCurveTo(...b, ...d);
            g.strokeStyle = 'rgba(235,232,222,.32)';
            g.lineWidth = Math.max(0.012, ry * 0.07);
            g.lineCap = 'round';
            g.stroke();
          }
          if (artVars.VAR === 1 || artVars.VAR === 3 || hx(k, 876) > 0.7) {
            for (let m = 0; m < 3; m++) {
              const t = (0.15 + m * 0.13 + hx(k * 3 + m, 877) * 0.06) * TAU,
                [ax, ay] = q(Math.cos(t) * rx * 0.86, Math.sin(t) * ry * 0.86);
              const ar = ry * (0.12 + hx(m, 878 + k) * 0.07);
              F(ov(ax, ay, ar * 1.4, ar, t, k + m, 1), 'rgba(78,108,52,.45)');
            }
          }
        }
        // a couple of small rounded pebbles beside the stone
        for (let i = 0; i < 1 + (artVars.VAR & 1); i++) {
          const a = hx(i, 880) * TAU,
            d = 0.53 + hx(i, 881) * 0.04,
            px = Math.cos(a) * d,
            py = Math.sin(a) * d * 0.85,
            r = 0.04 + hx(i, 882) * 0.03;
          const pp = ov(px, py, r * 1.3, r, a, i + 9, 1);
          F(pp, COLS[(i + artVars.VAR + 1) % 4]);
          g.strokeStyle = 'rgba(52,50,46,.85)';
          g.lineWidth = 0.01;
          g.stroke();
          F(ov(px - r * 0.4, py - r * 0.35, r * 0.4, r * 0.25, a, i, 1), 'rgba(255,255,255,.35)');
        }
      },
    },
    sunkenlog: {
      name: 'Sunken log',
      cat: 'Trees & plants',
      nat: 1,
      w: 2.2,
      h: 0.6,
      sh: 'none',
      nv: 3,
      draw(g) {
        RR(g, -1, -0.2, 2, 0.4, 0.2, '#5a4028', '#2e1d0e', 0.04);
        for (const [x, y, l] of [
          [-0.7, -0.08, 0.4],
          [-0.2, 0.06, 0.5],
          [0.3, -0.1, 0.35],
        ])
          L(g, x, y, x + l, y, 'rgba(0,0,0,.3)', 0.025);
        C(g, -0.88, 0, 0.16, '#9a7a4a', '#4a3018', 0.025);
        g.fillStyle = 'rgba(95,156,184,.6)';
        g.fillRect(0.05, -0.3, 1.05, 0.6);
        for (let i = 0; i < 4; i++) {
          g.beginPath();
          g.arc(0.05, 0, 0.25 + i * 0.12, -1.2, 1.2);
          g.strokeStyle = `rgba(255,255,255,${0.5 - i * 0.1})`;
          g.lineWidth = 0.014;
          g.stroke();
        }
        if (artVars.VAR === 1)
          for (let i = 0; i < 8; i++) C(g, -0.8 + hx(i, 880) * 0.8, (hx(i, 881) - 0.5) * 0.25, 0.04, '#6f8a3a');
        if (artVars.VAR === 2)
          P(
            g,
            [
              [0.04, -0.2],
              [0.15, -0.05],
              [0.05, 0.05],
              [0.14, 0.2],
              [0.04, 0.2],
            ],
            '#3a2a18',
          );
      },
    },
    cattails: {
      name: 'Cattails',
      cat: 'Trees & plants',
      nat: 1,
      w: 1,
      h: 1,
      sh: 'none',
      nv: 3,
      draw(g) {
        const n = 10 + artVars.VAR * 4;
        for (let i = 0; i < n; i++) {
          const a = hx(i, 890) * TAU,
            l = 0.25 + hx(i, 891) * 0.22,
            ex = Math.cos(a) * l,
            ey = Math.sin(a) * l;
          L(g, 0, 0, ex, ey, '#6f8f3a', 0.022);
          if (i % 2) {
            g.save();
            g.translate(ex * 0.8, ey * 0.8);
            g.rotate(a);
            RR(g, -0.07, -0.025, 0.14, 0.05, 0.025, '#6a4024', INK, 0.01);
            g.restore();
          } else L(g, 0, 0, Math.cos(a + 0.3) * l * 1.1, Math.sin(a + 0.3) * l * 1.1, '#86a046', 0.015);
        }
        C(g, 0, 0, 0.05, '#4e6a2a');
      },
    },
    /* ----- Yard & farm ----- */
    washingline: {
      name: 'Washing line',
      cat: 'Yard & farm',
      w: 3,
      h: 0.6,
      sh: 'none',
      nv: 4,
      noGen: 1,
      draw(g) {
        for (const x of [-1.4, 1.4]) {
          C(g, x, 0, 0.07, '#6b4524', INK, 0.015);
        }
        L(g, -1.4, 0, 1.4, 0, ROPE, 0.012);
        fixed(() => {
          const pal = [
            ['#efe6d0', '#2f4a7a', '#7a2431', '#e8e2d0'],
            ['#c9a234', '#efe6d0', '#3d6a3a', '#8a8478'],
            ['#efe6d0', '#efe6d0', '#a8452a', '#5a3a6b'],
            ['#7a2431', '#2f4a7a', '#efe6d0', '#3d6a3a'],
          ][artVars.VAR];
          let x = -1.15;
          for (let i = 0; i < 5; i++) {
            const w = 0.25 + hx(i, 900) * 0.2;
            RR(g, x, -0.03, w, 0.22 + hx(i, 901) * 0.1, 0.03, pal[i % 4], INK, 0.012);
            L(g, x + 0.03, -0.02, x + 0.03, 0.02, '#8a6238', 0.02);
            x += w + 0.12;
          }
        });
      },
    },
    coop: {
      name: 'Chicken coop',
      cat: 'Yard & farm',
      w: 2,
      h: 1.6,
      sh: 'rect',
      nv: 3,
      noGen: 1,
      draw(g) {
        const c = artVars.VAR === 2 ? '#7a7468' : '#7a5530';
        RR(g, -0.6, 0.35, 1.2, 0.4, 0.04, '#c8b080', INK, 0.02);
        for (let i = 0; i < 5; i++) L(g, -0.5 + i * 0.25, 0.4, -0.5 + i * 0.25, 0.7, 'rgba(90,70,40,.5)', 0.012);
        RR(g, -0.95, -0.75, 1.9, 1.1, 0.03, c, INK, 0.04);
        L(g, -0.95, -0.2, 0.95, -0.2, '#3a240f', 0.04);
        for (let x = -0.8; x < 0.95; x += 0.2) {
          L(g, x, -0.73, x, -0.22, 'rgba(40,22,8,.4)', 0.012);
          L(g, x, -0.18, x, 0.33, 'rgba(40,22,8,.4)', 0.012);
        }
        if (artVars.VAR === 1)
          fixed(() => {
            for (const x of [-0.2, 0, 0.2]) C(g, x, 0.55, 0.045, '#f4ecd8', INK, 0.008);
          });
        if (artVars.VAR === 2) {
          P(
            g,
            [
              [0.3, -0.1],
              [0.6, -0.12],
              [0.55, 0.2],
            ],
            '#1a1210',
          );
          rockShape(g, 0.7, 0.6, 0.05, 905, '#a8a296');
        }
      },
    },
    chickens: {
      name: 'Chicken feed',
      cat: 'Yard & farm',
      nat: 1,
      w: 1,
      h: 1,
      sh: 'none',
      noOutline: 1,
      nv: 4,
      vn: ['Scattered grain', 'Wooden trough', 'Feed pan', 'Tipped feed sack'],
      noGen: 1,
      draw(g) {
        fixed(() => {
          const grain = (n, cx, cy, rx, ry, sd) => {
            for (let i = 0; i < n; i++) {
              const a = hx(i, sd) * TAU,
                d = Math.pow(hx(i, sd + 1), 0.7),
                x = cx + Math.cos(a) * rx * d,
                y = cy + Math.sin(a) * ry * d,
                c = ['#e8c058', '#d8a840', '#f0d888', '#c89038', '#b8a070'][i % 5];
              g.save();
              g.translate(x, y);
              g.rotate(hx(i, sd + 2) * TAU);
              g.beginPath();
              g.ellipse(0, 0, 0.018, 0.011, 0, 0, TAU);
              g.fillStyle = c;
              g.fill();
              g.restore();
            }
          };
          const scratch = (cx, cy, r, sd) => {
            g.beginPath();
            g.ellipse(cx, cy, r, r * 0.8, 0, 0, TAU);
            g.fillStyle = 'rgba(110,80,48,.28)';
            g.fill();
            g.strokeStyle = 'rgba(70,48,28,.35)';
            g.lineWidth = 0.012;
            g.lineCap = 'round';
            for (let i = 0; i < 7; i++) {
              const x = cx + (hx(i, sd) - 0.5) * r * 1.4,
                y = cy + (hx(i, sd + 5) - 0.5) * r * 1.2,
                a = hx(i, sd + 9) * TAU;
              for (let k = -1; k <= 1; k++) {
                g.beginPath();
                g.moveTo(x, y);
                g.lineTo(x + Math.cos(a + k * 0.45) * 0.06, y + Math.sin(a + k * 0.45) * 0.06);
                g.stroke();
              }
            }
          };
          if (artVars.VAR === 0) {
            scratch(0, 0, 0.42, 2100);
            grain(70, 0, 0, 0.42, 0.36, 2110);
            for (let i = 0; i < 5; i++)
              L(
                g,
                (hx(i, 2120) - 0.5) * 0.6,
                (hx(i, 2121) - 0.5) * 0.5,
                (hx(i, 2120) - 0.5) * 0.6 + 0.05,
                (hx(i, 2121) - 0.5) * 0.5 + 0.03,
                '#c8a868',
                0.012,
              );
          } else if (artVars.VAR === 1) {
            scratch(0, 0.05, 0.45, 2130);
            grain(40, 0, 0.05, 0.48, 0.4, 2140);
            RR(g, -0.38, -0.13, 0.76, 0.26, 0.05, '#8a6238', INK, 0.025);
            RR(g, -0.32, -0.08, 0.64, 0.16, 0.03, '#5a3c20', null, 0);
            grain(45, 0, 0, 0.3, 0.06, 2150);
            L(g, -0.38, -0.13, -0.38, 0.13, '#5a3a1e', 0.02);
            L(g, 0.38, -0.13, 0.38, 0.13, '#5a3a1e', 0.02);
          } else if (artVars.VAR === 2) {
            scratch(0.05, 0.05, 0.4, 2160);
            grain(35, 0.05, 0.05, 0.42, 0.38, 2170);
            C(g, 0, 0, 0.2, '#9aa0a6', INK, 0.025);
            C(g, 0, 0, 0.16, '#7a8086', null, 0);
            grain(40, 0, 0, 0.14, 0.14, 2180);
            g.strokeStyle = 'rgba(255,255,255,.35)';
            g.lineWidth = 0.015;
            g.beginPath();
            g.arc(0, 0, 0.18, 3.6, 4.6);
            g.stroke();
          } else {
            scratch(0.1, 0.1, 0.42, 2190);
            g.save();
            g.beginPath();
            g.moveTo(-0.12, -0.08);
            g.quadraticCurveTo(0.15, 0.0, 0.4, 0.2);
            g.quadraticCurveTo(0.15, 0.38, -0.05, 0.12);
            g.closePath();
            g.fillStyle = 'rgba(232,192,88,.5)';
            g.fill();
            g.restore();
            grain(80, 0.16, 0.14, 0.3, 0.22, 2200);
            g.save();
            g.translate(-0.18, -0.16);
            g.rotate(-0.6);
            RR(g, -0.2, -0.13, 0.4, 0.26, 0.1, '#b8a078', INK, 0.025);
            L(g, 0.1, -0.12, 0.1, 0.12, '#8a7450', 0.015);
            for (let i = 0; i < 4; i++) L(g, -0.16 + i * 0.07, -0.1, -0.16 + i * 0.07, 0.1, 'rgba(120,100,70,.4)', 0.008);
            g.restore();
          }
        });
      },
    },
  });
  Object.assign(STAMPS, {
    vegpatch: {
      name: 'Vegetable patch',
      cat: 'Yard & farm',
      w: 2,
      h: 2,
      sh: 'none',
      nv: 4,
      noGen: 1,
      draw(g) {
        RR(g, -0.92, -0.92, 1.84, 1.84, 0.06, '#6a5236', INK, 0.03);
        fixed(() => {
          for (let r = 0; r < 5; r++) {
            const y = -0.72 + r * 0.36;
            g.fillStyle = 'rgba(40,28,16,.35)';
            g.fillRect(-0.86, y + 0.1, 1.72, 0.06);
            for (let i = 0; i < 6; i++) {
              const x = -0.72 + i * 0.29 + (hx(i + r * 7, 910) - 0.5) * 0.04,
                k = artVars.VAR === 2 ? (r + i) % 2 : artVars.VAR;
              if (artVars.VAR === 3) continue;
              if (k === 0) {
                C(g, x, y, 0.1, '#6f9a3c', INK, 0.012);
                C(g, x, y, 0.05, '#a8c86a');
              } else {
                for (let j = 0; j < 5; j++) L(g, x, y + 0.05, x + (j - 2) * 0.03, y - 0.08, '#6f9a3c', 0.012);
                C(g, x, y + 0.06, 0.02, '#d8742a');
              }
            }
          }
          if (artVars.VAR === 3)
            for (let i = 0; i < 20; i++)
              C(g, (hx(i, 911) - 0.5) * 1.6, (hx(i, 912) - 0.5) * 1.6, 0.02, 'rgba(40,28,16,.5)');
        });
        if (artVars.VAR === 2) {
          L(g, 0, -0.3, 0, 0.3, '#6b4524', 0.05);
          L(g, -0.3, -0.12, 0.3, -0.12, '#6b4524', 0.04);
          fixed(() => {
            C(g, 0, -0.3, 0.12, '#c8a050', INK, 0.015);
            C(g, 0, -0.3, 0.06, '#8a6a2a');
          });
          RR(g, -0.12, -0.1, 0.24, 0.3, 0.04, '#5a6a8a', INK, 0.015);
        }
      },
    },
    rainbarrel: {
      name: 'Rain barrel',
      cat: 'Yard & farm',
      w: 1,
      h: 1,
      nv: 3,
      noGen: 1,
      draw(g) {
        if (artVars.VAR === 2) fixed(() => blob(g, 0.15, 0.2, 0.45, 920, 'rgba(95,156,184,.45)'));
        RR(g, -0.08, -0.5, 0.16, 0.3, 0.02, '#6a6e76', INK, 0.015);
        C(g, 0, 0, 0.4, '#8a5a2c', '#2f1c0c', 0.04);
        C(g, 0, 0, 0.34, null, '#4b4b4b', 0.04);
        if (artVars.VAR === 1) {
          C(g, 0, 0, 0.3, '#9b6a38', '#5b3a1a', 0.02);
          for (const x of [-0.1, 0, 0.1]) L(g, x, -0.28, x, 0.28, 'rgba(60,35,15,.5)', 0.012);
          C(g, 0, 0, 0.04, '#3a3a3e');
        } else
          fixed(() => {
            C(g, 0, 0, 0.3, '#5f9cb8');
            C(g, 0, -0.22, 0.05, null, 'rgba(255,255,255,.6)', 0.008);
            C(g, 0, -0.22, 0.1, null, 'rgba(255,255,255,.35)', 0.008);
          });
      },
    },
    cartwheel: {
      name: 'Broken cart wheel',
      cat: 'Yard & farm',
      nat: 1,
      w: 1.2,
      h: 1.2,
      sh: 'none',
      nv: 3,
      noGen: 1,
      draw(g) {
        if (artVars.VAR === 2) fixed(() => blob(g, 0, 0.1, 0.5, 930, 'rgba(98,82,58,.55)'));
        const gap = artVars.VAR === 1;
        g.beginPath();
        g.arc(0, 0, 0.48, gap ? 0.9 : 0, gap ? TAU - 0.2 : TAU);
        g.strokeStyle = INK;
        g.lineWidth = 0.12;
        g.stroke();
        g.strokeStyle = mute('#7a5532');
        g.lineWidth = 0.08;
        g.stroke();
        for (let i = 0; i < 10; i++) {
          if (gap && (i === 1 || i === 2 || i === 6)) continue;
          const a = (i / 10) * TAU;
          L(g, Math.cos(a) * 0.1, Math.sin(a) * 0.1, Math.cos(a) * 0.44, Math.sin(a) * 0.44, '#6b4a2b', 0.04);
        }
        C(g, 0, 0, 0.12, '#5a3d22', INK, 0.025);
        C(g, 0, 0, 0.05, '#3a3a3e');
        if (gap) L(g, 0.2, 0.32, 0.38, 0.6, '#6b4a2b', 0.04);
        if (artVars.VAR === 2)
          for (let i = 0; i < 8; i++) {
            const a = hx(i, 931) * TAU;
            L(
              g,
              Math.cos(a) * 0.42,
              Math.sin(a) * 0.42,
              Math.cos(a) * 0.42 + 0.02,
              Math.sin(a) * 0.42 - 0.12,
              '#6f8f3a',
              0.018,
            );
          }
      },
    },
  });
}
