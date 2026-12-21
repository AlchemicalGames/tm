// Stamp art: gallows, stocks and racks, webs and nests, mimics, portals and carcasses.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import { artVars } from '../kit/art-vars.js';
import { TAU } from '../../terrain/art/texture-kit.js';
import { C, GOLD, INK, L, P, RR, mute } from '../kit/draw.js';
import { STAMPS, glowC, hx, rockShape } from './core-set.js';
import { fixed } from './cabin-town.js';
import { blob } from './wear-details.js';
import {
  ST41,
  bone41,
  bonePile41,
  chain41,
  egg41,
  ell41,
  nestRing41,
  skull41,
  spider41,
  swirl41,
  teeth41,
  web41,
} from './lairs-dungeon.js';

/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  ST41({
    gallows: {
      name: 'Gallows',
      cat: 'Dungeon',
      w: 2,
      h: 2,
      nv: 3,
      nojit: 1,
      vn: ['Gallows with noose', 'Cut rope', 'Double gallows'],
      draw(g) {
        fixed(() => {
          const dbl = artVars.VAR === 2;
          RR(g, -0.95, -0.95, 1.9, 1.45, 0.03, '#8a6238', '#2a1a0c', 0.045);
          for (let i = 1; i < 8; i++) {
            const y = -0.95 + (i * 1.45) / 8;
            L(g, -0.93, y, 0.93, y, 'rgba(40,22,8,.4)', 0.012);
          }
          for (let i = 0; i < 3; i++)
            RR(g, -0.35, 0.5 + i * 0.15, 0.7, 0.15, 0.01, i % 2 ? '#7a5530' : '#835b34', '#2a1a0c', 0.02);
          const tr = dbl ? [-0.42, 0.42] : [0.08];
          for (const x of tr) {
            RR(g, x - 0.26, -0.52, 0.52, 0.52, 0.01, '#6b4a2b', '#1c1006', 0.03);
            L(g, x, -0.52, x, 0, 'rgba(20,10,4,.7)', 0.016);
            for (const s of [-1, 1]) C(g, x + s * 0.2, -0.26, 0.022, '#3a3d42');
          }
          const posts = dbl ? [-0.84, 0.84] : [-0.76];
          for (const x of posts) {
            RR(g, x - 0.08, -0.8, 0.24, 0.26, 0.02, 'rgba(20,10,4,.35)');
            RR(g, x - 0.12, -0.9, 0.24, 0.24, 0.02, '#3e2814', '#1f1309', 0.035);
            L(g, x - 0.08, -0.86, x + 0.08, -0.7, 'rgba(255,255,255,.12)', 0.02);
          }
          const bx0 = dbl ? -0.84 : -0.76,
            bx1 = dbl ? 0.84 : 0.3;
          if (!dbl)
            P(
              g,
              [
                [-0.7, -0.7],
                [-0.5, -0.75],
                [-0.45, -0.68],
                [-0.66, -0.62],
              ],
              '#6e4a2a',
              '#1f1309',
              0.02,
            );
          RR(g, bx0 - 0.05, -0.76, bx1 - bx0 + 0.1, 0.12, 0.02, 'rgba(20,10,4,.3)');
          RR(g, bx0 - 0.05, -0.86, bx1 - bx0 + 0.1, 0.15, 0.02, '#4a3018', '#1f1309', 0.035);
          L(g, bx0, -0.83, bx1, -0.83, 'rgba(255,255,255,.12)', 0.015);
          for (const x of tr) {
            L(g, x, -0.78, x, -0.4, '#c8b080', 0.024);
            if (artVars.VAR === 1) {
              for (const d of [-0.025, 0, 0.025]) L(g, x, -0.42, x + d, -0.35, '#c8b080', 0.01);
            } else {
              g.beginPath();
              g.ellipse(x, -0.25, 0.08, 0.12, 0, 0, TAU);
              g.strokeStyle = INK;
              g.lineWidth = 0.045;
              g.stroke();
              g.strokeStyle = mute('#c8b080');
              g.lineWidth = 0.028;
              g.stroke();
              for (let i = 0; i < 4; i++)
                L(g, x - 0.035, -0.43 + i * 0.025, x + 0.035, -0.41 + i * 0.025, '#8a7450', 0.01);
            }
          }
        });
      },
    },
    stocks: {
      name: 'Stocks & pillory',
      cat: 'Dungeon',
      w: 1.4,
      h: 1,
      nv: 3,
      vn: ['Pillory', 'Leg stocks', 'Double pillory'],
      draw(g) {
        fixed(() => {
          if (artVars.VAR === 1) {
            RR(g, -0.62, -0.42, 1.24, 0.28, 0.03, '#7a5530', '#2a1a0c', 0.035);
            for (const x of [-0.52, 0.52]) RR(g, x - 0.06, -0.16, 0.12, 0.5, 0.02, '#5e4024', '#1f1309', 0.025);
            RR(g, -0.62, 0.06, 1.24, 0.24, 0.02, '#8a6238', '#2a1a0c', 0.035);
            L(g, -0.62, 0.18, 0.62, 0.18, 'rgba(20,10,4,.6)', 0.014);
            for (const x of [-0.22, 0.22]) C(g, x, 0.18, 0.065, '#1c1208');
            C(g, 0, 0.18, 0.03, '#3a3d42', '#111', 0.01);
            return;
          }
          const dbl = artVars.VAR === 2,
            bw = dbl ? 1.34 : 0.98,
            xs = dbl ? [-0.34, 0.34] : [0];
          RR(g, -bw / 2 - 0.02, -0.4, bw + 0.04, 0.8, 0.03, '#7f7a70', '#2a2620', 0.03);
          for (const x of xs) RR(g, x - 0.07, 0.08, 0.14, 0.16, 0.02, '#5e4024', '#1f1309', 0.025);
          RR(g, -bw / 2, -0.14, bw, 0.26, 0.03, '#8a6238', '#2a1a0c', 0.035);
          L(g, -bw / 2, -0.01, bw / 2, -0.01, 'rgba(20,10,4,.6)', 0.014);
          for (const x of xs) {
            C(g, x, -0.01, 0.075, '#1c1208');
            for (const d of [-0.17, 0.17]) C(g, x + d, -0.01, 0.038, '#1c1208');
          }
          for (const s of [-1, 1]) C(g, s * (bw / 2 - 0.06), -0.09, 0.022, '#3a3d42');
          for (let i = 0; i < 5; i++)
            C(g, (hx(i, 720) - 0.5) * bw, 0.25 + hx(i, 721) * 0.1, 0.025, ['#7a8a3a', '#a85a3a', '#6a4a2a'][i % 3]);
        });
      },
    },
    shackles: {
      name: 'Wall shackles',
      cat: 'Dungeon',
      hug: 1,
      w: 1,
      h: 0.5,
      sh: 'none',
      nv: 3,
      vn: ['Pair of shackles', 'Long chains', 'Broken & rusted'],
      draw(g) {
        fixed(() => {
          const rust = artVars.VAR === 2,
            xs = artVars.VAR === 1 ? [-0.32, 0, 0.32] : [-0.25, 0.25],
            len = artVars.VAR === 1 ? 0.36 : 0.24;
          for (const x of xs) {
            const dx = x > 0 ? 0.03 : x < 0 ? -0.03 : 0;
            RR(g, x - 0.06, -0.25, 0.12, 0.07, 0.015, rust ? '#6a4a32' : '#4a4d52', '#16171a', 0.015);
            C(g, x, -0.215, 0.016, '#8a9098');
            const broke = rust && x > 0,
              ey = -0.19 + (broke ? len * 0.45 : len);
            chain41(g, x, -0.19, x + dx, ey, rust);
            if (!broke) {
              g.beginPath();
              g.arc(x + dx, ey + 0.045, 0.045, 0, TAU);
              g.strokeStyle = '#16171a';
              g.lineWidth = 0.028;
              g.stroke();
              g.strokeStyle = rust ? '#8a5a3a' : '#7a7e86';
              g.lineWidth = 0.014;
              g.stroke();
            } else {
              g.beginPath();
              g.arc(x + 0.1, 0.17, 0.045, 0.6, TAU - 0.4);
              g.strokeStyle = '#16171a';
              g.lineWidth = 0.028;
              g.stroke();
              g.strokeStyle = '#8a5a3a';
              g.lineWidth = 0.014;
              g.stroke();
            }
          }
          if (rust)
            for (let i = 0; i < 5; i++)
              C(g, (hx(i, 723) - 0.5) * 0.8, -0.12 + hx(i, 724) * 0.1, 0.02, 'rgba(120,60,30,.45)');
        });
      },
    },
    rack: {
      name: 'Torture rack',
      cat: 'Dungeon',
      w: 1,
      h: 2,
      nv: 3,
      vn: ['Rack', 'Bloodstained rack', 'Iron table with straps'],
      draw(g) {
        fixed(() => {
          if (artVars.VAR === 2) {
            RR(g, -0.42, -0.9, 0.84, 1.8, 0.04, '#5a5d63', '#16171a', 0.04);
            for (let i = 0; i < 6; i++) {
              const y = -0.75 + i * 0.3;
              L(g, -0.38, y, 0.38, y, 'rgba(0,0,0,.22)', 0.012);
            }
            for (const y of [-0.62, -0.05, 0.55]) {
              RR(g, -0.45, y - 0.05, 0.9, 0.1, 0.02, '#5a3a22', '#1f1309', 0.015);
              RR(g, 0.18, y - 0.06, 0.08, 0.12, 0.01, '#9a9ea5', '#16171a', 0.01);
            }
            for (let i = 0; i < 4; i++)
              C(g, (hx(i, 725) - 0.5) * 0.5, (hx(i, 726) - 0.5) * 1.4, 0.04 + hx(i, 727) * 0.05, 'rgba(90,20,16,.55)');
            for (const y of [-0.88, 0.88]) RR(g, -0.3, y - 0.04, 0.6, 0.08, 0.02, '#3a3d42', '#16171a', 0.015);
            return;
          }
          RR(g, -0.44, -0.96, 0.88, 1.92, 0.04, '#7a5530', '#2a1a0c', 0.045);
          RR(g, -0.34, -0.66, 0.68, 1.32, 0.02, '#5e4024', null);
          for (let i = 0; i < 5; i++) L(g, -0.3 + i * 0.15, -0.64, -0.3 + i * 0.15, 0.64, 'rgba(20,10,4,.35)', 0.012);
          for (const y of [-0.82, 0.82]) {
            RR(g, -0.5, y - 0.08, 1, 0.16, 0.07, '#8a6238', '#1f1309', 0.03);
            for (const s of [-1, 1]) {
              L(g, s * 0.52, y - 0.17, s * 0.52, y + 0.17, '#5e4024', 0.04);
              L(g, s * 0.42, y, s * 0.62, y, '#5e4024', 0.04);
            }
          }
          for (const x of [-0.16, 0.16]) {
            L(g, x, -0.74, x, -0.44, '#c8b080', 0.022);
            L(g, x, 0.44, x, 0.74, '#c8b080', 0.022);
            for (const y of [-0.4, 0.4]) {
              g.beginPath();
              g.ellipse(x, y, 0.05, 0.035, 0, 0, TAU);
              g.strokeStyle = mute('#c8b080');
              g.lineWidth = 0.02;
              g.stroke();
            }
          }
          if (artVars.VAR === 1) {
            blob(g, 0.05, -0.05, 0.2, 700, 'rgba(110,14,14,.5)');
            blob(g, -0.14, 0.22, 0.11, 703, 'rgba(110,14,14,.5)');
            for (let i = 0; i < 7; i++)
              C(g, (hx(i, 701) - 0.5) * 0.9, (hx(i, 702) - 0.5) * 1.7, 0.02, 'rgba(110,14,14,.6)');
            L(g, 0.16, 0.44, 0.22, 0.58, '#c8b080', 0.012);
          }
        });
      },
    },
    bigweb: {
      name: 'Giant spider web',
      cat: 'Dungeon',
      w: 2,
      h: 2,
      sh: 'none',
      noOutline: 1,
      nv: 3,
      vn: ['Across a corridor', 'Round web', 'Torn web'],
      draw(g) {
        fixed(() => {
          if (artVars.VAR === 1) {
            const a = [];
            for (let i = 0; i < 13; i++) {
              const t = (i / 13) * TAU + hx(i, 742) * 0.2,
                r = 0.9 + hx(i, 743) * 0.08;
              a.push([Math.cos(t) * r, Math.sin(t) * r]);
            }
            web41(g, a, 8, false);
            return;
          }
          const a = [];
          for (const y of [-0.85, -0.45, 0, 0.45, 0.85])
            for (const x of [-1, 1]) a.push([x, y + (hx(a.length, 744) - 0.5) * 0.12]);
          for (const x of [-0.35, 0.35]) for (const y of [-1, 1]) a.push([x, y]);
          web41(g, a, 8, artVars.VAR === 2);
        });
      },
    },
    cocoon: {
      name: 'Spider cocoon',
      cat: 'Dungeon',
      w: 0.8,
      h: 1.6,
      nv: 3,
      vn: ['Person-sized', 'Small cocoons', 'Burst open'],
      draw(g) {
        fixed(() => {
          const silk = '#e4dfd0',
            sd = '#8a8474';
          const wrap = (x, y, rx, ry, a, s) => {
            g.save();
            g.translate(x, y);
            g.rotate(a);
            P(g, ell41(rx, ry, 18, 0.08, s), silk, sd, 0.022);
            g.save();
            P(g, ell41(rx, ry, 18, 0.08, s), null, null);
            g.clip();
            for (let i = 0; i < 10; i++) {
              const y0 = -ry + i * ry * 0.21;
              L(g, -rx, y0, rx, y0 + ry * 0.16 * (i % 2 ? 1 : -1) + 0.03, 'rgba(140,134,118,.55)', 0.011);
            }
            g.restore();
            g.restore();
          };
          if (artVars.VAR === 0) {
            wrap(0, 0.12, 0.25, 0.62, 0, 731);
            wrap(0, -0.56, 0.16, 0.17, 0, 732);
            for (const s of [-1, 1]) L(g, 0, -0.7, s * 0.3, -0.78, 'rgba(238,236,228,.65)', 0.01);
            L(g, 0, 0.72, 0.05, 0.79, 'rgba(238,236,228,.65)', 0.01);
          } else if (artVars.VAR === 1) {
            for (const [x, y, s, a] of [
              [-0.14, -0.45, 1, 0.3],
              [0.16, -0.04, 0.85, -0.4],
              [-0.12, 0.36, 0.95, 0.6],
              [0.18, 0.56, 0.65, -0.2],
            ])
              wrap(x, y, 0.12 * s, 0.22 * s, a, (x * 90) | 0);
          } else {
            P(
              g,
              [
                [-0.28, -0.6],
                [-0.1, -0.7],
                [0.12, -0.66],
                [0.3, -0.5],
                [0.32, 0.3],
                [0.2, 0.66],
                [-0.18, 0.68],
                [-0.32, 0.35],
              ],
              silk,
              sd,
              0.022,
            );
            P(
              g,
              [
                [-0.17, -0.45],
                [0, -0.55],
                [0.17, -0.42],
                [0.2, 0.2],
                [0.06, 0.45],
                [-0.12, 0.42],
                [-0.2, 0.15],
                [-0.08, 0],
              ],
              '#2a2620',
              '#1a1712',
              0.015,
            );
            for (let i = 0; i < 8; i++) {
              const a = hx(i, 730) * TAU;
              L(
                g,
                Math.cos(a) * 0.22,
                Math.sin(a) * 0.5,
                Math.cos(a) * 0.42,
                Math.sin(a) * 0.74,
                'rgba(238,236,228,.6)',
                0.012,
              );
            }
            bone41(g, -0.05, -0.1, 0.06, 0.25, 0.03);
          }
        });
      },
    },
    nest: {
      name: 'Nest & eggs',
      cat: 'Dungeon',
      w: 2,
      h: 2,
      nv: 8,
      vn: [
        'Straw nest · eggs',
        'Straw nest · hatched',
        'Straw nest · smashed',
        'Bone nest · dragon eggs',
        'Bone nest · hatched',
        'Bone nest · smashed',
        'Spider egg sacs',
        'Spider sacs · hatched',
      ],
      draw(g) {
        fixed(() => {
          if (artVars.VAR >= 6) {
            blob(g, 0, 0, 0.85, 760, '#d8d2c2', '#8a8474', 0.03);
            for (let i = 0; i < 40; i++) {
              const a = hx(i, 761) * TAU,
                r = 0.3 + hx(i, 762) * 0.6;
              L(
                g,
                Math.cos(a) * r,
                Math.sin(a) * r,
                Math.cos(a + 0.5) * r * 0.7,
                Math.sin(a + 0.5) * r * 0.7,
                'rgba(255,255,255,.4)',
                0.008,
              );
            }
            const hatched = artVars.VAR === 7;
            for (let i = 0; i < 11; i++) {
              const a = (i / 11) * TAU + hx(i, 763),
                r = i < 4 ? 0.18 : 0.45 + hx(i, 764) * 0.15,
                x = Math.cos(a) * r,
                y = Math.sin(a) * r,
                s = 0.13 + hx(i, 765) * 0.05;
              if (hatched && i % 3 !== 2) {
                C(g, x, y, s, '#efe9da', '#8a8474', 0.015);
                C(g, x, y, s * 0.55, '#3a342a');
              } else {
                C(g, x, y, s, '#f4efe2', '#8a8474', 0.018);
                C(g, x - s * 0.3, y - s * 0.3, s * 0.3, 'rgba(255,255,255,.6)');
              }
            }
            if (hatched)
              for (let i = 0; i < 9; i++)
                spider41(g, (hx(i, 766) - 0.5) * 1.7, (hx(i, 767) - 0.5) * 1.7, 0.07, hx(i, 768) * 6);
            return;
          }
          const bone = artVars.VAR >= 3,
            st = artVars.VAR % 3;
          nestRing41(g, bone);
          const eggs = bone
              ? [
                  [-0.18, -0.12, 0.22, -0.4],
                  [0.2, -0.05, 0.22, 0.3],
                  [0, 0.22, 0.21, 1.2],
                ]
              : [
                  [-0.22, -0.16, 0.19, -0.3],
                  [0.18, -0.2, 0.18, 0.4],
                  [0.24, 0.16, 0.19, 1],
                  [-0.16, 0.22, 0.18, -0.9],
                  [0.02, 0.01, 0.17, 0.1],
                ],
            col = bone ? ['#7a2e26', '#3d5a3a', '#4a3a5a'] : ['#e9e2cf', '#cfdbe0', '#e9dcc4'],
            spot = bone ? '#2a1810' : '#8a6a4a';
          eggs.forEach(([x, y, r, a], i) => egg41(g, x, y, r, a, col[i % 3], spot, st, 810 + i * 7));
          if (st === 1 && bone)
            for (let i = 0; i < 4; i++) L(g, -0.4 + i * 0.25, 0.5, -0.25 + i * 0.25, 0.62, 'rgba(120,20,16,.5)', 0.03);
        });
      },
    },
    mimic: {
      name: 'Mimic chest',
      cat: 'Dungeon',
      w: 1,
      h: 1,
      sh: 'rect',
      nv: 3,
      vn: ['Mimic · teeth & tongue', 'Disguised (looks like a chest)', 'Mimic · lunging'],
      draw(g) {
        if (artVars.VAR === 1) {
          const sv = artVars.VAR;
          artVars.VAR = 0;
          STAMPS.chest.draw(g);
          artVars.VAR = sv;
          fixed(() => {
            P(
              g,
              [
                [0.26, -0.03],
                [0.285, 0.035],
                [0.31, -0.03],
              ],
              '#f1ead6',
              'rgba(40,20,10,.6)',
              0.006,
            );
            C(g, 0.3, 0.11, 0.014, 'rgba(200,220,200,.55)');
          });
          return;
        }
        fixed(() => {
          const lunge = artVars.VAR === 2,
            gap = lunge ? 0.2 : 0.12;
          RR(g, -0.42, -0.3, 0.84, 0.6, 0.05, '#7a4720', '#2a1708', 0.05);
          g.fillStyle = mute(GOLD);
          g.fillRect(-0.28, -0.3, 0.07, 0.6);
          g.fillRect(0.21, -0.3, 0.07, 0.6);
          RR(g, -0.4, -gap / 2 - 0.02, 0.8, gap + 0.04, 0.03, '#3a0c12', '#1a0508', 0.02);
          teeth41(g, -0.38, 0.38, -gap / 2 - 0.02, 0.07, 9);
          teeth41(g, -0.38, 0.38, gap / 2 + 0.02, -0.07, 9);
          g.fillStyle = mute('#c0404a');
          g.strokeStyle = INK;
          g.lineWidth = 0.018;
          g.beginPath();
          const ty = lunge ? 0.62 : 0.42;
          g.moveTo(-0.08, gap / 2);
          g.bezierCurveTo(-0.14, ty * 0.6, 0.12, ty * 0.7, 0.04, ty);
          g.bezierCurveTo(0.15, ty * 0.95, 0.2, ty * 0.7, 0.08, gap / 2);
          g.closePath();
          g.fill();
          g.stroke();
          L(g, 0, gap / 2 + 0.03, 0.05, ty - 0.04, 'rgba(90,10,20,.6)', 0.012);
          for (const x of [-0.18, 0.18]) C(g, x, -0.2, 0.035, '#f0d040', '#3a2010', 0.012);
          for (const x of [-0.18, 0.18]) C(g, x, -0.2, 0.012, '#1a0508');
          if (lunge)
            for (let i = 0; i < 4; i++) C(g, -0.3 + i * 0.2, 0.38 + hx(i, 771) * 0.08, 0.02, 'rgba(220,235,220,.55)');
        });
      },
    },
  });
  ST41({
    portalarch: {
      name: 'Arcane portal',
      cat: 'Dungeon',
      w: 2.4,
      h: 2.4,
      nv: 5,
      vn: [
        'Stone ring · active',
        'Stone ring · dormant',
        'Doorway arch · active',
        'Doorway arch · dormant',
        'Ruined arch',
      ],
      light: { r: 3, c: '180,120,255', off: [1, 3, 4] },
      draw(g) {
        fixed(() => {
          const ring = artVars.VAR < 2,
            act = artVars.VAR === 0 || artVars.VAR === 2;
          if (ring) {
            C(g, 0, 0, 1.02, '#6b675f', null);
            C(g, 0, 0, 0.92, '#57534c');
            for (let i = 0; i < 12; i++) {
              const a = (i / 12) * TAU;
              L(
                g,
                Math.cos(a) * 0.62,
                Math.sin(a) * 0.62,
                Math.cos(a) * 0.88,
                Math.sin(a) * 0.88,
                'rgba(200,170,255,.35)',
                0.02,
              );
            }
            if (act) {
              glowC(g, 1.2, 0.25, '180,120,255');
              swirl41(g, 0.7, '150,80,240', 0.4);
            } else {
              C(g, 0, 0, 0.62, null, 'rgba(160,140,200,.35)', 0.02);
            }
            for (let i = 0; i < 8; i++) {
              const a = (i / 8) * TAU + 0.2;
              g.save();
              g.translate(Math.cos(a) * 0.95, Math.sin(a) * 0.95);
              g.rotate(a);
              RR(g, -0.13, -0.1, 0.26, 0.2, 0.05, i % 2 ? '#8f8a80' : '#9a958a', '#2a2723', 0.025);
              L(g, -0.06, -0.04, 0.05, 0.03, act ? '#c9a6ff' : 'rgba(60,55,50,.5)', 0.015);
              g.restore();
            }
            return;
          }
          if (act) {
            glowC(g, 1.2, 0.25, '180,120,255');
            g.save();
            g.scale(1, 0.75);
            swirl41(g, 0.75, '150,80,240', 0.9);
            g.restore();
          } else C(g, 0, 0, 0.6, 'rgba(0,0,0,.1)');
          const ru = artVars.VAR === 4;
          for (const s of [-1, 1]) {
            if (ru && s > 0) {
              rockShape(g, 0.8, 0.2, 0.18, 775, '#8f8a80');
              rockShape(g, 0.55, 0.5, 0.12, 776, '#8f8a80');
              RR(g, 0.65, -0.15, 0.3, 0.3, 0.03, '#8f8a80', '#2a2723', 0.03);
              continue;
            }
            RR(g, s * 0.82 - 0.17, -0.2, 0.34, 0.4, 0.04, '#9a958a', '#2a2723', 0.035);
            RR(g, s * 0.82 - 0.12, -0.15, 0.24, 0.3, 0.03, '#a8a296', null);
          }
          if (!ru) {
            RR(g, -1, -0.13, 2, 0.26, 0.04, '#8f8a80', '#2a2723', 0.035);
            for (let i = -3; i <= 3; i++) L(g, i * 0.26, -0.12, i * 0.26, 0.12, 'rgba(40,35,30,.45)', 0.012);
            RR(g, -0.12, -0.16, 0.24, 0.32, 0.03, '#a8a296', '#2a2723', 0.025);
            for (let i = 0; i < 6; i++)
              L(g, -0.85 + i * 0.33, 0, -0.75 + i * 0.33, 0, act ? '#c9a6ff' : 'rgba(60,55,50,.45)', 0.02);
          } else {
            RR(g, -1, -0.13, 0.95, 0.26, 0.04, '#8f8a80', '#2a2723', 0.035);
            rockShape(g, 0.1, 0.35, 0.15, 777, '#8f8a80');
            for (let i = 0; i < 6; i++) C(g, (hx(i, 778) - 0.3) * 1.3, 0.3 + hx(i, 779) * 0.5, 0.04, '#7a756c');
          }
        });
      },
    },
    carcass: {
      name: 'Gnawed carcass',
      cat: 'Dungeon',
      w: 2,
      h: 1.2,
      sh: 'none',
      nv: 3,
      vn: ['Deer', 'Cow', 'Picked-clean ribcage'],
      draw(g) {
        fixed(() => {
          blob(g, 0.05, 0.12, 0.6, 780, 'rgba(90,14,12,.28)');
          const cow = artVars.VAR === 1;
          if (artVars.VAR === 2) {
            bonePile41(g, 1);
            g.save();
            g.translate(-0.72, -0.05);
            g.rotate(-Math.PI / 2);
            g.scale(0.7, 0.7);
            skull41(g, 0);
            g.restore();
            for (let i = 0; i < 5; i++)
              blob(g, (hx(i, 786) - 0.5) * 0.6, (hx(i, 787) - 0.5) * 0.3, 0.05, 788 + i, '#7a2420');
            bone41(g, 0.4, 0.25, 0.8, 0.42, 0.04);
            return;
          }
          const hide = cow ? '#e8e2d4' : '#8a5a34',
            ink = '#2a1a0c';
          for (const [x1, y1, x2, y2] of cow
            ? [
                [0.4, 0.22, 0.85, 0.48],
                [0.3, 0.25, 0.6, 0.5],
                [-0.45, 0.22, -0.6, 0.48],
              ]
            : [
                [0.38, 0.18, 0.86, 0.44],
                [0.3, 0.22, 0.62, 0.48],
                [-0.42, 0.2, -0.58, 0.5],
              ]) {
            L(g, x1, y1, x2, y2, ink, 0.075);
            L(g, x1, y1, x2, y2, hide, 0.05);
            C(g, x2, y2, 0.04, '#2a2018');
          }
          P(g, ell41(0.58, 0.3, 20, 0.06, 782), hide, ink, 0.03);
          if (cow)
            for (const [x, y, r] of [
              [-0.25, -0.1, 0.14],
              [0.2, 0.05, 0.12],
              [0.35, -0.15, 0.08],
            ])
              blob(g, x, y, r, (783 + x * 10) | 0, '#2a2622');
          if (!cow)
            P(
              g,
              ell41(0.45, 0.14, 14, 0.05, 784).map(([x, y]) => [x, y + 0.12]),
              '#c49a6a',
              null,
            );
          P(
            g,
            [
              [-0.15, -0.25],
              [0.25, -0.22],
              [0.42, -0.02],
              [0.3, 0.18],
              [-0.05, 0.22],
              [-0.22, 0.05],
            ],
            '#7a1e1e',
            '#3a0a0a',
            0.02,
          );
          for (let i = 0; i < 6; i++) {
            const x = -0.1 + i * 0.08;
            g.beginPath();
            g.moveTo(x, -0.22);
            g.quadraticCurveTo(x + 0.05, 0, x - 0.02, 0.18);
            g.strokeStyle = INK;
            g.lineWidth = 0.035;
            g.lineCap = 'round';
            g.stroke();
            g.strokeStyle = mute('#efe6d0');
            g.lineWidth = 0.022;
            g.stroke();
          }
          L(g, -0.45, -0.2, 0.45, -0.2, 'rgba(40,20,10,.5)', 0.02);
          L(g, -0.55, -0.05, -0.78, -0.12, ink, 0.12);
          L(g, -0.55, -0.05, -0.78, -0.12, hide, 0.09);
          g.save();
          g.translate(-0.88, -0.14);
          g.rotate(-0.3);
          P(g, ell41(0.14, 0.09, 12), hide, ink, 0.02);
          C(g, -0.08, 0, 0.03, '#2a2018');
          if (cow) {
            for (const s of [-1, 1]) L(g, 0.02, s * 0.07, 0.08, s * 0.18, '#d8ccb0', 0.03);
          } else {
            for (const s of [-1, 1]) {
              L(g, 0.05, s * 0.06, 0.2, s * 0.22, '#8a6a44', 0.025);
              L(g, 0.12, s * 0.14, 0.2, s * 0.08, '#8a6a44', 0.018);
              L(g, 0.17, s * 0.19, 0.3, s * 0.2, '#8a6a44', 0.018);
            }
          }
          g.restore();
          for (let i = 0; i < 5; i++) C(g, (hx(i, 785) - 0.5) * 1.4, 0.4 + hx(i, 789) * 0.15, 0.03, '#7a2420');
        });
      },
    },
    animalbones: {
      name: 'Animal bones',
      cat: 'Dungeon',
      w: 1,
      h: 1,
      sh: 'none',
      nat: 1,
      nv: 4,
      vn: ['Scattered bones', 'Ribcage', 'Gnawed leg bones', 'Rat skeletons'],
      draw(g) {
        fixed(() => bonePile41(g, artVars.VAR));
      },
    },
    animalskull: {
      name: 'Animal skull',
      cat: 'Dungeon',
      w: 1,
      h: 1,
      sh: 'none',
      nat: 1,
      nv: 5,
      vn: ['Bleached cow skull', 'Deer skull & antlers', 'Wolf skull', 'Ram skull', 'Giant beast skull'],
      draw(g) {
        fixed(() => {
          skull41(g, artVars.VAR);
          if (artVars.VAR === 0)
            for (let i = 0; i < 5; i++) C(g, (hx(i, 795) - 0.5) * 0.8, 0.3 + hx(i, 796) * 0.15, 0.025, '#c9b88a');
        });
      },
    },
  });
}
