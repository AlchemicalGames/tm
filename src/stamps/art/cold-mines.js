// Stamp art: vines, fairy rings, cactus, snow and ice, mine supports and ore veins.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import { artVars } from '../kit/art-vars.js';
import { TAU } from '../../terrain/art/texture-kit.js';
import { C, L, P, RR, mute } from '../kit/draw.js';
import { glowC, hx, rockShape } from './core-set.js';
import { fixed } from './cabin-town.js';
import { blob } from './wear-details.js';
import { ST41, ell41, tr41 } from './lairs-dungeon.js';
import { cactus41 } from './workshops-graves.js';

/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  ST41({
    vines: {
      name: 'Hanging vines & roots',
      cat: 'Trees & plants',
      w: 2,
      h: 2,
      sh: 'none',
      noOutline: 1,
      nat: 1,
      nv: 4,
      vn: ['Leafy vines', 'Pale roots', 'Flowering vines', 'Thick roots through a crack'],
      draw(g) {
        fixed(() => {
          const v = artVars.VAR,
            root = v === 1 || v === 3;
          g.lineCap = 'round';
          if (v === 3) {
            g.fillStyle = 'rgba(10,8,6,.55)';
            g.beginPath();
            g.moveTo(-0.9, -0.3);
            for (let i = 0; i <= 8; i++) g.lineTo(-0.9 + i * 0.225, -0.3 + (i % 2 ? 0.06 : -0.05));
            for (let i = 8; i >= 0; i--) g.lineTo(-0.9 + i * 0.225, -0.22 + (i % 2 ? 0.04 : -0.02));
            g.fill();
          }
          const n = v === 3 ? 9 : 12;
          for (let i = 0; i < n; i++) {
            const x0 = -0.9 + ((i + 0.5) / n) * 1.8 + (hx(i, 1010) - 0.5) * 0.1,
              y0 = v === 3 ? -0.26 : -0.95,
              len = 0.7 + hx(i, 1011) * 0.9;
            let x = x0,
              y = y0;
            const pts = [[x, y]];
            for (let k = 1; k <= 10; k++) {
              x += (hx(i * 13 + k, 1012) - 0.5) * 0.16;
              y += (len / 10) * (v === 3 ? (k < 4 ? 1 : 0.8) : 1);
              pts.push([x, y]);
            }
            if (v === 3) {
              /* roots spread both ways from the crack */ for (let k = 0; k < pts.length; k++)
                if (i % 2) pts[k][1] = y0 - (pts[k][1] - y0) * 0.7;
            }
            const col = root ? (v === 3 ? '#8a6a48' : '#c8b898') : '#4a6a2a',
              w = root ? (v === 3 ? 0.05 : 0.024) : 0.02;
            g.beginPath();
            pts.forEach(([a, b], k) => (k ? g.lineTo(a, b) : g.moveTo(a, b)));
            g.strokeStyle = 'rgba(30,22,12,.55)';
            g.lineWidth = w * 1.6;
            g.stroke();
            g.strokeStyle = mute(col);
            g.lineWidth = w;
            g.stroke();
            if (root) {
              for (let k = 2; k < pts.length; k += 3) {
                const [a, b] = pts[k];
                L(g, a, b, a + (hx(k, i) - 0.5) * 0.2, b + 0.06, col, w * 0.4);
              }
              continue;
            }
            for (let k = 1; k < pts.length; k++) {
              const [a, b] = pts[k],
                s = k % 2 ? 1 : -1;
              g.save();
              g.translate(a + s * 0.04, b);
              g.rotate(s * 0.6);
              g.beginPath();
              g.ellipse(0, 0, 0.05, 0.025, 0, 0, TAU);
              g.fillStyle = mute(['#6f9a3a', '#5f8a34', '#86a846'][k % 3]);
              g.fill();
              g.restore();
              if (v === 2 && k % 3 === 0)
                C(g, a - s * 0.03, b, 0.025, ['#e85d75', '#f2f2f2', '#b892f0'][(i + k) % 3], 'rgba(0,0,0,.3)', 0.006);
            }
          }
        });
      },
    },
    fairyring: {
      name: 'Fairy ring',
      cat: 'Trees & plants',
      w: 2,
      h: 2,
      sh: 'none',
      nat: 1,
      nv: 3,
      vn: ['Brown toadstools', 'Glowing ring', 'Red spotted toadstools'],
      light: { r: 2.5, c: '140,255,200', off: [0, 2] },
      draw(g) {
        fixed(() => {
          const glow = artVars.VAR === 1;
          if (glow) glowC(g, 1.15, 0.3, '140,255,200');
          if (!artVars.NOGLOW) {
            g.fillStyle = 'rgba(40,70,20,.18)';
            g.beginPath();
            g.arc(0, 0, 0.95, 0, TAU);
            g.arc(0, 0, 0.62, 0, TAU, true);
            g.fill();
          }
          const n = 18;
          for (let i = 0; i < n; i++) {
            const a = (i / n) * TAU + hx(i, 1020) * 0.2,
              r = 0.78 + (hx(i, 1021) - 0.5) * 0.14,
              x = Math.cos(a) * r,
              y = Math.sin(a) * r,
              s = 0.07 + hx(i, 1022) * 0.06;
            const cap =
              artVars.VAR === 0
                ? ['#a8743e', '#8a5a2c', '#c08850'][i % 3]
                : artVars.VAR === 2
                  ? '#b3392b'
                  : ['#6fdcc0', '#8fe8d0', '#5ac8b0'][i % 3];
            if (glow && !artVars.NOGLOW) {
              const gr = g.createRadialGradient(x, y, 0, x, y, s * 2.4);
              gr.addColorStop(0, 'rgba(160,255,210,.45)');
              gr.addColorStop(1, 'rgba(160,255,210,0)');
              g.fillStyle = gr;
              g.beginPath();
              g.arc(x, y, s * 2.4, 0, TAU);
              g.fill();
            }
            C(g, x, y, s, cap, glow ? '#2c6b5e' : '#3a2010', 0.015);
            if (artVars.VAR === 2)
              for (let k = 0; k < 3; k++)
                C(g, x + (hx(k, i) - 0.5) * s, y + (hx(k, i + 40) - 0.5) * s, s * 0.18, '#f3e9d8');
            else C(g, x - s * 0.3, y - s * 0.3, s * 0.3, glow ? 'rgba(230,255,245,.8)' : 'rgba(255,240,210,.35)');
          }
        });
      },
    },
    cactus: {
      name: 'Cactus',
      cat: 'Trees & plants',
      w: 1,
      h: 1,
      nat: 1,
      nv: 4,
      vn: ['Saguaro', 'Barrel cactus (flowering)', 'Prickly pear', 'Cactus cluster'],
      draw(g) {
        fixed(() => cactus41(g, artVars.VAR));
      },
    },
    snowdrift: {
      name: 'Snowdrift',
      cat: 'Rocks & caves',
      w: 2,
      h: 1.5,
      sh: 'none',
      nat: 1,
      nv: 3,
      vn: ['Drift', 'Snow pile', 'Drift against a wall'],
      draw(g) {
        fixed(() => {
          const W = '#f2f5f8',
            B = 'rgba(150,170,200,.45)';
          const lumps =
            artVars.VAR === 1
              ? [
                  [0, 0, 0.55],
                  [-0.4, 0.15, 0.35],
                  [0.4, 0.2, 0.35],
                  [0.1, -0.3, 0.3],
                ]
              : [
                  [-0.6, 0.1, 0.38],
                  [-0.2, 0, 0.45],
                  [0.25, 0.05, 0.42],
                  [0.62, 0.15, 0.32],
                  [0, 0.3, 0.35],
                ];
          if (artVars.VAR === 2) RR(g, -0.98, -0.72, 1.96, 0.4, 0.02, W, 'rgba(120,140,170,.6)', 0.02);
          for (const [x, y, r] of lumps) blob(g, x, y, r, (1030 + x * 10) | 0, W, 'rgba(120,140,170,.6)', 0.02, 0.7);
          for (const [x, y, r] of lumps) {
            g.fillStyle = B;
            g.beginPath();
            g.ellipse(x + r * 0.25, y + r * 0.3, r * 0.55, r * 0.2, -0.2, 0, TAU);
            g.fill();
            g.fillStyle = 'rgba(255,255,255,.8)';
            g.beginPath();
            g.ellipse(x - r * 0.25, y - r * 0.25, r * 0.4, r * 0.15, -0.3, 0, TAU);
            g.fill();
          }
          for (let i = 0; i < 14; i++)
            C(g, (hx(i, 1031) - 0.5) * 1.8, (hx(i, 1032) - 0.5) * 1.1, 0.012, 'rgba(255,255,255,.9)');
        });
      },
    },
    icicles: {
      name: 'Icicles',
      cat: 'Rocks & caves',
      hug: 1,
      w: 1,
      h: 0.4,
      sh: 'none',
      nv: 3,
      vn: ['Short row', 'Long icicles', 'Broken icicles'],
      draw(g) {
        fixed(() => {
          RR(g, -0.5, -0.2, 1, 0.07, 0.02, '#e8f0f6', 'rgba(110,140,170,.7)', 0.012);
          const n = artVars.VAR === 1 ? 9 : 12;
          for (let i = 0; i < n; i++) {
            const x = -0.46 + (i * 0.92) / (n - 1),
              l =
                (artVars.VAR === 1 ? 0.3 : 0.14) *
                (0.5 + hx(i, 1040) * 0.6) *
                (artVars.VAR === 2 && i % 3 === 1 ? 0.35 : 1);
            P(
              g,
              [
                [x - 0.03, -0.15],
                [x + 0.03, -0.15],
                [x + 0.004, -0.15 + l],
              ],
              '#dcebf5',
              'rgba(90,130,170,.7)',
              0.008,
            );
            L(g, x - 0.01, -0.14, x - 0.005, -0.15 + l * 0.7, 'rgba(255,255,255,.8)', 0.006);
          }
          if (artVars.VAR === 2)
            for (let i = 0; i < 5; i++)
              P(
                g,
                tr41(
                  [
                    [-1, 0],
                    [1, -0.3],
                    [0.5, 0.5],
                  ],
                  (hx(i, 1041) - 0.5) * 0.8,
                  0.12 + hx(i, 1042) * 0.06,
                  hx(i, 1043) * 6,
                  0.03,
                ),
                '#dcebf5',
                'rgba(90,130,170,.7)',
                0.006,
              );
        });
      },
    },
    frozenpuddle: {
      name: 'Frozen puddle',
      cat: 'Rocks & caves',
      decal: 1,
      w: 1.2,
      h: 1,
      nv: 3,
      vn: ['Cracked ice', 'Shattered ice', 'Frosted puddle'],
      draw(g) {
        fixed(() => {
          const pts = ell41(0.55, 0.42, 16, 0.25, 1050);
          P(g, pts, 'rgba(190,215,235,.75)', 'rgba(120,150,180,.7)', 0.015);
          g.save();
          P(g, pts, null, null);
          g.clip();
          g.fillStyle = 'rgba(255,255,255,.35)';
          g.beginPath();
          g.ellipse(-0.15, -0.12, 0.3, 0.1, -0.3, 0, TAU);
          g.fill();
          g.strokeStyle = 'rgba(255,255,255,.9)';
          g.lineWidth = 0.012;
          g.lineCap = 'round';
          const cx = artVars.VAR === 1 ? 0 : 0.1,
            cy = artVars.VAR === 1 ? 0 : 0.05,
            n = artVars.VAR === 1 ? 9 : artVars.VAR === 0 ? 5 : 2;
          for (let i = 0; i < n; i++) {
            let x = cx,
              y = cy,
              a = (i / n) * TAU + hx(i, 1051);
            g.beginPath();
            g.moveTo(x, y);
            for (let k = 0; k < 5; k++) {
              a += (hx(i * 7 + k, 1052) - 0.5) * 0.8;
              x += Math.cos(a) * 0.12;
              y += Math.sin(a) * 0.1;
              g.lineTo(x, y);
            }
            g.stroke();
          }
          if (artVars.VAR === 1) for (const r of [0.12, 0.25]) C(g, cx, cy, r, null, 'rgba(255,255,255,.7)', 0.01);
          if (artVars.VAR === 2)
            for (let i = 0; i < 40; i++)
              C(g, (hx(i, 1053) - 0.5) * 1, (hx(i, 1054) - 0.5) * 0.8, 0.01, 'rgba(255,255,255,.8)');
          g.restore();
        });
      },
    },
    minesupport: {
      name: 'Timber mine supports',
      cat: 'Rocks & caves',
      w: 2,
      h: 0.6,
      nojit: 1,
      nv: 3,
      vn: ['Sound timbers', 'Cracked & sagging', 'Collapsed'],
      draw(g) {
        fixed(() => {
          const T = '#8a6238',
            TD = '#2a1a0c';
          if (artVars.VAR === 2) {
            RR(g, -0.98, -0.22, 0.3, 0.3, 0.03, T, TD, 0.03);
            g.save();
            g.translate(0.1, 0.08);
            g.rotate(0.32);
            RR(g, -0.95, -0.09, 1.9, 0.18, 0.03, T, TD, 0.03);
            g.restore();
            for (let i = 0; i < 7; i++)
              rockShape(
                g,
                (hx(i, 1060) - 0.5) * 1.4,
                0.05 + (hx(i, 1061) - 0.5) * 0.4,
                0.07 + hx(i, 1062) * 0.07,
                1063 + i,
                '#8a857c',
              );
            P(
              g,
              [
                [0.75, -0.2],
                [0.95, -0.1],
                [0.9, 0.2],
                [0.7, 0.1],
              ],
              T,
              TD,
              0.02,
            );
            return;
          }
          for (const s of [-1, 1]) RR(g, s * 0.83 - 0.15, -0.15, 0.3, 0.3, 0.03, T, TD, 0.03);
          for (const s of [-1, 1])
            P(
              g,
              [
                [s * 0.68, -0.08],
                [s * 0.4, -0.08],
                [s * 0.68, 0.12],
              ],
              '#7a5530',
              TD,
              0.02,
            );
          if (artVars.VAR === 1) {
            g.save();
            g.translate(0, 0.03);
            RR(g, -1, -0.1, 1, 0.2, 0.03, T, TD, 0.03);
            g.rotate(0.06);
            RR(g, 0, -0.12, 1, 0.2, 0.03, T, TD, 0.03);
            g.restore();
            for (let i = 0; i < 5; i++) L(g, -0.08 + i * 0.04, -0.08, -0.04 + i * 0.04, 0.12, '#4a2c18', 0.012);
            for (let i = 0; i < 4; i++) C(g, (hx(i, 1064) - 0.5) * 1.2, 0.25, 0.03, '#8a857c');
          } else {
            RR(g, -1, -0.1, 2, 0.2, 0.03, T, TD, 0.03);
            for (const x of [-0.83, 0.83]) for (const y of [-0.06, 0.06]) C(g, x, y, 0.018, '#3a3d42');
          }
          L(g, -0.9, -0.06, 0.9, -0.06, 'rgba(255,255,255,.14)', 0.02);
        });
      },
    },
    orevein: {
      name: 'Ore vein',
      cat: 'Rocks & caves',
      w: 1.6,
      h: 1,
      sh: 'none',
      noOutline: 1,
      nat: 1,
      nv: 4,
      vn: ['Gold', 'Iron', 'Mithril (blue)', 'Adamantine (black)'],
      light: { r: 1.4, c: '170,210,255', off: [0, 1, 3] },
      draw(g) {
        fixed(() => {
          const M = [
            ['#d8b040', '#fff0a0', '#6a5a3a'],
            ['#8a4a2a', '#d08a5a', '#4a3a30'],
            ['#a8c8e8', '#ffffff', '#4a5a6a'],
            ['#2a2630', '#b090ff', '#1a181e'],
          ][artVars.VAR];
          if (artVars.VAR === 2) glowC(g, 0.8, 0.25, '170,210,255');
          const band = [];
          for (let i = 0; i <= 10; i++) {
            const x = -0.75 + i * 0.15;
            band.push([x, Math.sin(i * 1.3) * 0.12 + (hx(i, 1070) - 0.5) * 0.1 - 0.08]);
          }
          const bot = band.map(([x, y], i) => [x, y + 0.1 + hx(i, 1071) * 0.1]).reverse();
          P(g, band.concat(bot), M[2], 'rgba(20,15,10,.6)', 0.015);
          for (let i = 0; i < 26; i++) {
            const k = (hx(i, 1072) * 10) | 0,
              [x, y] = band[k];
            const yy = y + 0.02 + hx(i, 1073) * 0.14;
            P(
              g,
              tr41(
                [
                  [-1, -0.6],
                  [1, -0.8],
                  [0.7, 0.7],
                  [-0.6, 0.9],
                ],
                x + (hx(i, 1074) - 0.5) * 0.12,
                yy,
                hx(i, 1075) * 6,
                0.035 + hx(i, 1076) * 0.03,
              ),
              M[0],
              'rgba(20,15,10,.5)',
              0.006,
            );
          }
          for (let i = 0; i < 5; i++) {
            const [x, y] = band[(hx(i, 1077) * 10) | 0];
            const s = 0.05;
            g.strokeStyle = M[1];
            g.lineWidth = 0.012;
            g.beginPath();
            g.moveTo(x - s, y + 0.07);
            g.lineTo(x + s, y + 0.07);
            g.moveTo(x, y + 0.07 - s);
            g.lineTo(x, y + 0.07 + s);
            g.stroke();
          }
        });
      },
    },
  });
}
