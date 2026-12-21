// Stamp art: forge, grindstone, water wheel, windmill, lamp posts, mausoleums and open graves.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import { artVars } from '../kit/art-vars.js';
import { TAU } from '../../terrain/art/texture-kit.js';
import { C, L, P, RR, flame } from '../kit/draw.js';
import { glowC, hx } from './core-set.js';
import { fixed } from './cabin-town.js';
import { blob } from './wear-details.js';
import { ST41, ell41, tr41 } from './lairs-dungeon.js';
import { millArms41, millBody41, wheel41 } from './curios-mills.js';
/* ===== Nature & terrain ===== */
export function cactus41(g, v) {
  const G = '#5f8a4a',
    GD = '#2a4a24',
    sp = (x, y, r, n) => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        g.fillStyle = 'rgba(250,245,220,.9)';
        g.beginPath();
        g.arc(x + Math.cos(a) * r * 0.75, y + Math.sin(a) * r * 0.75, 0.008, 0, TAU);
        g.fill();
      }
    };
  const ribbed = (x, y, r) => {
    C(g, x, y, r, G, GD, 0.025);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      L(
        g,
        x + Math.cos(a) * r * 0.25,
        y + Math.sin(a) * r * 0.25,
        x + Math.cos(a) * r * 0.95,
        y + Math.sin(a) * r * 0.95,
        'rgba(30,60,25,.45)',
        0.01,
      );
    }
    sp(x, y, r, 12);
  };
  if (v === 0) {
    for (const [x, y] of [
      [-0.3, -0.05],
      [0.28, 0.1],
    ]) {
      L(g, 0, 0, x, y, GD, 0.16);
      L(g, 0, 0, x, y, G, 0.12);
      ribbed(x, y, 0.11);
    }
    ribbed(0, 0, 0.2);
    return;
  }
  if (v === 1) {
    ribbed(0, 0, 0.3);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      C(g, Math.cos(a) * 0.06, Math.sin(a) * 0.06, 0.05, '#e85d75', '#7a2030', 0.01);
    }
    C(g, 0, 0, 0.03, '#f2d14b');
    return;
  }
  if (v === 2) {
    for (const [x, y, a, s] of [
      [0, 0.12, 0, 1],
      [-0.2, -0.12, -0.6, 0.85],
      [0.18, -0.18, 0.5, 0.8],
      [0.02, -0.32, 0.1, 0.6],
    ]) {
      g.save();
      g.translate(x, y);
      g.rotate(a);
      P(g, ell41(0.15 * s, 0.2 * s, 14), '#7a9a4a', GD, 0.022);
      for (let i = 0; i < 6; i++)
        C(
          g,
          (hx(i, (1000 + x * 10) | 0) - 0.5) * 0.2 * s,
          (hx(i, 1001) - 0.5) * 0.3 * s,
          0.008,
          'rgba(250,245,220,.9)',
        );
      g.restore();
    }
    for (const [x, y] of [
      [-0.3, -0.28],
      [0.3, -0.32],
      [0.12, -0.45],
    ])
      C(g, x, y, 0.045, '#b0306a', '#4a1028', 0.012);
    return;
  }
  for (const [x, y, r] of [
    [-0.18, 0.05, 0.17],
    [0.17, -0.08, 0.15],
    [0.05, 0.25, 0.12],
    [-0.05, -0.25, 0.11],
  ])
    ribbed(x, y, r);
}

/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  ST41({
    forge: {
      name: 'Forge with bellows',
      cat: 'Buildings & town',
      w: 3,
      h: 2,
      nv: 3,
      vn: ['Coal forge (lit)', 'Cold forge', 'Brick forge (lit)'],
      light: { r: 3.5, c: '255,140,60', off: [1] },
      draw(g) {
        fixed(() => {
          const lit = artVars.VAR !== 1,
            brick = artVars.VAR === 2,
            st = brick ? '#9a5a3e' : '#7f7a70',
            sd = brick ? '#3a1a10' : '#2a2620';
          if (lit) glowC(g, 1.3, 0.32, '255,140,60');
          RR(g, -1.45, -0.95, 1.65, 1.45, 0.05, st, sd, 0.045);
          if (brick)
            for (let r = 0; r < 6; r++) {
              const y = -0.95 + r * 0.24;
              L(g, -1.43, y, 0.18, y, 'rgba(40,15,8,.35)', 0.012);
              for (let x = -1.4 + (r % 2) * 0.15; x < 0.15; x += 0.3) L(g, x, y, x, y + 0.24, 'rgba(40,15,8,.35)', 0.012);
            }
          RR(g, -1.45, -0.95, 1.65, 0.32, 0.03, brick ? '#7a4430' : '#5f5b55', sd, 0.03);
          C(g, -0.62, -0.1, 0.48, '#2a2420', '#141210', 0.03);
          for (let i = 0; i < 24; i++) {
            const a = hx(i, 940) * TAU,
              d = Math.sqrt(hx(i, 941)) * 0.4,
              x = -0.62 + Math.cos(a) * d,
              y = -0.1 + Math.sin(a) * d;
            C(
              g,
              x,
              y,
              0.05,
              lit ? ['#e06020', '#f0a030', '#8a2a10', '#ffd070'][i % 4] : ['#4a4440', '#6a6460', '#3a3430'][i % 3],
            );
          }
          if (lit) {
            g.save();
            g.translate(-0.62, -0.12);
            flame(g, 0.25);
            g.restore();
          }
          g.save();
          g.translate(0.62, -0.2);
          g.rotate(-0.35);
          P(
            g,
            [
              [-0.55, -0.08],
              [0.2, -0.32],
              [0.32, 0],
              [0.2, 0.32],
              [-0.55, 0.08],
            ],
            '#6a4a30',
            '#2a1708',
            0.03,
          );
          for (let k = 0; k < 4; k++)
            L(g, -0.4 + k * 0.17, -0.1 - k * 0.05, -0.4 + k * 0.17, 0.1 + k * 0.05, 'rgba(30,15,5,.45)', 0.012);
          RR(g, 0.18, -0.36, 0.12, 0.72, 0.03, '#7a5530', '#2a1a0c', 0.02);
          L(g, 0.3, 0, 0.72, 0, '#4a2c18', 0.05);
          g.restore();
          L(g, 0.1, -0.03, -0.15, -0.03, '#3a3d42', 0.04);
          RR(g, 0.35, 0.38, 1.05, 0.52, 0.05, '#6e4a2a', '#1f1309', 0.035);
          RR(g, 0.43, 0.45, 0.89, 0.38, 0.03, '#4a6a76', null);
          L(g, 0.5, 0.55, 0.9, 0.56, 'rgba(255,255,255,.3)', 0.012);
          if (lit) for (let i = 0; i < 3; i++) C(g, 0.7 + i * 0.15, 0.62, 0.03, 'rgba(255,255,255,.4)');
          RR(g, -1.3, 0.62, 0.6, 0.12, 0.03, '#3a3d42', '#16171a', 0.015);
          L(g, -0.9, 0.62, -0.6, 0.86, '#3a3d42', 0.035);
        });
      },
    },
    grindstone: {
      name: 'Grindstone',
      cat: 'Buildings & town',
      w: 1,
      h: 1,
      nv: 3,
      vn: ['Wooden frame', 'Iron frame', 'Worn & mossy'],
      draw(g) {
        fixed(() => {
          const fr = artVars.VAR === 1 ? '#4a4d52' : '#6e4a2a',
            fd = artVars.VAR === 1 ? '#16171a' : '#1f1309';
          for (const x of [-0.38, 0.38]) RR(g, x - 0.05, -0.42, 0.1, 0.84, 0.02, fr, fd, 0.025);
          RR(g, -0.38, 0.3, 0.76, 0.08, 0.02, fr, fd, 0.02);
          RR(g, -0.42, -0.06, 0.84, 0.12, 0.03, '#3a3d42', '#16171a', 0.015);
          RR(g, -0.16, -0.36, 0.32, 0.72, 0.12, artVars.VAR === 2 ? '#8a8a7a' : '#a8a296', '#2a2723', 0.03);
          for (let i = 0; i < 5; i++) L(g, -0.14, -0.3 + i * 0.15, 0.14, -0.3 + i * 0.15, 'rgba(40,35,30,.3)', 0.01);
          L(g, -0.06, -0.34, -0.06, 0.34, 'rgba(255,255,255,.25)', 0.02);
          if (artVars.VAR === 2)
            for (let i = 0; i < 6; i++) C(g, (hx(i, 950) - 0.5) * 0.6, (hx(i, 951) - 0.5) * 0.7, 0.04, '#5f7a3a');
          RR(g, 0.42, -0.03, 0.12, 0.06, 0.02, fr, fd, 0.012);
          L(g, 0.54, 0, 0.54, 0.25, fr, 0.03);
          RR(g, 0.2, 0.36, 0.3, 0.08, 0.02, '#8a6238', fd, 0.012);
        });
      },
    },
    waterwheel: {
      name: 'Water wheel',
      cat: 'Buildings & town',
      w: 1.4,
      h: 3,
      nojit: 1,
      nv: 3,
      vn: ['Wooden wheel', 'Mossy wheel', 'Broken wheel'],
      draw(g) {
        fixed(() => wheel41(g, artVars.VAR === 2, artVars.VAR === 1));
      },
    },
    windmill: {
      name: 'Windmill',
      cat: 'Buildings & town',
      top: 1,
      w: 5,
      h: 5,
      nojit: 1,
      nv: 6,
      vn: [
        'Tower mill, cloth sails',
        'Tower mill, lattice sails',
        'Tower mill, broken sail',
        'Tower mill, no sails',
        'Post mill (wooden)',
        'Smock mill (eight-sided)',
      ],
      draw(g) {
        fixed(() => {
          const kind = artVars.VAR === 4 ? 1 : artVars.VAR === 5 ? 2 : 0;
          millBody41(g, kind);
          if (artVars.VAR !== 3) millArms41(g, artVars.VAR === 1 ? 1 : 0, 0.18, artVars.VAR === 2);
        });
      },
    },
    lamppost: {
      name: 'Street lamp',
      cat: 'Buildings & town',
      w: 1,
      h: 0.7,
      nv: 3,
      vn: ['Lit', 'Unlit', 'Double lamp (lit)'],
      light: { r: 3.2, c: '255,205,120', off: [1] },
      draw(g) {
        fixed(() => {
          const lit = artVars.VAR !== 1,
            xs = artVars.VAR === 2 ? [-0.32, 0.32] : [0];
          if (lit) glowC(g, 0.9, 0.35, '255,205,120');
          if (artVars.VAR === 2) {
            RR(g, -0.36, -0.03, 0.72, 0.06, 0.02, '#2a2826', '#141210', 0.015);
          }
          C(g, 0, 0, 0.09, '#2a2826', '#141210', 0.02);
          for (const x of xs) {
            RR(g, x - 0.13, -0.13, 0.26, 0.26, 0.04, lit ? '#f4d890' : '#6a6a62', '#141210', 0.025);
            P(
              g,
              [
                [x - 0.13, -0.13],
                [x + 0.13, -0.13],
                [x, 0],
              ],
              'rgba(0,0,0,.25)',
              null,
            );
            P(
              g,
              [
                [x + 0.13, 0.13],
                [x - 0.13, 0.13],
                [x, 0],
              ],
              'rgba(0,0,0,.12)',
              null,
            );
            L(g, x - 0.13, -0.13, x + 0.13, 0.13, '#2a2826', 0.018);
            L(g, x + 0.13, -0.13, x - 0.13, 0.13, '#2a2826', 0.018);
            C(g, x, 0, 0.05, '#2a2826', '#141210', 0.01);
            if (lit) C(g, x, 0, 0.035, '#fff3c0');
          }
        });
      },
    },
    mausoleum: {
      name: 'Mausoleum (crypt entrance)',
      cat: 'Buildings & town',
      w: 2,
      h: 3,
      sh: 'rect',
      nojit: 1,
      nv: 3,
      vn: ['Grey stone', 'Old & mossy', 'Dark gothic'],
      draw(g) {
        fixed(() => {
          const dark = artVars.VAR === 2,
            st = dark ? '#4f4b48' : '#9a958a',
            ro = dark ? '#3a3634' : '#7f7a70',
            sd = '#22201d';
          for (let i = 0; i < 3; i++)
            RR(g, -0.6 + i * 0.05, 1.05 + i * 0.13, 1.2 - i * 0.1, 0.15, 0.02, '#8a857c', sd, 0.02);
          RR(g, -0.95, -1.4, 1.9, 2.5, 0.04, st, sd, 0.045);
          P(
            g,
            [
              [-0.95, -1.4],
              [0, -1.4],
              [0, 1.1],
              [-0.95, 1.1],
            ],
            ro,
            null,
          );
          for (let i = 0; i < 9; i++) {
            const y = -1.35 + i * 0.3;
            L(g, -0.93, y, 0.93, y, 'rgba(30,28,25,.35)', 0.012);
          }
          L(g, 0, -1.4, 0, 1.1, '#2a2723', 0.035);
          RR(g, -1, 0.72, 2, 0.38, 0.03, dark ? '#5a5652' : '#aaa59a', sd, 0.035);
          for (const x of [-0.72, 0.72]) C(g, x, 0.98, 0.12, dark ? '#6a6662' : '#b8b2a6', sd, 0.025);
          RR(g, -0.3, 1.02, 0.6, 0.08, 0.01, dark ? '#2a2c30' : '#4a4d52', '#16171a', 0.015);
          if (artVars.VAR === 1)
            for (let i = 0; i < 22; i++)
              C(
                g,
                (hx(i, 970) - 0.5) * 1.8,
                (hx(i, 971) - 0.5) * 2.4,
                0.04 + hx(i, 972) * 0.06,
                ['#5f7a3a', '#6f8a3a', '#4a6a30'][i % 3],
              );
          if (dark) {
            P(
              g,
              [
                [-0.12, -0.2],
                [0, -0.55],
                [0.12, -0.2],
              ],
              '#2e2a28',
              sd,
              0.02,
            );
            C(g, 0, -0.9, 0.14, '#5a5652', sd, 0.02);
            L(g, 0, -1.02, 0, -0.78, '#2a2723', 0.02);
            L(g, -0.1, -0.92, 0.1, -0.92, '#2a2723', 0.02);
          } else {
            L(g, -0.12, -0.3, 0.12, -0.3, '#6a665e', 0.03);
            L(g, 0, -0.42, 0, -0.1, '#6a665e', 0.03);
          }
        });
      },
    },
    opengrave: {
      name: 'Open grave',
      cat: 'Buildings & town',
      w: 1.4,
      h: 2,
      sh: 'none',
      nv: 3,
      vn: ['Freshly dug, with shovel', 'Disturbed (clawed out)', 'Old sunken grave'],
      draw(g) {
        fixed(() => {
          if (artVars.VAR === 2) {
            P(g, ell41(0.5, 0.9, 18, 0.06, 980), '#6a7a3a', 'rgba(40,50,20,.5)', 0.02);
            P(g, ell41(0.38, 0.75, 18, 0.06, 981), '#5a5030', null);
            for (let i = 0; i < 20; i++) {
              const x = (hx(i, 982) - 0.5) * 0.9,
                y = (hx(i, 983) - 0.5) * 1.7;
              L(g, x, y, x + 0.02, y - 0.06, '#7a8a3a', 0.012);
            }
            RR(g, -0.3, -1, 0.6, 0.16, 0.05, '#8f8a80', '#2a2723', 0.02);
            return;
          }
          const dist = artVars.VAR === 1;
          if (dist)
            for (let i = 0; i < 24; i++) {
              const a = hx(i, 984) * TAU,
                r = 0.7 + hx(i, 985) * 0.35;
              blob(g, Math.cos(a) * r * 0.7, Math.sin(a) * r, 0.05 + hx(i, 986) * 0.05, 987 + i, '#5e4630');
            }
          else {
            blob(g, 0.48, 0.05, 0.38, 988, '#6e5236', '#2a1a0c', 0.025, 2.2);
            for (let i = 0; i < 10; i++) C(g, 0.4 + (hx(i, 989) - 0.5) * 0.4, (hx(i, 990) - 0.5) * 1.3, 0.04, '#5a4228');
          }
          RR(g, -0.38, -0.82, 0.76, 1.64, 0.04, '#4a3420', '#1f1309', 0.035);
          RR(g, -0.3, -0.74, 0.6, 1.48, 0.03, '#2a1c10', null);
          RR(g, -0.24, -0.66, 0.48, 1.32, 0.03, '#140e08', null);
          if (dist) {
            g.save();
            g.translate(0.1, 0.2);
            g.rotate(0.4);
            RR(g, -0.22, -0.5, 0.44, 1, 0.03, '#6e4a2a', '#1f1309', 0.02);
            g.restore();
            for (let i = 0; i < 5; i++)
              P(
                g,
                tr41(
                  [
                    [-1, -0.2],
                    [1, -0.25],
                    [0.8, 0.2],
                    [-0.9, 0.25],
                  ],
                  (hx(i, 991) - 0.5) * 1,
                  -0.95 + hx(i, 992) * 0.2,
                  hx(i, 993) * 3,
                  0.12,
                ),
                '#7a5530',
                '#1f1309',
                0.01,
              );
            for (const s of [-1, 1])
              for (let k = 0; k < 3; k++)
                L(g, s * 0.3 + k * 0.05 * s, -0.84, s * 0.34 + k * 0.05 * s, -1.0, '#2a1c10', 0.02);
            RR(g, -0.35, -1, 0.7, 0.14, 0.05, '#8f8a80', '#2a2723', 0.02);
            L(g, -0.1, -0.98, 0.05, -0.88, '#2a2723', 0.012);
          } else {
            g.save();
            g.translate(0.45, -0.2);
            g.rotate(0.5);
            RR(g, -0.025, -0.65, 0.05, 0.9, 0.02, '#8a6238', '#2a1a0c', 0.015);
            P(
              g,
              [
                [-0.13, 0.25],
                [0.13, 0.25],
                [0.1, 0.5],
                [0, 0.55],
                [-0.1, 0.5],
              ],
              '#7a7e86',
              '#16171a',
              0.015,
            );
            RR(g, -0.09, -0.72, 0.18, 0.07, 0.02, '#8a6238', '#2a1a0c', 0.012);
            g.restore();
          }
        });
      },
    },
  });
}
