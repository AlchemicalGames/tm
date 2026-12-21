// Stamp art: separate flame and light stamps, animated effects and animated objects.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import { artVars } from '../kit/art-vars.js';
import { TAU } from '../../terrain/art/texture-kit.js';
import { STAMPS } from './core-set.js';
import { fxPuff } from './traps.js';
import { ANIM_STILL, flameBlob, flameFrame, flameSparks } from './animated.js';
import { V41_KEYS } from './lairs-dungeon.js';
import { hash2 } from '../kit/tables.js';

/* ===== v41: Flames & lights split into separate stamps (the old one stays for old maps, hidden from the library and converted on load) ===== */
export const WARM = ['255,110,25', '255,185,60', '255,246,205'];
export const FEL = ['40,160,40', '140,255,90', '235,255,220'];
export const ARC = ['140,50,230', '200,130,255', '250,235,255'];
export function halo41(g, x, y, r, col, a, fl) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, `rgba(${col},${a * fl})`);
  gr.addColorStop(0.45, `rgba(${col},${a * fl * 0.4})`);
  gr.addColorStop(1, `rgba(${col},0)`);
  g.fillStyle = gr;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
}
export const disc41 = (g, x, y, r, f, s, lw) => {
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  if (f) {
    g.fillStyle = f;
    g.fill();
  }
  if (s) {
    g.strokeStyle = s;
    g.lineWidth = lw || 0.02;
    g.stroke();
  }
};
export const box41 = (g, x, y, w, h, f, s, lw) => {
  g.beginPath();
  g.rect(x, y, w, h);
  if (f) {
    g.fillStyle = f;
    g.fill();
  }
  if (s) {
    g.strokeStyle = s;
    g.lineWidth = lw || 0.02;
    g.stroke();
  }
};
export function fire41(g, F, t, sd) {
  if (F.old !== undefined) {
    flameFrame(g, F.old, t, sd);
    return;
  }
  const fl = 0.86 + 0.1 * Math.sin(t / 67 + sd) + 0.06 * Math.sin(t / 29 + sd * 3),
    C3 = F.c || WARM,
    b = F.base,
    glow = F.glow || '255,150,60';
  let fx = F.fx || 0,
    fy = F.fy || 0;
  halo41(g, fx, fy, F.gr * (0.94 + 0.06 * fl), glow, b === 'embers' ? 0.3 : 0.36, fl);
  g.lineCap = 'round';
  if (b === 'walltorch') {
    box41(g, -0.12, -0.46, 0.24, 0.08, '#2a2826', '#111', 0.015);
    g.save();
    g.rotate(0);
    box41(g, -0.035, -0.4, 0.07, 0.36, '#5a3a20', '#1f1309', 0.015);
    box41(g, -0.06, -0.12, 0.12, 0.08, '#3a3836');
    g.restore();
  } else if (b === 'standing') {
    disc41(g, 0, 0, 0.2, 'rgba(0,0,0,.18)');
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      disc41(g, Math.cos(a) * 0.15, Math.sin(a) * 0.15, 0.05, '#6f6a63', 'rgba(0,0,0,.4)', 0.012);
    }
    disc41(g, 0, 0, 0.09, '#5a3a20', '#1f1309', 0.02);
    disc41(g, 0, 0, 0.06, '#2a1a0c');
  } else if (b === 'cresset') {
    disc41(g, 0, 0, 0.24, '#1e1c1a');
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      g.strokeStyle = '#4d4740';
      g.lineWidth = 0.03;
      g.beginPath();
      g.moveTo(Math.cos(a) * 0.1, Math.sin(a) * 0.1);
      g.lineTo(Math.cos(a) * 0.25, Math.sin(a) * 0.25);
      g.stroke();
    }
    disc41(g, 0, 0, 0.24, null, '#4d4740', 0.035);
    for (let i = 0; i < 8; i++) {
      const a = hash2(i, 8) * TAU,
        d = Math.sqrt(hash2(i, 9)) * 0.16,
        p = 0.5 + 0.5 * Math.sin(t / (160 + i * 23) + i);
      disc41(g, Math.cos(a) * d, Math.sin(a) * d, 0.035, `rgba(${(190 + 65 * p) | 0},${(50 + 70 * p) | 0},20,.95)`);
    }
  } else if (b === 'dropped') {
    g.save();
    g.rotate(-0.5);
    box41(g, -0.42, -0.035, 0.4, 0.07, '#5a3a20', '#1f1309', 0.015);
    box41(g, -0.06, -0.05, 0.1, 0.1, '#2a1e16');
    g.restore();
    fx = 0;
    fy = 0;
  } else if (b === 'lantern') {
    disc41(g, 0, -0.2, 0.05, null, '#2a2826', 0.02);
    box41(g, -0.13, -0.13, 0.26, 0.26, `rgba(255,200,110,${0.55 + 0.2 * fl})`, '#1c1a18', 0.04);
    g.strokeStyle = '#1c1a18';
    g.lineWidth = 0.025;
    g.beginPath();
    g.moveTo(0, -0.13);
    g.lineTo(0, 0.13);
    g.moveTo(-0.13, 0);
    g.lineTo(0.13, 0);
    g.stroke();
  } else if (b === 'oillamp') {
    g.fillStyle = '#9a5a34';
    g.strokeStyle = '#3a1a0c';
    g.lineWidth = 0.02;
    g.beginPath();
    g.ellipse(-0.06, 0, 0.17, 0.12, 0, 0, TAU);
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(0.08, -0.05);
    g.lineTo(0.22, 0);
    g.lineTo(0.08, 0.05);
    g.fill();
    g.stroke();
    disc41(g, -0.06, 0, 0.05, '#2a1a0c');
    fx = 0.2;
  } else if (b === 'cluster') {
    for (const [x, y, r] of F.pts) {
      disc41(g, x, y, r + 0.02, '#e8dcc0', '#a89c80', 0.01);
      disc41(g, x + r * 0.6, y + r * 0.4, r * 0.4, '#efe6cf');
    }
  } else if (b === 'candelabra') {
    g.strokeStyle = '#c9a33a';
    g.lineWidth = 0.035;
    for (const [x, y] of F.pts) {
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(x, y);
      g.stroke();
    }
    disc41(g, 0, 0, 0.09, '#c9a33a', '#5a4312', 0.015);
    for (const [x, y] of F.pts) {
      disc41(g, x, y, 0.06, '#d8b850', '#5a4312', 0.01);
      disc41(g, x, y, 0.04, '#f4ecd6');
    }
  } else if (b === 'skull') {
    g.fillStyle = '#e3dcc8';
    g.strokeStyle = '#4a3a26';
    g.lineWidth = 0.02;
    g.beginPath();
    g.ellipse(0, 0.04, 0.2, 0.24, 0, 0, TAU);
    g.fill();
    g.stroke();
    disc41(g, -0.08, 0.1, 0.05, '#2a2018');
    disc41(g, 0.08, 0.1, 0.05, '#2a2018');
    disc41(g, 0, -0.02, 0.07, '#efe6cf', '#a89c80', 0.01);
    g.fillStyle = 'rgba(240,232,210,.95)';
    for (const [x, y, r] of [
      [-0.1, -0.02, 0.04],
      [0.12, 0.02, 0.03],
      [0.03, 0.22, 0.035],
    ]) {
      g.beginPath();
      g.ellipse(x, y, r * 0.6, r, 0, 0, TAU);
      g.fill();
    }
    fx = 0;
    fy = -0.02;
  } else if (b === 'bonfire') {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + 0.3,
        r = 0.62 + hash2(i, 4) * 0.04;
      g.fillStyle = i % 2 ? '#6f6a63' : '#827c73';
      g.beginPath();
      g.ellipse(Math.cos(a) * r, Math.sin(a) * r, 0.11, 0.08, a, 0, TAU);
      g.fill();
    }
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU;
      g.strokeStyle = '#3c2717';
      g.lineWidth = 0.12;
      g.beginPath();
      g.moveTo(Math.cos(a) * 0.5, Math.sin(a) * 0.5);
      g.lineTo(Math.cos(a) * 0.05, Math.sin(a) * 0.05);
      g.stroke();
    }
    halo41(g, 0, 0, 0.5, '255,120,30', 0.7, fl);
  } else if (b === 'embers') {
    disc41(g, 0, 0, 0.32, '#2a2420');
    for (let i = 0; i < 18; i++) {
      const a = hash2(i, 8) * TAU,
        d = Math.sqrt(hash2(i, 9)) * 0.26,
        p = 0.5 + 0.5 * Math.sin(t / (300 + i * 37) + i * 1.7);
      disc41(
        g,
        Math.cos(a) * d,
        Math.sin(a) * d,
        0.04 + 0.015 * hash2(i, 3),
        `rgba(${(150 + 100 * p) | 0},${(30 + 60 * p) | 0},12,.95)`,
      );
    }
    for (let i = 0; i < 3; i++) {
      const a = hash2(i, 11) * TAU,
        d = 0.12;
      g.strokeStyle = '#2a1a0c';
      g.lineWidth = 0.08;
      g.beginPath();
      g.moveTo(Math.cos(a) * 0.28, Math.sin(a) * 0.28);
      g.lineTo(Math.cos(a) * d * 0.3, Math.sin(a) * d * 0.3);
      g.stroke();
    }
  } else if (b === 'firepit') {
    box41(g, -0.46, -0.46, 0.92, 0.92, '#6f6a63', '#33312d', 0.03);
    for (let i = 0; i < 8; i++) {
      box41(
        g,
        -0.46 + (i % 3) * 0.31,
        i < 3 ? -0.46 : i < 6 ? 0.31 : -0.15,
        0.28,
        0.15,
        null,
        'rgba(0,0,0,.35)',
        0.012,
      );
    }
    box41(g, -0.32, -0.32, 0.64, 0.64, '#241e1a');
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI + 0.4;
      g.strokeStyle = '#3c2717';
      g.lineWidth = 0.1;
      g.beginPath();
      g.moveTo(Math.cos(a) * 0.25, Math.sin(a) * 0.25);
      g.lineTo(-Math.cos(a) * 0.25, -Math.sin(a) * 0.25);
      g.stroke();
    }
    halo41(g, 0, 0, 0.3, '255,120,30', 0.7, fl);
  } else if (b === 'firebowl') {
    disc41(g, 0, 0, 0.4, '#8a857c', '#33312d', 0.03);
    disc41(g, 0, 0, 0.3, '#2a2420');
    for (let i = 0; i < 12; i++) {
      const a = hash2(i, 8) * TAU,
        d = Math.sqrt(hash2(i, 9)) * 0.22,
        p = 0.5 + 0.5 * Math.sin(t / (160 + i * 23) + i);
      disc41(g, Math.cos(a) * d, Math.sin(a) * d, 0.045, `rgba(${(190 + 65 * p) | 0},${(50 + 70 * p) | 0},20,.95)`);
    }
  } else if (b === 'hanging') {
    for (const [x, y] of [
      [-0.42, -0.42],
      [0.42, -0.42],
      [0.42, 0.42],
      [-0.42, 0.42],
    ]) {
      g.strokeStyle = '#2a2826';
      g.lineWidth = 0.02;
      g.setLineDash([0.03, 0.02]);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x * 0.5, y * 0.5);
      g.stroke();
      g.setLineDash([]);
    }
    disc41(g, 0, 0, 0.24, '#1e1c1a');
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      g.strokeStyle = '#3a3632';
      g.lineWidth = 0.025;
      g.beginPath();
      g.moveTo(Math.cos(a) * 0.24, Math.sin(a) * 0.24);
      g.lineTo(Math.cos(a) * 0.1, Math.sin(a) * 0.1);
      g.stroke();
    }
    disc41(g, 0, 0, 0.24, null, '#3a3632', 0.03);
  } else if (b === 'tripod') {
    g.strokeStyle = '#2a2826';
    g.lineWidth = 0.05;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.5;
      g.beginPath();
      g.moveTo(Math.cos(a) * 0.2, Math.sin(a) * 0.2);
      g.lineTo(Math.cos(a) * 0.45, Math.sin(a) * 0.45);
      g.stroke();
    }
    disc41(g, 0, 0, 0.26, '#26221f', '#4d4740', 0.04);
    for (let i = 0; i < 10; i++) {
      const a = hash2(i, 8) * TAU,
        d = Math.sqrt(hash2(i, 9)) * 0.18,
        p = 0.5 + 0.5 * Math.sin(t / (160 + i * 23) + i);
      disc41(g, Math.cos(a) * d, Math.sin(a) * d, 0.04, `rgba(${(190 + 65 * p) | 0},${(50 + 70 * p) | 0},20,.95)`);
    }
  } else if (b === 'magic') {
    g.strokeStyle = `rgba(${C3[1]},${0.35 + 0.2 * Math.sin(t / 400 + sd)})`;
    g.lineWidth = 0.02;
    g.beginPath();
    g.arc(0, 0, 0.3, 0, TAU);
    g.stroke();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + t / 2600;
      disc41(g, Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.022, `rgba(${C3[2]},.7)`);
    }
  }
  // flames
  const S = F.s;
  if (b === 'wisps') {
    for (let w = 0; w < 3; w++) {
      const ph = sd + w * 2.1,
        tt = t + w * 700;
      const x = 0.35 * Math.sin(tt / 1500 + ph) + 0.08 * Math.sin(tt / 530 + ph * 2),
        y = 0.3 * Math.sin(tt / 1900 + ph * 1.3);
      halo41(g, x, y, 0.35, F.glow, 0.3, fl);
      const gr = g.createRadialGradient(x, y, 0, x, y, S * 1.6);
      gr.addColorStop(0, `rgba(${C3[2]},1)`);
      gr.addColorStop(0.4, `rgba(${C3[1]},.85)`);
      gr.addColorStop(1, `rgba(${C3[0]},0)`);
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x, y, S * 1.6, 0, TAU);
      g.fill();
    }
    return;
  }
  if (b === 'cluster' || b === 'candelabra') {
    F.pts.forEach(([x, y], i) => flameBlob(g, x, y - 0.01, S, t + i * 230, sd + i * 3, C3, 0.7));
    return;
  }
  if (b === 'bonfire') {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU,
        r = 0.2;
      flameBlob(g, Math.cos(a) * r, Math.sin(a) * r, S * 0.75, t + i * 300, sd + i * 4, C3, 1);
    }
    flameBlob(g, 0, -0.05, S * 1.15, t + 900, sd + 9, C3, 1.2);
    flameSparks(g, 0, -0.1, 14, t, sd, '255,190,80', 0.8);
    return;
  }
  if (b === 'embers') {
    for (let i = 0; i < 3; i++) {
      const e = 0.5 + 0.5 * Math.sin(t / (450 + i * 170) + i * 2);
      if (e > 0.55)
        flameBlob(
          g,
          (hash2(i, 21) - 0.5) * 0.3,
          (hash2(i, 22) - 0.5) * 0.3,
          S * (e - 0.4),
          t + i * 300,
          sd + i,
          C3,
          0.8,
        );
    }
    flameSparks(g, 0, 0, 3, t, sd, '255,150,60', 0.4);
    return;
  }
  if (b === 'firepit' || b === 'firebowl' || b === 'tripod' || b === 'hanging' || b === 'cresset') {
    const k = b === 'cresset' || b === 'hanging' ? 0.75 : 1;
    flameBlob(g, -0.07 * k, 0.02, S * 0.8, t, sd, C3, 0.9);
    flameBlob(g, 0.08 * k, 0.03, S * 0.7, t + 500, sd + 4, C3, 0.9);
    flameBlob(g, 0, -0.05, S, t + 1100, sd + 8, C3, 1);
    flameSparks(g, 0, -0.05, 7, t, sd, '255,190,80', 0.4 * k);
    return;
  }
  flameBlob(
    g,
    fx,
    fy,
    S,
    t,
    sd,
    C3,
    b === 'lantern' || b === 'oillamp' || b === 'skull' ? 0.7 : b === 'dropped' ? 0.6 : 1,
  );
  if (b === 'magic') flameSparks(g, 0, -0.06, 5, t, sd, `${C3[2]}`, 0.3);
  else if (b !== 'lantern') flameSparks(g, fx, fy - 0.06, 3, t, sd, '255,190,80', 0.15);
}
export const FIRE41 = {
  torchfx: {
    name: 'Torches & lamps (animated)',
    fx: 'fire',
    L: [
      { n: 'Torch (from above)', old: 0, r: 2.5 },
      { n: 'Wall torch in bracket', base: 'walltorch', s: 0.17, gr: 0.85, r: 2.5, fy: 0.0 },
      { n: 'Standing torch', base: 'standing', s: 0.17, gr: 0.85, r: 2.6 },
      { n: 'Iron cresset', base: 'cresset', s: 0.18, gr: 1, r: 3 },
      { n: 'Dropped torch', base: 'dropped', s: 0.13, gr: 0.7, r: 1.8 },
      { n: 'Hanging lantern', base: 'lantern', s: 0.05, gr: 0.75, r: 2.4, glow: '255,190,100' },
      { n: 'Oil lamp', base: 'oillamp', s: 0.05, gr: 0.55, r: 1.5, glow: '255,190,110', fx: 0.2 },
      {
        n: 'Green alchemist torch',
        base: 'standing',
        s: 0.17,
        gr: 0.85,
        r: 2.4,
        c: FEL,
        glow: '120,255,120',
        lc: '140,255,140',
      },
    ],
  },
  candlefx: {
    name: 'Candles (animated)',
    fx: 'fire',
    L: [
      { n: 'Single candle', old: 1, r: 1.4 },
      {
        n: 'Candle cluster',
        base: 'cluster',
        s: 0.05,
        gr: 0.7,
        r: 1.8,
        glow: '255,190,110',
        pts: [
          [-0.12, -0.05, 0.05],
          [0.06, -0.12, 0.045],
          [0.12, 0.08, 0.055],
          [-0.04, 0.12, 0.04],
        ],
      },
      {
        n: 'Candelabra',
        base: 'candelabra',
        s: 0.05,
        gr: 0.8,
        r: 2,
        glow: '255,190,110',
        pts: [
          [0, -0.22],
          [-0.2, 0.1],
          [0.2, 0.1],
        ],
      },
      { n: 'Candle on a skull', base: 'skull', s: 0.05, gr: 0.6, r: 1.4, glow: '255,190,110' },
    ],
  },
  campfirefx: {
    name: 'Campfires & bonfires (animated)',
    fx: 'fire',
    L: [
      { n: 'Campfire', old: 2, r: 3.5 },
      { n: 'Bonfire', base: 'bonfire', s: 0.36, gr: 1.9, r: 5.5, glow: '255,140,50' },
      { n: 'Dying embers', base: 'embers', s: 0.12, gr: 0.8, r: 1.6, glow: '255,110,40' },
      { n: 'Stone fire pit', base: 'firepit', s: 0.24, gr: 1.2, r: 3.4, glow: '255,140,50' },
    ],
  },
  brazierfx: {
    name: 'Braziers & fire bowls (animated)',
    fx: 'fire',
    L: [
      { n: 'Brazier', old: 3, r: 3.5 },
      { n: 'Stone fire bowl', base: 'firebowl', s: 0.24, gr: 1.2, r: 3.5 },
      { n: 'Hanging fire basket', base: 'hanging', s: 0.18, gr: 1, r: 3 },
      { n: 'Tripod brazier', base: 'tripod', s: 0.2, gr: 1.05, r: 3.2 },
    ],
  },
  magicfx: {
    name: 'Magic flames (animated)',
    fx: 'magic',
    fxs: 'Magic & glow',
    L: [
      { n: 'Blue magic flame', old: 4, r: 2.5, lc: '120,160,255' },
      { n: 'Ghost light (wisp)', old: 5, r: 2, lc: '140,255,180' },
      { n: 'Green fel fire', base: 'magic', s: 0.19, gr: 0.9, r: 2.5, c: FEL, glow: '120,255,120', lc: '140,255,140' },
      {
        n: 'Purple arcane flame',
        base: 'magic',
        s: 0.19,
        gr: 0.9,
        r: 2.5,
        c: ARC,
        glow: '190,120,255',
        lc: '190,140,255',
      },
      {
        n: "Will-o'-wisps (three)",
        base: 'wisps',
        s: 0.09,
        gr: 0.6,
        r: 2.4,
        c: ['70,220,130', '150,255,190', '240,255,245'],
        glow: '120,255,170',
        lc: '140,255,180',
      },
    ],
  },
  flicker: {
    name: 'Firelight flicker (glow only)',
    fx: 'fire',
    L: [{ n: 'Glow only — lay over a static light', old: 6, r: 0 }],
  },
};
export const FLAME_MIG = [
  ['torchfx', 0],
  ['candlefx', 0],
  ['campfirefx', 0],
  ['brazierfx', 0],
  ['magicfx', 0],
  ['magicfx', 1],
  ['flicker', 0],
];
/* ===== Animated effects ===== */
export const fade41 = (u) => Math.max(0, Math.min(1, Math.min(u, 1 - u) * 4));
export const RIVER = [
  { n: 'Lazy stream', sp: 0.00018, k: 18, a: 0.32, foam: 4, len: 0.35 },
  { n: 'Steady river', sp: 0.00038, k: 28, a: 0.42, foam: 10, len: 0.45 },
  { n: 'Rapids', sp: 0.0008, k: 40, a: 0.55, foam: 26, len: 0.5, waves: 1 },
  { n: 'Whitewater', sp: 0.0012, k: 46, a: 0.7, foam: 60, len: 0.4, waves: 2 },
];
export function riverFrame(g, v, t, sd) {
  const P = RIVER[(v || 0) % RIVER.length],
    W = 4,
    H = 2;
  g.lineCap = 'round';
  for (let i = 0; i < P.k; i++) {
    const h = hash2(i + sd * 17, 31),
      lane = (hash2(i, sd + 3) - 0.5) * H * 0.9,
      spd = P.sp * (0.7 + h * 0.6) * (1 - (Math.abs(lane) / H) * 0.5),
      u = (((t * spd + h * 7) % 1) + 1) % 1,
      x = -W / 2 + u * W,
      a = P.a * fade41(u) * (1 - Math.pow(Math.abs(lane) / (H * 0.48), 3)),
      l = P.len * (0.6 + h * 0.8);
    if (a < 0.02) continue;
    const y = lane + 0.05 * Math.sin(x * 2.3 + i + t / 900);
    g.strokeStyle = `rgba(255,255,255,${a})`;
    g.lineWidth = 0.025 + 0.02 * h;
    g.beginPath();
    g.moveTo(x - l, y + 0.03 * Math.sin(i));
    g.quadraticCurveTo(x - l / 2, y - 0.035, x, y);
    g.stroke();
    g.strokeStyle = `rgba(20,60,80,${a * 0.35})`;
    g.lineWidth = 0.02;
    g.beginPath();
    g.moveTo(x - l * 0.9, y + 0.045);
    g.quadraticCurveTo(x - l / 2, y + 0.01, x - 0.03, y + 0.04);
    g.stroke();
  }
  for (let i = 0; i < P.foam; i++) {
    const h = hash2(i + sd * 5, 57),
      lane = (hash2(i, sd + 9) - 0.5) * H * 0.85,
      u = (((t * P.sp * 1.25 * (0.8 + h * 0.5) + h * 5) % 1) + 1) % 1,
      x = -W / 2 + u * W,
      y = lane + 0.06 * Math.sin(t / 400 + i);
    fxPuff(g, x, y, 0.04 + h * 0.06 + (P.waves ? 0.05 : 0), 0.75 * fade41(u) * (1 - Math.abs(lane) / H), '255,255,255');
  }
  if (P.waves)
    for (let i = 0; i < P.waves * 5; i++) {
      const x = -W / 2 + 0.4 + hash2(i, sd + 70) * (W - 0.8),
        y = (hash2(i, sd + 71) - 0.5) * H * 0.7,
        p = 0.5 + 0.5 * Math.sin(t / (260 + i * 40) + i);
      fxPuff(g, x, y, 0.12 + 0.06 * p, 0.35 + 0.3 * p, '255,255,255');
      g.strokeStyle = `rgba(255,255,255,${0.5 * p})`;
      g.lineWidth = 0.03;
      g.beginPath();
      g.arc(x - 0.05, y, 0.16, -1.2, 1.2);
      g.stroke();
    }
}
export function mistFrame(g, v, t, sd) {
  const W = 4,
    H = 2,
    cols = ['240,244,248', '214,230,236'];
  for (let i = 0; i < 16; i++) {
    const h = hash2(i + sd * 3, 91),
      u = (((t * 0.00005 * (0.7 + h * 0.6) + h * 3) % 1) + 1) % 1,
      x = -W / 2 + u * W,
      y = (hash2(i, sd + 4) - 0.5) * H * 0.8 + 0.1 * Math.sin(t / 2400 + i);
    fxPuff(g, x, y, 0.5 + h * 0.45, 0.16 * fade41(u), cols[i % 2]);
  }
}
export const WFS = [0.6, 0.9, 0.45];
export function sprayFrame(g, v, t, sd) {
  const wd = WFS[(v || 0) % 3];
  g.lineCap = 'round';
  for (let i = 0; i < Math.round(wd * 26); i++) {
    const h = hash2(i + sd, 113),
      x = -wd + 0.04 + h * (2 * wd - 0.08),
      per = 420 + hash2(i, 114) * 380,
      e = (((t / per + h * 4) % 1) + 1) % 1,
      y = -0.35 + e * 0.95,
      l = 0.12 + hash2(i, 115) * 0.12;
    g.strokeStyle = `rgba(255,255,255,${0.55 * Math.min(1, e * 5)})`;
    g.lineWidth = 0.018;
    g.beginPath();
    g.moveTo(x, y - l);
    g.lineTo(x + 0.004, y);
    g.stroke();
    g.strokeStyle = 'rgba(110,170,190,.35)';
    g.lineWidth = 0.012;
    g.beginPath();
    g.moveTo(x + 0.02, y - l * 0.8);
    g.lineTo(x + 0.022, y - 0.02);
    g.stroke();
  }
  for (let i = 0; i < 18; i++) {
    const h = hash2(i + sd * 3, 117),
      per = 2200 + h * 1800,
      e = (((t / per + h * 3) % 1) + 1) % 1,
      x = (h - 0.5) * 2 * wd * 1.1 + Math.sin(e * 4 + i) * 0.12,
      y = 0.62 - e * 0.55 + e * e * 0.15,
      r = (0.12 + e * 0.38) * (0.8 + wd * 0.4);
    fxPuff(g, x, y, r, 0.4 * Math.sin(Math.PI * e), '250,252,255');
  }
  for (let i = 0; i < 10; i++) {
    const h = hash2(i, 119 + sd),
      per = 700 + h * 500,
      e = (((t / per + h * 2) % 1) + 1) % 1,
      a = hash2(i, 120) * Math.PI,
      x = (h - 0.5) * 2 * wd + Math.cos(a) * e * 0.4,
      y = 0.6 - Math.sin(a) * e * 0.35 + e * e * 0.3;
    fxPuff(g, x, y, 0.03, 0.8 * (1 - e), '255,255,255');
  }
}
export const BUB = [
  { n: 'Lava', c: '255,140,40', d: '120,30,10', a: 0.85, spark: 1, rate: 900 },
  { n: 'Swamp gas', c: '140,170,70', d: '50,70,30', a: 0.7, gas: '170,210,90', rate: 1500 },
  { n: 'Cauldron / potion', c: '190,110,255', d: '70,20,110', a: 0.8, gas: '200,150,255', rate: 700 },
  { n: 'Tar', c: '40,36,34', d: '10,8,8', a: 0.95, hi: 1, rate: 1800 },
];
export function bubbleFrame(g, v, t, sd) {
  const B = BUB[(v || 0) % 4],
    n = v === 2 ? 12 : 9;
  if (v === 0 || v === 2) {
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 0.7);
    gr.addColorStop(0, `rgba(${B.c},${0.18 + 0.06 * Math.sin(t / 500 + sd)})`);
    gr.addColorStop(1, `rgba(${B.c},0)`);
    g.fillStyle = gr;
    g.beginPath();
    g.arc(0, 0, 0.7, 0, TAU);
    g.fill();
  }
  for (let i = 0; i < n; i++) {
    const h = hash2(i + sd * 11, 131),
      per = B.rate * (1 + h * 1.2),
      e = (((t / per + h * 5) % 1) + 1) % 1,
      a = hash2(i, sd + 132) * TAU,
      d = Math.sqrt(hash2(i, sd + 133)) * 0.55,
      x = Math.cos(a) * d,
      y = Math.sin(a) * d,
      rm = 0.05 + h * 0.08;
    if (e < 0.8) {
      const r = rm * Math.sqrt(e / 0.8);
      g.fillStyle = `rgba(${B.d},${B.a * 0.8})`;
      g.beginPath();
      g.arc(x, y, r * 1.15, 0, TAU);
      g.fill();
      g.fillStyle = `rgba(${B.c},${B.a})`;
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
      g.fillStyle = `rgba(255,255,255,${B.hi ? 0.55 : 0.4})`;
      g.beginPath();
      g.arc(x - r * 0.35, y - r * 0.35, r * 0.28, 0, TAU);
      g.fill();
    } else {
      const p = (e - 0.8) / 0.2;
      g.strokeStyle = `rgba(${B.c},${(1 - p) * 0.8})`;
      g.lineWidth = 0.015;
      g.beginPath();
      g.arc(x, y, rm * (1 + p * 1.4), 0, TAU);
      g.stroke();
      if (B.spark)
        for (let k = 0; k < 5; k++) {
          const ang = (k / 5) * TAU + h * 3;
          fxPuff(g, x + Math.cos(ang) * p * 0.25, y + Math.sin(ang) * p * 0.25 - p * 0.15, 0.025, 1 - p, '255,210,90');
        }
      if (B.gas) fxPuff(g, x, y - p * 0.3, 0.08 + p * 0.2, 0.35 * (1 - p), B.gas);
    }
  }
}
export const PORT = [
  { n: 'Purple vortex', c: '150,80,240', m: '220,190,255' },
  { n: 'Blue vortex', c: '70,130,255', m: '190,220,255' },
  { n: 'Green fel vortex', c: '60,200,80', m: '200,255,190' },
  { n: 'Red infernal vortex', c: '230,60,30', m: '255,200,150' },
  { n: 'Pulsing runes', c: '255,200,90', m: '255,240,200', runes: 1 },
  { n: 'Pulsing runes (blue)', c: '110,210,255', m: '220,245,255', runes: 1 },
];

/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  for (const k in FIRE41) {
    const D = FIRE41[k],
      Ls = D.L;
    V41_KEYS.push(k);
    STAMPS[k] = {
      name: D.name,
      cat: 'Dungeon',
      w: 1,
      h: 1,
      sh: 'none',
      noOutline: true,
      noGen: 1,
      anim: 1,
      fx: D.fx,
      fxs: D.fxs || 'Fire & light',
      nv: Ls.length,
      vn: Ls.map((f) => f.n),
      af: (g, v, t, sd) => fire41(g, Ls[(v || 0) % Ls.length], t, sd),
      light: {
        r: 2.5,
        c: '255,170,80',
        cv: Ls.map((f) => f.lc || '255,170,80'),
        rv: Ls.map((f) => f.r),
        off: Ls.map((f, i) => (f.r ? -1 : i)).filter((i) => i >= 0),
      },
      draw(g) {
        fire41(g, Ls[artVars.VAR % Ls.length], ANIM_STILL, 0);
      },
    };
  }
  STAMPS.flames.legacy = 1;
  STAMPS.steam.fxs = 'Smoke, steam & fog';
  STAMPS.ripples.fxs = STAMPS.tide.fxs = 'Water';
}
