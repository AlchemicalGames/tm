// Stamp art: farm (crops, scarecrow, carts, horse, trough) and fences.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import { artVars } from '../kit/art-vars.js';
import { TAU } from '../../terrain/art/texture-kit.js';
import { C, INK, INK_RGB, L, P, RR, WOOD, WOOD_D, hatch, mute, wash } from '../kit/draw.js';
import { STAMPS, WE, hx, rockShape } from './core-set.js';
import { fixed } from './cabin-town.js';
import { blob, leaf } from './wear-details.js';
import { STRAW, blades, crow } from './foliage-farm.js';
import { ANIM_STILL } from './animated.js';
// fences (wall tool)
export const WALLS3 = {
  picketfence: {
    name: 'Picket fence',
    h: 0.14,
    draw(g) {
      fixed(() => {
        const c = ['#ece6d8', '#a8a49a', '#8a6238'][artVars.VAR];
        L(g, -0.6, 0, 0.6, 0, '#6e5a44', 0.03);
        for (let i = 0; i < 6; i++) {
          if (artVars.VAR === 1 && hx(i, 905) < 0.25) continue;
          const x = -0.5 + i * 0.2;
          RR(g, x - 0.04, -0.055, 0.08, 0.11, 0.015, c, INK, 0.012);
        }
        for (const x of [-0.5, 0.5])
          RR(g, x - 0.06, -0.06, 0.12, 0.12, 0.02, artVars.VAR === 0 ? '#d8d2c4' : '#5a3a1e', INK, 0.015);
      });
    },
  },
  railfence: {
    name: 'Split-rail fence',
    h: 0.22,
    draw(g) {
      for (const [y0, y1] of [
        [-0.06, 0.05],
        [0.05, -0.04],
      ]) {
        if (artVars.VAR === 2 && y0 > 0) {
          L(g, -0.62, y0, -0.05, (y0 + y1) / 2, INK, 0.065);
          L(g, -0.62, y0, -0.05, (y0 + y1) / 2, '#8a6a48', 0.045);
          L(g, 0.08, 0.08, 0.55, 0.14, '#8a6a48', 0.045);
          continue;
        }
        L(g, -0.62, y0, 0.62, y1, INK, 0.065);
        L(g, -0.62, y0, 0.62, y1, '#8a6a48', 0.045);
        L(g, -0.6, y0 - 0.012, 0.6, y1 - 0.012, 'rgba(255,240,210,.25)', 0.012);
      }
      for (const x of [-0.5, 0.5]) RR(g, x - 0.07, -0.09, 0.14, 0.18, 0.03, '#6a4a2a', INK, 0.02);
      if (artVars.VAR === 1)
        fixed(() => {
          for (let i = 0; i < 6; i++) C(g, -0.45 + hx(i, 906) * 0.9, (hx(i, 907) - 0.5) * 0.1, 0.03, '#6f8a3a');
        });
    },
  },
  wattlefence: {
    name: 'Wattle fence',
    h: 0.18,
    draw(g) {
      RR(g, -0.62, -0.07, 1.24, 0.14, 0.05, artVars.VAR === 1 ? '#5a4430' : '#8a6a44', INK, 0.025);
      fixed(() => {
        for (let k = 0; k < 3; k++) {
          g.beginPath();
          for (let i = 0; i <= 60; i++) {
            const x = -0.6 + i * 0.02,
              y = (k - 1) * 0.035 + Math.sin(x * 15.7 + k * 1.6) * 0.022;
            i ? g.lineTo(x, y) : g.moveTo(x, y);
          }
          g.strokeStyle = 'rgba(50,30,15,.6)';
          g.lineWidth = 0.01;
          g.stroke();
        }
        for (let i = 0; i < 7; i++) C(g, -0.6 + i * 0.2, 0, 0.03, '#4a3420', INK, 0.008);
        if (artVars.VAR === 2) {
          RR(g, 0.06, -0.075, 0.28, 0.15, 0.02, '#2a1e14');
          for (const x of [0.1, 0.2, 0.3]) L(g, x, -0.07, x + 0.02, 0.07, '#8a6a44', 0.012);
        }
      });
    },
  },
  drystone: {
    name: 'Dry-stone wall',
    h: 0.38,
    jf: '#7a746a',
    js: null,
    jdraw(g, pc) {
      let cx = 0,
        cy = 0;
      for (const [x, y] of pc) {
        cx += x;
        cy += y;
      }
      cx /= pc.length;
      cy /= pc.length;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + 0.4;
        rockShape(
          g,
          cx + Math.cos(a) * 0.085,
          cy + Math.sin(a) * 0.085,
          0.085,
          940 + i,
          ['#b0a99c', '#a39c8f', '#c2bbad', '#9a948a'][i],
        );
      }
    },
    draw(g) {
      const e = WE(0.64),
        nS = artVars.JL ? Math.max(3, Math.round((2 * e) / 0.19)) : 7,
        sp = artVars.JL ? (2 * e) / nS : 0.19,
        x00 = artVars.JL ? -e + sp / 2 : -0.58;
      RR(g, -e, -0.17, 2 * e, 0.34, artVars.JL ? 0 : 0.08, '#7a746a', null);
      for (let r = 0; r < 2; r++)
        for (let i = 0; i < nS; i++) {
          const x = x00 + i * sp + (r ? 0.09 : 0) + (hx(i + r * 7, 910) - 0.5) * 0.04,
            y = (r ? 0.075 : -0.075) + (hx(i + r * 7, 911) - 0.5) * 0.03;
          if (artVars.VAR === 2 && x > -0.02 && x < 0.32) continue;
          if (artVars.JL && (x < -e + 0.04 || x > e - 0.04)) continue;
          rockShape(
            g,
            x,
            y,
            0.085 + hx(i + r * 7, 912) * 0.03,
            i + r * 7 + 910,
            ['#b0a99c', '#a39c8f', '#c2bbad', '#9a948a'][(i + r) % 4],
          );
        }
      if (artVars.VAR === 1)
        fixed(() => {
          for (let i = 0; i < 8; i++) C(g, -0.55 + hx(i, 913) * 1.1, (hx(i, 914) - 0.5) * 0.25, 0.04, '#6f8a3a');
        });
      if (artVars.VAR === 2)
        for (let i = 0; i < 4; i++)
          rockShape(g, 0.05 + hx(i, 915) * 0.25, 0.2 + hx(i, 916) * 0.1, 0.06, i + 917, '#a39c8f');
    },
  },
};

/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  Object.assign(STAMPS, {
    cornstalks: {
      name: 'Maize plants',
      cat: 'Yard & farm',
      nat: 1,
      noOutline: 1,
      sh: 'none',
      w: 1.2,
      h: 1.2,
      nv: 3,
      noGen: 1,
      draw(g) {
        const cols = artVars.VAR ? ['#d0b866', '#b8a050', '#e0c878'] : ['#6f9a3c', '#8ab04a', '#a6c45c'];
        if (artVars.VAR === 2) {
          for (let i = 0; i < 9; i++)
            C(g, (hx(i, 860) - 0.5) * 0.8, (hx(i, 861) - 0.5) * 0.8, 0.03, '#a89048', INK, 0.01);
          for (let i = 0; i < 5; i++) {
            const a = hx(i, 862) * TAU,
              x = (hx(i, 863) - 0.5) * 0.6,
              y = (hx(i, 864) - 0.5) * 0.6;
            L(g, x, y, x + Math.cos(a) * 0.4, y + Math.sin(a) * 0.4, '#c8b060', 0.025);
          }
          return;
        }
        for (const [j, [x, y]] of [
          [-0.22, -0.2],
          [0.2, -0.15],
          [-0.05, 0.22],
          [0.28, 0.25],
        ].entries()) {
          fixed(() => blades(g, x, y, 8, 0.26, 0.44, cols, 865 + j * 4, undefined, undefined, 0.05));
          C(g, x, y, 0.04, '#e0c050', INK, 0.01);
          for (let k = 0; k < 5; k++) L(g, x, y, x + (k - 2) * 0.025, y - 0.08, '#d8b860', 0.008);
        }
      },
    },
    pumpkins: {
      name: 'Pumpkin patch',
      cat: 'Yard & farm',
      nat: 1,
      w: 1.2,
      h: 1.2,
      nv: 3,
      noGen: 1,
      draw(g) {
        g.lineCap = 'round';
        for (let i = 0; i < 6; i++) {
          const a = hx(i, 870) * TAU;
          g.beginPath();
          g.moveTo(0, 0);
          g.quadraticCurveTo(Math.cos(a + 0.6) * 0.3, Math.sin(a + 0.6) * 0.3, Math.cos(a) * 0.5, Math.sin(a) * 0.5);
          g.strokeStyle = INK;
          g.lineWidth = 0.03;
          g.stroke();
          g.strokeStyle = mute('#5f8a32');
          g.lineWidth = 0.018;
          g.stroke();
          leaf(g, Math.cos(a) * 0.35, Math.sin(a) * 0.35, a, 0.09, '#6f9a3c');
        }
        const set =
          artVars.VAR === 1
            ? [[0, 0, 0.32, '#d8742a']]
            : artVars.VAR === 2
              ? [
                  [-0.2, -0.12, 0.16, '#6a8a3a'],
                  [0.18, -0.05, 0.15, '#e0b030'],
                  [0, 0.22, 0.17, '#d8742a'],
                ]
              : [
                  [-0.22, -0.1, 0.17, '#d8742a'],
                  [0.2, -0.12, 0.14, '#e0842a'],
                  [0.02, 0.22, 0.19, '#c8642a'],
                ];
        fixed(() => {
          for (const [x, y, r, c] of set) {
            g.beginPath();
            g.ellipse(x, y, r * 1.12, r, 0, 0, TAU);
            g.fillStyle = mute(c);
            g.fill();
            g.strokeStyle = INK;
            g.lineWidth = 0.02;
            g.stroke();
            for (const k of [0.35, 0.7]) {
              g.beginPath();
              g.ellipse(x, y, k * r * 1.12, r * 0.97, 0, 0, TAU);
              g.strokeStyle = 'rgba(110,45,10,.35)';
              g.lineWidth = 0.01;
              g.stroke();
            }
            C(g, x - r * 0.3, y - r * 0.35, r * 0.25, 'rgba(255,240,200,.3)');
            L(g, x, y - r * 0.1, x + 0.03, y - r * 0.3, '#5a6a2a', 0.03);
          }
        });
      },
    },
    sheaves: {
      name: 'Wheat sheaves',
      cat: 'Yard & farm',
      nat: 1,
      w: 1.2,
      h: 1.2,
      nv: 3,
      noGen: 1,
      draw(g) {
        const stook = (x, y, r) => {
          for (let i = 0; i < 22; i++) {
            const a = (i / 22) * TAU + hx(i, 875) * 0.2;
            L(g, x, y, x + Math.cos(a) * r, y + Math.sin(a) * r, i % 2 ? STRAW : '#c8a848', 0.03);
          }
          C(g, x, y, r * 0.35, '#e0c070', INK, 0.015);
          C(g, x, y, r * 0.18, null, '#8a6a2a', 0.02);
        };
        const lying = (x, y, a) => {
          g.save();
          g.translate(x, y);
          g.rotate(a);
          for (let k = -3; k <= 3; k++) L(g, -0.32, k * 0.025, 0.2, k * 0.03, STRAW, 0.025);
          for (let k = -4; k <= 4; k++) C(g, 0.24, k * 0.03, 0.03, '#e0c060', `rgba(${INK_RGB},.6)`, 0.006);
          L(g, -0.05, -0.1, -0.05, 0.1, '#8a6a2a', 0.03);
          g.restore();
        };
        if (artVars.VAR === 0) stook(0, 0, 0.42);
        else if (artVars.VAR === 1) {
          lying(-0.1, -0.25, 0.2);
          lying(0.05, 0, -0.1);
          lying(-0.05, 0.27, 0.15);
        } else {
          stook(-0.12, -0.05, 0.34);
          g.save();
          g.translate(0.3, 0.3);
          g.rotate(0.4);
          g.beginPath();
          g.arc(0, 0, 0.14, Math.PI * 0.9, Math.PI * 1.9);
          g.strokeStyle = INK;
          g.lineWidth = 0.04;
          g.stroke();
          g.strokeStyle = '#b8bcc2';
          g.lineWidth = 0.025;
          g.stroke();
          L(g, 0.12, -0.02, 0.25, 0.1, '#7a5532', 0.035);
          g.restore();
        }
      },
    },
    scarecrow: {
      name: 'Scarecrow',
      cat: 'Yard & farm',
      w: 1.3,
      h: 1,
      nv: 4,
      noGen: 1,
      draw(g) {
        L(g, -0.58, 0, 0.58, 0, '#6b4524', 0.06);
        fixed(() => {
          const coat = ['#5a6a8a', '#7a3a2a', '#5a5a4a', '#6a5a3a'][artVars.VAR];
          RR(g, -0.36, -0.2, 0.72, 0.42, 0.08, coat, INK, 0.025);
          for (const [x, y, w, h, c] of [
            [-0.24, 0.02, 0.12, 0.12, '#a8452a'],
            [0.13, 0.06, 0.1, 0.1, '#c9a234'],
          ])
            RR(g, x, y, w, h, 0.01, c, INK, 0.01);
          for (const s of [-1, 1]) {
            for (let k = 0; k < 6; k++) {
              const a = (s > 0 ? 0 : Math.PI) + (k - 2.5) * 0.25;
              L(g, s * 0.55, 0, s * 0.55 + Math.cos(a) * 0.14, Math.sin(a) * 0.14, STRAW, 0.018);
            }
            RR(g, s > 0 ? 0.36 : -0.56, -0.1, 0.2, 0.2, 0.04, coat, INK, 0.02);
          }
          if (artVars.VAR === 1) {
            C(g, 0, 0, 0.2, '#d8742a', INK, 0.02);
            for (const k of [0.4, 0.75]) {
              g.beginPath();
              g.ellipse(0, 0, k * 0.2, 0.19, 0, 0, TAU);
              g.strokeStyle = 'rgba(110,45,10,.35)';
              g.lineWidth = 0.01;
              g.stroke();
            }
            L(g, 0, -0.2, 0.03, -0.27, '#5a6a2a', 0.03);
          } else if (artVars.VAR === 3) {
            C(g, 0, 0, 0.17, '#c8b088', INK, 0.02);
            L(g, -0.13, 0.12, 0.13, 0.13, '#a8282e', 0.05);
            L(g, 0, -0.17, 0.02, -0.04, '#7a6040', 0.012);
          } else {
            C(g, 0, 0, 0.24, '#b89a50', INK, 0.022);
            C(g, 0, 0, 0.14, '#c8a858', `rgba(${INK_RGB},.6)`, 0.012);
            L(g, -0.2, 0.06, 0.2, 0.06, '#7a2431', 0.025);
            for (let k = 0; k < 8; k++) {
              const a = (k / 8) * TAU;
              L(g, Math.cos(a) * 0.22, Math.sin(a) * 0.22, Math.cos(a) * 0.28, Math.sin(a) * 0.28, STRAW, 0.012);
            }
          }
          if (artVars.VAR === 2) {
            crow(g, 0.44, -0.06, -0.4);
            P(
              g,
              [
                [-0.36, 0.1],
                [-0.25, 0.22],
                [-0.3, 0.1],
              ],
              '#2a2420',
            );
          }
        });
      },
    },
    foodcrate: {
      name: 'Crate of produce',
      cat: 'Yard & farm',
      w: 1,
      h: 1,
      sh: 'rect',
      nv: 6,
      noGen: 1,
      draw(g) {
        RR(g, -0.44, -0.36, 0.88, 0.72, 0.03, '#a3763f', '#43290f', 0.045);
        RR(g, -0.37, -0.29, 0.74, 0.58, 0.02, '#5a3a1e', null);
        fixed(() => {
          const F = [
              ['#b8282e', '#e86a5a'],
              ['#7aa443', '#b8d47a'],
              ['#e07a20', '#f09a40'],
              ['#b08a5a', '#d0aa80'],
              ['#c8c040', '#ecec90'],
              ['#d8742a', '#f0a050'],
            ][artVars.VAR],
            cols = artVars.VAR === 5 ? 2 : artVars.VAR === 1 ? 3 : 5,
            rows = artVars.VAR === 5 ? 2 : artVars.VAR === 1 ? 2 : 3,
            r = 0.29 / Math.max(cols, rows * 1.25);
          for (let j = 0; j < rows; j++)
            for (let i = 0; i < cols; i++) {
              const s = i + j * 7,
                x = -0.37 + ((i + 0.5) * 0.74) / cols + (hx(s, 880) - 0.5) * 0.04,
                y = -0.29 + ((j + 0.5) * 0.58) / rows + (hx(s, 881) - 0.5) * 0.04;
              if (artVars.VAR === 2) {
                g.save();
                g.translate(x, y);
                g.rotate(0.5 + hx(s, 882));
                RR(g, -r * 1.4, -r * 0.45, r * 2.8, r * 0.9, r * 0.45, F[0], INK, 0.008);
                L(g, r * 1.4, 0, r * 1.9, 0, '#5f8a32', 0.02);
                g.restore();
              } else {
                C(g, x, y, r * 1.15, F[0], INK, 0.012);
                C(g, x - r * 0.3, y - r * 0.3, r * 0.35, F[1]);
                if (artVars.VAR === 1) C(g, x, y, r * 0.5, null, `rgba(${INK_RGB},.4)`, 0.008);
                if (artVars.VAR === 0 || artVars.VAR === 4) L(g, x, y - r, x + 0.015, y - r - 0.03, '#5a3a1e', 0.012);
              }
            }
          for (const y of [-0.36, 0.36]) L(g, -0.44, y, 0.44, y, '#8a6238', 0.03);
        });
      },
    },
    basket: {
      name: 'Basket of goods',
      cat: 'Yard & farm',
      w: 0.8,
      h: 0.8,
      nv: 5,
      noGen: 1,
      draw(g) {
        C(g, 0, 0, 0.34, '#b8925a', '#4a3018', 0.035);
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * TAU;
          L(
            g,
            Math.cos(a) * 0.24,
            Math.sin(a) * 0.24,
            Math.cos(a) * 0.33,
            Math.sin(a) * 0.33,
            'rgba(90,60,30,.5)',
            0.012,
          );
        }
        C(g, 0, 0, 0.25, '#6a4a2a', null);
        fixed(() => {
          if (artVars.VAR === 4) {
            P(
              g,
              [
                [-0.25, -0.12],
                [0.2, -0.22],
                [0.26, 0.15],
                [-0.18, 0.22],
              ],
              '#c9a234',
              INK,
              0.012,
            );
            L(g, -0.2, -0.05, 0.2, -0.12, '#7a2431', 0.015);
            return;
          }
          const [col, n, r] = [
            ['#b8282e', 7, 0.075],
            ['#f4ecd8', 6, 0.065],
            ['#3a4a8a', 16, 0.035],
            ['#c8a878', 5, 0.08],
          ][artVars.VAR];
          for (let i = 0; i < n; i++) {
            const a = hx(i, 885) * TAU,
              d = Math.sqrt(hx(i, 886)) * 0.16,
              x = Math.cos(a) * d,
              y = Math.sin(a) * d;
            if (artVars.VAR === 1) {
              g.beginPath();
              g.ellipse(x, y, r, r * 0.8, a, 0, TAU);
              g.fillStyle = mute(col);
              g.fill();
              g.strokeStyle = INK;
              g.lineWidth = 0.01;
              g.stroke();
            } else if (artVars.VAR === 3) {
              C(g, x, y, r, col, INK, 0.01);
              C(g, x, y, r * 0.45, '#8a6a48');
            } else {
              C(g, x, y, r, col, INK, 0.01);
              C(g, x - r * 0.3, y - r * 0.3, r * 0.3, 'rgba(255,255,255,.4)');
            }
          }
        });
        L(g, -0.3, -0.1, 0.3, 0.1, '#8a6238', 0.03);
      },
    },
    handcart: {
      name: 'Hand cart',
      cat: 'Yard & farm',
      w: 1.2,
      h: 2,
      sh: 'none',
      nv: 4,
      noGen: 1,
      draw(g) {
        for (const x of [-0.56, 0.56]) RR(g, x - 0.06, -0.05, 0.12, 0.6, 0.04, '#2a1a0c');
        L(g, -0.5, 0.25, 0.5, 0.25, '#3a3a3e', 0.035);
        RR(g, -0.48, -0.45, 0.96, 1.25, 0.04, WOOD, WOOD_D, 0.04);
        for (const x of [-0.16, 0.16]) L(g, x, -0.42, x, 0.77, 'rgba(40,22,8,.35)', 0.018);
        RR(g, -0.42, -0.39, 0.84, 1.13, 0.03, null, 'rgba(40,22,8,.6)', 0.02);
        for (const x of [-0.3, 0.3]) L(g, x, -0.45, x * 1.25, -0.98, '#6b4a2b', 0.05);
        L(g, -0.37, -0.92, 0.37, -0.92, '#6b4a2b', 0.04);
        fixed(() => {
          if (artVars.VAR === 1)
            for (let i = 0; i < 9; i++) {
              const x = (hx(i, 890) - 0.5) * 0.6,
                y = 0.15 + (hx(i, 891) - 0.5) * 0.9;
              C(g, x, y, 0.1, ['#7aa443', '#d8742a', '#b8282e'][i % 3], INK, 0.012);
            }
          if (artVars.VAR === 2)
            for (const [x, y, a] of [
              [-0.15, -0.1, 0.2],
              [0.17, 0.05, -0.3],
              [-0.1, 0.45, 0.1],
              [0.15, 0.5, 0.4],
            ]) {
              g.save();
              g.translate(x, y);
              g.rotate(a);
              g.beginPath();
              g.ellipse(0, 0, 0.2, 0.16, 0, 0, TAU);
              g.fillStyle = mute('#b39a6b');
              g.fill();
              g.strokeStyle = INK;
              g.lineWidth = 0.015;
              g.stroke();
              C(g, 0, -0.13, 0.04, '#8a7448', INK, 0.01);
              g.restore();
            }
          if (artVars.VAR === 3) {
            blob(g, 0, 0.17, 0.46, 892, mute(STRAW), INK, 0.02, 1.35);
            for (let i = 0; i < 20; i++) {
              const x = (hx(i, 893) - 0.5) * 0.7,
                y = 0.17 + (hx(i, 894) - 0.5) * 1,
                a = hx(i, 895) * 3;
              L(g, x, y, x + Math.cos(a) * 0.12, y + Math.sin(a) * 0.12, '#a88a3a', 0.01);
            }
          }
        });
      },
    },
    farmcart: {
      name: 'Market cart',
      cat: 'Yard & farm',
      w: 2,
      h: 3.6,
      sh: 'none',
      nv: 5,
      noGen: 1,
      draw(g) {
        for (const [x, y] of [
          [-0.9, -0.45],
          [0.9, -0.45],
          [-0.9, 0.95],
          [0.9, 0.95],
        ])
          RR(g, x - 0.07, y - 0.3, 0.14, 0.6, 0.04, '#2a1a0c');
        for (const y of [-0.45, 0.95]) L(g, -0.85, y, 0.85, y, '#3a3a3e', 0.04);
        RR(g, -0.8, -0.85, 1.6, 2.45, 0.04, WOOD, WOOD_D, 0.05);
        for (const x of [-0.4, 0, 0.4]) L(g, x, -0.82, x, 1.57, 'rgba(40,22,8,.35)', 0.02);
        RR(g, -0.74, -0.79, 1.48, 2.33, 0.03, null, 'rgba(40,22,8,.6)', 0.03);
        for (const x of [-0.35, 0.35]) L(g, x, -0.85, x * 0.85, -1.75, '#6b4a2b', 0.06);
        L(g, -0.3, -1.7, 0.3, -1.7, '#6b4a2b', 0.04);
        L(g, -0.4, -0.95, 0.4, -0.95, '#5a3a1e', 0.05);
        fixed(() => {
          if (artVars.VAR === 1)
            for (const [x, y, v] of [
              [-0.38, -0.45, 0],
              [0.38, -0.45, 1],
              [-0.38, 0.3, 2],
              [0.38, 0.3, 3],
              [-0.38, 1.05, 4],
              [0.38, 1.05, 0],
            ]) {
              RR(g, x - 0.32, y - 0.3, 0.64, 0.6, 0.03, '#a3763f', '#43290f', 0.025);
              const c = ['#b8282e', '#7aa443', '#e07a20', '#b08a5a', '#c8c040'][v];
              for (let k = 0; k < 6; k++)
                C(g, x - 0.18 + (k % 3) * 0.18, y - 0.1 + Math.floor(k / 3) * 0.2, 0.08, c, INK, 0.01);
            }
          if (artVars.VAR === 2) {
            blob(g, 0, 0.38, 0.72, 896, mute(STRAW), INK, 0.025, 1.65);
            for (let i = 0; i < 40; i++) {
              const x = (hx(i, 897) - 0.5) * 1.3,
                y = 0.38 + (hx(i, 898) - 0.5) * 2.1,
                a = hx(i, 899) * 3;
              L(g, x, y, x + Math.cos(a) * 0.15, y + Math.sin(a) * 0.15, '#a88a3a', 0.012);
            }
          }
          if (artVars.VAR === 3)
            for (const [x, y] of [
              [-0.38, -0.45],
              [0.38, -0.45],
              [-0.38, 0.3],
              [0.38, 0.3],
              [0, 1.05],
            ]) {
              C(g, x, y, 0.32, '#8a5a2c', '#2f1c0c', 0.03);
              C(g, x, y, 0.26, null, '#4b4b4b', 0.025);
              C(g, x, y, 0.18, '#9b6a38', '#5b3a1a', 0.015);
            }
          if (artVars.VAR === 4) {
            RR(g, -0.85, -0.8, 1.7, 2.35, 0.25, '#c8b890', INK, 0.03);
            for (let y = -0.6; y < 1.5; y += 0.35) L(g, -0.83, y, 0.83, y + 0.05, 'rgba(90,70,40,.45)', 0.02);
            L(g, -0.6, 1.5, 0.6, -0.7, 'rgba(90,70,40,.3)', 0.015);
          }
        });
      },
    },
  });
  Object.assign(STAMPS, {
    horse: {
      name: 'Horse',
      cat: 'Yard & farm',
      w: 1,
      h: 2.2,
      sh: 'none',
      noOutline: true,
      anim: 1,
      stay: 1,
      nv: 4,
      vn: ['Bay', 'Grey', 'Black', 'Cream'],
      noGen: 1,
      // v50: the horse breathes, grazes (head down, tugging at the grass), lifts its head to look about, flicks its ears and swishes its tail
      af(g, v, t, sd) {
        const sv = artVars.VAR;
        artVars.VAR = v % 4;
        try {
          fixed(() => {
            const [c, m] = [
                ['#7a4a2a', '#2a1a10'],
                ['#8a8a88', '#4a4a4a'],
                ['#3a3430', '#121010'],
                ['#e8e0d0', '#a8a090'],
              ][artVars.VAR],
              T = t / 1000 + sd * 0.37,
              sm = (x) => x * x * (3 - 2 * x);
            const u = (((T / 15 + sd * 0.131) % 1) + 1) % 1,
              down = u < 0.5 ? sm(Math.min(1, u / 0.08)) * sm(Math.min(1, (0.5 - u) / 0.08)) : 0,
              look = (1 - down) * Math.sin(T * 0.55 + sd) * 0.32,
              tug = down * Math.max(0, Math.sin(T * 3.1)) * 0.03,
              sw = Math.sin(T * 2.3 + sd) * (0.25 + 0.75 * Math.pow(Math.max(0, Math.sin(T * 0.42 + sd * 2)), 2)),
              br = 1 + Math.sin(T * 1.7 + sd) * 0.012,
              ear = Math.max(0, Math.sin(T * 0.9 + sd * 3)) > 0.92 ? Math.sin(T * 20) * 0.4 : 0;
            g.lineCap = 'round';
            g.save();
            g.fillStyle = 'rgba(35,22,70,.28)';
            g.beginPath();
            g.ellipse(0.1, 0.38, 0.33, 0.66, 0, 0, TAU);
            g.fill();
            g.beginPath();
            g.ellipse(0.1 + Math.sin(look) * 0.25, -0.5 - down * 0.06, 0.16, 0.42, look * 0.8, 0, TAU);
            g.fill();
            g.restore();
            g.beginPath();
            g.moveTo(0, 0.82);
            g.quadraticCurveTo(0.08 + sw * 0.12, 0.98, 0.03 + sw * 0.2, 1.08);
            g.strokeStyle = INK;
            g.lineWidth = 0.11;
            g.stroke();
            g.strokeStyle = m;
            g.lineWidth = 0.07;
            g.stroke();
            const el = (x, y, rx, ry, a) => {
              g.beginPath();
              g.ellipse(x, y, rx, ry, a || 0, 0, TAU);
              g.fillStyle = mute(c);
              g.fill();
              g.strokeStyle = INK;
              g.lineWidth = 0.03;
              g.stroke();
            };
            g.save();
            g.translate(0, 0.25);
            g.scale(br, 1);
            el(0, 0, 0.3, 0.62);
            g.beginPath();
            g.ellipse(0, 0, 0.3, 0.62, 0, 0, TAU);
            wash(g, -0.3, -0.62, 0.3, 0.62);
            g.beginPath();
            g.ellipse(0, 0, 0.3, 0.62, 0, 0, TAU);
            hatch(g, -0.3, -0.62, 0.3, 0.62);
            if (artVars.VAR === 3)
              for (let i = 0; i < 6; i++)
                C(g, (hx(i, 903) - 0.5) * 0.4, 0.05 + (hx(i, 904) - 0.5) * 0.7, 0.04, 'rgba(120,110,100,.35)');
            g.restore();
            g.save();
            g.translate(0, -0.2);
            g.rotate(look + tug * 0.6);
            g.translate(0, -down * 0.05 - tug);
            el(0, -0.25 - down * 0.03, 0.15, 0.3 + down * 0.04);
            g.save();
            g.translate(0, -0.62 - down * 0.06);
            g.scale(1 - down * 0.08, 1 - down * 0.08);
            el(0, 0, 0.12, 0.24);
            for (const s of [-1, 1]) {
              g.save();
              g.translate(s * 0.07, -0.17);
              g.rotate(s * 0.3 + (s > 0 ? ear : 0) + look * 0.3);
              el(0, 0, 0.03, 0.06);
              g.restore();
            }
            g.fillStyle = 'rgba(20,12,8,.35)';
            for (const s of [-1, 1]) {
              g.beginPath();
              g.arc(s * 0.04, 0.19, 0.014, 0, TAU);
              g.fill();
            }
            g.restore();
            g.beginPath();
            g.moveTo(0, -0.5);
            g.lineTo(0, 0.03);
            g.strokeStyle = INK;
            g.lineWidth = 0.085;
            g.stroke();
            g.strokeStyle = m;
            g.lineWidth = 0.06;
            g.stroke();
            g.restore();
          });
        } finally {
          artVars.VAR = sv;
        }
      },
      draw(g) {
        STAMPS.horse.af(g, artVars.VAR, ANIM_STILL, 0);
      },
    },
    trough: {
      name: 'Trough',
      cat: 'Yard & farm',
      w: 1.6,
      h: 0.7,
      sh: 'rect',
      nv: 3,
      noGen: 1,
      draw(g) {
        const stone = artVars.VAR === 1;
        RR(g, -0.75, -0.3, 1.5, 0.6, 0.06, stone ? '#a8a294' : '#7a5530', INK, 0.04);
        RR(g, -0.64, -0.2, 1.28, 0.4, 0.04, null, stone ? 'rgba(52,50,46,.6)' : 'rgba(40,22,8,.6)', 0.02);
        fixed(() => {
          if (artVars.VAR === 2) {
            RR(g, -0.62, -0.18, 1.24, 0.36, 0.03, STRAW);
            for (let i = 0; i < 14; i++) {
              const x = -0.55 + hx(i, 900) * 1.1,
                y = (hx(i, 901) - 0.5) * 0.3;
              L(g, x, y, x + 0.1, y + (hx(i, 902) - 0.5) * 0.08, '#a88a3a', 0.01);
            }
          } else {
            RR(g, -0.62, -0.18, 1.24, 0.36, 0.03, '#5f9cb8');
            L(g, -0.4, -0.05, -0.1, -0.05, 'rgba(255,255,255,.55)', 0.012);
            L(g, 0.1, 0.06, 0.35, 0.06, 'rgba(255,255,255,.4)', 0.012);
          }
        });
      },
    },
    farmgate: {
      name: 'Farm gate',
      cat: 'Walls & doors',
      w: 1,
      h: 0.24,
      snap: 'half',
      sh: 'none',
      nv: 3,
      noGen: 1,
      draw(g) {
        for (const x of [-0.5, 0.5]) RR(g, x - 0.08, -0.08, 0.16, 0.16, 0.02, '#5a3a1e', '#24150a', 0.02);
        const gate = (ang, broken) => {
          g.save();
          g.translate(-0.42, 0);
          g.rotate(ang);
          RR(g, 0, -0.045, 0.84, 0.09, 0.02, '#8a6238', INK, 0.02);
          for (let k = 1; k < 4; k++) L(g, k * 0.21, -0.045, k * 0.21, 0.045, 'rgba(40,22,8,.5)', 0.012);
          if (broken) L(g, 0.6, -0.04, 0.68, 0.05, 'rgba(0,0,0,.7)', 0.015);
          g.restore();
        };
        if (artVars.VAR === 0) gate(0);
        if (artVars.VAR === 1) gate(0.95);
        if (artVars.VAR === 2) gate(0.35, 1);
      },
    },
  });
  for (const k in WALLS3)
    STAMPS[k] = Object.assign(
      { cat: 'Walls & doors', w: 1, snap: 'half', wall: 1, sh: 'rect', noGen: 1, nv: 3 },
      WALLS3[k],
    );
  for (const k of ['picketfence', 'railfence']) STAMPS[k].sh = 'none';
}
