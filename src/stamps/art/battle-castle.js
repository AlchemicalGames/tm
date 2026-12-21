// Stamp art: battle and siege aftermath, castle walls and towers.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import { artVars } from '../kit/art-vars.js';
import { TAU } from '../../terrain/art/texture-kit.js';
import { C, GOLD, INK, L, P, RR, inkify, mute } from '../kit/draw.js';
import { STAMPS, hx, rockShape } from './core-set.js';
import { fixed } from './cabin-town.js';
import { ROPE, blob } from './wear-details.js';
import { crow } from './foliage-farm.js';

/* ---------- v13: battle & siege aftermath, castle walls & towers ---------- */
export const STONE_C = '#8d877c';
export const STONE_L = '#b3ad9f';
export const STONE_D = '#2a2620';
export const STEEL = '#c3c8cf';
export const STEEL_D = '#5a5f68';
export const CHAR = '#2a201a';
export const BTEAM = [
  ['#8a2a2a', '#c9a33a'],
  ['#2f4a7a', '#e8e2d0'],
];
// attackers red/gold, defenders blue/white
export const bRing = (g, r0, r1, a0, a1, f, s, lw) => {
  g.beginPath();
  g.arc(0, 0, r1, a0, a1);
  g.arc(0, 0, r0, a1, a0, true);
  g.closePath();
  g.fillStyle = mute(f);
  g.fill();
  if (s) {
    g.strokeStyle = inkify(s);
    g.lineWidth = lw || 0.04;
    g.stroke();
  }
};
export const bFlame = (g, x, y, r, sd) =>
  fixed(() => {
    blob(g, x, y, r, sd, 'rgba(214,92,34,.92)');
    blob(g, x - r * 0.08, y - r * 0.12, r * 0.66, sd + 1, 'rgba(240,160,52,.95)');
    blob(g, x - r * 0.12, y - r * 0.2, r * 0.34, sd + 2, 'rgba(253,228,140,.95)');
  });
export const bSoot = (g, x, y, r, sd, a) =>
  fixed(() => {
    a = Math.min(0.95, (a || 0.65) * 1.35);
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(16,12,10,${a})`);
    gr.addColorStop(0.6, `rgba(24,18,14,${a * 0.6})`);
    gr.addColorStop(1, 'rgba(30,22,16,0)');
    blob(g, x, y, r, sd, gr);
  });
export const bEmbers = (g, n, rad, sd) =>
  fixed(() => {
    for (let i = 0; i < n; i++) {
      const a = hx(i, sd) * TAU,
        d = Math.sqrt(hx(i, sd + 1)) * rad;
      C(
        g,
        Math.cos(a) * d,
        Math.sin(a) * d,
        0.012 + hx(i, sd + 2) * 0.018,
        i % 3 ? 'rgba(240,120,40,.9)' : 'rgba(253,210,110,.95)',
      );
    }
  });
export const bArrowAt = (g, x, y, a, l, burnt) => {
  const ex = x + Math.cos(a) * l,
    ey = y + Math.sin(a) * l;
  C(g, x, y, 0.03, 'rgba(60,42,24,.55)');
  L(g, x, y, ex, ey, burnt ? '#3a2a1c' : '#9a7448', 0.022);
  const bx = Math.cos(a),
    by = Math.sin(a),
    nx = -by,
    ny = bx;
  for (const s of [-1, 1])
    L(g, ex - bx * 0.09, ey - by * 0.09, ex + nx * s * 0.045, ey + ny * s * 0.045, burnt ? '#5a4a3a' : '#e8e0cc', 0.02);
  if (burnt) fixed(() => C(g, x + bx * 0.04, y + by * 0.04, 0.025, 'rgba(240,120,40,.85)'));
};
export const bSword = (g, x, y, a, l, broken) => {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  const b = broken ? l * 0.45 : l * 0.7;
  RR(g, -0.03, -b, 0.06, b, 0.02, STEEL, STEEL_D, 0.018);
  L(g, 0, -b + 0.04, 0, -0.02, 'rgba(255,255,255,.45)', 0.01);
  RR(g, -0.12, -0.02, 0.24, 0.05, 0.02, '#6a5a3a', INK, 0.015);
  RR(g, -0.022, 0.03, 0.044, l * 0.18, 0.01, '#5a3a1e', INK, 0.012);
  C(g, 0, 0.05 + l * 0.18, 0.035, GOLD, INK, 0.012);
  g.restore();
};
export const bShieldShape = (g, kind, cols, dam) => {
  if (kind === 'round') {
    C(g, 0, 0, 0.36, '#8a5c32', INK, 0.04);
    for (const x of [-0.18, 0, 0.18]) L(g, x, -0.33, x, 0.33, 'rgba(40,22,8,.45)', 0.014);
    C(g, 0, 0, 0.36, null, '#5a5f68', 0.035);
    C(g, 0, 0, 0.09, '#9aa0a8', INK, 0.02);
  } else {
    const pts = [
      [-0.3, -0.34],
      [0.3, -0.34],
      [0.3, 0.02],
      [0, 0.38],
      [-0.3, 0.02],
    ];
    P(g, pts, cols[0], INK, 0.035);
    fixed(() => {
      if (cols[0] === '#8a2a2a')
        P(
          g,
          [
            [-0.3, 0.02],
            [0, -0.18],
            [0.3, 0.02],
            [0.3, 0.12],
            [0, -0.06],
            [-0.3, 0.12],
          ],
          cols[1],
        );
      else {
        RR(g, -0.05, -0.34, 0.1, 0.62, 0, cols[1]);
        RR(g, -0.3, -0.12, 0.6, 0.1, 0, cols[1]);
      }
    });
    P(g, pts, null, INK, 0.035);
  }
  if (dam) {
    L(g, -0.05, -0.36, 0.06, -0.05, 'rgba(20,12,6,.9)', 0.03);
    L(g, 0.06, -0.05, -0.02, 0.2, 'rgba(20,12,6,.9)', 0.025);
  }
};
export const bSoldier = (g, team, face, knight) => {
  const [c, t] = knight ? ['#9aa0a8', '#c9a33a'] : BTEAM[team];
  g.save();
  g.rotate(0.12);
  RR(g, -0.17, 0.18, 0.12, 0.62, 0.05, knight ? '#8a9098' : '#5a4a3a', INK, 0.02);
  RR(g, -0.175, 0.72, 0.13, 0.12, 0.04, '#3a2a1c', INK, 0.015);
  g.save();
  g.translate(0.11, 0.2);
  g.rotate(-0.35);
  RR(g, -0.06, 0, 0.12, 0.6, 0.05, knight ? '#8a9098' : '#5a4a3a', INK, 0.02);
  RR(g, -0.065, 0.54, 0.13, 0.12, 0.04, '#3a2a1c', INK, 0.015);
  g.restore();
  if (face)
    fixed(() =>
      P(
        g,
        [
          [-0.26, -0.42],
          [0.26, -0.42],
          [0.32, 0.55],
          [-0.32, 0.55],
        ],
        team ? '#3a4a6a' : '#5a2222',
        INK,
        0.02,
      ),
    );
  RR(g, -0.25, -0.42, 0.5, 0.66, 0.1, knight ? '#a8aeb6' : '#7a7d82', INK, 0.025);
  fixed(() => {
    RR(g, -0.2, -0.36, 0.4, 0.58, 0.06, c, INK, 0.02);
    if (!knight && !face) {
      if (team) RR(g, -0.04, -0.34, 0.08, 0.54, 0, t);
      else
        P(
          g,
          [
            [-0.2, -0.1],
            [0, -0.28],
            [0.2, -0.1],
            [0.2, 0],
            [0, -0.18],
            [-0.2, 0],
          ],
          t,
        );
    }
    if (knight) L(g, 0, -0.34, 0, 0.2, 'rgba(255,255,255,.35)', 0.02);
  });
  L(g, -0.25, -0.3, -0.46, 0.1, knight ? '#8a9098' : '#7a6a5a', 0.09);
  L(g, 0.25, -0.3, 0.46, -0.02, knight ? '#8a9098' : '#7a6a5a', 0.09);
  C(g, 0, -0.58, 0.17, knight ? '#b8bec6' : '#8a9098', INK, 0.025);
  if (knight) RR(g, -0.09, -0.62, 0.18, 0.03, 0.01, '#1a1a1c');
  else if (!face) C(g, 0, -0.55, 0.09, '#d8b090', INK, 0.01);
  else C(g, 0, -0.6, 0.1, null, 'rgba(0,0,0,.2)', 0.01);
  g.restore();
};

/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  Object.assign(STAMPS, {
    /* ----- debris of battle ----- */
    arrows: {
      name: 'Arrows in ground',
      cat: 'Battle & siege',
      nat: 1,
      w: 1,
      h: 1,
      sh: 'none',
      nv: 4,
      noGen: 1,
      draw(g) {
        if (artVars.VAR === 2) {
          for (let i = 0; i < 5; i++) {
            const x = (hx(i, 960) - 0.5) * 0.7,
              y = (hx(i, 961) - 0.5) * 0.7,
              a = hx(i, 962) * TAU,
              l = 0.18 + hx(i, 963) * 0.2;
            L(g, x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, '#9a7448', 0.022);
            if (i % 2) {
              const ex = x + Math.cos(a) * l,
                ey = y + Math.sin(a) * l;
              L(g, ex, ey, ex + 0.06, ey - 0.06, '#e8e0cc', 0.02);
            }
          }
          return;
        }
        if (artVars.VAR === 3) bSoot(g, 0, 0, 0.4, 965, 0.22);
        const n = artVars.VAR === 1 ? 10 : artVars.VAR === 3 ? 6 : 4,
          dir = -2.3;
        for (let i = 0; i < n; i++) {
          const x = (hx(i, 966) - 0.5) * 0.75,
            y = (hx(i, 967) - 0.5) * 0.75;
          bArrowAt(g, x, y, dir + (hx(i, 968) - 0.5) * 0.4, 0.2 + hx(i, 969) * 0.07, artVars.VAR === 3);
        }
      },
    },
    weapons: {
      name: 'Dropped weapon',
      cat: 'Battle & siege',
      nat: 1,
      w: 1,
      h: 1,
      nv: 4,
      noGen: 1,
      draw(g) {
        if (artVars.VAR === 0) bSword(g, 0, 0, 0.7, 0.9);
        if (artVars.VAR === 1) {
          g.save();
          g.rotate(-0.6);
          L(g, 0, -0.42, 0, 0.42, '#7a5532', 0.06);
          P(
            g,
            [
              [-0.03, -0.42],
              [-0.26, -0.5],
              [-0.3, -0.3],
              [-0.24, -0.12],
              [-0.03, -0.22],
            ],
            STEEL,
            STEEL_D,
            0.02,
          );
          g.restore();
        }
        if (artVars.VAR === 2) {
          g.save();
          g.rotate(0.78);
          L(g, 0, -0.5, 0, 0.62, '#8a6238', 0.05);
          P(
            g,
            [
              [0, -0.72],
              [0.07, -0.52],
              [0, -0.46],
              [-0.07, -0.52],
            ],
            STEEL,
            STEEL_D,
            0.018,
          );
          g.restore();
        }
        if (artVars.VAR === 3) {
          bSword(g, -0.12, 0.08, 0.4, 0.8, 1);
          g.save();
          g.translate(0.22, -0.18);
          g.rotate(1.9);
          RR(g, -0.03, -0.2, 0.06, 0.3, 0.01, STEEL, STEEL_D, 0.018);
          P(
            g,
            [
              [-0.03, 0.1],
              [0.03, 0.1],
              [0, 0.16],
            ],
            STEEL,
            STEEL_D,
            0.012,
          );
          g.restore();
        }
      },
    },
    shields: {
      name: 'Fallen shield',
      cat: 'Battle & siege',
      nat: 1,
      w: 0.9,
      h: 0.9,
      nv: 4,
      noGen: 1,
      draw(g) {
        if (artVars.VAR === 0) bShieldShape(g, 'round');
        if (artVars.VAR === 1) bShieldShape(g, 'heater', BTEAM[0]);
        if (artVars.VAR === 2) bShieldShape(g, 'heater', BTEAM[1], 1);
        if (artVars.VAR === 3) {
          bShieldShape(g, 'round', null, 1);
          for (const [x, y] of [
            [-0.12, -0.1],
            [0.15, 0.05],
            [0, 0.2],
          ])
            bArrowAt(g, x, y, -2.3, 0.2);
        }
      },
    },
    armour: {
      name: 'Helmet & armour',
      cat: 'Battle & siege',
      nat: 1,
      w: 0.8,
      h: 0.8,
      nv: 3,
      noGen: 1,
      draw(g) {
        if (artVars.VAR === 0) {
          C(g, 0, 0, 0.3, '#8a9098', INK, 0.03);
          C(g, 0, 0, 0.18, '#a8aeb6', INK, 0.02);
          C(g, -0.06, -0.06, 0.06, 'rgba(255,255,255,.3)');
        }
        if (artVars.VAR === 1) {
          C(g, -0.08, -0.06, 0.26, '#9aa0a8', INK, 0.03);
          RR(g, -0.27, -0.1, 0.38, 0.06, 0.01, '#1a1a1c');
          RR(g, -0.11, -0.1, 0.06, 0.26, 0.01, '#1a1a1c');
          C(g, -0.16, -0.18, 0.05, 'rgba(255,255,255,.3)');
          g.save();
          g.translate(0.22, 0.2);
          g.rotate(0.5);
          RR(g, -0.08, -0.12, 0.16, 0.24, 0.05, '#8a9098', INK, 0.02);
          for (let i = 0; i < 3; i++) L(g, -0.07, -0.06 + i * 0.06, 0.07, -0.06 + i * 0.06, 'rgba(0,0,0,.35)', 0.01);
          g.restore();
        }
        if (artVars.VAR === 2) {
          P(
            g,
            [
              [-0.3, -0.3],
              [0.3, -0.3],
              [0.26, 0.16],
              [0, 0.32],
              [-0.26, 0.16],
            ],
            '#a8aeb6',
            INK,
            0.03,
          );
          L(g, 0, -0.28, 0, 0.28, 'rgba(255,255,255,.35)', 0.02);
          fixed(() => blob(g, 0.1, 0.0, 0.08, 975, 'rgba(40,40,46,.45)'));
          L(g, 0.05, -0.04, 0.16, 0.06, 'rgba(20,20,24,.8)', 0.015);
        }
      },
    },
    fallen: {
      name: 'Fallen soldier',
      cat: 'Battle & siege',
      nat: 1,
      w: 1,
      h: 1.8,
      nv: 4,
      noGen: 1,
      draw(g) {
        if (artVars.VAR === 2) fixed(() => blob(g, 0.05, 0, 0.34, 980, 'rgba(110,20,30,.4)'));
        bSoldier(g, artVars.VAR === 1 || artVars.VAR === 2 ? 1 : 0, artVars.VAR === 2, artVars.VAR === 3);
        if (artVars.VAR === 2)
          for (const [x, y] of [
            [-0.08, -0.1],
            [0.1, 0.05],
          ])
            bArrowAt(g, x, y, -2.2, 0.22);
        if (artVars.VAR === 0) bSword(g, 0.42, 0.35, 2.8, 0.6);
        if (artVars.VAR === 3) bSword(g, -0.4, 0.4, -0.3, 0.7);
      },
    },
    banner: {
      name: 'Fallen banner',
      cat: 'Battle & siege',
      nat: 1,
      w: 1,
      h: 1.8,
      nv: 3,
      noGen: 1,
      draw(g) {
        g.save();
        g.rotate(0.18);
        L(g, -0.1, -0.82, -0.1, 0.85, '#6b4a2b', 0.05);
        C(g, -0.1, -0.84, 0.05, GOLD, INK, 0.012);
        const t = BTEAM[artVars.VAR === 1 ? 1 : 0],
          pts =
            artVars.VAR === 2
              ? [
                  [-0.08, -0.72],
                  [0.3, -0.68],
                  [0.24, -0.45],
                  [0.36, -0.3],
                  [0.12, -0.2],
                  [-0.08, -0.24],
                ]
              : [
                  [-0.08, -0.72],
                  [0.42, -0.72],
                  [0.42, 0.1],
                  [0.17, -0.08],
                  [-0.08, 0.1],
                ];
        fixed(() => {
          P(g, pts, artVars.VAR === 2 ? '#4a2a22' : t[0], INK, 0.025);
          if (artVars.VAR === 0) {
            C(g, 0.17, -0.38, 0.1, t[1]);
            P(
              g,
              [
                [0.1, -0.3],
                [0.17, -0.48],
                [0.24, -0.3],
              ],
              t[0],
            );
          }
          if (artVars.VAR === 1) {
            RR(g, 0.12, -0.72, 0.08, 0.75, 0, t[1]);
            RR(g, -0.08, -0.45, 0.5, 0.08, 0, t[1]);
            P(
              g,
              [
                [0.3, -0.1],
                [0.42, -0.2],
                [0.42, 0.1],
              ],
              '#4a5a3a',
            );
          }
          if (artVars.VAR === 2) {
            bSoot(g, 0.2, -0.3, 0.25, 985, 0.5);
            bEmbers(g, 6, 0.2, 986);
          }
        });
        g.restore();
      },
    },
    crows: {
      name: 'Carrion crows',
      cat: 'Battle & siege',
      nat: 1,
      w: 1,
      h: 1,
      sh: 'none',
      nv: 3,
      noGen: 1,
      draw(g) {
        const n = [2, 3, 1][artVars.VAR];
        g.save();
        g.scale(2, 2);
        for (let i = 0; i < n; i++) crow(g, (hx(i, 990) - 0.5) * 0.3, (hx(i, 991) - 0.5) * 0.3, hx(i, 992) * TAU);
        g.restore();
        if (artVars.VAR === 2) L(g, 0.2, 0.25, 0.32, 0.2, '#1e1c22', 0.015);
      },
    },
    /* ----- fire, smoke & ground marks ----- */
    scorch: {
      name: 'Scorch mark',
      cat: 'Battle & siege',
      decal: 1,
      nat: 1,
      w: 2,
      h: 2,
      nv: 4,
      light: { r: 1.4, c: '255,140,60', off: [0, 2, 3] },
      draw(g) {
        bSoot(g, 0, 0, 0.9, 1000, artVars.VAR === 3 ? 0.45 : 0.6);
        for (let i = 0; i < 20; i++)
          C(g, (hx(i, 1001) - 0.5) * 1.6, (hx(i, 1002) - 0.5) * 1.6, 0.01 + hx(i, 1003) * 0.025, 'rgba(22,16,12,.5)');
        if (artVars.VAR === 1) bEmbers(g, 22, 0.6, 1004);
        if (artVars.VAR === 2)
          for (let i = 0; i < 4; i++) {
            const a = hx(i, 1005) * TAU,
              x = Math.cos(a) * 0.3,
              y = Math.sin(a) * 0.3;
            L(g, x - 0.25, y, x + 0.25, y + (hx(i, 1006) - 0.5) * 0.3, CHAR, 0.07);
          }
        if (artVars.VAR === 3) fixed(() => blob(g, 0, 0, 0.45, 1007, 'rgba(170,165,155,.35)', 'rgba(90,85,80,.3)', 0.01));
      },
    },
    crater: {
      name: 'Impact crater',
      cat: 'Battle & siege',
      decal: 1,
      nat: 1,
      w: 2,
      h: 2,
      nv: 3,
      draw(g) {
        fixed(() => {
          blob(g, 0, 0, 0.85, 1010, 'rgba(132,104,70,.85)', 'rgba(70,52,32,.7)', 0.015);
          blob(g, 0.04, 0.04, 0.6, 1011, 'rgba(92,70,46,.85)');
          blob(g, -0.04, -0.04, 0.4, 1012, 'rgba(48,36,24,.75)');
        });
        for (let i = 0; i < 14; i++) {
          const a = hx(i, 1013) * TAU,
            d = 0.6 + hx(i, 1014) * 0.3;
          rockShape(g, Math.cos(a) * d, Math.sin(a) * d, 0.04 + hx(i, 1015) * 0.05, 1016 + i, '#8a8376');
        }
        if (artVars.VAR === 0) rockShape(g, 0.04, 0.04, 0.28, 1030, '#a39c8f');
        if (artVars.VAR === 2) {
          fixed(() => {
            RR(g, 0.3, -0.08, 0.7, 0.16, 0.08, 'rgba(70,52,32,.5)');
          });
          rockShape(g, 0.86, 0, 0.2, 1031, '#a39c8f');
        }
      },
    },
    bloodtrail: {
      name: 'Blood trail',
      cat: 'Battle & siege',
      decal: 1,
      nat: 1,
      w: 1,
      h: 2,
      nv: 3,
      draw(g) {
        fixed(() => {
          if (artVars.VAR !== 1) {
            for (let i = 0; i < 9; i++) {
              const t = i / 8,
                y = -0.85 + t * 1.5;
              blob(
                g,
                (hx(i, 1040) - 0.5) * 0.1,
                y,
                0.1 * (1 - t * 0.6),
                1041 + i,
                `rgba(110,20,30,${0.5 - t * 0.3})`,
                null,
                0,
                1.6,
              );
            }
          }
          if (artVars.VAR === 1)
            for (let i = 0; i < 16; i++)
              C(g, (hx(i, 1050) - 0.5) * 0.3, -0.85 + i * 0.11, 0.015 + hx(i, 1051) * 0.03, 'rgba(110,20,30,.6)');
          if (artVars.VAR === 2) blob(g, 0, -0.65, 0.28, 1052, 'rgba(110,20,30,.55)', 'rgba(70,10,20,.5)', 0.01, 0.8);
        });
      },
    },
    fire: {
      name: 'Burning debris',
      cat: 'Battle & siege',
      w: 1.6,
      h: 1.6,
      sh: 'none',
      nv: 4,
      light: { r: 3, c: '255,150,60', off: [2] },
      draw(g) {
        bSoot(g, 0, 0, 0.75, 1060, 0.5);
        const logs =
          artVars.VAR === 3
            ? [
                [-0.6, -0.3, 0.5, 0.35],
                [-0.5, 0.35, 0.6, -0.25],
              ]
            : [
                [-0.55, -0.2, 0.5, 0.25],
                [-0.4, 0.4, 0.45, -0.35],
                [-0.1, -0.55, 0.15, 0.5],
              ];
        if (artVars.VAR === 3) {
          RR(g, -0.55, -0.4, 1.1, 0.8, 0.04, '#3a2a1c', INK, 0.03);
          for (const x of [-0.6, 0.5]) for (const y of [-0.35, 0.3]) C(g, x, y, 0.12, '#2a1a10', INK, 0.02);
        }
        for (const [x1, y1, x2, y2] of logs) {
          L(g, x1, y1, x2, y2, INK, 0.17);
          L(g, x1, y1, x2, y2, CHAR, 0.13);
          L(g, x1, y1 - 0.02, x2, y2 - 0.02, 'rgba(120,80,50,.4)', 0.03);
        }
        if (artVars.VAR === 2) {
          bEmbers(g, 26, 0.5, 1061);
          return;
        }
        if (artVars.VAR === 1) {
          for (let i = 0; i < 6; i++)
            rockShape(g, (hx(i, 1062) - 0.5) * 1, (hx(i, 1063) - 0.5) * 1, 0.08, 1064 + i, '#8a8376');
        }
        const fl =
          artVars.VAR === 1
            ? [[0, 0, 0.3]]
            : [
                [-0.15, 0.05, 0.36],
                [0.2, -0.12, 0.3],
                [0.05, 0.3, 0.24],
                [-0.3, -0.25, 0.2],
              ];
        fl.forEach(([x, y, r], i) => bFlame(g, x, y, r, 1070 + i * 3));
        bEmbers(g, 10, 0.7, 1090);
      },
    },
    smoke: {
      name: 'Smoke plume',
      cat: 'Battle & siege',
      w: 2.4,
      h: 2.4,
      sh: 'none',
      nv: 3,
      noOutline: 1,
      noGen: 1,
      draw(g) {
        const col = ['150,145,140', '45,40,38', '190,185,180'][artVars.VAR],
          a = [0.55, 0.75, 0.4][artVars.VAR];
        fixed(() => {
          for (let i = 0; i < 7; i++) {
            const t = i / 6,
              x = -0.55 + t * 1.05 + (hx(i, 1100) - 0.5) * 0.15,
              y = 0.5 - t * 1.0 + (hx(i, 1101) - 0.5) * 0.15,
              r = 0.3 + t * 0.4;
            const gr = g.createRadialGradient(x, y, 0, x, y, r);
            gr.addColorStop(0, `rgba(${col},${a * (1 - t * 0.5)})`);
            gr.addColorStop(1, `rgba(${col},0)`);
            blob(g, x, y, r, 1102 + i, gr);
          }
        });
      },
    },
    /* ----- siege engines & defences ----- */
    siegeladder: {
      name: 'Siege ladder',
      cat: 'Battle & siege',
      w: 1,
      h: 3.6,
      nv: 3,
      noGen: 1,
      draw(g) {
        const rails = (y0, y1, miss) => {
          for (const x of [-0.28, 0.28]) L(g, x, y0, x, y1, '#7a5532', 0.08);
          for (let y = y0 + 0.12; y < y1 - 0.05; y += 0.3) {
            if (miss && hx(Math.round(y * 10), 1110) < 0.35) continue;
            L(g, -0.28, y, 0.28, y, '#9a7448', 0.05);
          }
        };
        if (artVars.VAR === 2) {
          g.save();
          g.translate(0, -0.85);
          g.rotate(-0.25);
          rails(-0.85, 0.85);
          g.restore();
          g.save();
          g.translate(0.1, 0.95);
          g.rotate(0.35);
          rails(-0.8, 0.75, 1);
          g.restore();
          return;
        }
        rails(-1.75, 1.75, artVars.VAR === 1);
        for (const x of [-0.28, 0.28])
          P(
            g,
            [
              [x - 0.05, -1.75],
              [x + 0.05, -1.75],
              [x, -1.62],
            ],
            '#3a3a3e',
          );
      },
    },
    ram: {
      name: 'Battering ram',
      cat: 'Battle & siege',
      w: 2,
      h: 3.4,
      nv: 3,
      noGen: 1,
      draw(g) {
        if (artVars.VAR !== 2)
          for (const x of [-0.92, 0.78]) for (const y of [-1, 0.7]) RR(g, x, y, 0.14, 0.5, 0.04, '#2a1a0c');
        L(g, 0, -1.62, 0, 1.5, INK, 0.34);
        L(g, 0, -1.6, 0, 1.48, '#7a5532', 0.28);
        RR(g, -0.2, -1.7, 0.4, 0.24, 0.06, '#5a5f68', INK, 0.03);
        for (const y of [-1.1, 0.2, 1.2]) L(g, -0.15, y, 0.15, y, '#4a4e55', 0.05);
        if (artVars.VAR === 2) {
          for (const y of [-0.6, 0.6]) for (const s of [-1, 1]) L(g, s * 0.15, y, s * 0.45, y + 0.1, ROPE, 0.03);
          return;
        }
        const roof = artVars.VAR === 1 ? '#3a2a1c' : '#8a6a48';
        RR(g, -0.85, -1.25, 1.7, 2.55, 0.08, roof, INK, 0.04);
        L(g, 0, -1.25, 0, 1.3, 'rgba(40,22,8,.6)', 0.03);
        for (let y = -1.0; y < 1.3; y += 0.42)
          for (const s of [-1, 1]) L(g, s * 0.05, y, s * 0.8, y + 0.08, 'rgba(60,40,20,.45)', 0.015);
        if (artVars.VAR === 1) {
          bSoot(g, 0.2, 0, 0.8, 1120, 0.6);
          fixed(() => {
            RR(g, -0.5, -0.5, 0.6, 0.8, 0.1, 'rgba(20,14,10,.9)');
          });
          L(g, -0.2, -0.5, -0.2, 0.3, '#7a5532', 0.2);
          bEmbers(g, 14, 0.7, 1121);
        }
      },
    },
    catapult: {
      name: 'Catapult',
      cat: 'Battle & siege',
      w: 2.4,
      h: 3,
      nv: 3,
      noGen: 1,
      draw(g) {
        const wd = artVars.VAR === 2 ? '#3a2a1c' : '#7a5532';
        for (const x of [-1.1, 0.96]) for (const y of [-1.1, 0.7]) RR(g, x, y, 0.14, 0.46, 0.04, '#2a1a0c');
        for (const x of [-0.85, 0.85]) L(g, x, -1.3, x, 1.3, wd, 0.14);
        for (const y of [-1.2, 1.2, 0]) L(g, -0.9, y, 0.9, y, wd, 0.12);
        RR(g, -0.9, -0.12, 1.8, 0.24, 0.04, '#5a3a1e', INK, 0.03);
        if (artVars.VAR === 1) {
          L(g, 0, 0, 0, -0.7, wd, 0.14);
          L(g, 0.1, -0.8, 0.5, -1.3, wd, 0.12);
          C(g, 0.62, -1.36, 0.18, '#6b4a2b', INK, 0.02);
        } else {
          L(g, 0, 0.0, 0, 1.25, wd, 0.14);
          C(g, 0, 1.3, 0.22, '#6b4a2b', INK, 0.025);
          if (artVars.VAR === 0) rockShape(g, 0, 1.3, 0.13, 1130, '#a39c8f');
        }
        for (const y of [-0.55, 0.55]) L(g, -0.85, y, 0.85, y, 'rgba(200,176,128,.8)', 0.025);
        if (artVars.VAR === 2) {
          bSoot(g, 0, 0, 1.1, 1131, 0.55);
          bEmbers(g, 18, 0.9, 1132);
        }
      },
    },
    barricade: {
      name: 'Stake barricade',
      cat: 'Battle & siege',
      w: 2.4,
      h: 1,
      nv: 3,
      noGen: 1,
      draw(g) {
        g.save();
        if (artVars.VAR === 1) g.rotate(0.18);
        L(g, -1.1, 0, 1.1, 0, INK, 0.17);
        L(g, -1.1, 0, 1.1, 0, '#7a5532', 0.13);
        for (let i = 0; i < 5; i++) {
          if (artVars.VAR === 1 && i === 3) continue;
          const x = -0.88 + i * 0.44;
          for (const s of [-1, 1]) {
            L(g, x - s * 0.12, -0.4 * s, x + s * 0.12, 0.42 * s, '#8a6238', 0.06);
            P(
              g,
              [
                [x + s * 0.12 - 0.025, 0.4 * s],
                [x + s * 0.12 + 0.025, 0.4 * s],
                [x + s * 0.13, 0.48 * s],
              ],
              '#c8b080',
            );
          }
        }
        if (artVars.VAR === 2) {
          g.rotate(-0.05);
          RR(g, -0.9, 0.1, 1.8, 0.26, 0.03, '#9a7448', INK, 0.025);
          for (const x of [-0.6, -0.2, 0.2, 0.6]) L(g, x, 0.1, x, 0.36, 'rgba(40,22,8,.5)', 0.015);
        }
        g.restore();
      },
    },
  });
}
