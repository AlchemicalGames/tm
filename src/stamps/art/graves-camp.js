// Stamp art: gravestones, bedrolls, root trees, lily pads and standing stones.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import { artVars } from '../kit/art-vars.js';
import { TAU } from '../../terrain/art/texture-kit.js';
import { C, INK, L, P, PAL, RR, foliage, treeClumps } from '../kit/draw.js';
import { STAMPS, hx, rockShape } from './core-set.js';
import { BLANKETS, fixed } from './cabin-town.js';

/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  Object.assign(STAMPS, {
    gravestone: {
      name: 'Gravestone',
      cat: 'Dungeon',
      w: 1,
      h: 1.6,
      sh: 'rect',
      nv: 4,
      noGen: 1,
      draw(g) {
        fixed(() => {
          RR(
            g,
            -0.36,
            -0.4,
            0.72,
            1.12,
            0.15,
            artVars.VAR === 3 ? '#6a5236' : '#7f7a42',
            artVars.VAR === 3 ? '#2e1d0e' : '#3a3a1a',
            0.025,
          );
          if (artVars.VAR === 3)
            for (let i = 0; i < 8; i++) C(g, (hx(i, 460) - 0.5) * 0.5, -0.2 + hx(i, 461) * 0.8, 0.04, '#5a4228');
        });
        if (artVars.VAR === 1) {
          P(
            g,
            [
              [-0.08, -0.78],
              [0.08, -0.78],
              [0.08, -0.62],
              [0.28, -0.62],
              [0.28, -0.48],
              [0.08, -0.48],
              [0.08, -0.32],
              [-0.08, -0.32],
              [-0.08, -0.48],
              [-0.28, -0.48],
              [-0.28, -0.62],
              [-0.08, -0.62],
            ],
            '#a8a296',
            '#2f2c28',
            0.03,
          );
        } else if (artVars.VAR === 2) {
          g.save();
          g.rotate(0.35);
          RR(g, -0.3, -0.72, 0.42, 0.16, 0.06, '#a8a296', '#2f2c28', 0.03);
          g.restore();
          rockShape(g, 0.25, -0.5, 0.06, 470, '#a8a296');
        } else {
          RR(g, -0.3, -0.74, 0.6, 0.2, 0.08, '#a8a296', '#2f2c28', 0.03);
          L(g, -0.18, -0.64, 0.18, -0.64, 'rgba(0,0,0,.3)', 0.015);
        }
        if (artVars.VAR === 3)
          fixed(() => {
            for (let i = 0; i < 3; i++)
              C(g, -0.12 + i * 0.12, 0.1, 0.045, ['#e85d75', '#f2d14b', '#ffffff'][i], 'rgba(0,0,0,.3)', 0.01);
          });
      },
    },
    // Travel & camp
    bedroll: {
      name: 'Bedroll',
      cat: 'Travel & camp',
      w: 1,
      h: 2,
      sh: 'rect',
      nv: 7,
      noGen: 1,
      draw(g) {
        const [b1, b2] = BLANKETS[artVars.VAR % 7];
        fixed(() => {
          RR(g, -0.36, -0.8, 0.72, 1.6, 0.12, b1, '#3a1a14', 0.035);
          RR(g, -0.36, -0.2, 0.72, 1, 0.1, b2, '#3a1a14', 0.025);
          for (const y of [0.1, 0.45]) L(g, -0.33, y, 0.33, y, 'rgba(0,0,0,.2)', 0.015);
        });
        RR(g, -0.3, -0.95, 0.6, 0.25, 0.12, '#b39a6b', '#4a3a22', 0.025);
        for (const x of [-0.15, 0.15]) L(g, x, -0.95, x, -0.7, 'rgba(74,58,34,.6)', 0.02);
      },
    },
    // Trees & plants
    roottree: {
      name: 'Ancient tree (roots)',
      cat: 'Trees & plants',
      w: 3.2,
      h: 3.2,
      nat: 1,
      nv: 5,
      draw(g) {
        const root = (a, l, w0, sd) => {
          const pts = [],
            cv = (hx(sd, 415) - 0.5) * 0.7;
          for (let k = 0; k <= 8; k++) {
            const t = k / 8,
              d = 0.4 + t * (l - 0.4),
              b = Math.sin(t * 2.6 + sd) * 0.1 * t + cv * t * t;
            pts.push([Math.cos(a) * d - Math.sin(a) * b, Math.sin(a) * d + Math.cos(a) * b]);
          }
          const wd = (k) => w0 * Math.pow(1 - k / 8, 1.3) + 0.015;
          for (const [col, ex] of [
            [INK, 0.035],
            ['#7a5532', 0],
          ])
            for (let k = 0; k < 8; k++) L(g, pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1], col, wd(k) + ex);
          for (let k = 1; k < 6; k++)
            L(
              g,
              pts[k][0] - 0.012,
              pts[k][1] - 0.012,
              pts[k + 1][0] - 0.012,
              pts[k + 1][1] - 0.012,
              'rgba(255,235,190,.3)',
              wd(k) * 0.25,
            );
          return pts;
        };
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * TAU + hx(i, 410) * 0.5,
            l = 1.3 + hx(i, 411) * 0.25,
            pts = root(a, l, 0.3 + hx(i, 412) * 0.08, i);
          if (hx(i, 413) > 0.35) {
            const [fx, fy] = pts[5],
              fa = Math.atan2(fy, fx) + (hx(i, 414) > 0.5 ? 0.6 : -0.6);
            const ex = fx + Math.cos(fa) * 0.32,
              ey = fy + Math.sin(fa) * 0.32;
            L(g, fx, fy, ex, ey, INK, 0.07);
            L(g, fx, fy, ex, ey, '#7a5532', 0.04);
          }
        }
        C(g, 0, 0, 0.55, '#6b4a2b', '#2e1d0e', 0.04);
        foliage(g, treeClumps(1.02, 8, 9, 0.5), PAL.dark);
      },
    },
    lilypads: {
      name: 'Lily pads',
      cat: 'Trees & plants',
      w: 1,
      h: 1,
      nat: 1,
      sh: 'none',
      nv: 3,
      draw(g) {
        fixed(() => {
          for (let i = 0; i < 5; i++) {
            const x = (hx(i, 430) - 0.5) * 0.6,
              y = (hx(i, 431) - 0.5) * 0.6,
              r = 0.1 + hx(i, 432) * 0.08,
              a = hx(i, 433) * TAU;
            g.save();
            g.translate(x, y);
            g.rotate(a);
            const pts = [];
            for (let k = 0; k < 14; k++) {
              const t = 0.35 + (k / 13) * (TAU - 0.7);
              pts.push([Math.cos(t) * r, Math.sin(t) * r]);
            }
            pts.push([0, 0]);
            P(g, pts, '#5f8a3a', '#24381a', 0.015);
            L(g, 0, 0, -r * 0.7, 0, 'rgba(36,56,26,.5)', 0.008);
            g.restore();
          }
          if (artVars.VAR !== 1) {
            C(g, 0.08, -0.04, 0.065, artVars.VAR === 2 ? '#f4f0e0' : '#f0c0d0', '#7a4a5a', 0.01);
            C(g, 0.08, -0.04, 0.025, '#f2d14b');
          }
        });
      },
    },
    // Rocks
    standingstone: {
      name: 'Standing stone',
      cat: 'Rocks & caves',
      w: 1,
      h: 1,
      nat: 1,
      nv: 5,
      draw(g) {
        P(
          g,
          [
            [-0.18, -0.42],
            [0.12, -0.44],
            [0.26, -0.1],
            [0.22, 0.3],
            [0.02, 0.44],
            [-0.22, 0.36],
            [-0.28, -0.05],
          ],
          '#9a948a',
          '#2f2c28',
          0.04,
        );
        P(
          g,
          [
            [-0.12, -0.34],
            [0.08, -0.36],
            [0.14, -0.08],
            [-0.04, 0.02],
            [-0.18, -0.06],
          ],
          'rgba(255,255,255,.16)',
        );
        L(g, -0.05, 0.05, 0.12, 0.25, 'rgba(0,0,0,.3)', 0.02);
      },
    },
  });
}
