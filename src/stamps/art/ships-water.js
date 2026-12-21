// Stamp art: ships, cannons, wreckage and open water.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import { artVars } from '../kit/art-vars.js';
import { TAU } from '../../terrain/art/texture-kit.js';
import { C, INK, L, P, RR, mute } from '../kit/draw.js';
import { STAMPS, hx } from './core-set.js';
import { fixed } from './cabin-town.js';
import { blob } from './wear-details.js';
import { CHAR, bEmbers, bSoot } from './battle-castle.js';
import { CANVAS, PLANK14, cannonAt, coil, foamRing, grate, mastAt, shipHull, shipWheel } from './ships-roofs-caves.js';

/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  Object.assign(STAMPS, {
    /* ===== ships & open water ===== */
    shiphull: {
      name: 'Sailing ship',
      cat: 'Ships & water',
      w: 4.4,
      h: 12,
      nv: 4,
      noGen: 1,
      nojit: 1,
      draw(g) {
        const L0 = 11.2,
          W = 1.95;
        g.save();
        fixed(() => {
          L(g, 0, -L0 / 2 - 0.1, 0, -L0 / 2 - 0.5, '#5a3a1e', 0.09);
          L(g, 0, -L0 / 2 - 0.45, -0.3, -L0 / 2 + 0.2, 'rgba(40,30,20,.6)', 0.012);
          L(g, 0, -L0 / 2 - 0.45, 0.3, -L0 / 2 + 0.2, 'rgba(40,30,20,.6)', 0.012);
        });
        shipHull(g, L0, W, artVars.VAR === 3 ? '#5a4a3a' : PLANK14[0], artVars.VAR === 3);
        fixed(() => {
          RR(g, -1.6, 3.3, 3.2, 0.12, 0.02, '#6b4524', INK, 0.02);
          for (let x = -1.4; x < 1.5; x += 0.28) C(g, x, 3.36, 0.04, '#3a240f');
          RR(g, -0.35, 3.42, 0.7, 0.5, 0.02, '#7a5530', INK, 0.02);
          for (let i = 1; i < 4; i++) L(g, -0.35, 3.42 + i * 0.125, 0.35, 3.42 + i * 0.125, 'rgba(40,22,8,.6)', 0.012);
          RR(g, -1.5, -3.6, 3, 0.1, 0.02, '#6b4524', INK, 0.02);
          if (artVars.VAR !== 2) grate(g, 0, -0.6, 1.1, 1.3);
          if (artVars.VAR !== 2) grate(g, 0, 2.2, 0.9, 0.9);
          C(g, 0, -4.3, 0.28, '#7a5530', INK, 0.025);
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * TAU;
            L(
              g,
              Math.cos(a) * 0.28,
              -4.3 + Math.sin(a) * 0.28,
              Math.cos(a) * 0.55,
              -4.3 + Math.sin(a) * 0.55,
              '#6b4524',
              0.035,
            );
          }
          shipWheel(g, 0, 4.6, 0.26);
          coil(g, -1.2, 4.4, 0.2);
          coil(g, 1.25, -2.9, 0.18);
        });
        if (artVars.VAR === 0) {
          mastAt(g, -2.3, 4.2, 'furled');
          mastAt(g, 1.0, 4.4, 'furled');
          fixed(() => {
            for (const [x, y] of [
              [-1.2, -1.2],
              [-1.2, -0.7],
              [1.15, 0.3],
            ])
              RR(g, x - 0.22, y - 0.22, 0.44, 0.44, 0.02, '#a3763f', INK, 0.02);
            C(g, 1.2, -1.1, 0.22, '#8a5a2c', INK, 0.02);
            C(g, 1.2, -1.1, 0.16, null, '#4b4b4b', 0.02);
          });
        }
        if (artVars.VAR === 1) {
          mastAt(g, -2.3, 4.2, 'furled');
          mastAt(g, 1.0, 4.4, 'furled');
          fixed(() => {
            for (const y of [-2.9, -1.6, -0.3, 1.8, 2.9])
              for (const s of [-1, 1]) cannonAt(g, s * 1.42, y, (s * Math.PI) / 2, 0);
            for (let i = 0; i < 6; i++)
              C(g, -0.5 + (i % 3) * 0.12, 1.2 + ((i / 3) | 0) * 0.12, 0.06, '#2f3236', INK, 0.01);
          });
        }
        if (artVars.VAR === 2) {
          mastAt(g, -2.3, 4.2, 'furled');
          fixed(() => {
            blob(g, 0.3, -0.4, 0.75, 1410, '#140d0a', INK, 0.03);
            for (let i = 0; i < 7; i++) {
              const a = hx(i, 1411) * TAU;
              g.save();
              g.translate(0.3 + Math.cos(a) * 0.7, -0.4 + Math.sin(a) * 0.6);
              g.rotate(a);
              RR(g, -0.2, -0.05, 0.4, 0.1, 0.01, PLANK14[i % 3], INK, 0.012);
              g.restore();
            }
            C(g, 0, 1.0, 0.2, '#5a3a1e', INK, 0.03);
            g.save();
            g.translate(0, 1);
            g.rotate(0.5);
            RR(g, -0.13, 0, 0.26, 3.6, 0.08, '#6b4524', INK, 0.03);
            RR(g, -1.6, 2.6, 3.2, 0.12, 0.05, '#6b4524', INK, 0.02);
            g.beginPath();
            g.moveTo(-1.5, 2.7);
            g.quadraticCurveTo(0, 3.4, 1.5, 2.7);
            g.lineTo(1.3, 3.2);
            g.quadraticCurveTo(0, 3.7, -1.3, 3.2);
            g.closePath();
            g.fillStyle = mute('#d8ccae');
            g.fill();
            g.strokeStyle = INK;
            g.lineWidth = 0.025;
            g.stroke();
            g.restore();
            for (let i = 0; i < 6; i++) {
              g.save();
              g.translate((hx(i, 1412) - 0.5) * 2.6, -3 + hx(i, 1413) * 6);
              g.rotate(hx(i, 1414) * 3);
              RR(g, -0.25, -0.05, 0.5, 0.1, 0.01, PLANK14[i % 3], INK, 0.012);
              g.restore();
            }
          });
        }
        if (artVars.VAR === 3) {
          mastAt(g, -2.3, 4.2, 'broken');
          mastAt(g, 1.0, 4.4, 'broken');
          for (const [x, y, r] of [
            [-0.4, -1.5, 1.1],
            [0.6, 1.5, 1.2],
            [-0.2, 3.8, 0.8],
          ])
            bSoot(g, x, y, r, (1420 + x * 10) | 0, 0.6);
          bEmbers(g, 24, 1.6, 1425);
          fixed(() => {
            for (let i = 0; i < 6; i++) {
              g.save();
              g.translate((hx(i, 1426) - 0.5) * 2.4, -3 + hx(i, 1427) * 6);
              g.rotate(hx(i, 1428) * 3);
              RR(g, -0.3, -0.05, 0.6, 0.1, 0.01, CHAR, INK, 0.012);
              g.restore();
            }
          });
        }
        g.restore();
      },
    },
    smallship: {
      name: 'Small sailing ship',
      cat: 'Ships & water',
      w: 2.4,
      h: 6,
      nv: 3,
      noGen: 1,
      nojit: 1,
      draw(g) {
        shipHull(g, 5.6, 1.05, PLANK14[1]);
        fixed(() => {
          L(g, 0, -2.8, 0, -3.05, '#5a3a1e', 0.06);
          grate(g, 0, 0.3, 0.6, 0.6);
          shipWheel(g, 0, 2.3, 0.15);
          RR(g, -0.9, 1.7, 1.8, 0.08, 0.02, '#6b4524', INK, 0.015);
        });
        const sc = [CANVAS, '#c9b8a0', '#d8ccae'][artVars.VAR];
        fixed(() => {
          g.beginPath();
          g.moveTo(-1.15, -0.9);
          g.quadraticCurveTo(0, -0.2, 1.15, -0.9);
          g.lineTo(1, -0.3);
          g.quadraticCurveTo(0, 0.35, -1, -0.3);
          g.closePath();
          g.fillStyle = mute(sc);
          g.fill();
          g.strokeStyle = INK;
          g.lineWidth = 0.03;
          g.stroke();
          if (artVars.VAR === 1)
            for (const x of [-0.55, 0, 0.55]) {
              g.save();
              g.beginPath();
              g.moveTo(-1.15, -0.9);
              g.quadraticCurveTo(0, -0.2, 1.15, -0.9);
              g.lineTo(1, -0.3);
              g.quadraticCurveTo(0, 0.35, -1, -0.3);
              g.closePath();
              g.clip();
              RR(g, x - 0.12, -1.2, 0.24, 1.6, 0, '#9a3a30');
              g.restore();
            }
          if (artVars.VAR === 2)
            for (const [x, y] of [
              [-0.5, -0.45],
              [0.4, -0.35],
            ])
              RR(g, x - 0.12, y - 0.1, 0.24, 0.2, 0.01, '#a89878', 'rgba(60,40,20,.6)', 0.01);
          RR(g, -1.2, -0.95, 2.4, 0.1, 0.04, '#6b4524', INK, 0.02);
          C(g, 0, -0.9, 0.12, '#5a3a1e', INK, 0.02);
        });
      },
    },
    mast: {
      name: 'Mast & yard',
      cat: 'Ships & water',
      w: 4.6,
      h: 1.4,
      nv: 3,
      noGen: 1,
      nojit: 1,
      draw(g) {
        mastAt(g, -0.2, 4.2, ['furled', 'set', 'broken'][artVars.VAR]);
        if (artVars.VAR === 2)
          fixed(() => {
            g.save();
            g.rotate(0.15);
            RR(g, -2, -0.12, 3.6, 0.18, 0.06, '#6b4524', INK, 0.025);
            g.restore();
            for (let i = 0; i < 5; i++) L(g, -1.6 + i * 0.7, 0.1, -1.4 + i * 0.7, 0.5, 'rgba(40,30,20,.5)', 0.012);
          });
      },
    },
    shipwheel: {
      name: "Ship's wheel",
      cat: 'Ships & water',
      w: 1,
      h: 1,
      nv: 3,
      noGen: 1,
      draw(g) {
        fixed(() => {
          RR(g, -0.12, 0.15, 0.24, 0.28, 0.03, '#6b4524', INK, 0.02);
          shipWheel(g, 0, -0.05, artVars.VAR === 2 ? 0.2 : 0.25);
          if (artVars.VAR === 1) {
            C(g, 0.36, 0.25, 0.12, '#8a5c32', INK, 0.02);
            C(g, 0.36, 0.25, 0.07, '#d8d0b0', INK, 0.01);
            L(g, 0.36, 0.2, 0.38, 0.29, '#8a2a2a', 0.012);
          }
          if (artVars.VAR === 2) {
            L(g, -0.3, -0.3, 0.05, 0.1, '#1a1210', 0.03);
            for (const [x, y] of [
              [-0.38, 0.3],
              [0.3, 0.32],
            ]) {
              g.save();
              g.translate(x, y);
              g.rotate(x * 3);
              RR(g, -0.1, -0.025, 0.2, 0.05, 0.01, '#6b4524', INK, 0.01);
              g.restore();
            }
          }
        });
      },
    },
    cargohatch: {
      name: 'Cargo hatch',
      cat: 'Ships & water',
      w: 1.4,
      h: 1.4,
      nv: 3,
      noGen: 1,
      nojit: 1,
      draw(g) {
        fixed(() => {
          if (artVars.VAR === 0) grate(g, 0, 0, 1.2, 1.2);
          if (artVars.VAR === 1) {
            RR(g, -0.6, -0.6, 1.2, 1.2, 0.03, '#5a3a1e', INK, 0.03);
            RR(g, -0.5, -0.5, 1, 1, 0, '#120c0a');
            for (const x of [-0.18, 0.18]) L(g, x, -0.48, x, 0.48, '#7a5530', 0.05);
            for (let y = -0.4; y < 0.5; y += 0.18) L(g, -0.18, y, 0.18, y, '#7a5530', 0.04);
            g.save();
            g.translate(0.7, 0.1);
            g.rotate(0.1);
            RR(g, -0.1, -0.55, 0.2, 1.1, 0.02, '#8a6238', INK, 0.02);
            g.restore();
          }
          if (artVars.VAR === 2) {
            grate(g, 0, 0, 1.2, 1.2);
            P(
              g,
              [
                [-0.62, -0.5],
                [0.4, -0.62],
                [0.62, 0.45],
                [-0.5, 0.62],
              ],
              '#8a8a6a',
              INK,
              0.025,
            );
            L(g, -0.62, -0.1, 0.62, 0, '#c8b080', 0.03);
            L(g, -0.1, -0.62, 0, 0.62, '#c8b080', 0.03);
          }
        });
      },
    },
    cannon: {
      name: 'Cannon',
      cat: 'Ships & water',
      w: 1,
      h: 1.8,
      nv: 3,
      noGen: 1,
      draw(g) {
        fixed(() => {
          g.save();
          g.scale(1.4, 1.4);
          cannonAt(g, 0, 0.1, 0, artVars.VAR === 2);
          g.restore();
          if (artVars.VAR === 1) {
            for (let i = 0; i < 6; i++)
              C(g, 0.32 + (i % 3) * 0.11 - (i > 2 ? 0.055 : 0), 0.55 - (i > 2 ? 0.1 : 0), 0.06, '#2f3236', INK, 0.012);
            L(g, -0.38, -0.6, -0.3, 0.7, '#8a6238', 0.04);
            C(g, -0.38, -0.62, 0.05, '#6a5a4a', INK, 0.01);
          }
          if (artVars.VAR === 2) {
            bSoot(g, 0, -0.6, 0.4, 1440, 0.6);
            bEmbers(g, 6, 0.3, 1441);
          }
        });
      },
    },
    shipanchor: {
      name: 'Anchor & rope',
      cat: 'Ships & water',
      w: 1.4,
      h: 1.6,
      nv: 3,
      noGen: 1,
      draw(g) {
        fixed(() => {
          const anc = (x, y, s) => {
            g.save();
            g.translate(x, y);
            g.scale(s, s);
            L(g, 0, -0.6, 0, 0.45, '#4a4d52', 0.08);
            L(g, -0.3, -0.45, 0.3, -0.45, '#4a4d52', 0.06);
            C(g, 0, -0.66, 0.08, null, '#4a4d52', 0.04);
            g.beginPath();
            g.arc(0, 0.1, 0.42, 0.25, Math.PI - 0.25);
            g.strokeStyle = INK;
            g.lineWidth = 0.1;
            g.stroke();
            g.strokeStyle = mute('#5a5f68');
            g.lineWidth = 0.065;
            g.stroke();
            for (const sx of [-1, 1])
              P(
                g,
                [
                  [sx * 0.43, 0.18],
                  [sx * 0.52, 0.0],
                  [sx * 0.3, 0.12],
                ],
                '#5a5f68',
                INK,
                0.015,
              );
            g.restore();
          };
          if (artVars.VAR !== 1) anc(-0.1, 0.05, 1);
          if (artVars.VAR === 0)
            for (let i = 0; i < 6; i++) {
              g.beginPath();
              g.ellipse(0.15 + i * 0.08, -0.62 - i * 0.06, 0.05, 0.03, 0.6, 0, TAU);
              g.strokeStyle = INK;
              g.lineWidth = 0.03;
              g.stroke();
            }
          if (artVars.VAR === 1) {
            coil(g, 0, 0, 0.45);
            coil(g, 0.25, 0.4, 0.2);
          }
          if (artVars.VAR === 2) coil(g, 0.38, 0.5, 0.25);
        });
      },
    },
    wreckage: {
      name: 'Floating wreckage',
      cat: 'Ships & water',
      w: 1.8,
      h: 1.8,
      nv: 3,
      noGen: 1,
      draw(g) {
        foamRing(g, 0.7, 0.55, 1450 + artVars.VAR, 2);
        fixed(() => {
          if (artVars.VAR === 0) {
            for (let i = 0; i < 4; i++) {
              g.save();
              g.translate((hx(i, 1451) - 0.5) * 0.7, (hx(i, 1452) - 0.5) * 0.6);
              g.rotate(hx(i, 1453) * 3);
              RR(g, -0.32, -0.05, 0.64, 0.1, 0.01, PLANK14[i % 3], INK, 0.014);
              g.restore();
            }
            C(g, 0.25, 0.15, 0.2, '#8a5a2c', INK, 0.02);
            C(g, 0.25, 0.15, 0.14, null, '#4b4b4b', 0.02);
          }
          if (artVars.VAR === 1) {
            g.save();
            g.rotate(0.4);
            RR(g, -0.75, -0.08, 1.5, 0.16, 0.06, '#6b4524', INK, 0.025);
            P(
              g,
              [
                [-0.4, 0.05],
                [0.5, 0.05],
                [0.35, 0.55],
                [-0.3, 0.45],
              ],
              '#d8ccae',
              INK,
              0.02,
            );
            g.restore();
          }
          if (artVars.VAR === 2) {
            for (const [x, y, a] of [
              [-0.2, -0.1, 0.3],
              [0.25, 0.2, -0.4],
            ]) {
              g.save();
              g.translate(x, y);
              g.rotate(a);
              RR(g, -0.22, -0.22, 0.44, 0.44, 0.02, '#a3763f', INK, 0.02);
              L(g, -0.18, -0.18, 0.18, 0.18, 'rgba(67,41,15,.7)', 0.03);
              g.restore();
            }
          }
        });
      },
    },
    floatbarrel: {
      name: 'Floating barrel',
      cat: 'Ships & water',
      w: 1,
      h: 1,
      nv: 3,
      noGen: 1,
      draw(g) {
        foamRing(g, 0.36, 0.36, 1460 + artVars.VAR, 2);
        fixed(() => {
          if (artVars.VAR === 0) {
            C(g, 0, 0, 0.28, '#8a5a2c', INK, 0.03);
            C(g, 0, 0, 0.22, null, '#4b4b4b', 0.03);
            C(g, 0, 0, 0.15, '#9b6a38', INK, 0.015);
          }
          if (artVars.VAR === 1) {
            g.save();
            g.rotate(0.4);
            RR(g, -0.26, -0.26, 0.52, 0.52, 0.02, '#a3763f', INK, 0.025);
            L(g, -0.2, -0.2, 0.2, 0.2, 'rgba(67,41,15,.7)', 0.03);
            g.restore();
          }
          if (artVars.VAR === 2) {
            g.save();
            g.rotate(-0.5);
            RR(g, -0.34, -0.2, 0.68, 0.4, 0.15, '#8a5a2c', INK, 0.025);
            for (const x of [-0.22, 0.22]) L(g, x, -0.19, x, 0.19, '#4b4b4b', 0.03);
            g.restore();
          }
        });
      },
    },
    foamring: {
      name: 'Foam ring',
      cat: 'Ships & water',
      decal: 1,
      w: 2,
      h: 2,
      nv: 3,
      draw(g) {
        if (artVars.VAR === 2) {
          fixed(() => {
            for (let i = 0; i < 14; i++) {
              const a = hx(i, 1470) * TAU,
                d = 0.6 + hx(i, 1471) * 0.25;
              blob(g, Math.cos(a) * d, Math.sin(a) * d, 0.06 + hx(i, 1472) * 0.05, 1473 + i, 'rgba(255,255,255,.6)');
            }
          });
          return;
        }
        foamRing(g, 0.75, artVars.VAR ? 0.5 : 0.75, 1475 + artVars.VAR, 3);
      },
    },
    wavecrest: {
      name: 'Wave crests',
      cat: 'Ships & water',
      decal: 1,
      w: 2,
      h: 1,
      nv: 3,
      draw(g) {
        fixed(() => {
          g.lineCap = 'round';
          const n = [3, 5, 2][artVars.VAR];
          for (let i = 0; i < n; i++) {
            const x = (hx(i, 1480) - 0.5) * 1.3,
              y = (hx(i, 1481) - 0.5) * 0.6,
              l = 0.25 + hx(i, 1482) * 0.3;
            g.strokeStyle = 'rgba(255,255,255,.75)';
            g.lineWidth = 0.035;
            g.beginPath();
            g.moveTo(x - l, y);
            g.quadraticCurveTo(x, y - 0.12, x + l, y);
            g.quadraticCurveTo(x + l * 0.9, y - 0.1, x + l * 0.7, y - 0.07);
            g.stroke();
            g.strokeStyle = 'rgba(255,255,255,.4)';
            g.lineWidth = 0.02;
            g.beginPath();
            g.moveTo(x - l * 0.8, y + 0.06);
            g.quadraticCurveTo(x, y - 0.03, x + l * 0.6, y + 0.06);
            g.stroke();
          }
        });
      },
    },
    wake: {
      name: 'Ship wake',
      cat: 'Ships & water',
      decal: 1,
      w: 2.4,
      h: 4,
      nv: 3,
      draw(g) {
        fixed(() => {
          g.lineCap = 'round';
          const sp = [0.5, 0.8, 0.3][artVars.VAR];
          for (const s of [-1, 1])
            for (let k = 0; k < 3; k++) {
              g.strokeStyle = `rgba(255,255,255,${0.6 - k * 0.16})`;
              g.lineWidth = 0.06 - k * 0.015;
              g.beginPath();
              for (let i = 0; i <= 30; i++) {
                const t = i / 30,
                  y = -1.9 + t * 3.8,
                  x = s * (0.15 + t * sp * 1.3 + k * 0.1) + 0.05 * Math.sin(t * 14 + k * 2 + s);
                i ? g.lineTo(x, y) : g.moveTo(x, y);
              }
              g.stroke();
            }
          for (let i = 0; i < 14; i++) {
            const t = hx(i, 1490),
              s = i % 2 ? 1 : -1;
            blob(
              g,
              s * (0.15 + t * sp * 1.3) + (hx(i, 1491) - 0.5) * 0.15,
              -1.9 + t * 3.8,
              0.04 + hx(i, 1492) * 0.05,
              1493 + i,
              'rgba(255,255,255,.55)',
            );
          }
        });
      },
    },
  });
}
