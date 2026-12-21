// Stamp art: cabin and riverside set, town, graveyard and camp extras.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import { artVars } from '../kit/art-vars.js';
import { TAU } from '../../terrain/art/texture-kit.js';
import { C, INK, L, P, RR, candle, flame } from '../kit/draw.js';
import { STAMPS, glowC, hx } from './core-set.js';

/* ---------- v10 stamps: cabin & riverside set, plus town / graveyard / camp extras ---------- */
// fixed(): draw with the variant's material shift switched off (cloth colours chosen explicitly per variant)
export const fixed = (fn) => {
  const s = artVars.VSTR;
  artVars.VSTR = 0;
  fn();
  artVars.VSTR = s;
};
// blanket / cloth colours, in this order so older maps keep their look (v0 red, v1 blue, v2 green)
export const BLANKETS = [
  ['#7d2b2f', '#9c4348'],
  ['#2f4a7a', '#4a68a0'],
  ['#3d6a3a', '#5a8a52'],
  ['#c9a234', '#e0c060'],
  ['#5a3a6b', '#7a5a8e'],
  ['#8a8478', '#a8a296'],
  ['#8a5a32', '#a87a4a'],
];
// rug palettes: [outer, trim, centre]
export const RUGS = [
  ['#2f4a6b', '#d2a54c', '#7a2431'],
  ['#7a2431', '#d2a54c', '#2f4a6b'],
  ['#3d6a3a', '#e0c98a', '#7a2431'],
  ['#5a3a6b', '#d2a54c', '#2f6a6b'],
  ['#8a5a32', '#efe2c0', '#3d6a3a'],
  ['#c9a234', '#7a2431', '#efe2c0'],
];
export const PLANK = ['#8a6238', '#94693d', '#7f5a33'];

/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  Object.assign(STAMPS.bed, {
    nv: 7,
    draw(g) {
      RR(g, -0.45, -0.95, 0.9, 1.9, 0.05, '#5e3b1d', '#24150a', 0.05);
      RR(g, -0.38, -0.86, 0.76, 1.74, 0.04, '#e9e1cf');
      RR(g, -0.3, -0.8, 0.6, 0.3, 0.08, '#fbf8f0', '#c9c0ac', 0.02);
      const [b1, b2] = BLANKETS[artVars.VAR % 7];
      fixed(() => {
        RR(g, -0.41, -0.36, 0.82, 1.25, 0.05, b1, '#3a1a14', 0.03);
        L(g, -0.39, -0.25, 0.39, -0.25, b2, 0.05);
      });
    },
  });
  Object.assign(STAMPS.roundrug, {
    nv: 6,
    draw(g) {
      fixed(() => {
        const [o, t, c] = RUGS[artVars.VAR % 6];
        C(g, 0, 0, 0.95, o);
        C(g, 0, 0, 0.82, null, t, 0.05);
        C(g, 0, 0, 0.5, c, t, 0.03);
        C(g, 0, 0, 0.2, t);
      });
    },
  });
  Object.assign(STAMPS.rug, {
    nv: 6,
    draw(g) {
      fixed(() => {
        const [o, t, c] = [[RUGS[1][0], RUGS[1][1], RUGS[1][2]], RUGS[0], RUGS[2], RUGS[3], RUGS[4], RUGS[5]][
          artVars.VAR % 6
        ];
        RR(g, -0.95, -1.45, 1.9, 2.9, 0.04, o);
        RR(g, -0.85, -1.35, 1.7, 2.7, 0.02, null, t, 0.05);
        RR(g, -0.72, -1.22, 1.44, 2.44, 0.02, null, t, 0.02);
        P(
          g,
          [
            [0, -0.9],
            [0.5, 0],
            [0, 0.9],
            [-0.5, 0],
          ],
          c,
          t,
          0.03,
        );
        P(
          g,
          [
            [0, -0.45],
            [0.25, 0],
            [0, 0.45],
            [-0.25, 0],
          ],
          o,
          t,
          0.02,
        );
        for (let x = -0.85; x <= 0.86; x += 0.1) {
          L(g, x, -1.45, x, -1.53, '#d9c9a3', 0.02);
          L(g, x, 1.45, x, 1.53, '#d9c9a3', 0.02);
        }
      });
    },
  });
  Object.assign(STAMPS, {
    // Furniture
    bunkbed: {
      name: 'Bunk bed',
      cat: 'Furniture',
      w: 1,
      h: 2,
      sh: 'rect',
      nv: 7,
      draw(g) {
        const [b1, b2] = BLANKETS[artVars.VAR % 7];
        RR(g, -0.47, -0.97, 0.94, 1.94, 0.05, '#5e3b1d', '#24150a', 0.05);
        RR(g, -0.4, -0.88, 0.76, 1.76, 0.04, '#e9e1cf', '#8a7a5a', 0.015);
        RR(g, -0.33, -0.82, 0.56, 0.28, 0.08, '#fbf8f0', '#c9c0ac', 0.02);
        fixed(() => {
          RR(g, -0.42, -0.38, 0.78, 1.22, 0.05, b1, '#3a1a14', 0.03);
          L(g, -0.4, -0.27, 0.34, -0.27, b2, 0.05);
        });
        for (const [x, y] of [
          [-0.47, -0.97],
          [0.47, -0.97],
          [-0.47, 0.97],
          [0.47, 0.97],
        ])
          RR(g, x - 0.08, y - 0.08, 0.16, 0.16, 0.02, '#4a2e16', '#1a0f06', 0.02);
        for (const x of [0.4, 0.54]) L(g, x, -0.1, x, 0.75, '#6b4524', 0.04);
        for (let y = -0.02; y < 0.75; y += 0.14) L(g, 0.4, y, 0.54, y, '#7a5230', 0.03);
      },
    },
    stove: {
      name: 'Kitchen stove',
      cat: 'Furniture',
      w: 2,
      h: 1,
      sh: 'rect',
      nv: 4,
      noGen: 1,
      light: { r: 1.8, c: '255,160,70' },
      draw(g) {
        g.save();
        g.translate(0.58, -0.05);
        glowC(g, 0.8, 0.22, '255,160,70');
        g.restore();
        RR(g, -0.95, -0.45, 1.9, 0.9, 0.05, '#3a3a3e', '#121214', 0.05);
        RR(g, -0.88, -0.39, 1.76, 0.07, 0.03, 'rgba(255,255,255,.1)');
        for (const x of [-0.58, -0.08]) {
          C(g, x, -0.06, 0.2, '#232326', '#0a0a0b', 0.03);
          C(g, x, -0.06, 0.13, null, 'rgba(255,255,255,.14)', 0.015);
        }
        RR(g, 0.3, -0.34, 0.56, 0.5, 0.03, '#2a2a2d', '#0a0a0b', 0.03);
        RR(g, 0.38, -0.22, 0.4, 0.24, 0.06, '#1a1210');
        g.save();
        g.translate(0.58, -0.1);
        flame(g, 0.11);
        g.restore();
        RR(g, -0.92, 0.25, 1.84, 0.14, 0.02, '#6e6a64', '#2a2825', 0.02);
        L(g, 0.38, 0.07, 0.78, 0.07, '#8a8d92', 0.025);
      },
    },
    pantryshelf: {
      name: 'Pantry shelves',
      cat: 'Furniture',
      w: 2,
      h: 0.6,
      sh: 'rect',
      nv: 4,
      noGen: 1,
      draw(g) {
        RR(g, -0.95, -0.28, 1.9, 0.56, 0.03, '#5e3b1d', '#1f1309', 0.05);
        RR(g, -0.9, -0.22, 1.8, 0.44, 0.02, '#3a2410');
        fixed(() => {
          let x = -0.84,
            i = 0;
          while (x < 0.66) {
            const k = (i * 7 + artVars.VAR * 3) % 5;
            if (k === 0) {
              C(g, x + 0.09, 0, 0.09, '#e0cc8a', '#5a4a2a', 0.012);
              C(g, x + 0.09, 0, 0.045, null, 'rgba(90,70,30,.5)', 0.008);
              x += 0.2;
            } else if (k === 1) {
              C(g, x + 0.06, -0.08, 0.06, '#9fc0b8', '#2a3a38', 0.012);
              C(g, x + 0.06, 0.09, 0.055, '#c27a3a', '#3a1a0a', 0.012);
              C(g, x + 0.06, -0.08, 0.025, '#e8e2d0');
              x += 0.15;
            } else if (k === 2) {
              RR(g, x, -0.16, 0.2, 0.32, 0.08, '#b39a6b', '#4a3a22', 0.015);
              L(g, x + 0.03, -0.1, x + 0.17, -0.1, 'rgba(74,58,34,.6)', 0.012);
              x += 0.23;
            } else if (k === 3) {
              ['#4a7a4a', '#7a2431', '#2f4a6b'].forEach((c, j) => {
                C(g, x + 0.05 + j * 0.07, j % 2 ? 0.07 : -0.06, 0.035, c, '#151515', 0.01);
              });
              x += 0.24;
            } else {
              C(g, x + 0.1, 0, 0.1, '#9a7040', '#3a2410', 0.015);
              for (const [dx, dy] of [
                [-0.03, -0.03],
                [0.03, 0.01],
                [-0.01, 0.04],
              ])
                C(g, x + 0.1 + dx, dy, 0.03, '#b8453a', '#3a120a', 0.008);
              x += 0.22;
            }
            i++;
          }
        });
      },
    },
    storeclutter: {
      name: 'Store clutter',
      cat: 'Furniture',
      w: 1,
      h: 1,
      nat: 1,
      nv: 4,
      noGen: 1,
      draw(g) {
        g.save();
        g.rotate(0.15 + artVars.VAR * 0.3);
        RR(g, -0.42, -0.4, 0.4, 0.4, 0.03, '#a3763f', '#43290f', 0.03);
        L(g, -0.39, -0.37, -0.05, -0.03, 'rgba(67,41,15,.6)', 0.03);
        g.restore();
        C(g, 0.2, -0.14, 0.19, '#b39a6b', '#4a3a22', 0.03);
        C(g, 0.2, -0.3, 0.05, '#8a7448', '#4a3a22', 0.012);
        C(g, -0.2, 0.24, 0.14, '#a8572e', '#3d1a0a', 0.025);
        C(g, -0.2, 0.24, 0.08, '#2a1408');
        C(g, 0.22, 0.26, 0.17, '#9a7040', '#3a2410', 0.03);
        C(g, 0.22, 0.26, 0.11, null, 'rgba(58,36,16,.6)', 0.012);
        fixed(() => {
          for (let i = 0; i < 4; i++)
            C(
              g,
              0.22 + (hx(i, 440) - 0.5) * 0.14,
              0.26 + (hx(i, 441) - 0.5) * 0.14,
              0.045,
              ['#b8453a', '#e0c060', '#8a6a9a', '#6f8a3a'][(i + artVars.VAR) % 4],
              '#2a1408',
              0.008,
            );
        });
      },
    },
    alchemytable: {
      name: 'Alchemy table',
      cat: 'Furniture',
      w: 2,
      h: 1,
      sh: 'rect',
      nv: 4,
      noGen: 1,
      light: { r: 1.6, c: '140,230,150' },
      draw(g) {
        glowC(g, 0.7, 0.2, '140,230,150');
        RR(g, -0.92, -0.42, 1.84, 0.84, 0.05, '#5a3a1e', '#1f1309', 0.05);
        RR(g, -0.75, -0.3, 0.5, 0.36, 0.01, '#ece3cc', '#8a7a5a', 0.012);
        L(g, -0.5, -0.3, -0.5, 0.06, 'rgba(90,70,40,.5)', 0.01);
        fixed(() => {
          const fl = [
            ['#5fd07a', '#1f5a2a'],
            ['#7a8af0', '#22285a'],
            ['#e05a8a', '#5a1a30'],
            ['#f0c040', '#5a4010'],
          ];
          for (let i = 0; i < 3; i++) {
            const [c, s] = fl[(i + artVars.VAR) % 4],
              x = 0.05 + i * 0.22,
              y = i % 2 ? 0.12 : -0.1;
            C(g, x, y, 0.08, c, s, 0.015);
            C(g, x - 0.025, y - 0.025, 0.025, 'rgba(255,255,255,.7)');
          }
          C(g, 0.72, 0.15, 0.1, '#8a857c', '#2f2c28', 0.02);
          C(g, 0.72, 0.15, 0.055, '#3a3632');
          L(g, 0.68, 0.12, 0.85, -0.02, '#c8c0b0', 0.03);
          candle(g, -0.7, 0.25);
        });
      },
    },
    // Buildings & town
    deck: {
      name: 'Wooden deck',
      cat: 'Buildings & town',
      w: 1,
      h: 1,
      sh: 'none',
      nv: 5,
      draw(g) {
        fixed(() => {
          const n = 5,
            st = 1 / n;
          for (let i = 0; i < n; i++) {
            const y = -0.5 + i * st;
            if (artVars.VAR === 4 && i === 2) {
              RR(g, -0.5, y + 0.006, 1, st - 0.012, 0.01, '#2c4a52');
              continue;
            }
            RR(g, -0.5, y + 0.006, 1, st - 0.012, 0.01, PLANK[(i + artVars.VAR) % 3], '#2c1a09', 0.014);
            if (hx(i, 400) > 0.35) {
              const x = -0.45 + hx(i, 401) * 0.6;
              L(g, x, y + st * 0.5, x + 0.25, y + st * 0.5, 'rgba(44,26,9,.35)', 0.01);
            }
            for (const x of [-0.44, 0.44]) C(g, x, y + st / 2, 0.012, '#2c1a09');
          }
          const post = (x, y) => {
            C(g, x, y, 0.11, '#5a3a1e', '#24150a', 0.025);
            C(g, x, y, 0.055, null, 'rgba(36,21,10,.5)', 0.012);
          };
          if (artVars.VAR === 1 || artVars.VAR === 2) {
            post(-0.4, -0.4);
            post(0.4, -0.4);
          }
          if (artVars.VAR === 2) {
            post(-0.4, 0.4);
            post(0.4, 0.4);
          }
          if (artVars.VAR === 3) {
            C(g, 0.15, 0.05, 0.2, null, '#c8b080', 0.05);
            C(g, 0.15, 0.05, 0.12, null, '#b49a6a', 0.05);
            C(g, 0.15, 0.05, 0.05, null, '#a08a5a', 0.04);
          }
        });
      },
    },
    jetty: {
      name: 'Jetty',
      cat: 'Buildings & town',
      w: 2,
      h: 4,
      sh: 'rect',
      nv: 4,
      noGen: 1,
      draw(g) {
        const n = 16,
          st = 4 / n;
        for (let i = 0; i < n; i++)
          RR(g, -0.85, -2 + i * st + 0.01, 1.7, st - 0.02, 0.015, PLANK[i % 3], '#2c1a09', 0.014);
        for (const x of [-0.72, 0.72]) for (let i = 0; i < n; i++) C(g, x, -2 + (i + 0.5) * st, 0.012, '#2c1a09');
        for (const x of [-0.92, 0.92])
          for (const y of [-1.82, -0.6, 0.6, 1.82]) {
            C(g, x, y, 0.13, '#5a3a1e', '#24150a', 0.025);
            C(g, x, y, 0.065, null, 'rgba(36,21,10,.5)', 0.012);
          }
      },
    },
    porch: {
      name: 'Porch roof',
      cat: 'Buildings & town',
      roof: 1,
      w: 3,
      h: 1.5,
      sh: 'rect',
      nv: 4,
      draw(g) {
        RR(g, -1.5, -0.75, 3, 1.5, 0.02, '#7a5530', '#24150a', 0.045);
        for (let x = -1.3; x < 1.5; x += 0.2) L(g, x, -0.73, x, 0.6, 'rgba(40,22,8,.45)', 0.014);
        const gr = g.createLinearGradient(0, -0.75, 0, 0.75);
        gr.addColorStop(0, 'rgba(30,15,40,.2)');
        gr.addColorStop(1, 'rgba(255,240,200,.08)');
        g.fillStyle = gr;
        g.fillRect(-1.48, -0.73, 2.96, 1.46);
        RR(g, -1.5, 0.58, 3, 0.17, 0.02, '#5a3a1e', '#24150a', 0.025);
        for (const x of [-1.38, 0, 1.38]) RR(g, x - 0.08, 0.58, 0.16, 0.17, 0.02, '#3a240f');
      },
    },
    roofshingle: {
      name: 'Shingle roof',
      cat: 'Buildings & town',
      roof: 1,
      w: 2,
      h: 2,
      sh: 'rect',
      nv: 4,
      draw(g) {
        const half = (y0, y1, col) => {
          RR(g, -1, y0, 2, y1 - y0, 0.02, col, '#24150a', 0.04);
          const n = 6,
            rh = (y1 - y0) / n;
          for (let j = 1; j < n; j++) L(g, -0.97, y0 + j * rh, 0.97, y0 + j * rh, 'rgba(40,20,10,.55)', 0.014);
          for (let j = 0; j < n; j++) {
            const off = j % 2 ? 0.11 : 0;
            for (let x = -0.89 + off; x < 0.97; x += 0.22)
              L(g, x, y0 + j * rh + 0.012, x, y0 + (j + 1) * rh - 0.012, 'rgba(40,20,10,.4)', 0.01);
          }
        };
        half(-1, 0, '#8a4a36');
        half(0, 1, '#6a3628');
        RR(g, -1.02, -0.06, 2.04, 0.12, 0.02, '#4a2418', '#1a0c08', 0.025);
      },
    },
    roofthatch: {
      name: 'Thatch roof',
      cat: 'Buildings & town',
      roof: 1,
      w: 2,
      h: 2,
      sh: 'rect',
      nv: 4,
      draw(g) {
        const half = (y0, y1, col, s) => {
          RR(g, -1, y0, 2, y1 - y0, 0.06, col, '#3a2a10', 0.045);
          for (let i = 0; i < 110; i++) {
            const x = -0.95 + hx(i, 420 + s) * 1.9,
              y = y0 + 0.05 + hx(i, 421 + s) * (y1 - y0 - 0.14);
            L(
              g,
              x,
              y,
              x + (hx(i, 422) - 0.5) * 0.05,
              y + (s ? 0.11 : -0.11) * (y0 < 0 ? -1 : 1),
              'rgba(90,60,20,.45)',
              0.01,
            );
          }
          for (let j = 1; j < 4; j++) {
            const y = y0 + (j * (y1 - y0)) / 4;
            L(g, -0.97, y, 0.97, y, 'rgba(90,60,20,.35)', 0.014);
          }
        };
        half(-1, 0, '#d0b064', 0);
        half(0, 1, '#a8884a', 1);
        RR(g, -1.02, -0.09, 2.04, 0.18, 0.05, '#8a6a32', '#3a2a10', 0.025);
        for (let x = -0.85; x < 0.9; x += 0.25) L(g, x, -0.09, x, 0.09, 'rgba(58,42,16,.6)', 0.014);
      },
    },
    marketstall: {
      name: 'Market stall',
      cat: 'Buildings & town',
      w: 2,
      h: 1.6,
      sh: 'rect',
      nv: 5,
      noGen: 1,
      draw(g) {
        const AW = [
          ['#c44a3a', '#efe2c0'],
          ['#2f4a7a', '#efe2c0'],
          ['#3d6a3a', '#e0c98a'],
          ['#c9a234', '#7a2431'],
          ['#5a3a6b', '#d2a54c'],
        ][artVars.VAR % 5];
        RR(g, -0.95, 0.32, 1.9, 0.42, 0.03, '#8a5c32', '#3a240f', 0.035);
        fixed(() => {
          for (let i = 0; i < 9; i++)
            C(
              g,
              -0.8 + i * 0.2,
              0.53,
              0.075,
              ['#b8453a', '#e0c060', '#6f8a3a', '#c27a3a'][(i + artVars.VAR) % 4],
              '#2a1408',
              0.01,
            );
        });
        fixed(() => {
          RR(g, -1, -0.8, 2, 1.12, 0.03, AW[0], '#2a120b', 0.04);
          for (let x = -0.75; x < 1; x += 0.5) RR(g, x, -0.78, 0.25, 1.08, 0.0, AW[1]);
          L(g, -1, -0.24, 1, -0.24, 'rgba(40,20,10,.5)', 0.02);
          for (let x = -0.875; x < 1; x += 0.25)
            C(g, x, 0.32, 0.125, Math.round((x + 1) / 0.25) % 2 ? AW[1] : AW[0], '#2a120b', 0.02);
        });
      },
    },
    signpost: {
      name: 'Signpost',
      cat: 'Buildings & town',
      w: 1.6,
      h: 1.6,
      nat: 1,
      nv: 4,
      noGen: 1,
      draw(g) {
        const arms = [
          [-0.3, 0.75],
          [2.2, 0.7],
          [1.2, 0.62],
          [3.9, 0.6],
        ].slice(0, 2 + (artVars.VAR % 3));
        for (const [a, l] of arms) {
          g.save();
          g.rotate(a);
          P(
            g,
            [
              [0.08, -0.08],
              [l - 0.12, -0.08],
              [l, 0],
              [l - 0.12, 0.08],
              [0.08, 0.08],
            ],
            '#a3763f',
            '#3a240f',
            0.025,
          );
          L(g, 0.16, 0, l - 0.2, 0, 'rgba(58,36,15,.5)', 0.012);
          g.restore();
        }
        C(g, 0, 0, 0.1, '#6b4524', '#24150a', 0.025);
      },
    },
    woodpile: {
      name: 'Woodpile',
      cat: 'Buildings & town',
      w: 2,
      h: 1,
      sh: 'rect',
      nv: 4,
      noGen: 1,
      draw(g) {
        for (let r = 0; r < 3; r++)
          for (let i = 0; i < 8 - (r % 2); i++) {
            const x = -0.82 + i * 0.235 + (r % 2) * 0.117,
              y = -0.28 + r * 0.27;
            C(g, x, y, 0.13, '#7a5532', '#2e1d0e', 0.02);
            C(g, x, y, 0.08, '#c8a06a');
            C(g, x, y, 0.045, null, 'rgba(90,60,30,.6)', 0.012);
          }
      },
    },
    haystack: {
      name: 'Haystack',
      cat: 'Buildings & town',
      w: 1.6,
      h: 1.6,
      nat: 1,
      nv: 3,
      noGen: 1,
      draw(g) {
        fixed(() => {
          if (artVars.VAR === 1) {
            for (const [x, y, a] of [
              [-0.38, -0.3, 0.1],
              [0.36, -0.25, -0.08],
              [0, 0.35, 0.04],
            ]) {
              g.save();
              g.translate(x, y);
              g.rotate(a);
              RR(g, -0.36, -0.22, 0.72, 0.44, 0.05, '#d6b864', '#5a4418', 0.03);
              for (const yy of [-0.08, 0.08]) L(g, -0.34, yy, 0.34, yy, 'rgba(110,80,20,.55)', 0.012);
              L(g, -0.12, -0.22, -0.12, 0.22, '#8a6a2a', 0.02);
              L(g, 0.12, -0.22, 0.12, 0.22, '#8a6a2a', 0.02);
              g.restore();
            }
            return;
          }
          C(g, 0, 0, 0.74, '#d6b864', '#5a4418', 0.04);
          for (let i = 0; i < 60; i++) {
            const a = hx(i, 450) * TAU,
              r0 = 0.08 + hx(i, 451) * 0.5;
            L(
              g,
              Math.cos(a) * r0,
              Math.sin(a) * r0,
              Math.cos(a) * (r0 + 0.16),
              Math.sin(a) * (r0 + 0.16),
              'rgba(120,85,20,.5)',
              0.012,
            );
          }
          C(g, 0, 0, 0.16, '#e4cc80', '#8a6a2a', 0.015);
          if (artVars.VAR === 2) {
            L(g, 0.1, 0.1, 0.95, 0.6, '#6b4524', 0.035);
            for (const d of [-0.05, 0, 0.05]) L(g, 0.1 + d, 0.1 - d, -0.1 + d, -0.1 - d * 2, '#8a8d92', 0.015);
          }
        });
      },
    },
    // Dungeon / graveyard
    spiralstairs: {
      name: 'Spiral stairs',
      cat: 'Dungeon',
      w: 2,
      h: 2,
      sh: 'none',
      nv: 3,
      noGen: 1,
      draw(g) {
        C(g, 0, 0, 0.95, '#5a554e', '#1c1b19', 0.05);
        const n = 12;
        for (let i = 0; i < n; i++) {
          const a0 = (i / n) * TAU - Math.PI / 2,
            a1 = ((i + 1) / n) * TAU - Math.PI / 2,
            t = i / (n - 1),
            c = `rgb(${(168 - t * 110) | 0},${(162 - t * 106) | 0},${(152 - t * 100) | 0})`;
          g.beginPath();
          g.moveTo(Math.cos(a0) * 0.2, Math.sin(a0) * 0.2);
          g.arc(0, 0, 0.86, a0, a1);
          g.lineTo(Math.cos(a1) * 0.2, Math.sin(a1) * 0.2);
          g.closePath();
          g.fillStyle = c;
          g.fill();
          g.strokeStyle = INK;
          g.lineWidth = 0.018;
          g.stroke();
        }
        C(g, 0, 0, 0.22, '#8f8a80', '#2c2a26', 0.03);
        L(g, 0, -0.22, 0, -0.86, INK, 0.03);
      },
    },
  });
}
