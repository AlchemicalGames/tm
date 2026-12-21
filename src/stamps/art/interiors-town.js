// Stamp art: furniture and interiors, buildings, town and workshops, nature.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import { artVars } from '../kit/art-vars.js';
import { TAU } from '../../terrain/art/texture-kit.js';
import { C, GOLD, L, P, RR, flame, mute } from '../kit/draw.js';
import { glowC, hx } from './core-set.js';
import { fixed } from './cabin-town.js';
import { ST41, bone41, chain41, ell41, tr41 } from './lairs-dungeon.js';

/* ===== Furniture & interiors ===== */
export const BARW = [
  ['#7a4a24', '#a0703c'],
  ['#4a2c18', '#6e4428'],
  ['#7a4a24', '#8f8a80'],
];
export function keg41(g, x, y, l, r, wood) {
  RR(g, x - l / 2, y - r, l, 2 * r, r * 0.7, wood, '#2a1708', 0.025);
  for (const k of [-0.32, -0.12, 0.12, 0.32]) L(g, x + l * k, y - r * 0.96, x + l * k, y + r * 0.96, '#3a3d42', 0.022);
  L(g, x - l / 2 + 0.04, y - r * 0.45, x + l / 2 - 0.04, y - r * 0.45, 'rgba(255,255,255,.14)', 0.02);
}
export function mug41(g, x, y) {
  C(g, x, y, 0.055, '#9a6a3a', '#2a1708', 0.012);
  C(g, x, y, 0.035, '#e8d8a0');
  RR(g, x + 0.045, y - 0.015, 0.035, 0.03, 0.01, '#9a6a3a', '#2a1708', 0.008);
}

/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  ST41({
    barcounter: {
      name: 'Bar counter (L-shaped) with kegs',
      cat: 'Furniture',
      w: 4,
      h: 3,
      sh: 'rect',
      nojit: 1,
      nv: 3,
      vn: ['Oak bar', 'Dark walnut bar', 'Stone-topped bar'],
      draw(g) {
        fixed(() => {
          const [wd, top] = BARW[artVars.VAR];
          RR(g, -1.95, -1.45, 2.55, 0.5, 0.03, '#5e4024', '#1f1309', 0.03);
          for (let i = 0; i < 3; i++) keg41(g, -1.5 + i * 0.72, -1.2, 0.62, 0.2, '#8a5a2c');
          for (let i = 0; i < 3; i++) {
            RR(g, -1.55 + i * 0.72, -0.98, 0.07, 0.1, 0.02, GOLD, '#4a3510', 0.01);
          }
          RR(g, 0.7, -1.45, 0.4, 0.4, 0.03, '#7a5530', '#2a1a0c', 0.025);
          for (let i = 0; i < 4; i++)
            C(
              g,
              0.8 + (i % 2) * 0.2,
              -1.35 + (i >> 1) * 0.2,
              0.06,
              ['#3d6a3a', '#7a2b2f', '#2f4a6b', '#3d6a3a'][i],
              '#14100c',
              0.012,
            );
          RR(g, -1.95, 0.82, 3.4, 0.6, 0.04, wd, '#1f1309', 0.045);
          RR(g, 0.85, -0.95, 0.6, 2.37, 0.04, wd, '#1f1309', 0.045);
          RR(g, -1.95, 0.82, 3.4, 0.13, 0.03, top, null);
          RR(g, 0.85, -0.95, 0.13, 1.9, 0.03, top, null);
          L(g, -1.9, 1.3, 1.38, 1.3, 'rgba(255,255,255,.12)', 0.02);
          if (artVars.VAR === 2)
            for (let i = 0; i < 10; i++) L(g, -1.9 + i * 0.34, 0.84, -1.9 + i * 0.34, 1.4, 'rgba(40,35,30,.4)', 0.012);
          for (let i = 0; i < 3; i++) {
            const x = -1.3 + i * 0.45;
            RR(g, x - 0.05, 0.86, 0.1, 0.12, 0.02, GOLD, '#4a3510', 0.012);
            C(g, x, 0.9, 0.03, '#3a3d42');
            L(g, x, 0.86, x, 0.78, '#2a1708', 0.025);
          }
          for (const [x, y] of [
            [-1.6, 1.15],
            [-0.45, 1.08],
            [0.2, 1.18],
            [1.15, 0.4],
            [1.12, -0.3],
          ])
            mug41(g, x, y);
          RR(g, 0.4, 1.0, 0.22, 0.14, 0.04, '#d8d0bb', 'rgba(40,30,20,.5)', 0.01);
          for (let i = 0; i < 3; i++) C(g, -1.5 + i * 0.12, 1.25, 0.012, 'rgba(60,30,10,.5)');
          L(g, 1.1, -0.95, 1.1, -0.6, 'rgba(20,10,4,.6)', 0.012);
        });
      },
    },
    kegrack: {
      name: 'Keg rack',
      cat: 'Furniture',
      hug: 1,
      w: 2,
      h: 0.8,
      sh: 'rect',
      nv: 3,
      vn: ['Three kegs', 'Two big casks', 'Wine rack'],
      draw(g) {
        fixed(() => {
          RR(g, -0.98, -0.38, 1.96, 0.76, 0.03, '#5e4024', '#1f1309', 0.03);
          if (artVars.VAR === 2) {
            for (let i = 0; i < 7; i++)
              for (let j = 0; j < 2; j++) {
                const x = -0.84 + i * 0.28,
                  y = -0.18 + j * 0.36;
                RR(g, x - 0.12, y - 0.15, 0.24, 0.3, 0.02, '#3a2414', null);
                C(g, x, y + 0.08, 0.06, ['#2f4a3a', '#5a1a22', '#3d4a2a'][(i + j) % 3], '#14100c', 0.012);
                C(g, x, y + 0.08, 0.025, '#c9b880');
              }
            return;
          }
          if (artVars.VAR === 1) {
            for (const x of [-0.48, 0.48]) {
              keg41(g, x, 0, 0.85, 0.32, '#7a4a24');
              RR(g, x - 0.04, 0.3, 0.08, 0.1, 0.02, GOLD, '#4a3510', 0.01);
            }
            return;
          }
          for (let i = 0; i < 3; i++) {
            const x = -0.64 + i * 0.64;
            keg41(g, x, 0, 0.56, 0.26, '#8a5a2c');
            RR(g, x - 0.04, 0.24, 0.08, 0.1, 0.02, GOLD, '#4a3510', 0.01);
          }
        });
      },
    },
    chandelier: {
      name: 'Chandelier',
      cat: 'Furniture',
      w: 2,
      h: 2,
      sh: 'none',
      nv: 3,
      vn: ['Lit', 'Unlit', 'Fallen & crashed'],
      light: { r: 4.5, c: '255,200,120', off: [1, 2] },
      draw(g) {
        fixed(() => {
          const ir = '#3a3836',
            dk = '#141210',
            lit = artVars.VAR === 0;
          if (artVars.VAR === 2) {
            for (let i = 0; i < 6; i++) {
              const a = hx(i, 870) * TAU;
              L(
                g,
                Math.cos(a) * 0.2,
                Math.sin(a) * 0.2,
                Math.cos(a) * (0.85 + hx(i, 871) * 0.12),
                Math.sin(a) * (0.85 + hx(i, 871) * 0.12),
                'rgba(40,30,20,.55)',
                0.012,
              );
            }
            g.save();
            g.rotate(0.4);
            g.scale(1, 0.72);
            g.beginPath();
            g.arc(0, 0, 0.62, 0.3, TAU - 0.5);
            g.restore();
            g.strokeStyle = dk;
            g.lineWidth = 0.08;
            g.stroke();
            g.strokeStyle = mute(ir);
            g.lineWidth = 0.05;
            g.stroke();
            for (let i = 0; i < 5; i++) {
              const a = (i / 5) * TAU + 0.6;
              L(g, 0, 0, Math.cos(a) * 0.42, Math.sin(a) * 0.32, ir, 0.035);
            }
            C(g, 0, 0, 0.1, ir, dk, 0.02);
            chain41(g, 0.05, 0.05, 0.7, -0.6);
            for (let i = 0; i < 7; i++) {
              const a = hx(i, 872) * TAU,
                r = 0.4 + hx(i, 873) * 0.5,
                x = Math.cos(a) * r,
                y = Math.sin(a) * r;
              g.save();
              g.translate(x, y);
              g.rotate(hx(i, 874) * 6);
              RR(g, -0.07, -0.025, 0.14, 0.05, 0.02, '#efe6cf', '#8a7a5a', 0.01);
              g.restore();
            }
            for (let i = 0; i < 9; i++)
              C(g, (hx(i, 875) - 0.5) * 1.4, (hx(i, 876) - 0.5) * 1.4, 0.03 + hx(i, 877) * 0.03, 'rgba(240,232,210,.7)');
            return;
          }
          if (lit) glowC(g, 1.2, 0.3, '255,200,120');
          g.lineCap = 'round';
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * TAU;
            L(g, 0, 0, Math.cos(a) * 0.66, Math.sin(a) * 0.66, ir, 0.035);
          }
          g.beginPath();
          g.arc(0, 0, 0.68, 0, TAU);
          g.strokeStyle = dk;
          g.lineWidth = 0.09;
          g.stroke();
          g.strokeStyle = mute(ir);
          g.lineWidth = 0.055;
          g.stroke();
          C(g, 0, 0, 0.13, ir, dk, 0.025);
          C(g, 0, 0, 0.05, '#6a6660');
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * TAU + TAU / 16,
              x = Math.cos(a) * 0.68,
              y = Math.sin(a) * 0.68;
            C(g, x, y, 0.065, '#2a2826', dk, 0.012);
            C(g, x, y, 0.042, '#efe6cf', '#a89c80', 0.01);
            if (lit) {
              g.save();
              g.translate(x, y);
              flame(g, 0.06);
              g.restore();
            } else {
              C(g, x, y, 0.012, '#2a2018');
              L(g, x + 0.03, y, x + 0.06, y + 0.04, 'rgba(240,232,210,.8)', 0.012);
            }
          }
        });
      },
    },
    pews: {
      name: 'Temple pew',
      cat: 'Furniture',
      w: 3,
      h: 1,
      sh: 'rect',
      nojit: 1,
      nv: 4,
      vn: ['Oak', 'Dark wood', 'Stone', 'Broken pew'],
      draw(g) {
        fixed(() => {
          const wd = ['#8a5a32', '#4a2c18', '#8f8a80', '#7a5530'][artVars.VAR],
            ed = artVars.VAR === 2 ? '#2a2723' : '#1f1309',
            br = artVars.VAR === 3;
          if (br) {
            RR(g, -1.45, -0.12, 1.4, 0.38, 0.03, wd, ed, 0.035);
            g.save();
            g.translate(0.75, 0.05);
            g.rotate(0.18);
            RR(g, -0.65, -0.17, 1.3, 0.38, 0.03, wd, ed, 0.035);
            g.restore();
            RR(g, -1.45, -0.36, 1.3, 0.16, 0.03, '#6b4524', ed, 0.03);
            for (let i = 0; i < 5; i++)
              P(
                g,
                tr41(
                  [
                    [-1, -0.3],
                    [1, -0.3],
                    [0.6, 0.3],
                    [-0.8, 0.3],
                  ],
                  -0.05 + hx(i, 880) * 0.3,
                  -0.3 + hx(i, 881) * 0.3,
                  hx(i, 882) * 6,
                  0.08,
                ),
                wd,
                ed,
                0.012,
              );
          } else {
            RR(g, -1.45, -0.12, 2.9, 0.38, 0.03, wd, ed, 0.035);
            RR(g, -1.45, -0.38, 2.9, 0.17, 0.03, artVars.VAR === 2 ? '#7a756c' : '#6b4524', ed, 0.03);
            for (const x of [-0.5, 0.5]) L(g, x, -0.1, x, 0.24, 'rgba(20,10,4,.3)', 0.012);
          }
          for (const s of [-1, 1]) {
            if (br && s > 0) continue;
            RR(g, s * 1.45 - 0.1, -0.42, 0.2, 0.74, 0.06, artVars.VAR === 2 ? '#9a958a' : '#5e3a1e', ed, 0.03);
            C(g, s * 1.45, -0.36, 0.06, artVars.VAR === 2 ? '#a8a296' : '#6e4428', ed, 0.015);
          }
          if (artVars.VAR === 0) {
            RR(g, -0.2, 0.3, 0.4, 0.12, 0.02, '#7a2b2f', '#3a1014', 0.012);
          }
        });
      },
    },
    shrine: {
      name: 'Shrine & offerings',
      cat: 'Furniture',
      hug: 1,
      w: 2,
      h: 1,
      nv: 4,
      vn: ['Golden idol', 'Stone goddess with flowers', 'Dark idol', 'Wayside shrine (wood)'],
      light: { r: 2, c: '255,190,110' },
      draw(g) {
        fixed(() => {
          const wood = artVars.VAR === 3,
            dark = artVars.VAR === 2,
            st = wood ? '#7a5530' : dark ? '#4a4640' : '#8f8a80',
            sd = wood ? '#2a1a0c' : '#2a2723';
          glowC(g, 1, 0.25, '255,190,110');
          g.beginPath();
          g.moveTo(-0.95, -0.48);
          g.lineTo(0.95, -0.48);
          g.lineTo(0.95, -0.2);
          g.quadraticCurveTo(0.9, 0.15, 0, 0.2);
          g.quadraticCurveTo(-0.9, 0.15, -0.95, -0.2);
          g.closePath();
          P(
            g,
            [
              [-0.95, -0.48],
              [0.95, -0.48],
              [0.95, -0.18],
              [0.7, 0.08],
              [0.3, 0.18],
              [-0.3, 0.18],
              [-0.7, 0.08],
              [-0.95, -0.18],
            ],
            st,
            sd,
            0.035,
          );
          P(
            g,
            [
              [-0.7, -0.45],
              [0.7, -0.45],
              [0.7, -0.22],
              [0.45, -0.02],
              [-0.45, -0.02],
              [-0.7, -0.22],
            ],
            wood ? '#5e4024' : dark ? '#2e2b28' : '#6b675f',
            null,
          );
          RR(g, -0.2, -0.44, 0.4, 0.3, 0.04, dark ? '#3a3634' : '#a8a296', sd, 0.02);
          if (artVars.VAR === 0) {
            C(g, 0, -0.3, 0.12, GOLD, '#5a4312', 0.02);
            C(g, 0, -0.3, 0.06, '#e2c25a');
            C(g, -0.04, -0.33, 0.02, '#fff3b0');
          } else if (artVars.VAR === 1) {
            C(g, 0, -0.3, 0.12, '#cfc8b8', '#3a3630', 0.02);
            for (let i = 0; i < 6; i++) {
              const a = (i / 6) * TAU;
              C(g, Math.cos(a) * 0.08, -0.3 + Math.sin(a) * 0.08, 0.025, '#e8d8c8');
            }
            for (let i = 0; i < 6; i++)
              C(
                g,
                -0.4 + i * 0.16,
                0.06 + hx(i, 890) * 0.06,
                0.04,
                ['#e85d75', '#f2d14b', '#ffffff', '#b892f0'][i % 4],
                'rgba(0,0,0,.3)',
                0.008,
              );
          } else if (artVars.VAR === 2) {
            g.save();
            g.translate(0, -0.3);
            P(
              g,
              [
                [-0.1, -0.08],
                [0.1, -0.08],
                [0.1, 0.05],
                [0.05, 0.1],
                [-0.05, 0.1],
                [-0.1, 0.05],
              ],
              '#d8d0bb',
              '#2a2018',
              0.015,
            );
            C(g, -0.04, -0.01, 0.025, '#7a1010');
            C(g, 0.04, -0.01, 0.025, '#7a1010');
            for (const s of [-1, 1])
              P(
                g,
                [
                  [s * 0.08, -0.07],
                  [s * 0.2, -0.16],
                  [s * 0.12, -0.03],
                ],
                '#2a2420',
                null,
              );
            g.restore();
            for (let i = 0; i < 4; i++) C(g, -0.4 + i * 0.25, 0.02, 0.04, 'rgba(110,14,14,.6)');
            bone41(g, 0.35, 0, 0.55, 0.08, 0.025);
          } else {
            P(
              g,
              [
                [-0.18, -0.46],
                [0, -0.56],
                [0.18, -0.46],
                [0.18, -0.4],
                [-0.18, -0.4],
              ],
              '#6e4428',
              '#2a1a0c',
              0.015,
            );
            C(g, 0, -0.3, 0.09, '#a8a296', '#3a3630', 0.015);
          }
          for (const x of [-0.5, -0.38, 0.42, 0.55]) {
            C(g, x, -0.12, 0.035, '#efe6cf', '#a89c80', 0.008);
            g.save();
            g.translate(x, -0.12);
            flame(g, 0.04);
            g.restore();
          }
          if (artVars.VAR !== 2)
            for (const [x, c] of [
              [-0.18, '#c9a33a'],
              [-0.08, '#c9a33a'],
              [0.12, '#b33a2a'],
              [0.22, '#e0a032'],
            ])
              C(g, x, 0.02, 0.035, c, 'rgba(0,0,0,.35)', 0.008);
          RR(g, -0.06, -0.05, 0.12, 0.1, 0.03, '#8a5a32', '#2a1a0c', 0.01);
        });
      },
    },
    bathtub: {
      name: 'Bathtub',
      cat: 'Furniture',
      w: 1,
      h: 2,
      nv: 4,
      vn: ['Wooden tub', 'Copper tub', 'Clawfoot tub', 'Empty wooden tub'],
      draw(g) {
        fixed(() => {
          const v = artVars.VAR,
            body = ['#8a5a2c', '#b06a3a', '#e8e2d4', '#8a5a2c'][v],
            ed = v === 2 ? '#4a4640' : '#2a1708';
          if (v === 2)
            for (const [x, y] of [
              [-0.36, -0.8],
              [0.36, -0.8],
              [-0.36, 0.8],
              [0.36, 0.8],
            ])
              C(g, x, y, 0.07, GOLD, '#4a3510', 0.012);
          P(g, ell41(0.45, 0.92, 24), body, ed, 0.04);
          if (v === 0 || v === 3) {
            g.save();
            P(g, ell41(0.45, 0.92, 24), null, null);
            g.clip();
            for (let i = -4; i <= 4; i++) L(g, i * 0.1, -1, i * 0.1, 1, 'rgba(40,20,8,.35)', 0.012);
            g.restore();
            for (const y of [-0.55, 0.55]) L(g, -0.42, y, 0.42, y, '#3a3d42', 0.03);
          }
          if (v === 1) P(g, ell41(0.4, 0.86, 24), null, 'rgba(255,220,180,.4)', 0.02);
          P(g, ell41(0.35, 0.8, 24), v === 3 ? '#6e4428' : v === 2 ? '#f4f0e6' : '#5e3a1e', null);
          if (v !== 3) {
            P(g, ell41(0.32, 0.74, 24), '#7fb0bc', 'rgba(40,80,90,.4)', 0.012);
            for (let i = 0; i < 14; i++)
              C(
                g,
                (hx(i, 900) - 0.5) * 0.4,
                -0.2 + (hx(i, 901) - 0.5) * 1,
                0.025 + hx(i, 902) * 0.04,
                'rgba(255,255,255,.75)',
              );
            L(g, -0.18, 0.3, 0.1, 0.32, 'rgba(255,255,255,.5)', 0.012);
          } else {
            for (let i = 0; i < 3; i++) C(g, (hx(i, 903) - 0.5) * 0.3, 0.3 + i * 0.1, 0.03, 'rgba(40,80,90,.3)');
          }
          if (v === 2) RR(g, -0.08, -0.92, 0.16, 0.1, 0.03, GOLD, '#4a3510', 0.01);
          RR(g, 0.3, 0.55, 0.2, 0.12, 0.03, '#e8dcc4', 'rgba(40,30,20,.5)', 0.01);
        });
      },
    },
  });
}
