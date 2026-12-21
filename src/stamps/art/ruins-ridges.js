// Stamp art: wrecked wagons, ground cracks, ridge tents, rock ridges and plazas.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import { artVars } from '../kit/art-vars.js';
import { TAU, mulberry } from '../../terrain/art/texture-kit.js';
import { C, INK, L, P, RR } from '../kit/draw.js';
import { STAMPS, hx, rockShape } from './core-set.js';
import { fixed } from './cabin-town.js';
import { blob } from './wear-details.js';
import { CHAR, bEmbers, bSoot } from './battle-castle.js';
import { curtainFlap } from './shelters.js';

/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  Object.assign(STAMPS, {
    wreckedwagon: {
      name: 'Wrecked wagon',
      cat: 'Travel & camp',
      w: 2.4,
      h: 3,
      nv: 3,
      noGen: 1,
      draw(g) {
        fixed(() => {
          const wd = artVars.VAR === 2 ? CHAR : '#7a5530';
          g.save();
          g.rotate(-0.35);
          RR(g, -0.75, -1.1, 1.5, 2.0, 0.04, wd, INK, 0.04);
          for (let x = -0.55; x < 0.7; x += 0.25) L(g, x, -1.05, x, 0.85, 'rgba(40,22,8,.5)', 0.014);
          P(
            g,
            [
              [-0.2, -0.4],
              [0.25, -0.5],
              [0.3, -0.05],
              [-0.1, 0.1],
            ],
            '#120c0a',
            INK,
            0.02,
          );
          L(g, 0, 0.9, 0, 1.45, '#6b4524', 0.06);
          g.restore();
          const wheel = (x, y, br) => {
            C(g, x, y, 0.34, null, '#5a3a1e', 0.06);
            C(g, x, y, 0.34, null, INK, 0.012);
            for (let i = 0; i < 8; i++) {
              if (br && i % 3 === 0) continue;
              const a = (i / 8) * TAU;
              L(g, x, y, x + Math.cos(a) * 0.32, y + Math.sin(a) * 0.32, '#6b4524', 0.03);
            }
            C(g, x, y, 0.07, '#4a2e14', INK, 0.012);
          };
          wheel(0.75, -0.9, 1);
          wheel(-0.85, 0.95, 0);
          if (artVars.VAR === 2) {
            bSoot(g, 0, 0, 1, 1840, 0.55);
            bEmbers(g, 10, 0.8, 1841);
          }
          if (artVars.VAR !== 2)
            for (let i = 0; i < [3, 5, 0][artVars.VAR]; i++) {
              g.save();
              g.translate(0.55 + hx(i, 1842) * 0.5, 0.3 + hx(i, 1843) * 0.9);
              g.rotate(hx(i, 1844) * 2);
              RR(g, -0.18, -0.18, 0.36, 0.36, 0.02, '#a3763f', INK, 0.02);
              L(g, -0.14, -0.14, 0.14, 0.14, 'rgba(67,41,15,.7)', 0.025);
              g.restore();
            }
          if (artVars.VAR === 1)
            for (let i = 0; i < 2; i++) {
              g.save();
              g.translate(-0.6 + i * 0.35, -0.2 + i * 0.3);
              g.rotate(i);
              RR(g, -0.18, -0.13, 0.36, 0.26, 0.1, '#c8b088', INK, 0.02);
              g.restore();
            }
        });
      },
    },
    groundcracks: {
      name: 'Ground cracks',
      cat: 'Wear & decals',
      decal: 1,
      nat: 1,
      w: 2,
      h: 2,
      nv: 3,
      draw(g) {
        fixed(() => {
          const R = mulberry(1850 + artVars.VAR * 11);
          g.lineCap = 'round';
          g.lineJoin = 'round';
          for (let k = 0; k < [3, 5, 2][artVars.VAR]; k++) {
            let x = (R() - 0.5) * 1.4,
              y = (R() - 0.5) * 1.4,
              a = R() * TAU;
            const p = [[x, y]];
            for (let i = 0; i < 6; i++) {
              a += (R() - 0.5) * 1.3;
              x += Math.cos(a) * 0.14;
              y += Math.sin(a) * 0.14;
              p.push([x, y]);
            }
            g.strokeStyle = 'rgba(74,34,22,.75)';
            g.lineWidth = 0.03;
            g.beginPath();
            p.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
            g.stroke();
            const m = p[3];
            g.lineWidth = 0.018;
            g.beginPath();
            g.moveTo(m[0], m[1]);
            g.lineTo(m[0] + Math.cos(a + 1.2) * 0.2, m[1] + Math.sin(a + 1.2) * 0.2);
            g.stroke();
          }
        });
      },
    },
    wildflowers: {
      name: 'Wildflower speckle',
      cat: 'Trees & plants',
      decal: 1,
      nat: 1,
      w: 2,
      h: 2,
      nv: 4,
      draw(g) {
        fixed(() => {
          const c = [
            ['#c83a2a', '#e05040'],
            ['#f2c030', '#f8e070'],
            ['#9a6ac8', '#c8a0e8'],
            ['#f4f0e0', '#ffffff'],
          ][artVars.VAR];
          for (let i = 0; i < 60; i++) {
            const a = hx(i, 1860) * TAU,
              d = Math.sqrt(hx(i, 1861)) * 0.9,
              x = Math.cos(a) * d,
              y = Math.sin(a) * d;
            L(g, x, y + 0.02, x + 0.01, y + 0.08, 'rgba(60,90,30,.6)', 0.012);
            C(g, x, y, 0.03 + hx(i, 1862) * 0.025, c[i % 2]);
            C(g, x, y, 0.01, '#5a3a1e');
          }
        });
      },
    },
    // v15 (2026-11-28): stamps found missing while building the inspiration maps
    ridgetent: {
      name: 'Ridge tent (guy ropes)',
      cat: 'Travel & camp',
      w: 2.2,
      h: 3,
      nv: 5,
      noGen: 1,
      shelter: 1,
      draw(g) {
        fixed(() => {
          const cv = [
              ['#7f9488', '#a9bcae'],
              ['#b59a6a', '#d6c08e'],
              ['#cfc8b4', '#ece6d4'],
              ['#7f9488', '#a9bcae'],
              ['#8a6a48', '#b08c62'],
            ][artVars.VAR],
            hw = 0.72,
            hl = 1.15;
          for (const sx of [-1, 1])
            for (const sy of [-1, 0, 1]) {
              const ax = sx * hw,
                ay = sy * hl * 0.85,
                px = sx * (hw + 0.32),
                py = sy * (hl * 0.85 + 0.22);
              L(g, ax, ay, px, py, 'rgba(60,45,30,.8)', 0.014);
              C(g, px, py, 0.035, '#5a3a1e', INK, 0.01);
            }
          for (const sy of [-1, 1]) {
            L(g, 0, sy * hl, 0, sy * (hl + 0.3), 'rgba(60,45,30,.8)', 0.014);
            C(g, 0, sy * (hl + 0.3), 0.035, '#5a3a1e', INK, 0.01);
          }
          P(
            g,
            [
              [-hw, -hl],
              [0, -hl - 0.04],
              [0, hl + 0.04],
              [-hw, hl],
            ],
            cv[0],
            INK,
            0.035,
          );
          P(
            g,
            [
              [0, -hl - 0.04],
              [hw, -hl],
              [hw, hl],
              [0, hl + 0.04],
            ],
            cv[1],
            INK,
            0.035,
          );
          for (let i = 1; i < 4; i++) {
            const y = -hl + (i * hl * 2) / 4;
            L(g, -hw + 0.04, y, -0.03, y, 'rgba(40,40,30,.25)', 0.012);
            L(g, 0.03, y, hw - 0.04, y, 'rgba(255,255,240,.25)', 0.012);
          }
          L(g, 0, -hl - 0.06, 0, hl + 0.06, '#5a3a1e', 0.04);
          if (artVars.VAR === 4) {
            RR(g, -0.55, -0.4, 0.3, 0.35, 0.02, '#6a8a5a', INK, 0.015);
            RR(g, 0.2, 0.3, 0.35, 0.3, 0.02, '#a08a5a', INK, 0.015);
          }
          if (artVars.VAR === 3) {
            P(
              g,
              [
                [0, hl],
                [-0.42, hl + 0.42],
                [-0.08, hl],
              ],
              cv[0],
              INK,
              0.025,
            );
            P(
              g,
              [
                [0, hl],
                [0.42, hl + 0.42],
                [0.08, hl],
              ],
              cv[1],
              INK,
              0.025,
            );
          }
          curtainFlap(g, -0.26, 0.26, hl, cv[0], INK);
        });
      },
    },
    rockridge: {
      name: 'Rocky ridge / outcrop',
      cat: 'Rocks & caves',
      nat: 1,
      w: 6,
      h: 1.6,
      nv: 4,
      noGen: 1,
      nojit: 1,
      draw(g) {
        fixed(() => {
          const sd = 1900 + artVars.VAR * 11,
            N = 22,
            segs =
              artVars.VAR === 2
                ? [
                    [0, 8],
                    [10, 15],
                    [17, 22],
                  ]
                : [[0, N]];
          const cy = (x) => (artVars.VAR === 1 ? 0.55 - 0.5 * (1 - (x / 2.8) ** 2) * 1.3 : 0);
          for (const [a, b] of segs) {
            const T = [],
              B = [];
            for (let i = a; i <= b; i++) {
              const x = -2.85 + (i / N) * 5.7,
                w = (0.5 + hx(i, sd) * 0.22) * (i === a || i === b ? 0.45 : 1) * (artVars.VAR === 2 ? 0.85 : 1);
              T.push([x, cy(x) - w + (hx(i, sd + 1) - 0.5) * 0.12]);
              B.push([x, cy(x) + w * 0.8 + (hx(i, sd + 2) - 0.5) * 0.12]);
            }
            g.save();
            g.translate(0.08, 0.1);
            P(g, T.concat(B.slice().reverse()), 'rgba(20,15,25,.35)');
            g.restore();
            P(g, T.concat(B.slice().reverse()), artVars.VAR === 3 ? '#7f7d70' : '#8a8478', INK, 0.045);
            const mid = T.map(([x, y], k) => [x, (y + B[k][1]) / 2 - 0.05]);
            P(g, T.concat(mid.slice().reverse()), artVars.VAR === 3 ? '#a09e8e' : '#b3ad9f');
            for (let k = 1; k < T.length - 1; k++) {
              L(
                g,
                T[k][0],
                T[k][1] + 0.05,
                mid[k][0] + (hx(k, sd + 3) - 0.5) * 0.2,
                mid[k][1],
                'rgba(40,30,20,.45)',
                0.016,
              );
              L(
                g,
                mid[k][0],
                mid[k][1],
                B[k][0] + (hx(k, sd + 4) - 0.5) * 0.25,
                B[k][1] - 0.05,
                'rgba(40,30,20,.35)',
                0.014,
              );
            }
            for (let k = 0; k < T.length - 1; k += 2)
              L(g, mid[k][0], mid[k][1], mid[k + 1][0], mid[k + 1][1], 'rgba(40,30,20,.5)', 0.02);
          }
          const n = artVars.VAR === 2 ? 12 : 6;
          for (let i = 0; i < n; i++) {
            const x = (hx(i, sd + 5) - 0.5) * 5.6,
              y = cy(x) + (hx(i, sd + 6) > 0.5 ? 1 : -1) * (0.62 + hx(i, sd + 7) * 0.2);
            rockShape(g, x, y, 0.07 + hx(i, sd + 8) * 0.07, sd + 20 + i, ['#b3ad9f', '#9a9488', '#c4beb0'][i % 3]);
          }
          if (artVars.VAR === 3)
            for (let i = 0; i < 14; i++) {
              const x = (hx(i, sd + 9) - 0.5) * 5.2;
              blob(
                g,
                x,
                cy(x) - 0.1 + (hx(i, sd + 10) - 0.5) * 0.5,
                0.08 + hx(i, sd + 11) * 0.09,
                sd + 30 + i,
                i % 2 ? 'rgba(95,135,50,.85)' : 'rgba(130,165,70,.85)',
              );
            }
        });
      },
    },
    plaza: {
      name: 'Round paved plaza',
      cat: 'Paths',
      decal: 1,
      w: 5,
      h: 5,
      nv: 3,
      nojit: 1,
      draw(g) {
        fixed(() => {
          const R = 2.35,
            ring = artVars.VAR === 1 ? '#a39d90' : '#8f8a80';
          C(g, 0, 0, R + 0.08, 'rgba(40,30,20,.25)');
          C(g, 0, 0, R, ring);
          const st =
            artVars.VAR === 1
              ? ['#c9bfae', '#bfb4a2', '#d3cab9', '#b5aa97']
              : ['#9a958b', '#8a857c', '#aaa498', '#7f7a72'];
          if (artVars.VAR === 1) {
            for (let r = 0.6; r < R - 0.2; r += 0.42) {
              const n = Math.round((r * TAU) / 0.5);
              for (let i = 0; i < n; i++) {
                const a0 = (i / n) * TAU + r,
                  a1 = ((i + 1) / n) * TAU + r;
                g.beginPath();
                g.arc(0, 0, r + 0.2, a0 + 0.02, a1 - 0.02);
                g.arc(0, 0, r - 0.18, a1 - 0.02, a0 + 0.02, true);
                g.closePath();
                g.fillStyle = st[(i + Math.round(r * 7)) % 4];
                g.fill();
                g.strokeStyle = 'rgba(74,34,22,.55)';
                g.lineWidth = 0.02;
                g.stroke();
              }
            }
            C(g, 0, 0, 0.4, st[0], 'rgba(74,34,22,.6)', 0.02);
          } else {
            let k = 0;
            for (let r = 0.18; r < R - 0.15; r += 0.2) {
              const n = Math.max(4, Math.round((r * TAU) / 0.2));
              for (let i = 0; i < n; i++) {
                const a = (i / n) * TAU + (k % 2) * 0.1;
                C(g, Math.cos(a) * r, Math.sin(a) * r, 0.085, st[(i * 7 + k) % 4], 'rgba(60,45,35,.6)', 0.012);
              }
              k++;
            }
          }
          C(g, 0, 0, R, null, INK, 0.05);
          C(g, 0, 0, R - 0.16, null, 'rgba(74,34,22,.6)', 0.025);
          for (let i = 0; i < 36; i++) {
            const a = (i / 36) * TAU;
            L(
              g,
              Math.cos(a) * (R - 0.16),
              Math.sin(a) * (R - 0.16),
              Math.cos(a) * R,
              Math.sin(a) * R,
              'rgba(74,34,22,.5)',
              0.015,
            );
          }
          if (artVars.VAR === 2) {
            for (let i = 0; i < 22; i++) {
              const a = hx(i, 1950) * TAU,
                d = 0.3 + hx(i, 1951) * (R - 0.5);
              blob(
                g,
                Math.cos(a) * d,
                Math.sin(a) * d,
                0.06 + hx(i, 1952) * 0.09,
                1953 + i,
                i % 3 ? 'rgba(95,135,50,.75)' : 'rgba(130,165,70,.75)',
              );
            }
            for (let i = 0; i < 5; i++) {
              let x = (hx(i, 1954) - 0.5) * 3,
                y = (hx(i, 1955) - 0.5) * 3;
              g.beginPath();
              g.moveTo(x, y);
              for (let s = 0; s < 4; s++) {
                x += (hx(i * 5 + s, 1956) - 0.5) * 0.6;
                y += (hx(i * 5 + s, 1957) - 0.5) * 0.6;
                g.lineTo(x, y);
              }
              g.strokeStyle = 'rgba(40,30,20,.55)';
              g.lineWidth = 0.02;
              g.stroke();
            }
          }
        });
      },
    },
    glow: {
      name: 'Magic glow',
      cat: 'Dungeon',
      decal: 1,
      w: 3,
      h: 3,
      nv: 5,
      noGen: 1,
      light: { r: 3.2, c: '120,255,150', cv: ['120,255,150', '110,190,255', '255,210,110', '200,140,255', '255,90,70'] },
      draw(g) {
        fixed(() => {
          const c = ['150,255,170', '140,200,255', '255,220,130', '210,160,255', '255,110,80'][artVars.VAR];
          const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1.45);
          gr.addColorStop(0, `rgba(${c},.75)`);
          gr.addColorStop(0.45, `rgba(${c},.38)`);
          gr.addColorStop(1, `rgba(${c},0)`);
          C(g, 0, 0, 1.45, gr);
          for (let i = 0; i < 26; i++) {
            const a = hx(i, 1970) * TAU,
              d = Math.sqrt(hx(i, 1971)) * 1.1,
              x = Math.cos(a) * d,
              y = Math.sin(a) * d,
              r = 0.02 + hx(i, 1972) * 0.035;
            C(g, x, y, r * 2.4, `rgba(${c},.25)`);
            C(g, x, y, r, 'rgba(255,255,240,.9)');
          }
        });
      },
    },
  });
}
