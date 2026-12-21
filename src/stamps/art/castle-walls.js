// Stamp art: broken gates, castle walls and towers, skeletons and helmets.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import { artVars } from '../kit/art-vars.js';
import { TAU } from '../../terrain/art/texture-kit.js';
import { C, INK, L, P, RR, inkify } from '../kit/draw.js';
import { STAMPS, WE, hx, jTicks, rockShape, wBody } from './core-set.js';
import { fixed } from './cabin-town.js';
import { blob } from './wear-details.js';
import { CHAR, STONE_C, STONE_D, STONE_L, bArrowAt, bEmbers, bRing, bSoot, bSword } from './battle-castle.js';
// castle curtain wall (wall tool; joins with the other solid walls): walkway with a crenellated parapet on its −y side
export let WALLS4;
// v13b: lying skeleton (replaces fallen soldiers on maps); variants mirror `fallen`: v0 attacker scraps, v1 defender scraps, v2 defender face-down with arrows, v3 knight in plate
export const BONE = '#e6dfca';
export const BONE_D = '#6d6656';
export const bBone = (g, x1, y1, x2, y2, w) => {
  w = w || 0.05;
  L(g, x1, y1, x2, y2, BONE_D, w + 0.03);
  L(g, x1, y1, x2, y2, BONE, w);
  for (const [x, y] of [
    [x1, y1],
    [x2, y2],
  ])
    C(g, x, y, w * 0.75, BONE, BONE_D, 0.012);
};

/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  Object.assign(STAMPS, {
    brokengate: {
      name: 'Smashed gate',
      cat: 'Battle & siege',
      w: 2,
      h: 1.4,
      nv: 3,
      noGen: 1,
      draw(g) {
        const c = artVars.VAR === 1 ? '#3a2a1c' : '#7a5532',
          leafS = (x, y, a, l, br) => {
            g.save();
            g.translate(x, y);
            g.rotate(a);
            RR(g, 0, -0.08, l, 0.16, 0.02, c, INK, 0.03);
            for (let k = 1; k < 4; k++) L(g, (k * l) / 4, -0.07, (k * l) / 4, 0.07, 'rgba(30,16,6,.6)', 0.015);
            for (const p of [0.15, l - 0.2]) L(g, p, -0.08, p, 0.08, '#3a3a3e', 0.035);
            if (br)
              P(
                g,
                [
                  [l, -0.08],
                  [l + 0.12, -0.03],
                  [l + 0.03, 0.0],
                  [l + 0.14, 0.05],
                  [l, 0.08],
                ],
                c,
                INK,
                0.015,
              );
            g.restore();
          };
        if (artVars.VAR === 2) {
          leafS(-0.95, -0.5, 0.05, 0.9);
          leafS(-0.2, 0.05, 0.7, 0.85, 1);
        } else {
          leafS(-0.95, -0.5, 0.9, 0.8, 1);
          leafS(0.95, -0.5, Math.PI - 0.75, 0.75, 1);
        }
        for (let i = 0; i < 10; i++) {
          const x = (hx(i, 1140) - 0.5) * 1.4,
            y = hx(i, 1141) * 0.55,
            a = hx(i, 1142) * TAU;
          L(g, x, y, x + Math.cos(a) * 0.18, y + Math.sin(a) * 0.18, c, 0.035);
        }
        if (artVars.VAR === 1) {
          bSoot(g, 0, 0, 0.65, 1143, 0.45);
          bEmbers(g, 12, 0.55, 1144);
        }
      },
    },
    castlebreach: {
      name: 'Wall breach',
      cat: 'Battle & siege',
      w: 2.6,
      h: 1.8,
      nv: 3,
      noGen: 1,
      draw(g) {
        for (let i = 0; i < 26; i++) {
          const x = (hx(i, 1150) - 0.5) * 1.5,
            y = (hx(i, 1151) - 0.5) * (1.3 - Math.abs(x) * 0.4);
          rockShape(g, x, y, 0.06 + hx(i, 1152) * 0.1, 1153 + i, i % 3 ? STONE_C : STONE_L);
        }
        for (const s of [-1, 1]) {
          const x0 = s * 1.3,
            x1 = s * 0.55,
            j = s * 0.1;
          P(
            g,
            [
              [x0, -0.35],
              [x1 + j, -0.35],
              [x1 - j * 0.5, -0.15],
              [x1 + j * 0.8, 0.05],
              [x1 - j * 0.3, 0.2],
              [x1 + j * 0.4, 0.35],
              [x0, 0.35],
            ],
            STONE_C,
            STONE_D,
            0.04,
          );
          fixed(() => {
            RR(
              g,
              Math.min(x0, x1) + (s < 0 ? 0 : 0.12),
              -0.08,
              Math.abs(x0 - x1) - 0.12,
              0.36,
              0,
              'rgba(163,157,144,.8)',
            );
          });
          for (let k = 0; k < 2; k++) {
            const mx = x0 - s * (0.15 + k * 0.3);
            RR(g, mx - 0.1, -0.33, 0.2, 0.16, 0.02, STONE_L, STONE_D, 0.02);
          }
        }
        for (let i = 0; i < 3; i++) {
          const x = (hx(i, 1180) - 0.5) * 0.6,
            y = 0.35 + hx(i, 1181) * 0.4;
          RR(g, x - 0.1, y - 0.08, 0.2, 0.16, 0.02, STONE_L, STONE_D, 0.02);
        }
        if (artVars.VAR === 1) bSoot(g, 0, 0, 0.7, 1182, 0.45);
        if (artVars.VAR === 2) {
          L(g, -0.5, -0.2, 0.45, 0.4, CHAR, 0.09);
          L(g, -0.2, 0.45, 0.6, -0.1, '#6b4a2b', 0.07);
        }
      },
    },
    tower: {
      name: 'Round tower',
      cat: 'Buildings & town',
      w: 3,
      h: 3,
      nv: 4,
      noGen: 1,
      draw(g) {
        if (artVars.VAR === 1 || artVars.VAR === 3) {
          C(g, 0, 0, 1.45, '#4f5a66', INK, 0.05);
          for (let i = 0; i < 18; i++) {
            const a = (i / 18) * TAU;
            L(
              g,
              Math.cos(a) * 0.08,
              Math.sin(a) * 0.08,
              Math.cos(a) * 1.42,
              Math.sin(a) * 1.42,
              'rgba(20,24,30,.5)',
              0.02,
            );
          }
          for (const r of [0.5, 0.85, 1.18]) C(g, 0, 0, r, null, 'rgba(20,24,30,.35)', 0.015);
          C(g, 0, 0, 0.1, '#3a424c', INK, 0.02);
          if (artVars.VAR === 3) {
            fixed(() => blob(g, 0.35, 0.2, 0.6, 1190, 'rgba(18,12,10,.92)'));
            for (let i = 0; i < 4; i++) {
              const a = 0.3 + i * 0.35;
              L(g, 0.05, 0.0, 0.05 + Math.cos(a) * 0.9, Math.sin(a) * 0.9, CHAR, 0.06);
            }
            bSoot(g, 0.35, 0.2, 0.9, 1191, 0.5);
            bEmbers(g, 10, 0.4, 1192);
          }
          return;
        }
        const gap = artVars.VAR === 2;
        bRing(g, 1.0, 1.45, gap ? 0.9 : 0, gap ? TAU - 0.2 : TAU, STONE_C, STONE_D, 0.05);
        C(g, 0, 0, 1.0, '#9a7a52', null);
        g.save();
        g.beginPath();
        g.arc(0, 0, 1.0, 0, TAU);
        g.clip();
        for (let x = -1; x < 1; x += 0.2) L(g, x, -1, x, 1, 'rgba(60,35,15,.35)', 0.012);
        g.restore();
        C(g, 0, 0, 1.0, null, STONE_D, 0.03);
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * TAU;
          if (gap && (a < 1.0 || a > TAU - 0.3)) continue;
          if (artVars.VAR === 2 && hx(i, 1193) < 0.3) continue;
          g.save();
          g.rotate(a);
          RR(g, 1.12, -0.13, 0.3, 0.26, 0.03, STONE_L, STONE_D, 0.025);
          g.restore();
        }
        if (!gap) {
          RR(g, -0.2, 0.3, 0.4, 0.4, 0.02, '#6b4524', INK, 0.02);
          L(g, -0.2, 0.5, 0.2, 0.5, 'rgba(0,0,0,.4)', 0.012);
        }
        if (gap) {
          bSoot(g, -0.1, 0, 0.9, 1194, 0.5);
          for (let i = 0; i < 4; i++)
            L(g, -0.7 + i * 0.35, -0.6 + hx(i, 1195) * 0.3, -0.4 + i * 0.3, 0.6 - hx(i, 1196) * 0.3, CHAR, 0.07);
          for (let i = 0; i < 20; i++) {
            const a = hx(i, 1197) * 1.1 - 0.15,
              d = 0.8 + hx(i, 1198) * 0.6;
            rockShape(
              g,
              Math.cos(a) * d,
              Math.sin(a) * d,
              0.06 + hx(i, 1199) * 0.09,
              1200 + i,
              i % 3 ? STONE_C : STONE_L,
            );
          }
        }
      },
    },
  });
  WALLS4 = {
    castlewall: {
      name: 'Castle wall',
      h: 0.72,
      jf: STONE_C,
      js: STONE_D,
      jdraw() {},
      draw(g) {
        const e = WE(0.62);
        wBody(g, e, 0.72, STONE_C, STONE_D, 0.05);
        RR(g, -e, -0.1, 2 * e, 0.4, 0, '#a39d90');
        for (const x of artVars.JL ? jTicks(e, 0.34, 0) : [-0.5, -0.17, 0.17, 0.5])
          L(g, x, -0.1, x, 0.3, 'rgba(42,38,32,.4)', 0.014);
        L(g, -e, 0.1, e, 0.1, 'rgba(42,38,32,.3)', 0.012);
        RR(g, -e, -0.36, 2 * e, 0.26, 0, '#7a7468');
        L(g, -e, -0.1, e, -0.1, STONE_D, 0.025);
        const ms = artVars.JL ? jTicks(e, 0.34, 0.25) : [-0.5, -0.17, 0.17, 0.5];
        ms.forEach((x, i) => {
          if (artVars.VAR && hx(i + Math.round(x * 7), 1210) < 0.3) return;
          RR(g, x - 0.1, -0.35, 0.2, 0.22, 0.02, STONE_L, STONE_D, 0.022);
        });
        if (artVars.VAR === 1) {
          L(g, -0.2, -0.1, -0.05, 0.15, 'rgba(20,16,12,.75)', 0.015);
          L(g, -0.05, 0.15, 0.08, 0.12, 'rgba(20,16,12,.7)', 0.012);
          for (let i = 0; i < 3; i++)
            rockShape(
              g,
              (hx(i, 1211) - 0.5) * 0.9,
              0.12 + hx(i, 1212) * 0.12,
              0.04 + hx(i, 1213) * 0.03,
              1214 + i,
              STONE_L,
            );
        }
        if (artVars.VAR === 2) {
          bSoot(g, (hx(0, 1220) - 0.5) * 0.6, 0, 0.45, 1221, 0.55);
        }
      },
    },
  };
  for (const k in WALLS4)
    STAMPS[k] = Object.assign(
      { cat: 'Walls & doors', w: 1, snap: 'half', wall: 1, sh: 'rect', noGen: 1, nv: 3 },
      WALLS4[k],
    );
  Object.assign(STAMPS, {
    skeleton: {
      name: 'Skeleton',
      cat: 'Battle & siege',
      nat: 1,
      w: 1,
      h: 1.8,
      nv: 4,
      noGen: 1,
      draw(g) {
        fixed(() => {
          const knight = artVars.VAR === 3,
            headless = artVars.VAR === 2;
          if (knight) {
            P(
              g,
              [
                [-0.25, -0.42],
                [0.25, -0.42],
                [0.24, 0.2],
                [0, 0.28],
                [-0.24, 0.2],
              ],
              '#a8aeb6',
              INK,
              0.025,
            );
            L(g, 0, -0.4, 0, 0.24, 'rgba(255,255,255,.35)', 0.02);
            blob(g, 0.1, -0.1, 0.07, 1302, 'rgba(40,40,46,.45)');
          } else {
            L(g, 0, -0.42, 0, 0.22, BONE_D, 0.06);
            L(g, 0, -0.42, 0, 0.22, BONE, 0.035);
            for (let i = 0; i < 4; i++) {
              const y = -0.32 + i * 0.1,
                w = 0.19 - i * 0.02;
              g.beginPath();
              g.moveTo(-w, y + 0.06);
              g.quadraticCurveTo(0, y - 0.05, w, y + 0.06);
              g.strokeStyle = inkify(BONE_D);
              g.lineWidth = 0.05;
              g.stroke();
              g.strokeStyle = BONE;
              g.lineWidth = 0.028;
              g.stroke();
            }
          }
          P(
            g,
            [
              [-0.17, 0.2],
              [0.17, 0.2],
              [0.13, 0.36],
              [0, 0.4],
              [-0.13, 0.36],
            ],
            BONE,
            BONE_D,
            0.02,
          );
          C(g, -0.07, 0.29, 0.035, 'rgba(60,50,40,.6)');
          C(g, 0.07, 0.29, 0.035, 'rgba(60,50,40,.6)');
          g.save();
          g.rotate(0.12);
          bBone(g, -0.1, 0.38, -0.12, 0.66);
          bBone(g, -0.12, 0.68, -0.12, 0.9, 0.04);
          g.restore();
          bBone(g, 0.1, 0.38, 0.24, 0.62);
          bBone(g, 0.25, 0.64, 0.2, 0.88, 0.04);
          bBone(g, -0.2, -0.32, -0.36, -0.06, 0.04);
          bBone(g, -0.37, -0.04, -0.46, 0.14, 0.035);
          bBone(g, 0.2, -0.32, 0.38, -0.1, 0.04);
          bBone(g, 0.39, -0.08, 0.47, 0.08, 0.035);
          for (const [x, y] of [
            [-0.47, 0.18],
            [0.48, 0.12],
          ])
            for (let k = 0; k < 3; k++) C(g, x + (k - 1) * 0.03, y + 0.03, 0.014, BONE, BONE_D, 0.006);
          if (headless) {
            bBone(g, 0, -0.42, 0, -0.5, 0.035);
          } else {
            C(g, 0, -0.6, 0.15, BONE, BONE_D, 0.025);
            C(g, -0.055, -0.6, 0.04, '#3a332a');
            C(g, 0.055, -0.6, 0.04, '#3a332a');
            P(
              g,
              [
                [-0.02, -0.52],
                [0.02, -0.52],
                [0, -0.49],
              ],
              '#3a332a',
            );
            L(g, -0.06, -0.46, 0.06, -0.46, BONE_D, 0.012);
          }
          if (knight) {
            g.save();
            g.translate(0.3, -0.72);
            g.rotate(0.6);
            C(g, 0, 0, 0.13, '#9aa0a8', INK, 0.02);
            RR(g, -0.09, -0.02, 0.18, 0.03, 0.01, '#1a1a1c');
            g.restore();
          }
          if (artVars.VAR === 0) {
            g.save();
            g.translate(-0.34, -0.74);
            g.rotate(-0.4);
            C(g, 0, 0, 0.12, '#8a9098', INK, 0.02);
            C(g, 0, 0, 0.07, '#a8aeb6');
            g.restore();
          }
          if (headless)
            for (const [x, y] of [
              [-0.08, -0.15],
              [0.1, 0.0],
            ])
              bArrowAt(g, x, y, -2.2, 0.22);
          if (artVars.VAR === 0) bSword(g, 0.42, 0.35, 2.8, 0.6);
          if (artVars.VAR === 3) bSword(g, -0.4, 0.4, -0.3, 0.7);
        });
      },
    },
    helmet: {
      name: 'Dropped helmet',
      cat: 'Battle & siege',
      nat: 1,
      w: 0.7,
      h: 0.7,
      nv: 4,
      noGen: 1,
      draw(g) {
        fixed(() => {
          if (artVars.VAR === 0) {
            C(g, 0, 0, 0.3, '#8a9098', INK, 0.03);
            C(g, 0, 0, 0.18, '#a8aeb6', INK, 0.02);
            C(g, -0.06, -0.06, 0.06, 'rgba(255,255,255,.3)');
          }
          if (artVars.VAR === 1) {
            RR(g, -0.24, -0.27, 0.48, 0.54, 0.16, '#9aa0a8', INK, 0.03);
            RR(g, -0.2, -0.05, 0.4, 0.06, 0.01, '#1a1a1c');
            RR(g, -0.03, -0.05, 0.06, 0.26, 0.01, '#1a1a1c');
            C(g, -0.1, -0.15, 0.05, 'rgba(255,255,255,.3)');
          }
          if (artVars.VAR === 2) {
            C(g, 0, 0, 0.24, '#9aa0a8', INK, 0.03);
            L(g, 0, -0.22, 0, 0.24, '#6a7078', 0.05);
            RR(g, -0.03, 0.14, 0.06, 0.18, 0.02, '#8a9098', INK, 0.015);
            C(g, -0.08, -0.08, 0.06, 'rgba(255,255,255,.3)');
          }
          if (artVars.VAR === 3) {
            C(g, 0, 0.02, 0.28, '#8a9098', INK, 0.03);
            C(g, 0.02, 0.06, 0.17, '#2a2622');
            C(g, 0.02, 0.1, 0.13, BONE, BONE_D, 0.02);
            C(g, -0.03, 0.08, 0.03, '#3a332a');
            C(g, 0.07, 0.08, 0.03, '#3a332a');
          }
        });
      },
    },
  });
  STAMPS.skeleton.nv = 4;
  for (const k of [
    'arrows',
    'skeleton',
    'helmet',
    'weapons',
    'shields',
    'armour',
    'fallen',
    'banner',
    'crows',
    'scorch',
    'crater',
    'bloodtrail',
    'fire',
    'smoke',
    'siegeladder',
    'ram',
    'catapult',
    'barricade',
    'brokengate',
    'castlebreach',
    'tower',
    'castlewall',
  ]) {
    const d0 = STAMPS[k].draw;
    STAMPS[k].draw = function (g) {
      fixed(() => d0.call(this, g));
    };
  }
  for (const k of ['siegeladder', 'ram', 'catapult', 'tower', 'castlebreach', 'brokengate', 'barricade'])
    STAMPS[k].nojit = 1;
}
