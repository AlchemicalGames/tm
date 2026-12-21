// Stamp art: the variant extras (wear, clutter, moss, blossom) and the passes that set flags on every stamp so far.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import { artVars } from '../kit/art-vars.js';
import { TAU } from '../../terrain/art/texture-kit.js';
import { C, INK, L, P, RR, book, candle, mute } from '../kit/draw.js';
import { STAMPS, glowC, hx, rockShape } from './core-set.js';
import { crow } from './foliage-farm.js';
import { EXTRA } from './traps.js';

// Wall dressing: v1 light wear (hairline cracks, a chipped edge, a little grit at its foot), v2 heavy cracks with rubble fallen at its foot.
export const WALL_EXTRA = (g, d) => {
  const h = d.h;
  if (artVars.VAR === 1) {
    const x0 = -0.22 + hx(2, 221) * 0.12;
    L(g, x0, -h / 2 + 0.02, x0 + 0.05, -h * 0.15, 'rgba(0,0,0,.6)', 0.012);
    L(g, x0 + 0.05, -h * 0.15, x0 + 0.02, h * 0.12, 'rgba(0,0,0,.5)', 0.01);
    L(g, 0.18 + hx(4, 222) * 0.1, h / 2 - 0.02, 0.24 + hx(4, 222) * 0.1, h * 0.1, 'rgba(0,0,0,.5)', 0.011);
    const cx = 0.32 - hx(5, 223) * 0.1;
    P(
      g,
      [
        [cx - 0.06, -h / 2],
        [cx + 0.06, -h / 2],
        [cx + 0.01, -h / 2 + 0.05],
      ],
      'rgba(20,16,12,.55)',
    );
    for (let i = 0; i < 5; i++)
      C(
        g,
        0.02 + hx(i, 224) * 0.36,
        h / 2 + 0.025 + hx(i, 225) * 0.04,
        0.008 + hx(i, 226) * 0.01,
        'rgba(120,112,100,.75)',
      );
  } else if (artVars.VAR === 2) {
    L(g, -0.3 + hx(1, 204) * 0.2, -h / 2 + 0.02, -0.12, 0.0, 'rgba(0,0,0,.75)', 0.018);
    L(g, -0.12, 0, -0.02 + hx(3, 206) * 0.1, h / 2 - 0.02, 'rgba(0,0,0,.7)', 0.015);
    L(g, 0.25, -h / 2 + 0.02, 0.32, -0.02, 'rgba(0,0,0,.6)', 0.013);
    for (let i = 0; i < 5; i++)
      rockShape(
        g,
        -0.45 + hx(i, 207) * 0.9,
        (hx(i, 208) > 0.5 ? 1 : -1) * (h / 2 + 0.06 + hx(i, 209) * 0.06),
        0.035 + hx(i, 210) * 0.04,
        i + 300,
        '#9a948a',
      );
  }
};
// Furniture / containers: v1 cluttered (book, candle, cup), v2 worn (scratches, crack, chipped corner), v3+ other clutter.
export const FURN_EXTRA = (g, d) => {
  const w = d.w,
    h = d.h,
    k = Math.min(w, h);
  if (k < 0.4) return;
  if (artVars.VAR === 1) {
    book(g, -w * 0.22, -h * 0.15, 0.3, '#7a2431');
    if (k > 0.6) book(g, -w * 0.18, -h * 0.05, -0.2, '#2f4a6b');
    candle(g, w * 0.22, h * 0.12);
  } else if (artVars.VAR === 2) {
    for (let i = 0; i < 5; i++) {
      const x = (hx(i, 301) - 0.5) * w * 0.7,
        y = (hx(i, 302) - 0.5) * h * 0.7;
      L(g, x, y, x + 0.1 + hx(i, 303) * 0.1, y + (hx(i, 304) - 0.5) * 0.08, 'rgba(0,0,0,.5)', 0.01);
    }
    L(g, -w * 0.1, -h / 2 + 0.03, -w * 0.02, -h * 0.1, 'rgba(0,0,0,.6)', 0.012);
    P(
      g,
      [
        [w / 2 - 0.13, -h / 2 + 0.01],
        [w / 2 - 0.01, -h / 2 + 0.01],
        [w / 2 - 0.01, -h / 2 + 0.13],
      ],
      '#2c1a0c',
    );
  } else if (artVars.VAR === 3) {
    C(g, w * 0.18, -h * 0.12, k * 0.11, '#d8d2c2', '#5a4a3a', 0.012);
    C(g, -w * 0.2, h * 0.1, k * 0.08, '#8a5a32', '#2c1a09', 0.012);
    L(g, -w * 0.25, -h * 0.2, -w * 0.05, -h * 0.25, '#efe8dc', 0.015);
  } else if (artVars.VAR === 4) {
    for (let i = 0; i < 5; i++)
      C(g, (hx(i, 310) - 0.5) * w * 0.4, (hx(i, 311) - 0.5) * h * 0.4, 0.035, '#e0bc4a', '#7a5a12', 0.008);
  }
};
// Rocks: v1 moss, v2 split with pebbles, v3 orange lichen.
export const ROCK_EXTRA = (g, d) => {
  const w = d.w,
    h = d.h;
  if (artVars.VAR === 1) {
    for (let i = 0; i < 6; i++)
      C(
        g,
        -w * 0.18 + (hx(i, 320) - 0.5) * w * 0.35,
        -h * 0.15 + (hx(i, 321) - 0.5) * h * 0.3,
        0.04 + hx(i, 322) * 0.05,
        '#6f8a3a',
        null,
      );
  } else if (artVars.VAR === 2) {
    L(g, -w * 0.25, -h * 0.3, w * 0.05, h * 0.05, 'rgba(0,0,0,.8)', 0.02);
    L(g, w * 0.05, h * 0.05, w * 0.15, h * 0.3, 'rgba(0,0,0,.7)', 0.016);
    for (let i = 0; i < 4; i++)
      rockShape(
        g,
        w * 0.45 * (hx(i, 323) > 0.5 ? 1 : -1),
        (hx(i, 324) - 0.3) * h * 0.6,
        0.04 + hx(i, 325) * 0.03,
        i + 330,
        '#b0a99c',
      );
  } else if (artVars.VAR === 3) {
    for (let i = 0; i < 14; i++)
      C(g, (hx(i, 326) - 0.5) * w * 0.6, (hx(i, 327) - 0.5) * h * 0.6, 0.015 + hx(i, 328) * 0.02, '#c98a3a', null);
  }
};
// Trees & bushes: v3 in blossom / berries.
export const TREE_EXTRA = (g, d) => {
  if (
    !(artVars.SEASON === 'spring'
      ? artVars.VAR === 3 || artVars.STONE === 3
      : artVars.SEASON
        ? false
        : artVars.VAR === 3)
  )
    return;
  const r = Math.min(d.w, d.h) * 0.4,
    n = Math.round(r * r * 60) + 6;
  for (let i = 0; i < n; i++) {
    const a = hx(i, 340) * TAU,
      q = Math.sqrt(hx(i, 341)) * r;
    C(g, Math.cos(a) * q, Math.sin(a) * q, 0.025 + hx(i, 342) * 0.02, i % 3 ? '#e8a0b0' : '#f4ece0', null);
  }
};
// Dungeon pieces: v1 cobwebbed and dusty, v2 damaged with cracks and rust.
export const DUN_EXTRA = (g, d) => {
  const w = d.w,
    h = d.h;
  if (Math.min(w, h) < 0.4) return;
  if (artVars.VAR === 1) {
    g.save();
    g.translate(-w / 2, -h / 2);
    const c = 'rgba(240,240,240,.7)';
    for (let i = 0; i <= 4; i++) {
      const a = ((i / 4) * Math.PI) / 2;
      L(g, 0, 0, Math.cos(a) * 0.32, Math.sin(a) * 0.32, c, 0.008);
    }
    for (const r of [0.12, 0.22, 0.3]) {
      g.beginPath();
      for (let i = 0; i <= 4; i++) {
        const a = ((i / 4) * Math.PI) / 2;
        g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      g.strokeStyle = c;
      g.lineWidth = 0.008;
      g.stroke();
    }
    g.restore();
    for (let i = 0; i < 20; i++)
      C(g, (hx(i, 350) - 0.5) * w * 0.8, (hx(i, 351) - 0.5) * h * 0.8, 0.008, 'rgba(80,70,60,.5)');
  } else if (artVars.VAR === 2) {
    L(g, -w * 0.3, -h * 0.2, 0, h * 0.05, 'rgba(0,0,0,.7)', 0.015);
    L(g, 0, h * 0.05, w * 0.12, h * 0.3, 'rgba(0,0,0,.6)', 0.012);
    for (let i = 0; i < 4; i++)
      C(g, (hx(i, 352) - 0.5) * w * 0.6, (hx(i, 353) - 0.5) * h * 0.6, 0.04 + hx(i, 354) * 0.04, 'rgba(150,70,30,.45)');
  }
};
// Travel & camp: v1 loaded with sacks/crates where there's room, v2 worn and scuffed.
export const TRAVEL_EXTRA = (g, d) => {
  const w = d.w,
    h = d.h;
  if (Math.min(w, h) < 0.8) return;
  if (artVars.VAR === 1) {
    RR(g, -w * 0.2, -h * 0.15, w * 0.28, w * 0.28, 0.02, '#b58a52', '#43290f', 0.015);
    g.beginPath();
    g.ellipse(w * 0.15, h * 0.12, w * 0.16, w * 0.13, 0, 0, TAU);
    g.fillStyle = mute('#b39a6b');
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 0.015;
    g.stroke();
  } else if (artVars.VAR === 2) {
    for (let i = 0; i < 6; i++) {
      const x = (hx(i, 360) - 0.5) * w * 0.7,
        y = (hx(i, 361) - 0.5) * h * 0.7;
      L(g, x, y, x + 0.12, y + (hx(i, 362) - 0.5) * 0.1, 'rgba(0,0,0,.45)', 0.01);
    }
  }
};
export const ROCKS = [
  'rock',
  'boulders',
  'pebbles',
  'stalagmite',
  'rubble',
  'fallencolumn',
  'brokencolumn',
  'ruinblocks',
  'standingstone',
  'riverrock',
  'boulder',
  'rockcluster',
  'smallrocks',
  'flatrock',
  'jaggedrock',
];
export const TREES = [
  'tree',
  'bush',
  'willow',
  'bigtree',
  'darktree',
  'grove',
  'shrubs',
  'flowers',
  'roottree',
  'sapling',
  'leaningtree',
  'birch',
];

/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  Object.assign(EXTRA, {
    stove: (g) => {
      const pot = (x, f) => {
        C(g, x, -0.06, 0.17, '#2a2a2c', '#0c0c0d', 0.025);
        C(g, x, -0.06, 0.12, f);
        for (const [dx, dy] of [
          [-0.04, -0.03],
          [0.04, 0.02],
          [0, -0.1],
        ])
          C(g, x + dx, -0.06 + dy, 0.025, 'rgba(255,255,255,.25)');
        L(g, x + 0.17, -0.06, x + 0.3, -0.06, '#2a2a2c', 0.03);
      };
      const pan = (x) => {
        C(g, x, -0.06, 0.15, '#2a2a2c', '#0c0c0d', 0.025);
        C(g, x, -0.06, 0.1, '#3a3a3e');
        L(g, x, 0.09, x + 0.05, 0.42, '#2a2a2c', 0.035);
        C(g, x - 0.03, -0.08, 0.04, '#f2d28a', '#a08040', 0.01);
      };
      const kettle = (x) => {
        C(g, x, -0.06, 0.14, '#8a8d92', '#2a2c30', 0.025);
        L(g, x + 0.12, -0.1, x + 0.26, -0.2, '#8a8d92', 0.03);
        L(g, x - 0.09, -0.06, x + 0.09, -0.06, '#4a4d52', 0.02);
      };
      if (artVars.VAR === 1) pot(-0.58, '#8a5a2a');
      if (artVars.VAR === 2) {
        kettle(-0.58);
        pan(-0.08);
      }
      if (artVars.VAR === 3) {
        pot(-0.58, '#6a8a3a');
        pan(-0.08);
      }
    },
    jetty: (g) => {
      if (artVars.VAR === 1) {
        C(g, 0.45, 1.5, 0.18, null, '#c8b080', 0.045);
        C(g, 0.45, 1.5, 0.1, null, '#b49a6a', 0.04);
        L(g, 0.92, 1.82, 1.25, 2.1, '#c8b080', 0.025);
      }
      if (artVars.VAR === 2) {
        RR(g, -0.6, 1.2, 0.5, 0.5, 0.03, '#a3763f', '#43290f', 0.03);
        L(g, -0.56, 1.24, -0.14, 1.66, 'rgba(67,41,15,.7)', 0.03);
        C(g, 0.2, 1.5, 0.24, '#8a5a2c', '#2f1c0c', 0.035);
        C(g, 0.2, 1.5, 0.18, null, '#4b4b4b', 0.03);
      }
      if (artVars.VAR === 3) {
        L(g, 0.5, 1.7, 0.25, 0.6, '#6b4524', 0.025);
        L(g, 0.25, 0.6, 0.6, -0.4, 'rgba(230,230,230,.7)', 0.008);
        C(g, -0.4, 1.55, 0.14, '#7a7f86', '#2a2c30', 0.02);
        C(g, -0.4, 1.55, 0.09, '#5f9cb8');
      }
    },
    roofshingle: (g) => {
      if (artVars.VAR === 1) {
        RR(g, 0.35, -0.75, 0.36, 0.36, 0.02, '#7d786f', '#2c2a26', 0.03);
        RR(g, 0.42, -0.68, 0.22, 0.22, 0.02, '#1a1716');
        for (let i = 0; i < 3; i++) C(g, 0.53 + i * 0.08, -0.57 - i * 0.1, 0.06 + i * 0.02, 'rgba(200,200,210,.35)');
      }
      if (artVars.VAR === 2)
        for (let i = 0; i < 12; i++)
          C(g, (hx(i, 480) - 0.5) * 1.6, (hx(i, 481) - 0.5) * 1.6, 0.05 + hx(i, 482) * 0.06, 'rgba(95,130,50,.75)');
      if (artVars.VAR === 3) {
        P(
          g,
          [
            [-0.4, 0.2],
            [0.05, 0.15],
            [0.1, 0.55],
            [-0.35, 0.6],
          ],
          '#1a1210',
          '#24150a',
          0.02,
        );
        for (const x of [-0.3, -0.15, 0]) L(g, x, 0.18, x + 0.02, 0.58, '#6a3628', 0.03);
      }
    },
    roofthatch: (g) => {
      if (artVars.VAR === 1) {
        C(g, 0.5, -0.5, 0.2, '#7d786f', '#2c2a26', 0.03);
        C(g, 0.5, -0.5, 0.1, '#1a1716');
        C(g, 0.62, -0.66, 0.08, 'rgba(200,200,210,.35)');
      }
      if (artVars.VAR === 2)
        for (let i = 0; i < 10; i++)
          C(g, (hx(i, 483) - 0.5) * 1.6, (hx(i, 484) - 0.5) * 1.6, 0.06 + hx(i, 485) * 0.07, 'rgba(95,130,50,.7)');
      if (artVars.VAR === 3)
        for (let i = 0; i < 5; i++) {
          const x = (hx(i, 486) - 0.5) * 1.4,
            y = (hx(i, 487) - 0.5) * 1.4;
          C(g, x, y, 0.12, '#3a2a14');
          L(g, x - 0.1, y, x + 0.1, y, 'rgba(200,160,80,.5)', 0.015);
        }
    },
    porch: (g) => {
      if (artVars.VAR === 1)
        for (let i = 0; i < 10; i++)
          C(g, (hx(i, 490) - 0.5) * 2.6, (hx(i, 491) - 0.5) * 1.1, 0.06 + hx(i, 492) * 0.05, 'rgba(95,130,50,.7)');
      if (artVars.VAR === 2) {
        g.save();
        g.translate(-1.1, 0.2);
        L(g, 0, -0.6, 0, 0.3, '#8a8d92', 0.015);
        RR(g, -0.1, 0.3, 0.2, 0.2, 0.03, '#2f2f2f', '#0d0d0d', 0.015);
        C(g, 0, 0.4, 0.05, '#ffd76a');
        g.restore();
      }
      if (artVars.VAR === 3) {
        P(
          g,
          [
            [0.3, -0.75],
            [0.8, -0.75],
            [0.65, -0.2],
            [0.4, -0.3],
          ],
          '#1a1210',
          '#24150a',
          0.02,
        );
      }
    },
    woodpile: (g) => {
      if (artVars.VAR === 1) {
        C(g, 0.75, 0.25, 0.22, '#7a5532', '#2e1d0e', 0.025);
        C(g, 0.75, 0.25, 0.16, '#c8a06a');
        L(g, 0.75, 0.25, 0.4, 0.48, '#6b4524', 0.035);
        P(
          g,
          [
            [0.68, 0.16],
            [0.86, 0.2],
            [0.82, 0.32],
            [0.7, 0.3],
          ],
          '#8a8d92',
          '#2a2c30',
          0.012,
        );
      }
      if (artVars.VAR === 2) {
        P(
          g,
          [
            [-0.95, -0.45],
            [0.2, -0.45],
            [0.35, 0.42],
            [-0.95, 0.42],
          ],
          '#5f7a5a',
          '#22301f',
          0.03,
        );
        L(g, -0.9, -0.1, 0.25, -0.05, 'rgba(0,0,0,.25)', 0.015);
      }
      if (artVars.VAR === 3)
        for (let i = 0; i < 6; i++) {
          const x = -0.2 + (hx(i, 493) - 0.5) * 1.6,
            y = 0.42 + hx(i, 494) * 0.12;
          L(g, x, y, x + 0.08, y + 0.03, '#c8a06a', 0.02);
        }
    },
    standingstone: (g) => {
      if (artVars.VAR === 4) {
        glowC(g, 0.6, 0.25, '120,200,255');
        for (const [x1, y1, x2, y2] of [
          [-0.08, -0.25, 0.06, -0.25],
          [0, -0.3, 0, -0.15],
          [-0.1, -0.02, 0.08, 0.08],
          [-0.05, 0.18, 0.07, 0.15],
          [0.01, 0.18, 0.01, 0.3],
        ])
          L(g, x1, y1, x2, y2, '#9fe0ff', 0.025);
      }
    },
  });
  // deadtree extras: v1 snapped crown, v2 bracket fungi + moss, v3 crow's nest with crows
  EXTRA.deadtree = (g) => {
    if (artVars.VAR === 1) {
      P(
        g,
        [
          [-0.18, -0.05],
          [-0.08, -0.2],
          [0.02, -0.08],
          [0.12, -0.22],
          [0.2, -0.02],
          [0.1, 0.15],
          [-0.12, 0.16],
        ],
        '#c8b08a',
        '#3a2a1a',
        0.02,
      );
      for (const r of [0.06, 0.11]) C(g, 0, 0, r, null, 'rgba(90,60,30,.6)', 0.012);
    }
    if (artVars.VAR === 2) {
      for (let i = 0; i < 7; i++) {
        const a = hx(i, 620) * TAU,
          d = 0.15 + hx(i, 621) * 0.35;
        g.save();
        g.translate(Math.cos(a) * d, Math.sin(a) * d);
        g.rotate(a);
        g.beginPath();
        g.ellipse(0, 0, 0.05, 0.09, 0, 0, TAU);
        g.fillStyle = mute('#d8b878');
        g.fill();
        g.strokeStyle = INK;
        g.lineWidth = 0.01;
        g.stroke();
        g.restore();
      }
      for (let i = 0; i < 10; i++) C(g, (hx(i, 622) - 0.5) * 0.5, (hx(i, 623) - 0.5) * 0.5, 0.04, '#6f8a3a');
    }
    if (artVars.VAR === 3) {
      C(g, 0.25, -0.2, 0.16, '#6a5034', '#2a1f15', 0.02);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU;
        L(
          g,
          0.25 + Math.cos(a) * 0.08,
          -0.2 + Math.sin(a) * 0.08,
          0.25 + Math.cos(a + 0.6) * 0.17,
          -0.2 + Math.sin(a + 0.6) * 0.17,
          '#8a6a44',
          0.012,
        );
      }
      crow(g, -0.35, 0.25, 0.6);
      crow(g, 0.45, 0.3, 2.4);
    }
  };
  for (const k in STAMPS) {
    const d = STAMPS[k],
      base = d.draw,
      sp = EXTRA[k];
    let gen = null;
    if (d.wall && !['hedge', 'fence', 'ironbars', 'cliff'].includes(k)) gen = WALL_EXTRA;
    else if (ROCKS.includes(k)) gen = ROCK_EXTRA;
    else if (TREES.includes(k)) gen = TREE_EXTRA;
    else if (d.sh !== 'none' && d.cat === 'Furniture') gen = FURN_EXTRA;
    else if (d.sh !== 'none' && d.cat === 'Dungeon') gen = DUN_EXTRA;
    else if (d.cat === 'Travel & camp' && !d.light) gen = TRAVEL_EXTRA;
    if (d.noGen) gen = null;
    // dressing keeps its own colours (moss stays green, apples stay red) whatever material the variant uses
    if (sp || gen)
      d.draw = (g) => {
        base(g);
        const sv = artVars.VSTR;
        artVars.VSTR = 0;
        if (sp) sp(g);
        if (gen) gen(g, d);
        artVars.VSTR = sv;
      };
  }
  STAMPS.brazier.light = { r: 3.5, c: '255,170,80' };
}
