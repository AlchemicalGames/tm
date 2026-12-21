// Stamp art: furniture, tents, bridges, carts, wagons and boats.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import { TAU } from '../../terrain/art/texture-kit.js';
import { C, GOLD, L, P, RR, WOOD, WOOD_D, flame, inkify } from '../kit/draw.js';
import { STAMPS, glowC, hx, rockShape } from './core-set.js';
import { tentRoof } from './shelters.js';

/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  Object.assign(STAMPS, {
    // furniture
    roundtable: {
      name: 'Round table',
      cat: 'Furniture',
      w: 2,
      h: 2,
      draw(g) {
        C(g, 0, 0, 0.8, WOOD, WOOD_D, 0.05);
        C(g, 0, 0, 0.64, null, 'rgba(40,22,8,.3)', 0.025);
        C(g, -0.2, -0.25, 0.25, 'rgba(255,255,255,.06)');
      },
    },
    stool: {
      name: 'Stool',
      cat: 'Furniture',
      w: 0.6,
      h: 0.6,
      draw(g) {
        C(g, 0, 0, 0.22, WOOD, WOOD_D, 0.04);
        C(g, 0, 0, 0.13, null, 'rgba(40,22,8,.35)', 0.02);
      },
    },
    bench: {
      name: 'Bench',
      cat: 'Furniture',
      w: 2,
      h: 0.5,
      sh: 'rect',
      draw(g) {
        RR(g, -0.9, -0.18, 1.8, 0.36, 0.05, WOOD, WOOD_D, 0.04);
        L(g, -0.86, 0, 0.86, 0, 'rgba(40,22,8,.35)', 0.02);
      },
    },
    desk: {
      name: 'Desk',
      cat: 'Furniture',
      w: 2,
      h: 1,
      sh: 'rect',
      draw(g) {
        RR(g, -0.92, -0.42, 1.84, 0.84, 0.05, '#6b4524', WOOD_D, 0.05);
        g.save();
        g.rotate(0.12);
        RR(g, -0.55, -0.22, 0.32, 0.4, 0.01, '#f1ead8', '#b8ae96', 0.01);
        g.restore();
        RR(g, -0.1, -0.28, 0.38, 0.28, 0.01, '#e9e0c8', '#b8ae96', 0.01);
        C(g, 0.58, -0.15, 0.07, '#1e1e2a', '#000', 0.01);
        L(g, 0.55, -0.1, 0.75, 0.25, '#efe8dc', 0.025);
      },
    },
    wardrobe: {
      name: 'Wardrobe',
      cat: 'Furniture',
      w: 2,
      h: 0.75,
      sh: 'rect',
      draw(g) {
        RR(g, -0.9, -0.36, 1.8, 0.72, 0.04, '#5a3a1e', '#1f1309', 0.05);
        L(g, 0, -0.36, 0, 0.36, 'rgba(0,0,0,.45)', 0.03);
        for (const x of [-0.08, 0.08]) C(g, x, 0, 0.03, GOLD);
        RR(g, -0.86, -0.32, 1.72, 0.08, 0.03, 'rgba(255,255,255,.07)');
      },
    },
    throne: {
      name: 'Throne',
      cat: 'Furniture',
      w: 1,
      h: 1,
      draw(g) {
        RR(g, -0.48, -0.45, 0.96, 0.9, 0.08, '#c9a33a', '#5a4312', 0.04);
        RR(g, -0.34, -0.24, 0.68, 0.6, 0.06, '#8a1f2c');
        RR(g, -0.46, -0.5, 0.92, 0.2, 0.06, '#b08e2e', '#5a4312', 0.03);
        C(g, 0, -0.4, 0.045, '#2f7fd0');
      },
    },
    fireplace: {
      name: 'Fireplace',
      cat: 'Furniture',
      w: 2,
      h: 1,
      sh: 'rect',
      light: { r: 3.5, c: '255,160,70' },
      draw(g) {
        g.save();
        g.translate(0, 0.3);
        glowC(g, 1.3, 0.3, '255,160,70');
        g.restore();
        RR(g, -0.95, -0.45, 1.9, 0.9, 0.06, '#6e6a64', '#2a2825', 0.05);
        for (const x of [-0.5, 0, 0.5]) L(g, x, -0.45, x, -0.25, 'rgba(0,0,0,.4)', 0.02);
        RR(g, -0.55, -0.22, 1.1, 0.62, 0.22, '#1d1a18');
        g.save();
        g.translate(0, 0.12);
        flame(g, 0.24);
        g.restore();
      },
    },
    candelabra: {
      name: 'Candelabra',
      cat: 'Furniture',
      w: 0.8,
      h: 0.8,
      light: { r: 2, c: '255,200,120' },
      draw(g) {
        glowC(g, 0.7, 0.3, '255,200,120');
        C(g, 0, 0, 0.1, GOLD, '#5a4312', 0.02);
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * TAU - Math.PI / 2,
            x = Math.cos(a) * 0.2,
            y = Math.sin(a) * 0.2;
          L(g, 0, 0, x, y, GOLD, 0.03);
          C(g, x, y, 0.06, '#f4ecd6', '#a89c80', 0.012);
          C(g, x, y, 0.03, '#ffcf5a');
        }
      },
    },
    sack: {
      name: 'Sack',
      cat: 'Furniture',
      w: 1,
      h: 1,
      nat: 1,
      draw(g) {
        g.beginPath();
        g.ellipse(0, 0.05, 0.3, 0.26, 0, 0, TAU);
        g.fillStyle = '#b39a6b';
        g.fill();
        g.strokeStyle = inkify('#4a3a22');
        g.lineWidth = 0.035;
        g.stroke();
        L(g, -0.1, -0.05, 0.05, 0.15, 'rgba(74,58,34,.5)', 0.02);
        C(g, 0, -0.2, 0.07, '#8a7448', '#4a3a22', 0.02);
      },
    },
    urn: {
      name: 'Clay pot',
      cat: 'Furniture',
      w: 1,
      h: 1,
      draw(g) {
        C(g, 0, 0, 0.3, '#a8572e', '#3d1a0a', 0.04);
        C(g, 0, 0, 0.19, '#2a1408', null);
        C(g, 0, 0, 0.19, null, '#c26a3a', 0.04);
      },
    },
    cauldron: {
      name: 'Cauldron',
      cat: 'Furniture',
      w: 1,
      h: 1,
      draw(g) {
        C(g, 0, 0, 0.4, '#2a2a2c', '#0c0c0d', 0.05);
        C(g, 0, 0, 0.31, '#4fa83a');
        for (const [x, y, r] of [
          [-0.1, -0.08, 0.06],
          [0.1, 0.05, 0.045],
          [-0.02, 0.14, 0.035],
        ])
          C(g, x, y, r, '#8fe070', '#3a7a2a', 0.012);
      },
    },
    weaponrack: {
      name: 'Weapon rack',
      cat: 'Furniture',
      w: 2,
      h: 0.9,
      sh: 'none',
      draw(g) {
        RR(g, -0.9, -0.1, 1.8, 0.2, 0.03, WOOD, WOOD_D, 0.04);
        for (const x of [-0.6, -0.2, 0.2, 0.6]) {
          L(g, x, -0.42, x, 0.35, '#b8bcc2', 0.05);
          L(g, x - 0.09, 0.2, x + 0.09, 0.2, '#6b4a2b', 0.04);
          C(g, x, 0.4, 0.03, '#6b4a2b');
        }
      },
    },
    anvil: {
      name: 'Anvil',
      cat: 'Furniture',
      w: 1,
      h: 1,
      draw(g) {
        P(
          g,
          [
            [-0.4, -0.13],
            [0.22, -0.13],
            [0.43, 0],
            [0.22, 0.13],
            [-0.4, 0.13],
          ],
          '#4a4d52',
          '#16171a',
          0.035,
        );
        L(g, -0.36, -0.07, 0.2, -0.07, 'rgba(255,255,255,.2)', 0.02);
      },
    },
    roundrug: {
      name: 'Round rug',
      cat: 'Furniture',
      w: 2,
      h: 2,
      sh: 'none',
      draw(g) {
        C(g, 0, 0, 0.95, '#2f4a6b');
        C(g, 0, 0, 0.82, null, '#d2a54c', 0.05);
        C(g, 0, 0, 0.5, '#7a2431', '#d2a54c', 0.03);
        C(g, 0, 0, 0.2, '#d2a54c');
      },
    },
    // travel & camp
    tent: {
      name: 'Tent',
      cat: 'Travel & camp',
      w: 2,
      h: 2,
      sh: 'rect',
      shelter: 1,
      noGen: 1,
      draw(g) {
        tentRoof(g);
      },
    },
    bridge: {
      name: 'Wooden bridge',
      cat: 'Travel & camp',
      w: 1.4,
      h: 3,
      sh: 'rect',
      draw(g) {
        const n = 14,
          st = 3 / n;
        for (let i = 0; i < n; i++)
          RR(
            g,
            -0.6,
            -1.5 + i * st + 0.01,
            1.2,
            st - 0.02,
            0.02,
            ['#7a5530', '#835c35', '#71502d'][i % 3],
            '#2c1a09',
            0.015,
          );
        for (const x of [-0.7, 0.58]) {
          RR(g, x, -1.5, 0.12, 3, 0.03, '#5a3a1e', '#2c1a09', 0.02);
          C(g, x + 0.06, -1.44, 0.09, '#4a2f17');
          C(g, x + 0.06, 1.44, 0.09, '#4a2f17');
        }
      },
    },
    ropebridge: {
      name: 'Rope bridge',
      cat: 'Travel & camp',
      w: 1.2,
      h: 4,
      sh: 'none',
      draw(g) {
        for (let i = 0; i < 16; i++) {
          g.save();
          g.translate(0, -1.9 + i * 0.253);
          g.rotate((hx(i, 90) - 0.5) * 0.08);
          RR(g, -0.48, -0.07, 0.96, 0.14, 0.02, '#7a5530', '#2c1a09', 0.015);
          g.restore();
        }
        for (const x of [-0.5, 0.5]) L(g, x, -2, x, 2, '#b49a6a', 0.04);
      },
    },
    stonebridge: {
      name: 'Stone bridge',
      cat: 'Travel & camp',
      w: 2,
      h: 3,
      sh: 'rect',
      draw(g) {
        RR(g, -1, -1.5, 2, 3, 0.03, '#8a857c', '#2f2c28', 0.04);
        for (let y = -1.2; y < 1.5; y += 0.3) L(g, -0.78, y, 0.78, y, 'rgba(0,0,0,.15)', 0.015);
        for (const x of [-1, 0.78]) {
          RR(g, x, -1.5, 0.22, 3, 0.02, '#6e6a64', '#2a2825', 0.03);
          for (let y = -1.1; y < 1.5; y += 0.4) L(g, x, y, x + 0.22, y, 'rgba(0,0,0,.4)', 0.02);
        }
      },
    },
    cart: {
      name: 'Cart',
      cat: 'Travel & camp',
      w: 1.5,
      h: 2.4,
      sh: 'rect',
      draw(g) {
        for (const x of [-0.74, 0.6]) RR(g, x, -0.38, 0.14, 0.7, 0.04, '#2a1a0c');
        RR(g, -0.58, -0.85, 1.16, 1.55, 0.04, WOOD, WOOD_D, 0.04);
        for (const x of [-0.29, 0, 0.29]) L(g, x, -0.82, x, 0.67, 'rgba(40,22,8,.35)', 0.02);
        for (const x of [-0.25, 0.25]) L(g, x, -0.85, x, -1.18, '#6b4a2b', 0.06);
      },
    },
    wagon: {
      name: 'Covered wagon',
      cat: 'Travel & camp',
      w: 1.6,
      h: 2.8,
      sh: 'rect',
      draw(g) {
        for (const x of [-0.8, 0.66]) for (const y of [-0.75, 0.45]) RR(g, x, y, 0.14, 0.5, 0.04, '#2a1a0c');
        RR(g, -0.5, -1.3, 1, 0.24, 0.04, WOOD, WOOD_D, 0.03);
        RR(g, -0.66, -1.08, 1.32, 2.1, 0.3, '#e2d6b8', '#6a5a3a', 0.04);
        for (let y = -0.7; y < 1; y += 0.42) L(g, -0.64, y, 0.64, y, 'rgba(106,90,58,.6)', 0.03);
        for (const x of [-0.2, 0.2]) L(g, x, -1.3, x, -1.4, '#6b4a2b', 0.06);
      },
    },
    minecart: {
      name: 'Mine cart',
      cat: 'Travel & camp',
      w: 1,
      h: 1,
      draw(g) {
        for (const x of [-0.44, 0.34]) for (const y of [-0.32, 0.18]) RR(g, x, y, 0.1, 0.14, 0.02, '#1a1a1a');
        RR(g, -0.36, -0.42, 0.72, 0.84, 0.06, '#5a5550', '#1e1c1a', 0.04);
        RR(g, -0.27, -0.33, 0.54, 0.66, 0.04, '#2a2826');
        for (let i = 0; i < 9; i++)
          rockShape(g, (hx(i, 95) - 0.5) * 0.4, (hx(i, 96) - 0.5) * 0.5, 0.07, i + 100, i % 3 ? '#7a7570' : '#b07a3a');
      },
    },
    rails: {
      name: 'Mine rails',
      cat: 'Travel & camp',
      w: 1,
      h: 1,
      sh: 'none',
      draw(g) {
        for (const y of [-0.33, 0, 0.33]) RR(g, -0.4, y - 0.05, 0.8, 0.1, 0.01, '#5a3a1e');
        for (const x of [-0.22, 0.22]) L(g, x, -0.5, x, 0.5, '#8a8d92', 0.05);
      },
    },
    wheelbarrow: {
      name: 'Wheelbarrow',
      cat: 'Travel & camp',
      w: 1,
      h: 1,
      draw(g) {
        RR(g, -0.06, -0.46, 0.12, 0.18, 0.03, '#2a1a0c');
        for (const s of [-1, 1]) L(g, s * 0.2, 0.15, s * 0.25, 0.46, WOOD, 0.045);
        RR(g, -0.28, -0.32, 0.56, 0.5, 0.08, '#7a7f86', '#2a2c30', 0.04);
        RR(g, -0.2, -0.24, 0.4, 0.34, 0.06, '#4a4e55');
      },
    },
    boat: {
      name: 'Rowboat',
      cat: 'Travel & camp',
      w: 1,
      h: 2,
      draw(g) {
        const hull = (k, f, s) => {
          g.beginPath();
          g.moveTo(0, -0.95 * k);
          g.quadraticCurveTo(0.5 * k, -0.4 * k, 0.4 * k, 0.85 * k);
          g.lineTo(-0.4 * k, 0.85 * k);
          g.quadraticCurveTo(-0.5 * k, -0.4 * k, 0, -0.95 * k);
          g.fillStyle = f;
          g.fill();
          if (s) {
            g.strokeStyle = s;
            g.lineWidth = 0.04;
            g.stroke();
          }
        };
        hull(1, WOOD, WOOD_D);
        hull(0.82, '#6b4524');
        for (const y of [-0.25, 0.3]) L(g, -0.34, y, 0.34, y, '#8a5c32', 0.09);
      },
    },
  });
}
