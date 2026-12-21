// Stamp art: sticks and logs, rocks, stepping stones, pavers and crop rows.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import { artVars } from '../kit/art-vars.js';
import { TAU } from '../../terrain/art/texture-kit.js';
import { C, INK, INK_RGB, L, P, PAL, RR, foliage, mute } from '../kit/draw.js';
import { STAMPS, hx, rockShape } from './core-set.js';
import { fixed } from './cabin-town.js';
import { ROPE, blob, leaf, twig } from './wear-details.js';
import { blades } from './foliage-farm.js';

/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  Object.assign(STAMPS, {
    sticks: {
      name: 'Fallen sticks',
      cat: 'Trees & plants',
      nat: 1,
      sh: 'none',
      w: 1,
      h: 1,
      nv: 4,
      draw(g) {
        if (artVars.VAR === 3) {
          for (let i = 0; i < 7; i++) L(g, -0.32, -0.13 + i * 0.042, 0.32, -0.15 + i * 0.046, '#7a5a3a', 0.035);
          for (const x of [-0.1, 0.12]) L(g, x, -0.2, x, 0.2, ROPE, 0.03);
          return;
        }
        const n = artVars.VAR === 1 ? 12 : 6,
          k = artVars.VAR === 1 ? 0.3 : 0.55;
        for (let i = 0; i < n; i++) {
          const cx = (hx(i, 780) - 0.5) * k,
            cy = (hx(i, 781) - 0.5) * k,
            a = hx(i, 782) * TAU,
            l = 0.26 + hx(i, 783) * 0.3,
            x0 = cx - (Math.cos(a) * l) / 2,
            y0 = cy - (Math.sin(a) * l) / 2,
            ex = x0 + Math.cos(a) * l,
            ey = y0 + Math.sin(a) * l;
          L(g, x0, y0, ex, ey, '#8a6a48', 0.032);
          const t = 0.4 + hx(i, 787) * 0.3,
            sa = a + (hx(i, 788) < 0.5 ? 0.7 : -0.7);
          L(
            g,
            x0 + (ex - x0) * t,
            y0 + (ey - y0) * t,
            x0 + (ex - x0) * t + Math.cos(sa) * l * 0.3,
            y0 + (ey - y0) * t + Math.sin(sa) * l * 0.3,
            '#8a6a48',
            0.02,
          );
          C(g, ex, ey, 0.018, '#c8a878');
        }
        if (artVars.VAR === 2)
          fixed(() => {
            for (let i = 0; i < 7; i++)
              leaf(
                g,
                (hx(i, 784) - 0.5) * 0.7,
                (hx(i, 785) - 0.5) * 0.7,
                hx(i, 786) * TAU,
                0.06,
                ['#a86a32', '#c8902a', '#8e5a2a', '#7a8a3a'][i % 4],
              );
          });
      },
    },
    branch: {
      name: 'Fallen branch',
      cat: 'Trees & plants',
      nat: 1,
      w: 2,
      h: 0.9,
      nv: 3,
      draw(g) {
        L(g, -0.9, 0.05, 0.85, -0.05, INK, 0.11);
        L(g, -0.9, 0.05, 0.85, -0.05, '#6b4a2b', 0.08);
        const sub = [
            [-0.45, 0.03, -0.6, 0.3],
            [-0.15, 0.01, 0.65, 0.3],
            [0.15, -0.01, -0.55, 0.32],
            [0.4, -0.02, 0.6, 0.28],
            [0.65, -0.04, -0.4, 0.2],
          ],
          ends = [];
        for (const [x, y, a, l] of sub) {
          const ex = x + Math.cos(a) * l,
            ey = y + Math.sin(a) * l;
          L(g, x, y, ex, ey, '#6a5440', 0.04);
          twig(g, (x + ex) / 2, (y + ey) / 2, a + 0.6, l * 0.5);
          ends.push([ex, ey, 0.11 + hx(ends.length, 790) * 0.05]);
        }
        if (artVars.VAR === 0) foliage(g, ends, PAL.oak);
        if (artVars.VAR === 2) {
          P(
            g,
            [
              [-0.92, -0.02],
              [-1, 0.03],
              [-0.9, 0.06],
              [-0.96, 0.11],
              [-0.86, 0.1],
            ],
            '#c8b08a',
            '#3a2a1a',
            0.012,
          );
          fixed(() => {
            for (let i = 0; i < 8; i++) C(g, -0.7 + hx(i, 791) * 1.3, (hx(i, 792) - 0.5) * 0.08, 0.035, '#6f8a3a');
          });
        }
      },
    },
    bigstump: {
      name: 'Big stump',
      cat: 'Trees & plants',
      nat: 1,
      w: 1.5,
      h: 1.5,
      nv: 4,
      draw(g) {
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * TAU + 0.3 + hx(i, 793) * 0.3,
            l = 0.55 + hx(i, 794) * 0.15;
          L(g, Math.cos(a) * 0.3, Math.sin(a) * 0.3, Math.cos(a) * l, Math.sin(a) * l, INK, 0.12);
          L(g, Math.cos(a) * 0.3, Math.sin(a) * 0.3, Math.cos(a) * l, Math.sin(a) * l, '#6a4a2e', 0.08);
        }
        const pts = [];
        for (let i = 0; i < 20; i++) {
          const a = (i / 20) * TAU,
            r = 0.44 * (0.92 + hx(i, 795) * 0.12);
          pts.push([Math.cos(a) * r, Math.sin(a) * r]);
        }
        P(g, pts, '#6b4a2b', '#2e1d0e', 0.045);
        if (artVars.VAR === 1) {
          C(g, 0, 0, 0.34, '#3a2a1a');
          C(g, 0.03, 0.03, 0.22, '#1a120c');
          fixed(() => {
            for (let i = 0; i < 12; i++) {
              const a = hx(i, 796) * TAU;
              C(g, Math.cos(a) * 0.38, Math.sin(a) * 0.38, 0.05, '#6f8a3a');
            }
          });
          return;
        }
        C(g, 0, 0, 0.36, '#c49a64');
        for (const r of [0.29, 0.22, 0.15, 0.08]) C(g, 0, 0, r, null, 'rgba(110,70,30,.55)', 0.012);
        L(g, 0, 0, 0.3, 0.12, 'rgba(60,35,15,.6)', 0.014);
        if (artVars.VAR === 2) {
          g.save();
          g.rotate(-0.5);
          RR(g, -0.025, -0.62, 0.05, 0.6, 0.02, '#8a6238', INK, 0.012);
          P(
            g,
            [
              [-0.13, -0.06],
              [0.13, -0.06],
              [0.11, 0.05],
              [-0.11, 0.05],
            ],
            '#9aa0a6',
            INK,
            0.012,
          );
          g.restore();
        }
        if (artVars.VAR === 3)
          fixed(() => {
            for (const [a, s] of [
              [0.4, 1],
              [1.2, 0.8],
              [2.2, 0.9],
              [4, 0.7],
            ]) {
              g.save();
              g.translate(Math.cos(a) * 0.42, Math.sin(a) * 0.42);
              g.rotate(a - Math.PI / 2);
              g.beginPath();
              g.ellipse(0, 0, 0.12 * s, 0.07 * s, 0, 0, Math.PI);
              g.closePath();
              g.fillStyle = mute('#d8a050');
              g.fill();
              g.strokeStyle = INK;
              g.lineWidth = 0.012;
              g.stroke();
              g.restore();
            }
          });
      },
    },
    logs: {
      name: 'Cut logs',
      cat: 'Trees & plants',
      nat: 1,
      w: 1.6,
      h: 1,
      nv: 3,
      draw(g) {
        const set =
          artVars.VAR === 1
            ? [
                [-0.1, -0.2],
                [0.05, 0.2],
              ]
            : [
                [-0.1, -0.26],
                [0.1, 0],
                [-0.05, 0.26],
              ];
        for (const [x, y] of set) {
          RR(g, x - 0.6, y - 0.13, 1.12, 0.26, 0.13, '#6b4a2b', '#2e1d0e', 0.035);
          L(g, x - 0.45, y - 0.04, x + 0.3, y - 0.04, 'rgba(0,0,0,.3)', 0.015);
          C(g, x + 0.52, y, 0.13, '#c49a64', '#4a3018', 0.025);
          C(g, x + 0.52, y, 0.07, null, 'rgba(110,70,30,.6)', 0.01);
        }
        if (artVars.VAR === 2)
          fixed(() => {
            for (let i = 0; i < 8; i++) C(g, (hx(i, 797) - 0.5) * 1.1, (hx(i, 798) - 0.5) * 0.6, 0.035, '#6f8a3a');
          });
      },
    },
    /* ----- Rocks ----- */
    boulder: {
      name: 'Large boulder',
      cat: 'Rocks & caves',
      nat: 1,
      w: 2,
      h: 2,
      nv: 5,
      draw(g) {
        const n = 11,
          pts = [];
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + hx(i, 800) * 0.3,
            r = 0.82 * (0.8 + hx(i, 801) * 0.22);
          pts.push([Math.cos(a) * r, Math.sin(a) * r]);
        }
        P(g, pts, '#b5ae9f', '#34322e', 0.05);
        const top = pts.map(([x, y]) => [x * 0.55 - 0.12, y * 0.55 - 0.15]);
        P(g, top, 'rgba(255,255,255,.14)');
        for (let i = 0; i < n; i += 2)
          L(g, top[i][0], top[i][1], pts[i][0] * 0.95, pts[i][1] * 0.95, 'rgba(52,50,46,.45)', 0.016);
        L(g, -0.2, -0.5, 0.05, -0.1, 'rgba(0,0,0,.55)', 0.02);
        L(g, 0.05, -0.1, 0, 0.3, 'rgba(0,0,0,.45)', 0.016);
      },
    },
    rockcluster: {
      name: 'Rock cluster',
      cat: 'Rocks & caves',
      nat: 1,
      w: 2,
      h: 1.4,
      nv: 4,
      draw(g) {
        for (const [x, y, r, c, s] of [
          [-0.45, -0.1, 0.38, '#b8b1a3', 21],
          [0.35, -0.2, 0.3, '#a8a194', 22],
          [0.15, 0.3, 0.26, '#c4bdaf', 23],
          [-0.7, 0.35, 0.16, '#a59e91', 24],
          [0.75, 0.25, 0.14, '#bfb8aa', 25],
          [0.62, -0.48, 0.1, '#c4bdaf', 26],
        ])
          rockShape(g, x, y, r, s, c);
      },
    },
    smallrocks: {
      name: 'Small rocks',
      cat: 'Rocks & caves',
      nat: 1,
      w: 1,
      h: 1,
      nv: 4,
      draw(g) {
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * TAU + hx(i, 810) * 1.2,
            d = 0.12 + hx(i, 811) * 0.18;
          rockShape(
            g,
            Math.cos(a) * d,
            Math.sin(a) * d,
            0.1 + hx(i, 812) * 0.09,
            i + 810,
            ['#bfb8aa', '#a59e91', '#c4bdaf', '#b0a99a'][i],
          );
        }
      },
    },
    flatrock: {
      name: 'Flat rock slab',
      cat: 'Rocks & caves',
      nat: 1,
      w: 1.6,
      h: 1.2,
      nv: 4,
      draw(g) {
        const n = 10,
          o = [];
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + hx(i, 815) * 0.25,
            r = 0.95 + hx(i, 816) * 0.2;
          o.push([Math.cos(a) * 0.66 * r, Math.sin(a) * 0.46 * r]);
        }
        P(g, o, '#a8a294', '#34322e', 0.04);
        P(
          g,
          o.map(([x, y]) => [x * 0.82 - 0.04, y * 0.8 - 0.04]),
          '#c2bcae',
          'rgba(52,50,46,.6)',
          0.015,
        );
        P(
          g,
          o.map(([x, y]) => [x * 0.5 - 0.12, y * 0.45 - 0.1]),
          '#d0cabd',
          'rgba(52,50,46,.45)',
          0.012,
        );
        L(g, -0.3, 0.1, 0.2, 0.05, 'rgba(0,0,0,.4)', 0.012);
      },
    },
    jaggedrock: {
      name: 'Jagged rock',
      cat: 'Rocks & caves',
      nat: 1,
      w: 1.4,
      h: 1.4,
      nv: 4,
      draw(g) {
        const n = 9,
          pts = [];
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + hx(i, 820) * 0.2,
            r = (i % 2 ? 0.44 : 0.6) * (0.85 + hx(i, 821) * 0.22);
          pts.push([Math.cos(a) * r, Math.sin(a) * r]);
        }
        P(g, pts, '#a39d92', '#2e2c28', 0.045);
        const c = [-0.06, -0.08],
          s = (p) => [p[0] * 0.9, p[1] * 0.9];
        P(g, [c, s(pts[4]), s(pts[5]), s(pts[6])], 'rgba(255,255,255,.2)');
        P(g, [c, s(pts[0]), s(pts[1]), s(pts[2])], 'rgba(40,30,40,.18)');
        for (let i = 0; i < n; i += 2) L(g, c[0], c[1], pts[i][0] * 0.9, pts[i][1] * 0.9, 'rgba(46,44,40,.6)', 0.015);
      },
    },
    pebblespread: {
      name: 'Pebble spread',
      cat: 'Rocks & caves',
      decal: 1,
      w: 2,
      h: 2,
      nv: 3,
      draw(g) {
        const n = [45, 75, 30][artVars.VAR];
        for (let i = 0; i < n; i++) {
          const a = hx(i, 825) * TAU,
            d = Math.pow(hx(i, 826), 0.7) * 0.9,
            x = Math.cos(a) * d,
            y = Math.sin(a) * d,
            r = 0.025 + hx(i, 827) * 0.045 * (1 - d * 0.5);
          g.beginPath();
          g.ellipse(x, y, r * 1.25, r, hx(i, 828) * 3, 0, TAU);
          g.fillStyle = mute(['#cfc6b3', '#a89d88', '#bdb39f', '#958a76'][i % 4]);
          g.fill();
          g.strokeStyle = `rgba(${INK_RGB},.7)`;
          g.lineWidth = 0.008;
          g.stroke();
        }
        if (artVars.VAR === 2)
          for (let i = 0; i < 10; i++)
            blob(g, (hx(i, 829) - 0.5) * 1.4, (hx(i, 830) - 0.5) * 1.4, 0.08, 831 + i, 'rgba(70,90,40,.35)');
      },
    },
    /* ----- Paths ----- */
    steppingstones: {
      name: 'Stepping stones',
      cat: 'Paths',
      decal: 1,
      w: 1,
      h: 2,
      nv: 3,
      draw(g) {
        const col = ['#bab3a4', '#a8a896', '#d0b48a'][artVars.VAR];
        for (let i = 0; i < 3; i++) {
          const y = -0.62 + i * 0.62,
            x = (hx(i, 835) - 0.5) * 0.2,
            pts = [];
          for (let k = 0; k < 10; k++) {
            const a = (k / 10) * TAU,
              r = 0.26 * (0.85 + hx(k + i * 10, 836) * 0.25);
            pts.push([x + Math.cos(a) * r * 1.1, y + Math.sin(a) * r * 0.85]);
          }
          P(
            g,
            pts.map(([a, b]) => [a + 0.025, b + 0.035]),
            'rgba(40,30,20,.3)',
          );
          P(g, pts, col, INK, 0.025);
          P(
            g,
            pts.map(([a, b]) => [x + (a - x) * 0.55 - 0.05, y + (b - y) * 0.55 - 0.05]),
            'rgba(255,255,255,.15)',
          );
          if (artVars.VAR === 1)
            fixed(() => {
              for (let k = 0; k < 5; k++)
                C(g, x + (hx(k + i * 5, 837) - 0.5) * 0.3, y + (hx(k + i * 5, 838) - 0.5) * 0.25, 0.03, '#6f8a3a');
            });
        }
      },
    },
    pavers: {
      name: 'Stone path tile',
      cat: 'Paths',
      decal: 1,
      w: 1.1,
      h: 1.1,
      nv: 3,
      draw(g) {
        const cols = [
          ['#c9bfae', '#bfb4a2', '#d3cab9', '#b5aa97'],
          ['#a8a8a0', '#9a9a92', '#b8b8ae', '#8e8e86'],
          ['#d6b88a', '#c8a878', '#e0c89a', '#bc9c6c'],
        ][artVars.VAR];
        const m = [(hx(1, 840) - 0.5) * 0.22, (hx(2, 840) - 0.5) * 0.22],
          pts = [
            [-0.5, -0.5],
            [m[0] * 0.5, -0.52],
            [0.5, -0.5],
            [-0.52, m[1] * 0.5],
            m,
            [0.52, -m[1] * 0.4],
            [-0.5, 0.5],
            [-m[0] * 0.4, 0.52],
            [0.5, 0.5],
          ];
        [
          [0, 1, 4, 3],
          [1, 2, 5, 4],
          [3, 4, 7, 6],
          [4, 5, 8, 7],
        ].forEach((q, j) => {
          const Q = q.map((i) => pts[i]),
            cx = Q.reduce((a, p) => a + p[0], 0) / 4,
            cy = Q.reduce((a, p) => a + p[1], 0) / 4;
          P(
            g,
            Q.map(([x, y]) => [cx + (x - cx) * 0.86, cy + (y - cy) * 0.86]),
            cols[j],
            INK,
            0.022,
          );
          if (artVars.VAR === 0 && j === 1) L(g, cx - 0.08, cy - 0.06, cx + 0.06, cy + 0.05, 'rgba(0,0,0,.4)', 0.01);
        });
      },
    },
    edging: {
      name: 'Path edging',
      cat: 'Paths',
      w: 1,
      h: 0.4,
      nv: 3,
      draw(g) {
        if (artVars.VAR === 2) {
          RR(g, -0.55, -0.1, 1.1, 0.2, 0.1, '#6b4a2b', '#2e1d0e', 0.03);
          C(g, 0.55, 0, 0.1, '#c49a64', '#4a3018', 0.02);
          return;
        }
        for (let i = 0; i < 5; i++)
          rockShape(
            g,
            -0.42 + i * 0.21,
            (hx(i, 845) - 0.5) * 0.06,
            0.1 + hx(i, 846) * 0.03,
            i + 845,
            artVars.VAR ? '#e4dccc' : '#a8a194',
          );
      },
    },
    /* ----- Yard & farm ----- */
    croprow: {
      name: 'Crop row',
      cat: 'Yard & farm',
      w: 2,
      h: 0.8,
      sh: 'none',
      nv: 6,
      noGen: 1,
      draw(g) {
        RR(g, -1, -0.28, 2, 0.56, 0.26, '#7a5c3a', null);
        fixed(() => {
          L(g, -0.95, 0.2, 0.95, 0.2, 'rgba(40,28,16,.35)', 0.04);
          const n = artVars.VAR === 2 ? 10 : artVars.VAR === 3 ? 3 : 6;
          for (let i = 0; i < n; i++) {
            const x = -1 + ((i + 0.5) * 2) / n + (hx(i, 850) - 0.5) * 0.05,
              y = (hx(i, 851) - 0.5) * 0.06;
            if (artVars.VAR === 0) {
              C(g, x, y, 0.17, '#6f9a3c', INK, 0.015);
              C(g, x, y, 0.11, '#9ac05a', `rgba(${INK_RGB},.5)`, 0.01);
              C(g, x, y, 0.05, '#c8dc8a');
            } else if (artVars.VAR === 1) {
              blades(g, x, y, 8, 0.2, 0.36, ['#86b04c', '#a2c45a', '#6f9a3c'], 852 + i, undefined, undefined, 0.05);
              C(g, x, y, 0.05, '#e0c050', INK, 0.01);
            } else if (artVars.VAR === 2) {
              for (let k = 0; k < 14; k++) {
                const a = hx(k + i * 14, 853) * TAU,
                  l = 0.1 + hx(k + i, 854) * 0.12,
                  ex = x + Math.cos(a) * l,
                  ey = y + Math.sin(a) * l;
                L(g, x, y, ex, ey, '#b89838', 0.016);
                g.beginPath();
                g.ellipse(ex, ey, 0.035, 0.016, a, 0, TAU);
                g.fillStyle = mute('#e8c868');
                g.fill();
                g.strokeStyle = `rgba(${INK_RGB},.6)`;
                g.lineWidth = 0.006;
                g.stroke();
              }
            } else if (artVars.VAR === 3) {
              blob(g, x + 0.12, y + 0.08, 0.2, 855 + i, mute('#5f8a32'), INK, 0.012);
              g.beginPath();
              g.ellipse(x - 0.05, y - 0.04, 0.18, 0.15, 0, 0, TAU);
              g.fillStyle = mute('#d8742a');
              g.fill();
              g.strokeStyle = INK;
              g.lineWidth = 0.015;
              g.stroke();
              for (let twice = 0; twice < 2; twice++) {
                g.beginPath();
                g.ellipse(x - 0.05, y - 0.04, 0.08, 0.145, 0, 0, TAU);
                g.strokeStyle = 'rgba(120,50,10,.35)';
                g.lineWidth = 0.008;
                g.stroke();
              }
              L(g, x - 0.05, y - 0.17, x - 0.02, y - 0.23, '#5a6a2a', 0.02);
            } else if (artVars.VAR === 4) {
              for (let k = 0; k < 7; k++) {
                const a = -Math.PI / 2 + (k - 3) * 0.42,
                  ex = x + Math.cos(a) * 0.24,
                  ey = y + 0.08 + Math.sin(a) * 0.24;
                L(g, x, y + 0.08, ex, ey, '#5f8a32', 0.018);
                for (let q = 1; q < 4; q++) {
                  const px = x + ((ex - x) * q) / 4,
                    py = y + 0.08 + ((ey - y - 0.08) * q) / 4;
                  C(g, px, py, 0.03, '#8ab04a');
                }
              }
              C(g, x, y + 0.1, 0.04, '#e07a20', INK, 0.01);
            } else {
              blob(g, x, y, 0.2, 856 + i, mute('#4e6a2a'), INK, 0.014);
              for (let k = 0; k < 3; k++)
                C(g, x + (hx(k + i * 3, 857) - 0.5) * 0.2, y + (hx(k + i * 3, 858) - 0.5) * 0.2, 0.03, '#f4ecdc');
            }
          }
        });
      },
    },
  });
}
