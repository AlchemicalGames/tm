// Stamp art: the first stamp set (walls, doors, furniture, trees, rocks, dungeon dressing).
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import { artVars } from '../kit/art-vars.js';
import { TAU } from '../../terrain/art/texture-kit.js';
import {
  C,
  GOLD,
  INK,
  L,
  P,
  PAL,
  RR,
  WOOD,
  WOOD_D,
  dfm,
  doorFrame,
  doorLeaf,
  flame,
  foliage,
  glow,
  tracePts,
  treeClumps,
} from '../kit/draw.js';
import { hash2 } from '../kit/tables.js';

export const STAMPS = {
  tree: {
    name: 'Oak tree',
    cat: 'Nature',
    w: 2,
    h: 2,
    nat: 1,
    draw(g) {
      foliage(g, treeClumps(0.82, 7, 1, 0.5), PAL.oak);
    },
  },
  pine: {
    name: 'Pine',
    cat: 'Nature',
    w: 1.6,
    h: 1.6,
    nat: 1,
    draw(g) {
      for (let k = 0; k < 3; k++) {
        const r = 0.78 - k * 0.22,
          pts = [];
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * TAU + k * 0.17,
            rr = i % 2 ? r * 0.72 : r;
          pts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
        }
        P(g, pts, ['#4f6b2c', '#668436', '#86a046'][k], INK, 0.03);
      }
      C(g, 0, 0, 0.07, '#5a3a1e');
    },
  },
  bush: {
    name: 'Bush',
    cat: 'Nature',
    w: 1,
    h: 1,
    nat: 1,
    draw(g) {
      foliage(g, treeClumps(0.38, 5, 2, 0.48), PAL.bush);
    },
  },
  rock: {
    name: 'Rock',
    cat: 'Nature',
    w: 1,
    h: 1,
    nat: 1,
    draw(g) {
      P(
        g,
        [
          [-0.38, -0.1],
          [-0.2, -0.36],
          [0.15, -0.38],
          [0.38, -0.12],
          [0.32, 0.25],
          [0.05, 0.38],
          [-0.3, 0.3],
        ],
        '#bfb8aa',
        '#34322e',
        0.05,
      );
      P(
        g,
        [
          [-0.3, -0.1],
          [-0.17, -0.28],
          [0.12, -0.3],
          [0.02, -0.04],
          [-0.2, 0.06],
        ],
        'rgba(255,255,255,.16)',
      );
      L(g, 0.05, -0.05, 0.2, 0.18, 'rgba(0,0,0,.35)', 0.03);
    },
  },
  log: {
    name: 'Fallen log',
    cat: 'Nature',
    w: 2,
    h: 0.5,
    nat: 1,
    draw(g) {
      RR(g, -0.9, -0.2, 1.8, 0.4, 0.2, '#6b4a2b', '#2e1d0e', 0.04);
      for (const [x, y, l] of [
        [-0.6, -0.08, 0.4],
        [-0.1, 0.06, 0.5],
        [0.2, -0.1, 0.35],
        [-0.45, 0.1, 0.3],
      ])
        L(g, x, y, x + l, y, 'rgba(0,0,0,.3)', 0.03);
      C(g, 0.76, 0, 0.17, '#b08a5a', '#4a3018', 0.03);
      C(g, 0.76, 0, 0.09, null, 'rgba(74,48,24,.6)', 0.02);
    },
  },
  mushrooms: {
    name: 'Mushrooms',
    cat: 'Nature',
    w: 1,
    h: 1,
    nat: 1,
    draw(g) {
      for (const [x, y, r] of [
        [-0.15, -0.1, 0.15],
        [0.16, 0.05, 0.12],
        [-0.04, 0.22, 0.09],
      ]) {
        C(g, x, y, r, '#b3392b', '#4a140e', 0.03);
        C(g, x - r * 0.3, y - r * 0.3, r * 0.22, '#f3e9d8');
        C(g, x + r * 0.35, y + r * 0.1, r * 0.15, '#f3e9d8');
      }
    },
  },
  campfire: {
    name: 'Campfire',
    cat: 'Nature',
    w: 1,
    h: 1,
    sh: 'none',
    draw(g) {
      glow(g, 1.3, 0.3);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU;
        C(g, Math.cos(a) * 0.33, Math.sin(a) * 0.33, 0.1, '#7d7a74', '#33312d', 0.03);
      }
      g.save();
      g.rotate(0.6);
      RR(g, -0.26, -0.05, 0.52, 0.1, 0.04, '#5a3a1e');
      g.rotate(-1.2);
      RR(g, -0.26, -0.05, 0.52, 0.1, 0.04, '#4d3119');
      g.restore();
      flame(g, 0.25);
    },
  },
  wall: {
    name: 'Stone wall',
    cat: 'Dungeon',
    w: 1,
    h: 0.32,
    snap: 'half',
    sh: 'rect',
    draw(g) {
      RR(g, -0.5, -0.16, 1, 0.32, 0.02, '#4a4640', '#1c1b19', 0.045);
      L(g, -0.5, 0, 0.5, 0, 'rgba(0,0,0,.35)', 0.025);
      L(g, 0, -0.16, 0, 0, 'rgba(0,0,0,.4)', 0.025);
      L(g, -0.25, 0, -0.25, 0.16, 'rgba(0,0,0,.4)', 0.025);
      L(g, 0.25, 0, 0.25, 0.16, 'rgba(0,0,0,.4)', 0.025);
      RR(g, -0.48, -0.14, 0.96, 0.05, 0.02, 'rgba(255,255,255,.14)');
    },
  },
  door: {
    name: 'Door',
    cat: 'Dungeon',
    w: 1,
    h: 0.24,
    snap: 'half',
    sh: 'rect',
    draw(g) {
      doorFrame(g, 0.5, '#5a3a1e', '#24150a');
      doorLeaf(g, -0.4, 0.04, 0.8, 0.5, WOOD, '#2f1c0c', 0);
    },
  },
  pillar: {
    name: 'Pillar',
    cat: 'Dungeon',
    w: 1,
    h: 1,
    draw(g) {
      C(g, 0, 0, 0.44, '#8f8a80', '#36332e', 0.05);
      C(g, 0, 0, 0.33, null, 'rgba(0,0,0,.25)', 0.03);
      C(g, -0.12, -0.12, 0.15, 'rgba(255,255,255,.12)');
    },
  },
  stairs: {
    name: 'Stairs down',
    cat: 'Dungeon',
    w: 1,
    h: 1,
    sh: 'none',
    draw(g) {
      for (let i = 0; i < 6; i++) {
        const t = i / 5,
          c = `rgb(${(138 - t * 80) | 0},${(133 - t * 78) | 0},${(125 - t * 74) | 0})`;
        g.fillStyle = c;
        g.fillRect(-0.45, -0.5 + i / 6, 0.9, 1 / 6 + 0.002);
        L(g, -0.45, -0.5 + i / 6, 0.45, -0.5 + i / 6, 'rgba(0,0,0,.45)', 0.02);
      }
      RR(g, -0.5, -0.5, 0.07, 1, 0.02, '#4d4a45');
      RR(g, 0.43, -0.5, 0.07, 1, 0.02, '#4d4a45');
    },
  },
  brazier: {
    name: 'Brazier',
    cat: 'Dungeon',
    w: 1,
    h: 1,
    draw(g) {
      glow(g, 1.5, 0.32);
      C(g, 0, 0, 0.3, '#3b3936', '#151413', 0.05);
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, 0.23);
      gr.addColorStop(0, '#ffe08a');
      gr.addColorStop(0.5, '#f07a22');
      gr.addColorStop(1, '#7a2610');
      C(g, 0, 0, 0.23, gr);
      for (const [x, y] of [
        [-0.08, -0.05],
        [0.07, 0.06],
        [0.02, -0.12],
        [-0.05, 0.1],
      ])
        C(g, x, y, 0.035, 'rgba(40,10,5,.6)');
    },
  },
  bones: {
    name: 'Bones',
    cat: 'Dungeon',
    w: 1,
    h: 1,
    nat: 1,
    sh: 'none',
    draw(g) {
      const bone = (x1, y1, x2, y2) => {
        L(g, x1, y1, x2, y2, '#e3dcc8', 0.06);
        for (const [x, y] of [
          [x1, y1],
          [x2, y2],
        ]) {
          const a = Math.atan2(y2 - y1, x2 - x1) + Math.PI / 2;
          C(g, x + Math.cos(a) * 0.035, y + Math.sin(a) * 0.035, 0.04, '#e3dcc8');
          C(g, x - Math.cos(a) * 0.035, y - Math.sin(a) * 0.035, 0.04, '#e3dcc8');
        }
      };
      bone(-0.3, 0.2, 0.2, 0.05);
      bone(-0.05, 0.32, 0.25, -0.2);
      C(g, -0.12, -0.14, 0.15, '#ece5d2', '#6d6658', 0.025);
      C(g, -0.17, -0.15, 0.035, '#2a2620');
      C(g, -0.07, -0.15, 0.035, '#2a2620');
    },
  },
  well: {
    name: 'Well',
    cat: 'Dungeon',
    w: 1,
    h: 1,
    draw(g) {
      C(g, 0, 0, 0.46, '#857f75', '#2f2c28', 0.05);
      C(g, 0, 0, 0.31, '#244a63', '#1b1a18', 0.04);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU;
        L(g, Math.cos(a) * 0.32, Math.sin(a) * 0.32, Math.cos(a) * 0.45, Math.sin(a) * 0.45, 'rgba(0,0,0,.35)', 0.02);
      }
      C(g, -0.08, -0.08, 0.09, 'rgba(255,255,255,.14)');
    },
  },
  table: {
    name: 'Table',
    cat: 'Furniture',
    w: 2,
    h: 1,
    sh: 'rect',
    draw(g) {
      RR(g, -0.92, -0.42, 1.84, 0.84, 0.06, WOOD, WOOD_D, 0.05);
      for (const y of [-0.14, 0.14]) L(g, -0.88, y, 0.88, y, 'rgba(40,22,8,.35)', 0.025);
      RR(g, -0.86, -0.37, 1.72, 0.08, 0.04, 'rgba(255,255,255,.08)');
    },
  },
  chair: {
    name: 'Chair',
    cat: 'Furniture',
    w: 1,
    h: 1,
    sh: 'rect',
    draw(g) {
      RR(g, -0.26, -0.2, 0.52, 0.48, 0.05, WOOD, WOOD_D, 0.04);
      RR(g, -0.3, -0.36, 0.6, 0.14, 0.04, '#6c4524', WOOD_D, 0.04);
    },
  },
  bed: {
    name: 'Bed',
    cat: 'Furniture',
    w: 1,
    h: 2,
    sh: 'rect',
    draw(g) {
      RR(g, -0.45, -0.95, 0.9, 1.9, 0.05, '#5e3b1d', '#24150a', 0.05);
      RR(g, -0.38, -0.86, 0.76, 1.74, 0.04, '#e9e1cf');
      RR(g, -0.3, -0.8, 0.6, 0.3, 0.08, '#fbf8f0', '#c9c0ac', 0.02);
      RR(g, -0.41, -0.36, 0.82, 1.25, 0.05, '#7d2b2f', '#4a1519', 0.03);
      L(g, -0.39, -0.25, 0.39, -0.25, '#9c4348', 0.05);
    },
  },
  chest: {
    name: 'Chest',
    cat: 'Furniture',
    w: 1,
    h: 1,
    sh: 'rect',
    draw(g) {
      RR(g, -0.42, -0.3, 0.84, 0.6, 0.05, '#7a4720', '#2a1708', 0.05);
      g.fillStyle = GOLD;
      g.fillRect(-0.28, -0.3, 0.07, 0.6);
      g.fillRect(0.21, -0.3, 0.07, 0.6);
      L(g, -0.42, -0.03, 0.42, -0.03, 'rgba(0,0,0,.4)', 0.03);
      RR(g, -0.06, -0.07, 0.12, 0.12, 0.02, '#e2c25a', '#5a4312', 0.02);
    },
  },
  barrel: {
    name: 'Barrel',
    cat: 'Furniture',
    w: 1,
    h: 1,
    draw(g) {
      C(g, 0, 0, 0.4, '#8a5a2c', '#2f1c0c', 0.05);
      C(g, 0, 0, 0.34, null, '#4b4b4b', 0.05);
      C(g, 0, 0, 0.25, '#9b6a38', '#5b3a1a', 0.03);
      for (const y of [-0.12, 0, 0.12]) {
        const hw = Math.sqrt(0.0625 - y * y) - 0.02;
        L(g, -hw, y, hw, y, 'rgba(60,35,15,.55)', 0.02);
      }
    },
  },
  crate: {
    name: 'Crate',
    cat: 'Furniture',
    w: 1,
    h: 1,
    sh: 'rect',
    draw(g) {
      RR(g, -0.42, -0.42, 0.84, 0.84, 0.03, '#a3763f', '#43290f', 0.05);
      for (const y of [-0.11, 0.12]) L(g, -0.34, y, 0.34, y, 'rgba(67,41,15,.35)', 0.02);
      RR(g, -0.34, -0.34, 0.68, 0.68, 0.02, null, 'rgba(67,41,15,.75)', 0.035);
      L(g, -0.32, -0.32, 0.32, 0.32, 'rgba(67,41,15,.75)', 0.05);
    },
  },
  bookshelf: {
    name: 'Bookshelf',
    cat: 'Furniture',
    w: 2,
    h: 0.5,
    sh: 'rect',
    draw(g) {
      RR(g, -0.95, -0.24, 1.9, 0.48, 0.03, '#4f321a', '#1f1309', 0.05);
      const cols = ['#7d2b2f', '#2f4a6b', '#3d6a3a', '#b08a3e', '#5a3a6b', '#8a4a20'];
      let x = -0.88,
        i = 0;
      while (x < 0.84) {
        const w = 0.07 + ((i * 37) % 5) * 0.012;
        RR(g, x, -0.17, Math.min(w, 0.88 - x), 0.3 - ((i * 13) % 3) * 0.03, 0.01, cols[i % 6]);
        x += w + 0.012;
        i++;
      }
    },
  },
  rug: {
    name: 'Rug',
    cat: 'Furniture',
    w: 2,
    h: 3,
    sh: 'none',
    draw(g) {
      RR(g, -0.95, -1.45, 1.9, 2.9, 0.04, '#7a2431');
      RR(g, -0.85, -1.35, 1.7, 2.7, 0.02, null, '#d2a54c', 0.05);
      RR(g, -0.72, -1.22, 1.44, 2.44, 0.02, null, '#d2a54c', 0.02);
      P(
        g,
        [
          [0, -0.9],
          [0.5, 0],
          [0, 0.9],
          [-0.5, 0],
        ],
        '#2f4a6b',
        '#d2a54c',
        0.03,
      );
      P(
        g,
        [
          [0, -0.45],
          [0.25, 0],
          [0, 0.45],
          [-0.25, 0],
        ],
        '#7a2431',
        '#d2a54c',
        0.02,
      );
      for (let x = -0.85; x <= 0.86; x += 0.1) {
        L(g, x, -1.45, x, -1.53, '#d9c9a3', 0.02);
        L(g, x, 1.45, x, 1.53, '#d9c9a3', 0.02);
      }
    },
  },
};
/* ---------- Extra stamp set ---------- */
export function glowC(g, r, a, c) {
  if (artVars.NOGLOW) return;
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, r);
  gr.addColorStop(0, `rgba(${c},${a})`);
  gr.addColorStop(1, `rgba(${c},0)`);
  C(g, 0, 0, r, gr);
}
export function rockShape(g, cx, cy, r, seed, col) {
  seed += artVars.VAR * 53;
  const n = 9,
    pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + hash2(seed, i) * 0.4,
      rr = r * (0.74 + hash2(i, seed) * 0.32);
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
  }
  P(g, pts, col || '#bfb8aa', '#34322e', Math.max(0.018, r * 0.11));
  P(
    g,
    pts.map(([x, y]) => [cx + (x - cx) * 0.55 - r * 0.15, cy + (y - cy) * 0.55 - r * 0.18]),
    'rgba(255,255,255,.15)',
  );
}
export const hx = (i, s) => hash2(i * 7 + 3 + artVars.VAR * 101, s * 13 + 1);
export const WE = (def) => (artVars.JL ? artVars.JL / 2 + 0.012 : def);
export function wBody(g, e, h, f, s, lw) {
  if (artVars.JL) {
    RR(g, -e, -h / 2, 2 * e, h, 0.0, f);
    L(g, -e, -h / 2, e, -h / 2, s, lw);
    L(g, -e, h / 2, e, h / 2, s, lw);
  } else RR(g, -e, -h / 2, 2 * e, h, 0.03, f, s, lw);
}
export const jTicks = (e, p, off) => {
  const n = Math.max(1, Math.round((2 * e) / p)),
    q = (2 * e) / n,
    out = [];
  for (let i = 0; i < n; i++) {
    const x = -e + q * (i + off);
    if (x > -e + 0.02 && x < e - 0.02) out.push(x);
  }
  return out;
};
export const WALLS = {
  wall: {
    name: 'Stone wall',
    h: 0.32,
    jf: '#4a4640',
    js: '#1c1b19',
    draw(g) {
      const e = WE(0.66);
      wBody(g, e, 0.32, '#4a4640', '#1c1b19', 0.045);
      L(g, -e, 0, e, 0, 'rgba(0,0,0,.35)', 0.025);
      for (const x of artVars.JL ? jTicks(e, 0.5, 0) : [-0.5, 0, 0.5]) L(g, x, -0.16, x, 0, 'rgba(0,0,0,.4)', 0.025);
      for (const x of artVars.JL ? jTicks(e, 0.5, 0.5) : [-0.25, 0.25]) L(g, x, 0, x, 0.16, 'rgba(0,0,0,.4)', 0.025);
      RR(g, -e + 0.02, -0.14, 2 * e - 0.04, 0.05, 0.02, 'rgba(255,255,255,.14)');
    },
  },
  brickwall: {
    name: 'Brick wall',
    h: 0.3,
    jf: '#8a4a36',
    js: '#2a120b',
    draw(g) {
      const e = WE(0.65);
      wBody(g, e, 0.3, '#8a4a36', '#2a120b', 0.04);
      const m = 'rgba(235,205,180,.4)';
      L(g, -e, -0.05, e, -0.05, m, 0.015);
      L(g, -e, 0.05, e, 0.05, m, 0.015);
      for (const x of artVars.JL ? jTicks(e, 0.33, 0) : [-0.4, -0.1, 0.2, 0.5]) {
        L(g, x, -0.15, x, -0.05, m, 0.015);
        L(g, x, 0.05, x, 0.15, m, 0.015);
      }
      for (const x of artVars.JL ? jTicks(e, 0.33, 0.5) : [-0.55, -0.25, 0.05, 0.35]) L(g, x, -0.05, x, 0.05, m, 0.015);
    },
  },
  dungeonwall: {
    name: 'Dungeon wall',
    h: 0.42,
    jf: '#2f2c2a',
    js: '#0b0a09',
    draw(g) {
      const e = WE(0.71);
      wBody(g, e, 0.42, '#2f2c2a', '#0b0a09', 0.05);
      L(g, -e, 0, e, 0, 'rgba(0,0,0,.6)', 0.03);
      for (const x of artVars.JL ? jTicks(e, 0.45, 0) : [-0.35, 0.1, 0.5]) L(g, x, -0.21, x, 0, 'rgba(0,0,0,.6)', 0.03);
      for (const x of artVars.JL ? jTicks(e, 0.45, 0.5) : [-0.55, -0.12, 0.3])
        L(g, x, 0, x, 0.21, 'rgba(0,0,0,.6)', 0.03);
      RR(g, -e + 0.03, -0.19, 2 * e - 0.06, 0.05, 0.02, 'rgba(255,255,255,.08)');
    },
  },
  cavewall: {
    name: 'Cave wall',
    h: 0.5,
    draw(g) {
      const top = [],
        bot = [];
      for (let i = 0; i <= 8; i++) {
        const x = -0.75 + i * 0.1875,
          edge = i === 0 || i === 8;
        top.push([x, edge ? -0.2 : -0.25 + hx(i, 1) * 0.1]);
        bot.push([x, edge ? 0.2 : 0.25 - hx(i, 2) * 0.1]);
      }
      P(g, [...top, ...bot.reverse()], '#3d3832', '#141210', 0.045);
      P(
        g,
        top
          .map(([x, y]) => [x, y + 0.07])
          .concat([
            [0.7, 0],
            [-0.7, 0],
          ])
          .slice(0),
        'rgba(255,255,255,.07)',
      );
      for (let i = 0; i < 4; i++) rockShape(g, -0.5 + i * 0.33, (hx(i, 5) - 0.5) * 0.15, 0.07, i + 40, '#4c463e');
    },
  },
  woodwall: {
    name: 'Wooden wall',
    h: 0.24,
    jf: '#7a5530',
    js: '#2c1a09',
    draw(g) {
      const e = WE(0.62);
      wBody(g, e, 0.24, '#7a5530', '#2c1a09', 0.04);
      L(g, -e, -0.04, e, -0.04, 'rgba(40,22,8,.45)', 0.015);
      L(g, -e, 0.04, e, 0.04, 'rgba(40,22,8,.45)', 0.015);
      for (const x of artVars.JL ? jTicks(e, 0.5, 0.5) : [-0.45, 0.05, 0.4]) C(g, x, 0, 0.015, '#2c1a09');
    },
  },
  palisade: {
    name: 'Palisade',
    h: 0.3,
    draw(g) {
      for (let x = -0.6; x <= 0.61; x += 0.2) {
        C(g, x, 0, 0.13, '#7a5631', '#2c1a09', 0.03);
        C(g, x, 0, 0.06, null, 'rgba(44,26,9,.5)', 0.015);
      }
    },
  },
  fence: {
    name: 'Fence',
    h: 0.16,
    draw(g) {
      L(g, -0.58, -0.03, 0.58, -0.03, '#8a6238', 0.05);
      L(g, -0.58, 0.03, 0.58, 0.03, '#6e4c2a', 0.05);
      for (const x of [-0.5, 0.5]) RR(g, x - 0.07, -0.07, 0.14, 0.14, 0.02, '#5a3a1e', '#24150a', 0.02);
    },
  },
  hedge: {
    name: 'Hedge',
    h: 0.46,
    draw(g) {
      const b = [];
      for (let x = -0.6; x <= 0.61; x += 0.2) b.push([x, (hx((x * 10) | 0, 3) - 0.5) * 0.06, 0.2]);
      foliage(g, b, PAL.hedge);
    },
  },
  ironbars: {
    name: 'Iron bars',
    h: 0.14,
    draw(g) {
      L(g, -0.58, 0, 0.58, 0, '#5a5f66', 0.05);
      for (const x of [-0.5, -0.25, 0, 0.25, 0.5]) C(g, x, 0, 0.05, '#3a3d42', '#111214', 0.015);
    },
  },
  ruinwall: {
    name: 'Ruined wall',
    h: 0.32,
    draw(g) {
      RR(g, -0.66, -0.16, 0.72, 0.32, 0.03, '#4a4640', '#1c1b19', 0.045);
      L(g, -0.66, 0, 0.06, 0, 'rgba(0,0,0,.35)', 0.025);
      L(g, -0.25, -0.16, -0.25, 0, 'rgba(0,0,0,.4)', 0.025);
      for (let i = 0; i < 6; i++)
        rockShape(g, 0.15 + hx(i, 8) * 0.45, (hx(i, 9) - 0.5) * 0.3, 0.06 + hx(i, 4) * 0.06, i + 60, '#5a554e');
    },
  },
  windowwall: {
    name: 'Window',
    h: 0.26,
    jf: '#4a4640',
    js: '#1c1b19',
    draw(g) {
      const e = WE(0.63);
      wBody(g, e, 0.26, '#4a4640', '#1c1b19', 0.04);
      RR(g, -0.32, -0.05, 0.64, 0.1, 0.01, '#9fd0e8', '#1c1b19', 0.02);
      L(g, 0, -0.05, 0, 0.05, '#1c1b19', 0.02);
    },
  },
};

/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  // Walls are drawn slightly longer than one cell so corners and T-junctions close up.
  /* Joined walls: when JL>0 the sprite is drawn at exactly JL cells (node to node) with no overhang and no ink across the ends,
     so neighbouring segments and the corner pieces drawn by drawWallNet() read as one continuous wall. Patterns use a whole
     number of blocks per segment, so they carry on across a straight run. */
  artVars.JL = 0;
  for (const k in WALLS)
    STAMPS[k] = Object.assign({ cat: 'Walls & doors', w: 1, snap: 'half', wall: 1, sh: 'rect' }, WALLS[k]);
  STAMPS.palisade.sh = STAMPS.hedge.sh = 'none';
  STAMPS.cliff = Object.assign({}, STAMPS.wall, {
    name: 'Cliff edge',
    h: 0.7,
    sh: 'none',
    draw(g) {
      // segments overlap their neighbours and are only inked along the top and foot, so a run of cliff reads as one continuous face
      const N = 10,
        x0 = -0.64,
        dx = 1.28 / N,
        yt = (i) => -0.29 + Math.sin(i * 1.9) * 0.02,
        yb = (i) => 0.27 + Math.sin(i * 2.7) * 0.04 + Math.sin(i * 1.3) * 0.025,
        top = [],
        bot = [];
      for (let i = 0; i <= N; i++) {
        top.push([x0 + i * dx, yt(i)]);
        bot.push([x0 + i * dx, yb(i)]);
      }
      tracePts(
        g,
        [...top, ...bot.slice().reverse()].map(([x, y]) => dfm(x, y)),
        true,
      );
      g.fillStyle = '#8f88a2';
      g.fill();
      g.save();
      g.clip();
      const gr = g.createLinearGradient(0, -0.3, 0, 0.35);
      gr.addColorStop(0, 'rgba(255,255,255,.15)');
      gr.addColorStop(1, 'rgba(40,25,70,.35)');
      g.fillStyle = gr;
      g.fillRect(-0.7, -0.4, 1.4, 0.8);
      for (let i = 0; i < N; i++) {
        const x = x0 + (i + 0.5) * dx;
        L(g, x, yt(i) + 0.04, x + 0.015, yb(i) - 0.03, 'rgba(74,34,22,.55)', 0.018);
        if (i % 2) L(g, x + dx * 0.35, yt(i) + 0.12, x + dx * 0.35, yb(i) - 0.08, 'rgba(74,34,22,.35)', 0.012);
      }
      g.restore();
      L(g, x0, yt(0), x0 + 1.28, yt(N), '#e9e4f0', 0.07);
      tracePts(
        g,
        top.map(([x, y]) => dfm(x, y)),
        false,
      );
      g.strokeStyle = INK;
      g.lineWidth = 0.045;
      g.stroke();
      tracePts(
        g,
        bot.map(([x, y]) => dfm(x, y)),
        false,
      );
      g.strokeStyle = INK;
      g.lineWidth = 0.045;
      g.stroke();
    },
  });
  Object.assign(STAMPS, {
    fallencolumn: {
      name: 'Fallen column',
      cat: 'Rocks & caves',
      w: 2,
      h: 0.6,
      nat: 1,
      sh: 'rect',
      draw(g) {
        RR(g, -0.95, -0.26, 1.9, 0.52, 0.1, '#e4dfd6', '#3a2216', 0.04);
        for (const x of [-0.45, 0.1, 0.6]) L(g, x, -0.25, x, 0.25, 'rgba(74,34,22,.6)', 0.02);
        for (const y of [-0.12, 0, 0.12]) L(g, -0.9, y, 0.9, y, 'rgba(74,34,22,.22)', 0.015);
        C(g, -0.95, 0, 0.24, '#d6d0c5', '#3a2216', 0.035);
      },
    },
    brokencolumn: {
      name: 'Broken column',
      cat: 'Rocks & caves',
      w: 1,
      h: 1,
      draw(g) {
        RR(g, -0.42, -0.42, 0.84, 0.84, 0.05, '#cfc8bb', '#3a2216', 0.04);
        C(g, 0, 0, 0.3, '#e4dfd6', '#3a2216', 0.035);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU;
          L(
            g,
            Math.cos(a) * 0.12,
            Math.sin(a) * 0.12,
            Math.cos(a) * 0.28,
            Math.sin(a) * 0.28,
            'rgba(74,34,22,.4)',
            0.015,
          );
        }
      },
    },
    ruinblocks: {
      name: 'Ruin blocks',
      cat: 'Rocks & caves',
      w: 2,
      h: 1,
      nat: 1,
      draw(g) {
        g.save();
        g.rotate(-0.12);
        RR(g, -0.95, -0.3, 0.8, 0.55, 0.06, '#e4dfd6', '#3a2216', 0.04);
        g.restore();
        g.save();
        g.rotate(0.2);
        RR(g, -0.05, -0.4, 0.75, 0.5, 0.06, '#d9d3c8', '#3a2216', 0.04);
        g.restore();
        rockShape(g, 0.75, 0.3, 0.12, 130, '#d0c9bc');
        rockShape(g, -0.2, 0.35, 0.08, 131, '#d0c9bc');
      },
    },
  });
}
