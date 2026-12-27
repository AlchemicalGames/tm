// Stamp art: bath, globe, telescope, tapestries; the windmill and water-wheel parts.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import { artVars } from '../kit/art-vars.js';
import { TAU } from '../../terrain/art/texture-kit.js';
import { C, GOLD, INK, L, P, RR, mute } from '../kit/draw.js';
import { STAMPS, hx, rockShape } from './core-set.js';
import { fixed } from './cabin-town.js';
import { blob } from './wear-details.js';
import { ST41, blit41, ell41, spr41 } from './lairs-dungeon.js';
/* ===== Buildings, town & workshops ===== */
/* v41.1 windmill, true bird's-eye: the sails turn in an upright plane in front of the cap, so from above each arm is seen
   edge-on and foreshortened (its length on the map = L·cos(angle)); upper arms are drawn over lower ones and cast a shadow. */
export const MILL_L = 2.25;
export const MILL_HUB = 1.2;
// The mill in three parts, bottom to top: the tail pole, the tower, and the cap (a post mill's whole body is its cap).
// The animated mill turns the tail and the cap to the wind and leaves the tower standing.
export function millBody41(g, kind) {
  millTail(g);
  millTower(g, kind);
  millCap(g, kind);
}
const wdd = '#2a1a0c';
export function millTail(g) {
  L(g, 0, -0.6, 0, -2.05, '#5e4024', 0.07);
  RR(g, -0.24, -2.22, 0.48, 0.14, 0.04, '#7a5530', '#2a1a0c', 0.02);
  for (const x of [-0.16, 0, 0.16]) L(g, x, -2.21, x, -2.09, '#3a2414', 0.014);
}
export function millTower(g, kind) {
  if (kind === 1) return;
  if (kind === 2) {
    const pts = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + TAU / 16;
      pts.push([Math.cos(a) * 1.02, Math.sin(a) * 1.02]);
    }
    P(g, pts, '#a8a08e', wdd, 0.045);
    for (const [x, y] of pts) L(g, x * 0.62, y * 0.62, x, y, 'rgba(40,30,20,.4)', 0.014);
  } else {
    C(g, 0, 0, 1.02, '#9a958a', '#2a2723', 0.045);
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * TAU;
      L(g, Math.cos(a) * 0.7, Math.sin(a) * 0.7, Math.cos(a) * 1, Math.sin(a) * 1, 'rgba(40,35,30,.3)', 0.012);
    }
  }
  for (const s of [-1, 1]) RR(g, s * 0.98 - 0.07, -0.15, 0.14, 0.3, 0.02, '#3a2a1a', null);
}
export function millCap(g, kind) {
  if (kind === 1) {
    RR(g, -0.3, -1.55, 0.6, 0.75, 0.03, '#6e4a2a', wdd, 0.025);
    for (let i = 1; i < 5; i++) L(g, -0.28, -1.55 + i * 0.15, 0.28, -1.55 + i * 0.15, '#3a2414', 0.02);
    RR(g, -0.72, -0.85, 1.44, 1.62, 0.04, '#8a6238', wdd, 0.045);
    P(
      g,
      [
        [-0.72, -0.85],
        [0, -0.85],
        [0, 0.77],
        [-0.72, 0.77],
      ],
      '#6e4a2a',
      null,
    );
    L(g, 0, -0.85, 0, 0.77, wdd, 0.035);
    for (let i = 1; i < 6; i++) {
      const x = -0.72 + i * 0.24;
      L(g, x, -0.83, x, 0.75, 'rgba(30,15,5,.35)', 0.012);
    }
    RR(g, -0.2, 0.77, 0.4, 0.12, 0.02, '#5e4024', wdd, 0.02);
  } else {
    P(g, ell41(0.62, 0.82, 20), kind === 2 ? '#7a5a3a' : '#6e5a40', wdd, 0.035);
    P(
      g,
      ell41(0.62, 0.82, 20).map(([x, y]) => [x < 0 ? x : 0, y]),
      '#5a4630',
      null,
    );
    L(g, 0, -0.8, 0, 0.8, wdd, 0.03);
    for (let i = 1; i < 5; i++) {
      const y = -0.82 + i * 0.33;
      L(g, -0.55, y, 0.55, y, 'rgba(30,20,10,.3)', 0.012);
    }
  }
  RR(g, -0.07, 0.6, 0.14, MILL_HUB - 0.55, 0.03, '#4a2c18', '#1f1309', 0.02);
}
export function arm41(gg, v) {
  const Lr = MILL_L,
    cloth = v !== 1;
  gg.save();
  gg.translate(-Lr / 2, 0);
  RR(gg, 0, -0.045, Lr, 0.09, 0.02, '#5e4024', '#1f1309', 0.022);
  if (cloth) {
    RR(gg, 0.42, 0.02, Lr - 0.46, 0.22, 0.02, '#e3d8bf', '#5a4a34', 0.018);
    for (let k = 0; k < 9; k++) {
      const x = 0.5 + (k * (Lr - 0.6)) / 8;
      L(gg, x, 0.03, x, 0.23, 'rgba(90,70,40,.45)', 0.01);
    }
  } else {
    for (const y of [0.06, 0.18]) L(gg, 0.42, y, Lr - 0.05, y, '#6e4a2a', 0.02);
    for (let k = 0; k < 11; k++) {
      const x = 0.45 + (k * (Lr - 0.52)) / 10;
      L(gg, x, 0.02, x, 0.19, '#6e4a2a', 0.018);
    }
  }
  gg.restore();
}
// turn: how far the mill is turned (radians); the sails' shadow still falls the same way as every other one
export function millArms41(g, v, th, broken, turn = 0) {
  const tc = Math.cos(turn),
    ts = Math.sin(turn);
  g.save();
  g.translate(0, MILL_HUB);
  const arms = [];
  for (let i = 0; i < 4; i++) {
    const a = th + (i * Math.PI) / 2;
    arms.push({ c: Math.cos(a), s: Math.sin(a), i });
  }
  if (!artVars.NOGLOW)
    for (const A of arms) {
      const len = (broken && A.i === 1 ? 0.5 : 1) * MILL_L,
        ex = 0.32 + A.s * 0.35,
        ey = 0.42 + A.s * 0.35,
        dx = ex * tc + ey * ts,
        dy = ey * tc - ex * ts;
      g.fillStyle = 'rgba(20,14,8,.16)';
      g.beginPath();
      g.rect(Math.min(0, A.c * len) + dx, dy - 0.04, Math.abs(A.c * len), 0.22);
      g.fill();
    }
  arms.sort((p, q) => p.s - q.s);
  const spr = spr41('millarm' + (v === 1 ? 1 : 0), MILL_L, 0.3, (gg) => arm41(gg, v));
  for (const A of arms) {
    const k = Math.sign(A.c || 1) * Math.max(0.035, Math.abs(A.c)),
      br = broken && A.i === 1;
    g.save();
    g.globalAlpha = A.s < 0 ? 0.82 : 1;
    g.scale(k, 1);
    if (br) {
      g.beginPath();
      g.rect(0, -1, MILL_L * 0.5, 2);
      g.clip();
    }
    g.translate(MILL_L / 2, 0);
    blit41(g, spr);
    g.restore();
    if (br && Math.abs(A.c) > 0.2) {
      g.save();
      g.scale(A.c, 1);
      L(g, MILL_L * 0.5, -0.04, MILL_L * 0.56, 0.1, '#5e4024', 0.035);
      g.restore();
    }
  }
  g.globalAlpha = 1;
  RR(g, -0.13, -0.11, 0.26, 0.22, 0.04, '#3a2a1a', '#141008', 0.02);
  C(g, 0, 0, 0.05, '#6a6e75');
  g.restore();
}
export function wheel41(g, broken, moss) {
  RR(g, -0.62, -1.45, 0.12, 2.9, 0.04, '#5e4024', '#1f1309', 0.03);
  RR(g, 0.5, -1.45, 0.12, 2.9, 0.04, '#5e4024', '#1f1309', 0.03);
  for (let i = 0; i < 14; i++) {
    if (broken && (i === 4 || i === 5 || i === 10)) continue;
    const y = -1.35 + (i * 2.7) / 13;
    RR(g, -0.52, y - 0.05, 1.04, 0.1, 0.02, i % 2 ? '#7a5530' : '#8a6238', '#1f1309', 0.02);
  }
  if (broken)
    P(
      g,
      [
        [-0.5, -0.4],
        [-0.1, -0.55],
        [0.2, -0.48],
        [0.5, -0.6],
        [0.5, -0.3],
        [-0.5, -0.25],
      ],
      'rgba(0,0,0,.2)',
      null,
    );
  if (moss)
    for (let i = 0; i < 16; i++)
      C(g, (hx(i, 960) - 0.5) * 1.1, (hx(i, 961) - 0.5) * 2.8, 0.04 + hx(i, 962) * 0.05, '#5f7a3a');
  RR(g, -1.15, -0.07, 0.53, 0.14, 0.04, '#3a3d42', '#16171a', 0.02);
  C(g, -0.62, 0, 0.09, '#4a4d52', '#16171a', 0.015);
}

/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  ST41({
    hottub: {
      name: 'Hot tub & bath pool',
      cat: 'Furniture',
      w: 2,
      h: 2,
      nv: 3,
      vn: ['Round wooden hot tub', 'Stone hot spring', 'Tiled bath'],
      draw(g) {
        fixed(() => {
          if (artVars.VAR === 2) {
            RR(g, -0.95, -0.95, 1.9, 1.9, 0.05, '#d8d0bb', '#4a4640', 0.035);
            for (let i = -3; i <= 3; i++) {
              L(g, i * 0.26, -0.93, i * 0.26, 0.93, 'rgba(80,70,60,.3)', 0.01);
              L(g, -0.93, i * 0.26, 0.93, i * 0.26, 'rgba(80,70,60,.3)', 0.01);
            }
            RR(g, -0.72, -0.72, 1.44, 1.44, 0.04, '#5a9aaa', '#2a5a66', 0.03);
            g.save();
            RR(g, -0.72, -0.72, 1.44, 1.44, 0.04, null, null);
            g.clip();
            for (let i = -2; i <= 2; i++)
              for (let j = -2; j <= 2; j++)
                if ((i + j) % 2 === 0)
                  ((g.fillStyle = 'rgba(30,90,110,.35)'), g.fillRect(i * 0.28 - 0.14, j * 0.28 - 0.14, 0.28, 0.28));
            g.restore();
            for (let i = 0; i < 4; i++)
              RR(g, -0.7, -0.7 + i * 0.13, 0.3, 0.12, 0.01, '#c8c0ab', 'rgba(60,50,40,.5)', 0.01);
            return;
          }
          if (artVars.VAR === 1) {
            const pts = [];
            for (let i = 0; i < 14; i++) {
              const a = (i / 14) * TAU;
              pts.push([Math.cos(a) * 0.66, Math.sin(a) * 0.6]);
            }
            P(g, pts, '#5aa6a8', '#2a5a5e', 0.02);
            for (let i = 0; i < 14; i++) {
              const a = (i / 14) * TAU + hx(i, 910) * 0.2;
              rockShape(
                g,
                Math.cos(a) * 0.8,
                Math.sin(a) * 0.74,
                0.14 + hx(i, 911) * 0.07,
                912 + i,
                ['#8a857c', '#9e988c', '#7a756c'][i % 3],
              );
            }
            for (let i = 0; i < 10; i++)
              C(g, (hx(i, 913) - 0.5) * 0.8, (hx(i, 914) - 0.5) * 0.7, 0.03, 'rgba(255,255,255,.5)');
            return;
          }
          C(g, 0, 0, 0.95, '#8a5a2c', '#2a1708', 0.045);
          g.save();
          C(g, 0, 0, 0.95, null, null);
          g.clip();
          for (let i = 0; i < 28; i++) {
            const a = (i / 28) * TAU;
            L(
              g,
              Math.cos(a) * 0.78,
              Math.sin(a) * 0.78,
              Math.cos(a) * 0.95,
              Math.sin(a) * 0.95,
              'rgba(40,20,8,.5)',
              0.012,
            );
          }
          g.restore();
          for (const r of [0.88, 0.8]) C(g, 0, 0, r, null, '#3a3d42', 0.025);
          C(g, 0, 0, 0.76, '#5e3a1e', null);
          g.beginPath();
          g.arc(0, 0, 0.68, Math.PI * 0.1, Math.PI * 0.9);
          g.strokeStyle = mute('#7a4a24');
          g.lineWidth = 0.14;
          g.stroke();
          C(g, 0, -0.05, 0.55, '#6fa8b4', 'rgba(40,80,90,.4)', 0.012);
          for (let i = 0; i < 10; i++)
            C(g, (hx(i, 915) - 0.5) * 0.6, -0.1 + (hx(i, 916) - 0.5) * 0.6, 0.025, 'rgba(255,255,255,.55)');
        });
      },
    },
    globe: {
      name: 'Globe & armillary',
      cat: 'Furniture',
      w: 1,
      h: 1,
      nv: 3,
      vn: ['Terrestrial globe', 'Armillary sphere', 'Celestial globe'],
      draw(g) {
        fixed(() => {
          for (let i = 0; i < 4; i++) {
            const a = (i / 4) * TAU + 0.78;
            L(g, Math.cos(a) * 0.18, Math.sin(a) * 0.18, Math.cos(a) * 0.42, Math.sin(a) * 0.42, '#4a2c18', 0.06);
          }
          C(g, 0, 0, 0.42, null, '#6e4428', 0.05);
          if (artVars.VAR === 1) {
            C(g, 0, 0, 0.32, null, GOLD, 0.03);
            for (const [rx, ry, a] of [
              [0.32, 0.1, 0.4],
              [0.32, 0.12, -0.6],
              [0.1, 0.32, 0],
            ]) {
              g.beginPath();
              g.ellipse(0, 0, rx, ry, a, 0, TAU);
              g.strokeStyle = INK;
              g.lineWidth = 0.035;
              g.stroke();
              g.strokeStyle = mute(GOLD);
              g.lineWidth = 0.02;
              g.stroke();
            }
            C(g, 0, 0, 0.06, '#e2c25a', '#5a4312', 0.012);
            return;
          }
          const cel = artVars.VAR === 2;
          C(g, 0, 0, 0.32, cel ? '#24305a' : '#4a7a9a', INK, 0.025);
          g.save();
          C(g, 0, 0, 0.32, null, null);
          g.clip();
          if (cel) {
            for (let i = 0; i < 20; i++)
              C(g, (hx(i, 920) - 0.5) * 0.6, (hx(i, 921) - 0.5) * 0.6, 0.008 + hx(i, 922) * 0.01, '#f2e8b0');
            L(g, -0.2, -0.1, -0.05, -0.18, 'rgba(242,232,176,.6)', 0.006);
            L(g, -0.05, -0.18, 0.1, -0.05, 'rgba(242,232,176,.6)', 0.006);
          } else
            for (const [x, y, r] of [
              [-0.12, -0.08, 0.12],
              [0.1, 0.1, 0.1],
              [0.15, -0.15, 0.06],
            ])
              blob(g, x, y, r, (923 + x * 20) | 0, '#9a9a5a');
          g.restore();
          g.beginPath();
          g.ellipse(0, 0, 0.34, 0.12, -0.5, 0, TAU);
          g.strokeStyle = mute(GOLD);
          g.lineWidth = 0.02;
          g.stroke();
          C(g, -0.1, -0.12, 0.05, 'rgba(255,255,255,.3)');
        });
      },
    },
    telescope: {
      name: 'Telescope',
      cat: 'Furniture',
      w: 1,
      h: 2,
      nv: 3,
      vn: ['Brass on tripod', 'Wood & brass', 'Great observatory telescope'],
      draw(g) {
        fixed(() => {
          const big = artVars.VAR === 2,
            s = big ? 1.25 : 1;
          for (let i = 0; i < 3; i++) {
            const a = (i / 3) * TAU + 0.5;
            L(g, 0, 0.2, Math.cos(a) * 0.38 * s, 0.2 + Math.sin(a) * 0.38 * s, '#4a2c18', 0.04 * s);
          }
          C(g, 0, 0.2, 0.07 * s, '#3a3d42', '#16171a', 0.015);
          g.save();
          g.translate(0, 0.2);
          g.rotate(-0.12);
          const tube = artVars.VAR === 1 ? '#6e4428' : '#b08a3e';
          RR(g, -0.09 * s, -1.05 * s, 0.18 * s, 1.25 * s, 0.05, tube, '#3a2408', 0.03);
          RR(g, -0.12 * s, -1.08 * s, 0.24 * s, 0.16 * s, 0.04, '#c9a33a', '#3a2408', 0.02);
          for (const y of [-0.6, -0.2]) RR(g, -0.1 * s, y * s, 0.2 * s, 0.06, 0.02, '#e2c25a', '#5a4312', 0.012);
          C(g, 0, -1.0 * s, 0.07 * s, '#9ac4d8', '#2a3a4a', 0.012);
          RR(g, -0.05, 0.15 * s, 0.1, 0.14, 0.02, '#3a2408', null);
          g.restore();
        });
      },
    },
    tapestry: {
      name: 'Tapestry',
      cat: 'Furniture',
      hug: 1,
      w: 2,
      h: 0.5,
      sh: 'none',
      nojit: 1,
      nv: 6,
      vn: ['Red & gold', 'Blue & silver', 'Green & gold', 'Black & red', 'Purple & gold', 'Torn & faded'],
      draw(g) {
        fixed(() => {
          const S = [
              ['#8a2a2a', '#d2a54c'],
              ['#2f4a7a', '#d8dce2'],
              ['#3d6a3a', '#d2a54c'],
              ['#24222a', '#a82a2a'],
              ['#5a3a7a', '#d2a54c'],
              ['#8a6a5a', '#c8b898'],
            ][artVars.VAR],
            torn = artVars.VAR === 5;
          RR(g, -0.98, -0.25, 1.96, 0.06, 0.03, '#5e4024', '#1f1309', 0.015);
          for (const s of [-1, 1]) C(g, s * 0.98, -0.22, 0.045, GOLD, '#4a3510', 0.012);
          const pts = torn
            ? [
                [-0.85, -0.2],
                [0.85, -0.2],
                [0.85, 0.05],
                [0.6, 0.12],
                [0.4, 0],
                [0.2, 0.16],
                [-0.1, 0.12],
                [-0.3, 0.17],
                [-0.6, 0.06],
                [-0.85, 0.14],
              ]
            : [
                [-0.85, -0.2],
                [0.85, -0.2],
                [0.85, 0.14],
                [-0.85, 0.14],
              ];
          P(g, pts, S[0], '#1f1309', 0.022);
          g.save();
          P(g, pts, null, null);
          g.clip();
          RR(g, -0.8, -0.17, 1.6, 0.27, 0.01, null, S[1], 0.02);
          const e = artVars.VAR % 5;
          g.fillStyle = mute(S[1]);
          g.beginPath();
          if (e === 0) {
            g.moveTo(-0.1, -0.15);
            g.lineTo(0.1, -0.15);
            g.lineTo(0.1, 0);
            g.lineTo(0, 0.08);
            g.lineTo(-0.1, 0);
          } else if (e === 1) {
            for (let i = 0; i < 8; i++) {
              const a = (i / 8) * TAU;
              g.lineTo(Math.cos(a) * (i % 2 ? 0.05 : 0.1), -0.04 + Math.sin(a) * (i % 2 ? 0.05 : 0.1));
            }
          } else if (e === 2) {
            g.arc(0, -0.07, 0.07, 0, TAU);
            g.moveTo(-0.015, -0.02);
            g.lineTo(0.015, -0.02);
            g.lineTo(0.015, 0.08);
            g.lineTo(-0.015, 0.08);
          } else if (e === 3) {
            g.moveTo(-0.12, 0.06);
            g.quadraticCurveTo(-0.05, -0.2, 0.12, -0.1);
            g.lineTo(0.04, -0.04);
            g.lineTo(0.1, 0.06);
            g.lineTo(-0.02, 0);
          } else {
            g.moveTo(-0.1, 0.04);
            g.lineTo(-0.1, -0.08);
            g.lineTo(-0.05, -0.02);
            g.lineTo(0, -0.12);
            g.lineTo(0.05, -0.02);
            g.lineTo(0.1, -0.08);
            g.lineTo(0.1, 0.04);
          }
          g.closePath();
          g.fill();
          for (const x of [-0.55, 0.55]) {
            g.beginPath();
            g.moveTo(x - 0.06, -0.08);
            g.lineTo(x + 0.06, -0.08);
            g.lineTo(x, 0.04);
            g.fill();
          }
          g.restore();
          if (!torn)
            for (let i = 0; i < 18; i++) {
              const x = -0.82 + i * 0.096;
              L(g, x, 0.14, x + 0.005, 0.2, S[1], 0.012);
            }
          else
            for (let i = 0; i < 6; i++) L(g, -0.6 + i * 0.25, 0.1, -0.58 + i * 0.25, 0.2, 'rgba(200,184,152,.6)', 0.008);
        });
      },
    },
    tornrug: {
      name: 'Torn carpet',
      cat: 'Furniture',
      w: 2,
      h: 3,
      sh: 'none',
      nojit: 1,
      nv: 6,
      vn: ['Red', 'Blue', 'Green', 'Gold', 'Purple', 'Brown'],
      draw(g) {
        const tear = [];
        for (let i = 0; i <= 14; i++) {
          const x = -1 + (i / 14) * 2;
          tear.push([x, 0.05 + Math.sin(i * 1.9) * 0.07 + (hx(i, 930) - 0.5) * 0.12]);
        }
        const half = (top) => {
          g.save();
          g.beginPath();
          if (top) {
            g.moveTo(-1.1, -1.6);
            g.lineTo(1.1, -1.6);
          } else {
            g.moveTo(-1.1, 1.6);
            g.lineTo(1.1, 1.6);
          }
          for (let i = tear.length - 1; i >= 0; i--) g.lineTo(...tear[i]);
          g.closePath();
          g.clip();
          STAMPS.rug.draw(g);
          g.restore();
        };
        const sv = artVars.VAR;
        half(true);
        g.save();
        g.translate(0.1, 0.38);
        g.rotate(0.13);
        artVars.VAR = sv;
        half(false);
        fixed(() => {
          for (let i = 0; i < tear.length; i++) {
            const [x, y] = tear[i];
            for (let k = 0; k < 2; k++)
              L(
                g,
                x + k * 0.05,
                y,
                x + k * 0.05 + (hx(i + k, 931) - 0.5) * 0.06,
                y - 0.07 - hx(i, 932) * 0.06,
                '#d2a54c',
                0.008,
              );
          }
        });
        g.restore();
        fixed(() => {
          for (let i = 0; i < tear.length; i++) {
            const [x, y] = tear[i];
            L(g, x, y, x + (hx(i, 933) - 0.5) * 0.06, y + 0.06 + hx(i, 934) * 0.05, '#d2a54c', 0.008);
          }
        });
      },
    },
  });
}
