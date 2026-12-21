// Stamp art: traps and puzzles, trap animations, stairs, and the passes that set flags on every stamp so far.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import { artVars } from '../kit/art-vars.js';
import { TAU } from '../../terrain/art/texture-kit.js';
import { C, L, P, RR } from '../kit/draw.js';
import { STAMPS, WE, glowC, hx, jTicks, wBody } from './core-set.js';
import { fixed } from './cabin-town.js';
import { blob } from './wear-details.js';

/* ---------- v16: traps & puzzles ----------
   `trap` is the DM's trap trigger: invisible to players (never drawn in Player view, the player window or a normal export).
   The editor shows it as a red dashed marker; the viewer plays its animation when the DM clicks it, then leaves the
   aftermath (spikes up, open pit, rubble...) until it is clicked again or the viewer is reset.
   Variant = kind; rotation = direction for darts, blade, fire and boulder (they travel along the marker's arrow). */
export const TRAP_KINDS = [
  { k: 'spikes', name: 'Spikes', dur: 1000, shake: 3 },
  { k: 'darts', name: 'Darts', dur: 1000, dir: 1 },
  { k: 'blade', name: 'Swinging blade', dur: 1900, dir: 1 },
  { k: 'pit', name: 'Collapsing pit', dur: 1500, shake: 5 },
  { k: 'fire', name: 'Fire jet', dur: 2000, dir: 1 },
  { k: 'gas', name: 'Poison gas', dur: 2800 },
  { k: 'rocks', name: 'Falling rocks', dur: 1500, shake: 7 },
  { k: 'net', name: 'Net drop', dur: 1000 },
  { k: 'boulder', name: 'Rolling boulder', dur: 2400, dir: 1, shake: 6 },
  { k: 'rune', name: 'Arcane glyph', dur: 1700, shake: 2 },
];
export function trapIcon(g, k, c) {
  g.save();
  g.strokeStyle = c;
  g.fillStyle = c;
  g.lineWidth = 0.05;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const ln = (a, b, x, y) => {
      g.beginPath();
      g.moveTo(a, b);
      g.lineTo(x, y);
      g.stroke();
    },
    tri = (p) => {
      g.beginPath();
      p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
      g.fill();
    };
  if (k === 'spikes') {
    for (const x of [-0.2, 0, 0.2])
      tri([
        [x - 0.08, 0.16],
        [x, -0.22],
        [x + 0.08, 0.16],
      ]);
    ln(-0.3, 0.2, 0.3, 0.2);
  } else if (k === 'darts') {
    for (const y of [-0.17, 0.03, 0.23]) {
      ln(-0.27, y, 0.16, y);
      tri([
        [0.3, y],
        [0.16, y - 0.06],
        [0.16, y + 0.06],
      ]);
      ln(-0.27, y, -0.33, y - 0.06);
      ln(-0.27, y, -0.33, y + 0.06);
    }
  } else if (k === 'blade') {
    g.setLineDash([0.06, 0.05]);
    g.beginPath();
    g.arc(0, -0.42, 0.5, Math.PI * 0.25, Math.PI * 0.75);
    g.stroke();
    g.setLineDash([]);
    ln(0, -0.3, 0, 0.02);
    g.beginPath();
    g.moveTo(-0.22, 0.0);
    g.quadraticCurveTo(0, 0.36, 0.22, 0);
    g.quadraticCurveTo(0, 0.18, -0.22, 0);
    g.fill();
  } else if (k === 'pit') {
    g.fillRect(-0.2, -0.2, 0.4, 0.4);
    for (const [a, b] of [
      [-0.3, -0.28],
      [0.3, -0.25],
      [0.28, 0.3],
      [-0.3, 0.26],
    ])
      ln(a * 0.6, b * 0.6, a, b);
  } else if (k === 'fire') {
    g.beginPath();
    g.moveTo(0, -0.3);
    g.quadraticCurveTo(0.26, -0.05, 0.18, 0.13);
    g.quadraticCurveTo(0.1, 0.3, 0, 0.3);
    g.quadraticCurveTo(-0.1, 0.3, -0.18, 0.13);
    g.quadraticCurveTo(-0.26, -0.05, 0, -0.3);
    g.fill();
  } else if (k === 'gas') {
    for (const [x, y, r] of [
      [-0.13, 0.06, 0.14],
      [0.12, 0.06, 0.15],
      [0, -0.1, 0.15],
    ]) {
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.stroke();
    }
    ln(-0.28, 0.24, 0.28, 0.24);
  } else if (k === 'rocks') {
    for (const [x, y, r] of [
      [-0.15, 0.13, 0.12],
      [0.13, 0.15, 0.1],
      [0, -0.12, 0.13],
    ]) {
      g.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + 0.3,
          rr = r * (i % 2 ? 0.8 : 1);
        g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      g.closePath();
      g.fill();
    }
  } else if (k === 'net') {
    g.lineWidth = 0.035;
    for (let i = -2; i <= 2; i++) {
      ln(i * 0.12 - 0.06, -0.3, i * 0.12 + 0.06, 0.3);
      ln(-0.3, i * 0.12 - 0.04, 0.3, i * 0.12 + 0.04);
    }
  } else if (k === 'boulder') {
    g.beginPath();
    g.arc(0.06, 0, 0.2, 0, TAU);
    g.stroke();
    for (const y of [-0.12, 0, 0.12]) ln(-0.32, y, -0.18, y);
  } else if (k === 'rune') {
    g.beginPath();
    g.arc(0, 0, 0.28, 0, TAU);
    g.stroke();
    g.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i * 2 * TAU) / 5;
      g.lineTo(Math.cos(a) * 0.24, Math.sin(a) * 0.24);
    }
    g.closePath();
    g.stroke();
  }
  g.restore();
}
export function fxPuff(g, x, y, r, a, col) {
  if (a <= 0.003 || r <= 0) return;
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, `rgba(${col},${a})`);
  gr.addColorStop(1, `rgba(${col},0)`);
  g.fillStyle = gr;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
}
/* ---------- Trap & puzzle stamps ---------- */
export const TP = 'Traps & puzzles';
// channel kerb for sewers and canals (wall tool): low dressed stone edging
export const WALLS5 = {
  kerb: {
    name: 'Channel kerb',
    h: 0.22,
    jf: '#8f8a80',
    js: '#2f2c28',
    jdraw() {},
    draw(g) {
      const e = WE(0.6);
      wBody(g, e, 0.22, '#8f8a80', '#2f2c28', 0.04);
      for (const x of artVars.JL ? jTicks(e, 0.4, 0) : [-0.4, 0, 0.4])
        L(g, x, -0.11, x, 0.11, 'rgba(40,30,20,.5)', 0.015);
      L(g, -e, -0.07, e, -0.07, 'rgba(255,255,255,.2)', 0.02);
      if (artVars.VAR === 1)
        for (let i = 0; i < 4; i++)
          blob(g, (hx(i, 1870) - 0.5) * 0.9, (hx(i, 1871) - 0.5) * 0.15, 0.04, 1872 + i, 'rgba(110,140,50,.8)');
      if (artVars.VAR === 2) {
        L(g, -0.1, -0.11, 0.05, 0.11, 'rgba(20,16,12,.7)', 0.015);
      }
    },
  },
};
export const RECAT = {
  tree: 'Trees & plants',
  pine: 'Trees & plants',
  bush: 'Trees & plants',
  log: 'Trees & plants',
  mushrooms: 'Trees & plants',
  rock: 'Rocks & caves',
  campfire: 'Travel & camp',
  door: 'Walls & doors',
};
// extra details drawn on top for particular variants
export const EXTRA = {
  barrel: (g) => {
    if (artVars.VAR === 3) {
      C(g, 0, 0, 0.2, '#5f9cb8', '#2a4a5a', 0.015);
      L(g, -0.1, -0.03, 0.08, -0.03, 'rgba(255,255,255,.6)', 0.012);
    }
    if (artVars.VAR === 4) {
      for (const [x, y] of [
        [-0.08, -0.06],
        [0.07, -0.08],
        [0, 0.06],
        [0.1, 0.07],
        [-0.1, 0.08],
      ])
        C(g, x, y, 0.065, '#b8453a', '#3a120a', 0.012);
    }
  },
  crate: (g) => {
    if (artVars.VAR === 1) L(g, -0.32, 0.32, 0.32, -0.32, 'rgba(67,41,15,.75)', 0.05);
    if (artVars.VAR === 2) {
      RR(g, -0.32, -0.32, 0.64, 0.64, 0.02, '#d8c27a', '#43290f', 0.02);
      for (let i = 0; i < 9; i++)
        L(
          g,
          -0.28 + hx(i, 1) * 0.5,
          -0.28 + hx(i, 2) * 0.5,
          -0.2 + hx(i, 3) * 0.45,
          -0.2 + hx(i, 4) * 0.45,
          'rgba(120,90,30,.6)',
          0.012,
        );
    }
    if (artVars.VAR === 3) RR(g, -0.22, -0.24, 0.44, 0.44, 0.03, '#b58a52', '#43290f', 0.035);
  },
  chest: (g) => {
    if (artVars.VAR === 2) {
      RR(g, -0.4, -0.44, 0.8, 0.16, 0.04, '#6a3c1a', '#2a1708', 0.03);
      for (let i = 0; i < 14; i++)
        C(g, -0.3 + hx(i, 5) * 0.6, -0.22 + hx(i, 6) * 0.38, 0.045, '#e0bc4a', '#7a5a12', 0.01);
    }
  },
  table: (g) => {
    if (artVars.VAR === 1) RR(g, -0.3, -0.42, 0.6, 0.84, 0.02, '#9c3a3e', '#4a1519', 0.02);
    if (artVars.VAR === 2) {
      for (const x of [-0.55, 0, 0.55]) C(g, x, -0.12, 0.13, '#e8e2d0', '#6a5a45', 0.018);
      C(g, 0.25, 0.18, 0.07, '#8a5a32', '#2c1a09', 0.015);
    }
  },
  rug: (g) => {
    if (artVars.VAR === 1) {
      for (const y of [-0.95, 0.95]) C(g, 0, y, 0.22, '#d2a54c', '#6a4a1a', 0.02);
    }
    if (artVars.VAR === 2) {
      for (let y = -1.1; y < 1.2; y += 0.3) L(g, -0.7, y, 0.7, y, 'rgba(210,165,76,.7)', 0.03);
    }
  },
  bed: (g) => {
    if (artVars.VAR === 2) RR(g, -0.4, -0.2, 0.8, 0.12, 0.03, '#e8e2d0');
  },
};

/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  Object.assign(STAMPS, {
    trap: {
      name: 'Trap trigger (DM only)',
      cat: TP,
      dm: 1,
      w: 1,
      h: 1,
      sh: 'none',
      noOutline: 1,
      noGen: 1,
      nv: TRAP_KINDS.length,
      vn: TRAP_KINDS.map((k) => k.name),
      draw(g) {
        fixed(() => {
          g.fillStyle = 'rgba(205,40,30,.28)';
          g.strokeStyle = '#d8382a';
          g.lineWidth = 0.04;
          g.setLineDash([0.11, 0.07]);
          g.beginPath();
          g.roundRect(-0.46, -0.46, 0.92, 0.92, 0.1);
          g.fill();
          g.stroke();
          g.setLineDash([]);
          trapIcon(g, TRAP_KINDS[artVars.VAR % TRAP_KINDS.length].k, '#8a1a12');
        });
      },
    },
    caveentry: {
      name: 'Cave entrance (DM only)',
      cat: 'Dungeon',
      dm: 1,
      w: 1,
      h: 0.4,
      snap: 'edge',
      sh: 'none',
      noOutline: 1,
      noGen: 1,
      nv: 5,
      vlab: 'Cave entrance · ',
      vn: ['1 square wide', '2 squares wide', '3 squares wide', '4 squares wide', '5 squares wide'],
      draw(g) {
        fixed(() => {
          const n = (artVars.VAR % 5) + 1;
          g.fillStyle = '#1a1410';
          g.beginPath();
          g.moveTo(-0.42, 0.16);
          g.quadraticCurveTo(-0.42, -0.44, 0, -0.44);
          g.quadraticCurveTo(0.42, -0.44, 0.42, 0.16);
          g.closePath();
          g.fill();
          g.strokeStyle = '#6a5640';
          g.lineWidth = 0.04;
          g.stroke();
          g.strokeStyle = '#e8a840';
          g.lineWidth = 0.07;
          g.setLineDash([0.1, 0.06]);
          g.beginPath();
          g.moveTo(-0.47, 0.16);
          g.lineTo(0.47, 0.16);
          g.stroke();
          g.setLineDash([]);
          g.fillStyle = '#e8a840';
          for (let i = 0; i < n; i++) {
            g.beginPath();
            g.arc((i - (n - 1) / 2) * 0.16, 0.36, 0.05, 0, TAU);
            g.fill();
          }
        });
      },
    },
    partystart: {
      name: 'Party start (DM only)',
      cat: 'Dungeon',
      dm: 1,
      w: 1,
      h: 1,
      sh: 'none',
      noOutline: 1,
      noGen: 1,
      nv: 1,
      draw(g) {
        fixed(() => {
          g.fillStyle = 'rgba(40,170,80,.3)';
          g.strokeStyle = '#2f9e55';
          g.lineWidth = 0.04;
          g.setLineDash([0.11, 0.07]);
          g.beginPath();
          g.arc(0, 0, 0.46, 0, TAU);
          g.fill();
          g.stroke();
          g.setLineDash([]);
          g.save();
          g.scale(1.2, 1.2);
          g.strokeStyle = g.fillStyle = '#1d6b37';
          g.lineWidth = 0.05;
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(-0.12, 0.28);
          g.lineTo(-0.12, -0.28);
          g.stroke();
          g.beginPath();
          g.moveTo(-0.1, -0.28);
          g.lineTo(0.24, -0.17);
          g.lineTo(-0.1, -0.05);
          g.closePath();
          g.fill();
          g.restore();
        });
      },
    },
    pressureplate: {
      name: 'Pressure plate',
      cat: TP,
      decal: 1,
      nojit: 1,
      w: 0.9,
      h: 0.9,
      nv: 5,
      noGen: 1,
      vn: ['Hidden stone plate', 'Cracked stone plate', 'Iron plate', 'Rune plate', 'Wooden pad'],
      draw(g) {
        fixed(() => {
          const v = artVars.VAR;
          if (v === 2) {
            RR(g, -0.38, -0.38, 0.76, 0.76, 0.05, '#5d6066', '#1f2023', 0.035);
            for (const [x, y] of [
              [-0.29, -0.29],
              [0.29, -0.29],
              [0.29, 0.29],
              [-0.29, 0.29],
            ])
              C(g, x, y, 0.035, '#8c9096', '#1f2023', 0.012);
            L(g, -0.2, 0, 0.2, 0, 'rgba(20,20,24,.55)', 0.02);
            L(g, 0, -0.2, 0, 0.2, 'rgba(20,20,24,.55)', 0.02);
            return;
          }
          if (v === 4) {
            RR(g, -0.38, -0.34, 0.76, 0.68, 0.04, '#6b4a2b', '#24150a', 0.03);
            for (const y of [-0.11, 0.11]) L(g, -0.37, y, 0.37, y, 'rgba(36,21,10,.6)', 0.018);
            for (const x of [-0.3, 0.3]) C(g, x, 0, 0.025, '#2a2a2c');
            return;
          }
          g.fillStyle = 'rgba(150,142,128,.3)';
          g.fillRect(-0.36, -0.36, 0.72, 0.72);
          L(g, -0.36, -0.36, 0.36, -0.36, 'rgba(255,248,230,.34)', 0.03);
          L(g, -0.36, -0.36, -0.36, 0.36, 'rgba(255,248,230,.34)', 0.03);
          L(g, 0.37, -0.34, 0.37, 0.37, 'rgba(15,10,6,.55)', 0.035);
          L(g, -0.34, 0.37, 0.37, 0.37, 'rgba(15,10,6,.55)', 0.035);
          if (v === 1) {
            L(g, -0.22, -0.36, -0.04, -0.06, 'rgba(20,14,8,.6)', 0.02);
            L(g, -0.04, -0.06, 0.16, 0.07, 'rgba(20,14,8,.6)', 0.018);
            L(g, -0.04, -0.06, -0.12, 0.2, 'rgba(20,14,8,.5)', 0.015);
          }
          if (v === 3) {
            C(g, 0, 0, 0.24, null, 'rgba(45,30,18,.55)', 0.02);
            for (let i = 0; i < 6; i++) {
              const a = (i / 6) * TAU;
              L(
                g,
                Math.cos(a) * 0.08,
                Math.sin(a) * 0.08,
                Math.cos(a) * 0.18,
                Math.sin(a) * 0.18,
                'rgba(45,30,18,.55)',
                0.018,
              );
            }
            C(g, 0, 0, 0.05, 'rgba(45,30,18,.45)');
          }
        });
      },
    },
    darttrap: {
      name: 'Dart holes (wall)',
      cat: TP,
      hug: 1,
      w: 1,
      h: 0.5,
      sh: 'none',
      nv: 3,
      noGen: 1,
      vn: ['Three holes', 'Five holes', 'Darts showing'],
      draw(g) {
        fixed(() => {
          RR(g, -0.44, -0.25, 0.88, 0.1, 0.02, '#77726a', '#2a2724', 0.018);
          const n = artVars.VAR === 1 ? 5 : 3;
          for (let i = 0; i < n; i++) {
            const x = -0.3 + (0.6 * i) / (n - 1);
            C(g, x, -0.2, 0.022, '#0d0b0a');
            if (artVars.VAR === 2) {
              P(
                g,
                [
                  [x - 0.018, -0.17],
                  [x + 0.018, -0.17],
                  [x, -0.1],
                ],
                '#c8ccd2',
                '#2a2a2e',
                0.008,
              );
            }
          }
        });
      },
    },
    bladeslot: {
      name: 'Blade slot (floor)',
      cat: TP,
      decal: 1,
      nojit: 1,
      w: 3,
      h: 0.5,
      nv: 3,
      noGen: 1,
      vn: ['Slot', 'Blade glinting', 'Rusty and bloodied'],
      draw(g) {
        fixed(() => {
          RR(g, -1.45, -0.075, 2.9, 0.15, 0.06, '#0b0a09', '#3e3a35', 0.03);
          L(g, -1.4, -0.1, 1.4, -0.1, 'rgba(160,160,165,.5)', 0.015);
          L(g, -1.4, 0.1, 1.4, 0.1, 'rgba(20,16,12,.5)', 0.015);
          if (artVars.VAR === 1) L(g, -0.5, 0, 0.45, 0, '#cfd3d9', 0.03);
          if (artVars.VAR === 2) {
            for (let i = 0; i < 5; i++)
              blob(
                g,
                -1.2 + i * 0.6 + hx(i, 1601) * 0.2,
                (hx(i, 1602) - 0.5) * 0.2,
                0.05 + hx(i, 1603) * 0.05,
                1604 + i,
                i % 2 ? 'rgba(110,60,30,.55)' : 'rgba(120,20,15,.55)',
              );
          }
        });
      },
    },
    firevent: {
      name: 'Floor vent',
      cat: TP,
      w: 0.8,
      h: 0.8,
      sh: 'none',
      nv: 3,
      noGen: 1,
      vn: ['Scorched vent', 'Glowing vent', 'Gas vent'],
      light: { r: 1.4, c: '255,120,40', off: [0, 2] },
      draw(g) {
        fixed(() => {
          const gr = g.createRadialGradient(0, 0, 0.1, 0, 0, 0.4);
          gr.addColorStop(0, artVars.VAR === 2 ? 'rgba(70,110,30,.55)' : 'rgba(20,12,8,.6)');
          gr.addColorStop(1, 'rgba(20,12,8,0)');
          C(g, 0, 0, 0.4, gr);
          if (artVars.VAR === 1) glowC(g, 0.35, 0.5, '255,120,40');
          C(g, 0, 0, 0.2, '#2c2a28', '#0f0e0d', 0.03);
          for (const x of [-0.1, 0, 0.1]) L(g, x, -0.16, x, 0.16, artVars.VAR === 1 ? '#ff9a40' : '#0b0a09', 0.035);
        });
      },
    },
    runetile: {
      name: 'Rune tile',
      cat: TP,
      decal: 1,
      nojit: 1,
      w: 0.9,
      h: 0.9,
      nv: 6,
      noGen: 1,
      vn: ['Sun', 'Moon', 'Star', 'Eye', 'Skull', 'Flame'],
      draw(g) {
        fixed(() => {
          RR(g, -0.42, -0.42, 0.84, 0.84, 0.04, 'rgba(128,120,108,.5)', 'rgba(30,22,14,.6)', 0.025);
          const c = 'rgba(214,178,105,.9)',
            w = 0.035;
          g.save();
          if (artVars.VAR === 0) {
            C(g, 0, 0, 0.12, null, c, w);
            for (let i = 0; i < 8; i++) {
              const a = (i / 8) * TAU;
              L(g, Math.cos(a) * 0.18, Math.sin(a) * 0.18, Math.cos(a) * 0.28, Math.sin(a) * 0.28, c, w);
            }
          } else if (artVars.VAR === 1) {
            g.beginPath();
            g.arc(0, 0, 0.24, Math.PI * 0.3, Math.PI * 1.7);
            g.arc(0.1, 0, 0.2, Math.PI * 1.62, Math.PI * 0.38, true);
            g.closePath();
            g.strokeStyle = c;
            g.lineWidth = w;
            g.stroke();
          } else if (artVars.VAR === 2) {
            const p = [];
            for (let i = 0; i < 5; i++) {
              const a = -Math.PI / 2 + (i * 2 * TAU) / 5;
              p.push([Math.cos(a) * 0.27, Math.sin(a) * 0.27]);
            }
            g.beginPath();
            p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
            g.closePath();
            g.strokeStyle = c;
            g.lineWidth = w;
            g.stroke();
          } else if (artVars.VAR === 3) {
            g.beginPath();
            g.moveTo(-0.28, 0);
            g.quadraticCurveTo(0, -0.24, 0.28, 0);
            g.quadraticCurveTo(0, 0.24, -0.28, 0);
            g.strokeStyle = c;
            g.lineWidth = w;
            g.stroke();
            C(g, 0, 0, 0.07, c);
          } else if (artVars.VAR === 4) {
            C(g, 0, -0.04, 0.17, null, c, w);
            C(g, -0.06, -0.05, 0.04, c);
            C(g, 0.06, -0.05, 0.04, c);
            L(g, -0.08, 0.16, 0.08, 0.16, c, w);
            for (const x of [-0.04, 0, 0.04]) L(g, x, 0.12, x, 0.2, c, 0.02);
          } else {
            g.beginPath();
            g.moveTo(0, -0.27);
            g.quadraticCurveTo(0.2, -0.05, 0.14, 0.1);
            g.quadraticCurveTo(0.08, 0.24, 0, 0.24);
            g.quadraticCurveTo(-0.08, 0.24, -0.14, 0.1);
            g.quadraticCurveTo(-0.2, -0.05, 0, -0.27);
            g.strokeStyle = c;
            g.lineWidth = w;
            g.stroke();
          }
          g.restore();
        });
      },
    },
    pedestal: {
      name: 'Puzzle pedestal',
      cat: TP,
      w: 0.8,
      h: 0.8,
      nv: 5,
      noGen: 1,
      vn: ['Empty', 'Glowing orb', 'Gem', 'Open tome', 'Broken'],
      light: { r: 1.8, c: '140,200,255', off: [0, 2, 3, 4] },
      draw(g) {
        fixed(() => {
          if (artVars.VAR === 4) {
            P(
              g,
              [
                [-0.3, -0.3],
                [0.22, -0.32],
                [0.32, 0.1],
                [0.05, 0.3],
                [-0.32, 0.22],
              ],
              '#8a857c',
              '#2a2724',
              0.03,
            );
            L(g, -0.1, -0.25, 0.1, 0.2, 'rgba(30,24,20,.6)', 0.02);
            return;
          }
          RR(g, -0.34, -0.34, 0.68, 0.68, 0.06, '#8f8a80', '#2a2724', 0.03);
          RR(g, -0.25, -0.25, 0.5, 0.5, 0.04, '#a39e93', '#3a3632', 0.02);
          if (artVars.VAR === 1) {
            glowC(g, 0.45, 0.5, '140,200,255');
            C(g, 0, 0, 0.13, '#9fd4ff', '#1d3a55', 0.02);
            C(g, -0.04, -0.04, 0.04, '#f0fbff');
          }
          if (artVars.VAR === 2) {
            P(
              g,
              [
                [0, -0.14],
                [0.12, -0.03],
                [0, 0.14],
                [-0.12, -0.03],
              ],
              '#c8302a',
              '#3a0c0a',
              0.018,
            );
            L(g, -0.12, -0.03, 0.12, -0.03, 'rgba(255,200,200,.6)', 0.01);
          }
          if (artVars.VAR === 3) {
            RR(g, -0.2, -0.13, 0.4, 0.26, 0.02, '#e8dcc0', '#4a3a22', 0.015);
            L(g, 0, -0.13, 0, 0.13, '#4a3a22', 0.012);
            for (const y of [-0.06, 0, 0.06]) {
              L(g, -0.16, y, -0.04, y, 'rgba(60,40,20,.5)', 0.01);
              L(g, 0.04, y, 0.16, y, 'rgba(60,40,20,.5)', 0.01);
            }
          }
        });
      },
    },
  });
  for (const k of ['spikes', 'trapdoor', 'lever']) if (STAMPS[k]) STAMPS[k].cat = TP;
  for (const k in WALLS5)
    STAMPS[k] = Object.assign(
      { cat: 'Walls & doors', w: 1, snap: 'half', wall: 1, sh: 'rect', noGen: 1, nv: 3 },
      WALLS5[k],
    );
  /* v28: level connectors. Stairs down, stairs up, trapdoor, ladder and spiral stairs carry "to" (the level they lead to). */
  Object.assign(STAMPS, {
    stairsup: {
      name: 'Stairs up',
      cat: 'Dungeon',
      w: 1,
      h: 1,
      sh: 'none',
      draw(g) {
        for (let i = 0; i < 6; i++) {
          const t = i / 5,
            c = `rgb(${(78 + t * 72) | 0},${(74 + t * 71) | 0},${(68 + t * 69) | 0})`;
          g.fillStyle = c;
          g.fillRect(-0.45, -0.5 + i / 6, 0.9, 1 / 6 + 0.002);
          L(g, -0.45, -0.5 + (i + 1) / 6, 0.45, -0.5 + (i + 1) / 6, 'rgba(0,0,0,.4)', 0.02);
        }
        RR(g, -0.5, -0.5, 0.07, 1, 0.02, '#4d4a45');
        RR(g, 0.43, -0.5, 0.07, 1, 0.02, '#4d4a45');
        L(g, -0.12, 0.3, 0, 0.4, 'rgba(255,248,230,.5)', 0.025);
        L(g, 0, 0.4, 0.12, 0.3, 'rgba(255,248,230,.5)', 0.025);
      },
    },
    ladder: {
      name: 'Ladder',
      cat: 'Dungeon',
      w: 1,
      h: 1,
      draw(g) {
        RR(g, -0.34, -0.47, 0.68, 0.94, 0.05, 'rgba(12,9,7,.6)');
        for (const x of [-0.25, 0.25]) RR(g, x - 0.045, -0.5, 0.09, 1, 0.03, '#8a6238', '#2a1a0c', 0.02);
        for (let i = 0; i < 5; i++) {
          const y = -0.38 + i * 0.19;
          RR(g, -0.24, y - 0.03, 0.48, 0.06, 0.02, '#a07446', '#2a1a0c', 0.015);
        }
      },
    },
  });
  for (const k in STAMPS) {
    const d = STAMPS[k];
    if (d.decal) {
      d.noOutline = 1;
      d.sh = 'none';
      d.noGen = 1;
    }
  }
  for (const k of ['bookshelf', 'wardrobe', 'pantryshelf', 'weaponrack', 'fireplace', 'stove'])
    if (STAMPS[k]) STAMPS[k].hug = 1;
  for (const k of [
    'deck',
    'jetty',
    'bridge',
    'ropebridge',
    'stonebridge',
    'rails',
    'stairs',
    'stairsup',
    'ladder',
    'spiralstairs',
    'rug',
    'roundrug',
    'porch',
    'roofshingle',
    'roofthatch',
    'trail',
    'vegpatch',
    'washingline',
    'croprow',
    'steppingstones',
    'pavers',
    'edging',
    'handcart',
    'farmcart',
    'trough',
  ])
    if (STAMPS[k]) STAMPS[k].nojit = 1;
  for (const k in RECAT) STAMPS[k].cat = RECAT[k];
  // seasons: every plant follows the map's season; evergreens keep their colour (and get snow in winter); grasses go straw-coloured, not red
  for (const k in STAMPS) if (STAMPS[k].cat === 'Trees & plants') STAMPS[k].seasonal = 1;
  for (const k of ['pine', 'firtree', 'palm']) STAMPS[k].ever = 1;
  for (const k of [
    'tallgrass',
    'grassclump',
    'pampas',
    'wildgrass',
    'reeds',
    'reedbed',
    'cattails',
    'clover',
    'trail',
    'lilypads',
  ])
    Object.assign(STAMPS[k], { grassy: 1, seasonal: 1 });
  STAMPS.campfire.light = { r: 3, c: '255,170,80' };
  for (const k in STAMPS) STAMPS[k].nv = STAMPS[k].nv || 3;
  Object.assign(STAMPS.barrel, { nv: 5 });
  for (const k of ['table', 'chest', 'desk', 'bookshelf', 'wardrobe', 'tree', 'bigtree', 'darktree', 'bush'])
    STAMPS[k].nv = Math.max(STAMPS[k].nv, 5);
  Object.assign(STAMPS.crate, { nv: 4 });
  Object.assign(STAMPS.tree, { nv: 5 });
  Object.assign(STAMPS.bush, { nv: 5 });
  Object.assign(STAMPS.rock, { nv: 4 });
  Object.assign(STAMPS.boulders, { nv: 4 });
  for (const k of ['cobweb', 'blood', 'magiccircle', 'reeds', 'rails', 'grate']) STAMPS[k].noOutline = 1;
}
