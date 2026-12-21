// Stamp art: bear traps, caltrops, net traps and pendulums.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import { artVars } from '../kit/art-vars.js';
import { TAU } from '../../terrain/art/texture-kit.js';
import { C, INK, L, P, RR, mute } from '../kit/draw.js';
import { hx } from './core-set.js';
import { fixed } from './cabin-town.js';
import { blob } from './wear-details.js';
import { ST41, chain41, leaves41 } from './lairs-dungeon.js';

/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  /* ===== Traps & puzzles ===== */
  ST41({
    beartrap: {
      name: 'Bear trap',
      cat: 'Traps & puzzles',
      w: 0.8,
      h: 0.8,
      sh: 'none',
      nv: 3,
      vn: ['Open', 'Sprung', 'Hidden in leaves'],
      draw(g) {
        fixed(() => {
          const d = '#16171a',
            ir = '#5a5d63';
          chain41(g, 0.24, 0.24, 0.36, 0.36);
          C(g, 0.38, 0.38, 0.035, '#6b4a2b', '#1f1309', 0.012);
          if (artVars.VAR === 1) {
            g.save();
            g.rotate(-0.2);
            RR(g, -0.32, -0.08, 0.64, 0.16, 0.07, ir, d, 0.025);
            for (let i = 0; i < 9; i++) {
              const x = -0.27 + i * 0.06;
              g.fillStyle = mute('#b5bac0');
              g.beginPath();
              g.moveTo(x, 0);
              g.lineTo(x + 0.03, i % 2 ? -0.055 : 0.055);
              g.lineTo(x + 0.06, 0);
              g.fill();
            }
            L(g, -0.29, 0, 0.29, 0, d, 0.012);
            for (const s of [-1, 1]) RR(g, s > 0 ? 0.28 : -0.36, -0.11, 0.08, 0.22, 0.02, '#3a3d42', d, 0.015);
            g.restore();
            return;
          }
          for (const s of [-1, 1]) {
            g.beginPath();
            g.arc(
              0,
              0,
              0.3,
              s > 0 ? -Math.PI / 2 + 0.08 : Math.PI / 2 + 0.08,
              s > 0 ? Math.PI / 2 - 0.08 : Math.PI * 1.5 - 0.08,
            );
            g.strokeStyle = d;
            g.lineWidth = 0.075;
            g.stroke();
            g.strokeStyle = mute(ir);
            g.lineWidth = 0.045;
            g.stroke();
          }
          for (let i = 0; i < 14; i++) {
            const a = (i / 14) * TAU + 0.22,
              r0 = 0.27,
              r1 = 0.18;
            g.fillStyle = mute('#b5bac0');
            g.beginPath();
            g.moveTo(Math.cos(a - 0.12) * r0, Math.sin(a - 0.12) * r0);
            g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
            g.lineTo(Math.cos(a + 0.12) * r0, Math.sin(a + 0.12) * r0);
            g.fill();
          }
          L(g, -0.3, 0, 0.3, 0, '#3a3d42', 0.03);
          C(g, 0, 0, 0.1, '#6a6e75', d, 0.02);
          C(g, 0, 0, 0.05, '#4a4d52');
          for (const s of [-1, 1]) RR(g, s * 0.3 - 0.04, -0.06, 0.08, 0.12, 0.02, '#3a3d42', d, 0.012);
          if (artVars.VAR === 2) {
            leaves41(g, 34, 0.42, 830);
            g.globalAlpha = 0.9;
            leaves41(g, 10, 0.2, 840, ['#7a8a3a', '#a8843e']);
            g.globalAlpha = 1;
          }
        });
      },
    },
    caltrops: {
      name: 'Caltrops',
      cat: 'Traps & puzzles',
      decal: 1,
      w: 1,
      h: 1,
      nv: 3,
      vn: ['Light scatter', 'Dense scatter', 'Line across a corridor'],
      draw(g) {
        fixed(() => {
          const n = [12, 32, 15][artVars.VAR];
          g.lineCap = 'round';
          for (let i = 0; i < n; i++) {
            let x, y;
            if (artVars.VAR === 2) {
              x = -0.46 + (i / (n - 1)) * 0.92 + (hx(i, 760) - 0.5) * 0.05;
              y = (hx(i, 761) - 0.5) * 0.2;
            } else {
              const a = hx(i, 762) * TAU,
                r = Math.sqrt(hx(i, 763)) * 0.45;
              x = Math.cos(a) * r;
              y = Math.sin(a) * r;
            }
            const a0 = hx(i, 764) * TAU,
              s = 0.045 + hx(i, 765) * 0.015;
            g.fillStyle = 'rgba(20,16,12,.25)';
            g.beginPath();
            g.arc(x + 0.01, y + 0.012, s * 0.8, 0, TAU);
            g.fill();
            for (let k = 0; k < 3; k++) {
              const a = a0 + (k * TAU) / 3;
              g.strokeStyle = 'rgba(20,20,22,.85)';
              g.lineWidth = 0.024;
              g.beginPath();
              g.moveTo(x, y);
              g.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s);
              g.stroke();
              g.strokeStyle = mute('#8a9098');
              g.lineWidth = 0.012;
              g.stroke();
            }
            g.fillStyle = mute('#c5cad0');
            g.beginPath();
            g.arc(x, y, 0.014, 0, TAU);
            g.fill();
          }
        });
      },
    },
    nettrap: {
      name: 'Net / cage trap',
      cat: 'Traps & puzzles',
      w: 2,
      h: 2,
      sh: 'none',
      nv: 4,
      vn: ['Net raised overhead', 'Net sprung', 'Cage raised overhead', 'Cage dropped'],
      draw(g) {
        fixed(() => {
          const R = '#b59a6a',
            RD = '#5a4628';
          const mesh = (pts, a, step) => {
            g.save();
            P(g, pts, null, null);
            g.clip();
            g.strokeStyle = mute(R);
            g.lineWidth = 0.018;
            g.beginPath();
            for (let k = -3; k <= 3; k += step) {
              g.moveTo(k - 2, -2);
              g.lineTo(k + 2, 2);
              g.moveTo(k + 2, -2);
              g.lineTo(k - 2, 2);
            }
            g.stroke();
            g.restore();
            P(g, pts, null, RD, 0.03);
          };
          if (artVars.VAR === 0) {
            C(g, 0, 0, 0.7, 'rgba(20,14,8,.18)');
            for (const [x, y] of [
              [-0.9, -0.9],
              [0.9, -0.9],
              [0.9, 0.9],
              [-0.9, 0.9],
            ]) {
              L(g, x * 0.25, y * 0.25, x, y, R, 0.025);
              C(g, x, y, 0.05, '#3a3d42', '#16171a', 0.015);
            }
            blob(g, 0, 0, 0.32, 850, '#9a7e50', RD, 0.03);
            for (let i = 0; i < 14; i++) {
              const a = hx(i, 851) * TAU;
              L(g, Math.cos(a) * 0.05, Math.sin(a) * 0.05, Math.cos(a) * 0.3, Math.sin(a) * 0.3, RD, 0.012);
            }
            for (let i = 0; i < 3; i++) C(g, 0, 0, 0.1 + i * 0.08, null, 'rgba(90,70,40,.6)', 0.01);
            return;
          }
          if (artVars.VAR === 1) {
            const pts = [];
            for (let i = 0; i < 16; i++) {
              const a = (i / 16) * TAU,
                r = 0.88 + (hx(i, 852) - 0.5) * 0.16;
              pts.push([Math.cos(a) * r, Math.sin(a) * r]);
            }
            mesh(pts, 0, 0.16);
            for (const [x, y] of pts.filter((_, i) => i % 2 === 0)) C(g, x, y, 0.045, '#6a665e', '#22201d', 0.012);
            return;
          }
          const dropped = artVars.VAR === 3;
          if (!dropped) {
            RR(g, -0.62, -0.5, 1.3, 1.3, 0.08, 'rgba(20,14,8,.2)');
          } else {
            for (let i = 0; i < 10; i++) {
              const a = (i / 10) * TAU;
              C(g, Math.cos(a) * 0.85, Math.sin(a) * 0.85, 0.12, 'rgba(200,190,170,.25)');
            }
          }
          g.save();
          if (dropped) g.rotate(0.12);
          const s = dropped ? 0.75 : 0.62;
          RR(g, -s, -s, 2 * s, 2 * s, 0.04, 'rgba(0,0,0,.08)', '#2a2c30', 0.05);
          for (let i = 1; i < 6; i++) {
            const v = -s + (i * s) / 3;
            L(g, v, -s, v, s, '#4d5157', 0.028);
            L(g, -s, v, s, v, '#4d5157', 0.028);
          }
          RR(g, -0.16, -0.16, 0.32, 0.32, 0.03, '#4a4d52', '#16171a', 0.02);
          C(g, 0, 0, 0.05, '#8a9098');
          if (!dropped) chain41(g, 0, 0, 0.02, -0.12);
          g.restore();
        });
      },
    },
    pendulum: {
      name: 'Pendulum blade slot',
      cat: 'Traps & puzzles',
      w: 3,
      h: 1,
      sh: 'none',
      nv: 3,
      vn: ['Blade at rest', 'Twin blades', 'Rusty, bloodied blade'],
      draw(g) {
        fixed(() => {
          const ys = artVars.VAR === 1 ? [-0.25, 0.25] : [0],
            rust = artVars.VAR === 2;
          for (const y of ys) {
            RR(g, -1.48, y - 0.1, 2.96, 0.2, 0.04, '#6b675f', '#22201d', 0.025);
            RR(g, -1.42, y - 0.055, 2.84, 0.11, 0.03, '#141210', null);
            g.save();
            g.translate(0, y);
            RR(g, -0.03, -0.06, 0.06, 0.12, 0.01, '#4a4d52', '#16171a', 0.012);
            g.fillStyle = 'rgba(10,8,6,.3)';
            g.beginPath();
            g.ellipse(0.04, 0.1, 0.6, 0.09, 0, 0, TAU);
            g.fill();
            g.beginPath();
            g.moveTo(-0.62, -0.05);
            g.quadraticCurveTo(0, 0.2, 0.62, -0.05);
            g.quadraticCurveTo(0, 0.06, -0.62, -0.05);
            g.fillStyle = mute(rust ? '#8a6a52' : '#c5cad0');
            g.fill();
            g.strokeStyle = INK;
            g.lineWidth = 0.016;
            g.stroke();
            g.beginPath();
            g.moveTo(-0.55, -0.03);
            g.quadraticCurveTo(0, 0.17, 0.55, -0.03);
            g.strokeStyle = rust ? 'rgba(130,20,16,.8)' : 'rgba(255,255,255,.85)';
            g.lineWidth = 0.014;
            g.stroke();
            RR(g, -0.05, -0.09, 0.1, 0.14, 0.02, '#3a3d42', '#16171a', 0.014);
            C(g, 0, -0.02, 0.025, '#8a9098');
            g.restore();
          }
          if (rust)
            for (let i = 0; i < 5; i++)
              C(g, (hx(i, 860) - 0.5) * 1.6, 0.15 + hx(i, 861) * 0.25, 0.03, 'rgba(110,14,14,.6)');
        });
      },
    },
  });
}
