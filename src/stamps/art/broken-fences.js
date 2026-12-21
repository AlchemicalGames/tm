// Stamp art: broken planks, sagging walls and rope fences.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import { artVars } from '../kit/art-vars.js';
import { C, INK, L, P, RR, mute } from '../kit/draw.js';
import { STAMPS, WE, glowC } from './core-set.js';
import { fixed } from './cabin-town.js';
import { ROPE } from './wear-details.js';

// walls: missing plank (daylight through the gap), sagging section, rope fence
export const WALLS2 = {
  brokenplank: {
    name: 'Wall: missing plank',
    h: 0.24,
    jf: '#7a5530',
    js: '#2c1a09',
    draw(g) {
      const e = WE(0.62),
        gaps =
          artVars.VAR === 1
            ? [
                [-0.32, -0.12],
                [0.18, 0.34],
              ]
            : [[-0.08, 0.16]];
      if (artVars.VAR !== 2)
        for (const [a, b] of gaps) {
          g.save();
          g.translate((a + b) / 2, 0);
          glowC(g, 0.55, 0.45, '255,236,180');
          g.restore();
        }
      let x0 = -e;
      for (const [a, b] of [...gaps, [e, e]]) {
        if (a > x0) {
          if (artVars.JL) {
            RR(g, x0, -0.12, a - x0, 0.24, 0, '#7a5530');
            for (const y of [-0.12, 0.12]) L(g, x0, y, a, y, '#2c1a09', 0.04);
            if (x0 > -e) L(g, x0, -0.12, x0, 0.12, '#2c1a09', 0.03);
            if (a < e) L(g, a, -0.12, a, 0.12, '#2c1a09', 0.03);
          } else RR(g, x0, -0.12, a - x0, 0.24, 0.02, '#7a5530', '#2c1a09', 0.04);
          L(g, x0, -0.04, a, -0.04, 'rgba(40,22,8,.45)', 0.015);
          L(g, x0, 0.04, a, 0.04, 'rgba(40,22,8,.45)', 0.015);
        }
        if (a < e) {
          P(
            g,
            [
              [a, -0.12],
              [a + 0.04, -0.06],
              [a, 0],
              [a + 0.05, 0.06],
              [a, 0.12],
            ],
            '#7a5530',
          );
          P(
            g,
            [
              [b, -0.12],
              [b - 0.05, -0.05],
              [b, 0],
              [b - 0.03, 0.07],
              [b, 0.12],
            ],
            '#7a5530',
          );
        }
        x0 = b;
      }
      if (artVars.VAR === 2) {
        g.save();
        g.rotate(-0.12);
        RR(g, -0.3, -0.07, 0.6, 0.14, 0.02, '#9a7448', '#2c1a09', 0.025);
        for (const x of [-0.24, 0.24]) C(g, x, 0, 0.016, '#2c1a09');
        g.restore();
      }
    },
  },
  saggingwall: {
    name: 'Wall: sagging',
    h: 0.34,
    draw(g) {
      const e = 0.62,
        bow = (x) => 0.1 * (1 - (x / e) ** 2),
        top = [],
        bot = [];
      for (let i = 0; i <= 10; i++) {
        const x = -e + (i * 2 * e) / 10;
        top.push([x, -0.12 + bow(x)]);
        bot.push([x, 0.12 + bow(x)]);
      }
      P(g, [...top, ...bot.reverse()], '#6e4c2a', '#2c1a09', 0.04);
      for (const s of [-0.04, 0.04]) {
        const pts = [];
        for (let i = 0; i <= 10; i++) {
          const x = -e + (i * 2 * e) / 10;
          pts.push([x, s + bow(x)]);
        }
        for (let i = 0; i < 10; i++)
          L(g, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], 'rgba(40,22,8,.45)', 0.015);
      }
      if (artVars.VAR === 1) {
        L(g, 0, 0.22, 0.12, 0.62, '#5a3a1e', 0.07);
        RR(g, 0.05, 0.58, 0.16, 0.08, 0.02, '#4a2e16');
      }
      if (artVars.VAR === 2) {
        L(g, -0.05, -0.02, 0.02, 0.2, 'rgba(0,0,0,.8)', 0.02);
        L(g, 0.02, 0.2, -0.03, 0.26, 'rgba(0,0,0,.7)', 0.015);
      }
    },
  },
  ropefence: {
    name: 'Rope fence',
    h: 0.16,
    draw(g) {
      for (const s of [-0.04, 0.04]) {
        g.beginPath();
        g.moveTo(-0.55, s);
        g.quadraticCurveTo(0, s + 0.07, 0.55, s);
        g.strokeStyle = INK;
        g.lineWidth = 0.035;
        g.stroke();
        g.strokeStyle = mute(ROPE);
        g.lineWidth = 0.02;
        g.stroke();
      }
      for (const x of [-0.5, 0.5]) C(g, x, 0, 0.075, '#6b4524', '#24150a', 0.02);
      if (artVars.VAR === 1)
        fixed(() => {
          P(
            g,
            [
              [-0.08, 0.05],
              [0.08, 0.05],
              [0, 0.2],
            ],
            '#a8452a',
            INK,
            0.01,
          );
        });
      if (artVars.VAR === 2) L(g, 0.05, 0.04, 0.2, 0.18, ROPE, 0.02);
    },
  },
};

/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  for (const k in WALLS2)
    STAMPS[k] = Object.assign(
      { cat: 'Walls & doors', w: 1, snap: 'half', wall: 1, sh: 'rect', noGen: 1, nv: 3 },
      WALLS2[k],
    );
  STAMPS.ropefence.sh = 'none';
}
