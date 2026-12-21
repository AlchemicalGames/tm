// Stamp art: graveyard and crypt stamps, the first stamps that are not in v63.
// Every key here is listed in TM1_STAMPS, so the v63 picture and catalog tests leave them out.
import { artVars } from '../kit/art-vars.js';
import { C, L, P, RR } from '../kit/draw.js';
import { STAMPS, hx } from './core-set.js';
import { fixed } from './cabin-town.js';
import { blob } from './wear-details.js';
import { bone41, ell41, skull41 } from './lairs-dungeon.js';

/** Stamps TM1 added after v63, in the order they are defined. */
export const TM1_STAMPS = ['chesttomb', 'gravecross', 'gravemound', 'crypthouse', 'ossuary', 'bonepile'];

const SD = '#22201d';
const STONE = ['#8f8a80', '#7d7a62', '#55514d', '#8a857a', '#6f6a60'];
const moss = (g, n, sx, sy, seed) => {
  for (let i = 0; i < n; i++)
    C(g, (hx(i, seed) - 0.5) * sx, (hx(i, seed + 1) - 0.5) * sy, 0.03 + hx(i, seed + 2) * 0.05, ['#5f7a3a', '#4a6a30', '#6f8a3a'][i % 3]);
};
const crack = (g, x, y, seed) => {
  let a = x, b = y;
  for (let i = 0; i < 4; i++) {
    const c = a + (hx(i, seed) - 0.5) * 0.25, d = b + 0.08 + hx(i, seed + 1) * 0.12;
    L(g, a, b, c, d, 'rgba(25,22,20,.7)', 0.014);
    a = c;
    b = d;
  }
};
const scatterBones = (g, n, rx, ry, seed, w = 0.035) => {
  for (let i = 0; i < n; i++) {
    const x = (hx(i, seed) - 0.5) * rx, y = (hx(i, seed + 1) - 0.5) * ry, a = hx(i, seed + 2) * 6.28, r = 0.1 + hx(i, seed + 3) * 0.1;
    bone41(g, x - Math.cos(a) * r, y - Math.sin(a) * r, x + Math.cos(a) * r, y + Math.sin(a) * r, w);
  }
};
const skullAt = (g, x, y, s, a = 0) => {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.scale(s, s);
  skull41(g, 1);
  g.restore();
};

/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  Object.assign(STAMPS, {
    chesttomb: {
      name: 'Chest tomb',
      cat: 'Buildings & town',
      w: 2,
      h: 1.2,
      sh: 'rect',
      nv: 4,
      noGen: 1,
      vn: ['Plain lid', 'Carved effigy', 'Lid pushed aside', 'Old & mossy'],
      draw(g) {
        fixed(() => {
          const V = artVars.VAR, st = V === 3 ? STONE[1] : STONE[0];
          RR(g, -0.95, -0.55, 1.9, 1.1, 0.04, '#5e5a52', SD, 0.04);
          if (V === 2) {
            RR(g, -0.8, -0.42, 1.6, 0.84, 0.02, '#120e0c', null);
            g.save();
            g.translate(0.25, 0.18);
            g.rotate(0.32);
            RR(g, -0.9, -0.5, 1.8, 1, 0.04, st, SD, 0.04);
            crack(g, -0.2, -0.45, 31);
            g.restore();
            bone41(g, -0.7, -0.25, -0.45, -0.1, 0.035);
            return;
          }
          RR(g, -0.9, -0.5, 1.8, 1, 0.04, st, SD, 0.04);
          RR(g, -0.8, -0.4, 1.6, 0.8, 0.03, null, 'rgba(40,36,30,.45)', 0.02);
          if (V === 1) {
            C(g, -0.6, 0, 0.13, '#a39d90', SD, 0.02);
            P(g, [[-0.45, -0.18], [0.55, -0.14], [0.7, 0], [0.55, 0.14], [-0.45, 0.18]], '#a39d90', SD, 0.02);
            L(g, -0.2, 0, 0.45, 0, '#6a665e', 0.05);
            L(g, -0.05, -0.12, -0.05, 0.12, '#6a665e', 0.04);
          } else {
            L(g, -0.15, 0, 0.35, 0, '#6a665e', 0.035);
            L(g, 0.03, -0.15, 0.03, 0.15, '#6a665e', 0.035);
          }
          crack(g, 0.6, -0.45, 33);
          if (V === 3) moss(g, 26, 1.8, 1, 35);
        });
      },
    },
    gravecross: {
      name: 'Grave marker',
      cat: 'Buildings & town',
      w: 1,
      h: 1.4,
      sh: 'rect',
      nv: 5,
      noGen: 1,
      vn: ['Celtic cross', 'Obelisk', 'Weeping angel', 'Toppled angel', 'Leaning wooden cross'],
      draw(g) {
        fixed(() => {
          const V = artVars.VAR;
          RR(g, -0.36, 0.25, 0.72, 0.4, 0.04, '#6c6860', SD, 0.025);
          if (V === 0) {
            L(g, 0, 0.4, 0, -0.62, SD, 0.2);
            L(g, 0, 0.4, 0, -0.62, STONE[3], 0.15);
            L(g, -0.32, -0.3, 0.32, -0.3, SD, 0.18);
            L(g, -0.32, -0.3, 0.32, -0.3, STONE[3], 0.13);
            C(g, 0, -0.3, 0.2, null, SD, 0.08);
            C(g, 0, -0.3, 0.2, null, STONE[3], 0.045);
            C(g, 0, -0.3, 0.05, '#6a665e');
          } else if (V === 1) {
            P(g, [[-0.16, 0.35], [0.16, 0.35], [0.1, -0.5], [0, -0.66], [-0.1, -0.5]], STONE[2], SD, 0.025);
            L(g, 0, -0.62, 0.1, 0.35, '#3c3936', 0.03);
          } else if (V === 2 || V === 3) {
            g.save();
            if (V === 3) {
              g.translate(0.25, 0.1);
              g.rotate(1.35);
            }
            for (const s of [-1, 1])
              P(g, [[s * 0.06, -0.25], [s * 0.42, -0.5], [s * 0.38, -0.05], [s * 0.12, 0.2]], '#b0aa9c', SD, 0.02);
            RR(g, -0.13, -0.3, 0.26, 0.62, 0.1, '#bdb7a9', SD, 0.022);
            C(g, 0, -0.38, 0.11, '#c6c0b2', SD, 0.02);
            L(g, -0.08, -0.25, 0.08, -0.15, '#7d786d', 0.02);
            g.restore();
            if (V === 3) {
              C(g, -0.25, -0.45, 0.1, '#c6c0b2', SD, 0.02);
              moss(g, 10, 0.8, 1, 41);
            }
          } else {
            g.save();
            g.rotate(0.22);
            L(g, 0, 0.45, 0, -0.6, '#2a1c10', 0.13);
            L(g, 0, 0.45, 0, -0.6, '#6e5236', 0.09);
            L(g, -0.28, -0.32, 0.28, -0.32, '#2a1c10', 0.12);
            L(g, -0.28, -0.32, 0.28, -0.32, '#6e5236', 0.08);
            g.restore();
          }
        });
      },
    },
    gravemound: {
      name: 'Grave mound',
      cat: 'Buildings & town',
      w: 1.2,
      h: 2,
      sh: 'none',
      nv: 3,
      noGen: 1,
      vn: ['Fresh earth', 'Grassed over, wooden marker', 'Stone cairn'],
      draw(g) {
        fixed(() => {
          const V = artVars.VAR;
          P(g, ell41(0.48, 0.85, 18, 0.08, 50 + V), V === 1 ? '#5f6e36' : '#5e4630', 'rgba(30,20,10,.6)', 0.025);
          P(g, ell41(0.34, 0.7, 16, 0.1, 53), V === 1 ? '#6d7d3c' : '#6e5236', null);
          if (V === 0) for (let i = 0; i < 14; i++) C(g, (hx(i, 54) - 0.5) * 0.6, (hx(i, 55) - 0.5) * 1.3, 0.04, '#4a3420');
          if (V === 1) {
            for (let i = 0; i < 18; i++) {
              const x = (hx(i, 56) - 0.5) * 0.8, y = (hx(i, 57) - 0.5) * 1.5;
              L(g, x, y, x + 0.02, y - 0.07, '#7a8a3a', 0.014);
            }
            L(g, 0, -0.95, 0, -0.55, '#2a1c10', 0.08);
            L(g, -0.15, -0.82, 0.15, -0.82, '#2a1c10', 0.07);
          }
          if (V === 2)
            for (let i = 0; i < 16; i++)
              blob(g, (hx(i, 58) - 0.5) * 0.6, (hx(i, 59) - 0.5) * 1.3, 0.08 + hx(i, 60) * 0.06, 61 + i, ['#8a857a', '#76726a', '#9a958a'][i % 3], SD, 0.015);
        });
      },
    },
    crypthouse: {
      name: 'Family crypt',
      cat: 'Buildings & town',
      w: 3,
      h: 3,
      sh: 'rect',
      nojit: 1,
      nv: 3,
      noGen: 1,
      vn: ['Grey stone, slate roof', 'Roof fallen in', 'Iron gates, dark stone'],
      draw(g) {
        fixed(() => {
          const V = artVars.VAR, dark = V === 2, wall = dark ? '#4a4643' : '#8a857a', roof = dark ? '#34363b' : '#5d6168';
          for (let i = 0; i < 2; i++) RR(g, -0.55 + i * 0.05, 1.1 + i * 0.14, 1.1 - i * 0.1, 0.16, 0.02, '#7d786e', SD, 0.02);
          RR(g, -1.4, -1.4, 2.8, 2.55, 0.04, wall, SD, 0.05);
          if (V === 1) {
            RR(g, -1.22, -1.22, 2.44, 2.2, 0.03, '#1a1614', null);
            for (let i = 0; i < 14; i++)
              blob(g, (hx(i, 70) - 0.5) * 2, (hx(i, 71) - 0.5) * 1.9, 0.12 + hx(i, 72) * 0.12, 73 + i, ['#5d6168', '#7d786e', '#4e5157'][i % 3], SD, 0.02);
            for (const [x, y, a] of [[-0.9, -0.5, 0.1], [0.7, 0.3, -0.4]]) {
              g.save();
              g.translate(x, y);
              g.rotate(a);
              RR(g, -0.5, -0.1, 1, 0.2, 0.02, '#4a3420', SD, 0.02);
              g.restore();
            }
            moss(g, 30, 2.6, 2.4, 90);
          } else {
            P(g, [[-1.32, -1.32], [0, -0.1], [1.32, -1.32]], roof, SD, 0.03);
            P(g, [[-1.32, 1.02], [0, -0.1], [1.32, 1.02]], roof, SD, 0.03);
            P(g, [[-1.32, -1.32], [0, -0.1], [-1.32, 1.02]], dark ? '#2b2d31' : '#4e5157', SD, 0.03);
            P(g, [[1.32, -1.32], [0, -0.1], [1.32, 1.02]], dark ? '#3c3e43' : '#686c73', SD, 0.03);
            for (let i = 1; i < 6; i++) {
              const k = i / 6;
              L(g, -1.32 * (1 - k), -1.32 + 1.22 * k, 1.32 * (1 - k), -1.32 + 1.22 * k, 'rgba(20,20,22,.35)', 0.012);
              L(g, -1.32 * (1 - k), 1.02 - 1.12 * k, 1.32 * (1 - k), 1.02 - 1.12 * k, 'rgba(20,20,22,.35)', 0.012);
            }
            C(g, 0, -0.1, 0.12, wall, SD, 0.02);
          }
          RR(g, -0.4, 0.98, 0.8, 0.12, 0.02, dark ? '#1c1d20' : '#3a3c40', SD, 0.02);
          if (dark) for (let i = 0; i < 6; i++) L(g, -0.35 + i * 0.14, 0.96, -0.35 + i * 0.14, 1.12, '#5a5d62', 0.02);
          for (const x of [-1.25, 1.25]) C(g, x, 1.0, 0.13, dark ? '#5a5652' : '#a39d90', SD, 0.025);
        });
      },
    },
    ossuary: {
      name: 'Ossuary niches',
      cat: 'Dungeon',
      w: 2,
      h: 0.6,
      sh: 'none',
      hug: 1,
      nv: 3,
      noGen: 1,
      vn: ['Skulls in niches', 'Stacked long bones', 'Shrouded bodies on shelves'],
      draw(g) {
        fixed(() => {
          const V = artVars.VAR;
          RR(g, -1, -0.3, 2, 0.6, 0.02, '#4a4540', SD, 0.035);
          for (let i = 0; i < 4; i++) {
            const x = -0.75 + i * 0.5;
            RR(g, x - 0.21, -0.24, 0.42, 0.44, V === 2 ? 0.02 : 0.15, '#17120f', null);
            if (V === 0) skullAt(g, x, -0.02, 0.38, (hx(i, 80) - 0.5) * 0.5);
            else if (V === 1) for (let k = 0; k < 4; k++) bone41(g, x - 0.17, -0.16 + k * 0.1, x + 0.17, -0.16 + k * 0.1, 0.03);
            else {
              RR(g, x - 0.17, -0.2, 0.34, 0.36, 0.08, '#b5ab92', '#4a3a26', 0.015);
              for (let k = 0; k < 3; k++) L(g, x - 0.15, -0.1 + k * 0.1, x + 0.15, -0.08 + k * 0.1, '#8a7d62', 0.012);
            }
          }
        });
      },
    },
    bonepile: {
      name: 'Bone heap',
      cat: 'Dungeon',
      w: 2,
      h: 2,
      sh: 'none',
      noOutline: 1,
      nv: 3,
      noGen: 1,
      vn: ['Heap of skulls', 'Scattered heap', 'Charnel pit'],
      draw(g) {
        fixed(() => {
          const V = artVars.VAR;
          if (V === 2) {
            P(g, ell41(0.85, 0.8, 20, 0.1, 100), '#2a2420', SD, 0.03);
            P(g, ell41(0.65, 0.6, 18, 0.1, 101), '#140f0c', null);
            scatterBones(g, 14, 1.1, 1, 102, 0.03);
            for (let i = 0; i < 4; i++) skullAt(g, (hx(i, 104) - 0.5) * 0.9, (hx(i, 105) - 0.5) * 0.8, 0.32, hx(i, 106) * 2);
            return;
          }
          P(g, ell41(0.8, 0.75, 20, 0.15, 110 + V), 'rgba(60,52,40,.55)', null);
          scatterBones(g, V ? 26 : 18, V ? 1.6 : 1.3, V ? 1.5 : 1.2, 112 + V);
          const n = V ? 4 : 11;
          for (let i = 0; i < n; i++) {
            const r = V ? 0.6 : 0.5 * Math.sqrt(hx(i, 120)), a = hx(i, 121) * 6.28;
            skullAt(g, Math.cos(a) * r, Math.sin(a) * r, 0.36, (hx(i, 122) - 0.5) * 1.2);
          }
          if (!V) skullAt(g, 0, -0.05, 0.42, 0);
        });
      },
    },
  });
}
