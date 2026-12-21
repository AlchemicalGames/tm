// Transition grounds (patchy grass, stony dirt and so on), the meeting-point textures and the ground layer order.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import { newCanvas } from '../../core/canvas.js';
import { TAU, TEX_PX, TINK, hatchClusters, mulberry, speckle, watercolorize, wrap } from './texture-kit.js';
import { TERRAIN } from './grounds.js';
import { crackNet } from './grounds-paths-water.js';
import { hash2 } from '../../stamps/kit/tables.js';

/* ---------- v18: transition textures. Each sits in two blend families (see FAMS), so it fades into both neighbours ---------- */
export function blobMask(R, S, n, r0, r1, per) {
  const c = newCanvas();
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  for (let i = 0; i < n; i++) {
    const x = R() * S,
      y = R() * S,
      k = per || 5;
    for (let j = 0; j < k; j++) {
      const a = R() * TAU,
        d = R() * r1 * 1.1,
        r = r0 + R() * (r1 - r0) * (1 - (j / k) * 0.5),
        X0 = x + Math.cos(a) * d,
        Y0 = y + Math.sin(a) * d;
      wrap(S, X0, Y0, r, (X, Y) => {
        g.beginPath();
        g.arc(X, Y, r, 0, TAU);
        g.fill();
      });
    }
  }
  const o = newCanvas();
  o.width = o.height = S;
  const og = o.getContext('2d');
  og.filter = 'blur(2.5px)';
  for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) og.drawImage(c, dx, dy);
  og.filter = 'none';
  return o;
}
export function overlayTex(g, S, key, R, mask) {
  const t = newCanvas();
  t.width = t.height = S;
  const tg = t.getContext('2d');
  TERRAIN[key].gen(tg, R, S);
  tg.globalCompositeOperation = 'destination-in';
  tg.drawImage(mask, 0, 0);
  g.drawImage(t, 0, 0);
}
export function tuftsTex(g, R, S, n, cols) {
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = R() * S,
      y = R() * S,
      c = cols[(R() * cols.length) | 0],
      sd = (R() * 1e4) | 0;
    wrap(S, x, y, 16, (X, Y) => {
      for (let k = 0; k < 4; k++) {
        const a = -Math.PI / 2 + (k - 1.5) * 0.38 + (hash2(sd, k) - 0.5) * 0.3,
          l = 6 + hash2(sd, k + 9) * 7;
        g.strokeStyle = TINK + '.6)';
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(X, Y);
        g.lineTo(X + Math.cos(a) * l, Y + Math.sin(a) * l);
        g.stroke();
        g.strokeStyle = c;
        g.lineWidth = 1.6;
        g.stroke();
      }
    });
  }
}
export function rocksTex(g, R, S, n, r0, r1) {
  for (let i = 0; i < n; i++) {
    const x = R() * S,
      y = R() * S,
      r = r0 + R() * (r1 - r0),
      m = 6 + ((R() * 3) | 0),
      a0 = R() * TAU,
      c = ['#a9a396', '#9a9488', '#b7b1a3', '#8f897d'][(R() * 4) | 0],
      sd = (R() * 1e4) | 0;
    wrap(S, x, y, r * 1.5, (X, Y) => {
      g.beginPath();
      for (let k = 0; k < m; k++) {
        const a = a0 + (k / m) * TAU,
          rr = r * (0.72 + hash2(sd, k) * 0.4);
        k
          ? g.lineTo(X + Math.cos(a) * rr, Y + Math.sin(a) * rr * 0.85)
          : g.moveTo(X + Math.cos(a) * rr, Y + Math.sin(a) * rr * 0.85);
      }
      g.closePath();
      g.save();
      g.translate(1.5, 2);
      g.fillStyle = 'rgba(40,25,30,.25)';
      g.fill();
      g.restore();
      g.fillStyle = c;
      g.fill();
      g.strokeStyle = TINK + '.85)';
      g.lineWidth = 1.5;
      g.stroke();
      g.fillStyle = 'rgba(255,250,230,.3)';
      g.beginPath();
      g.ellipse(X - r * 0.25, Y - r * 0.3, r * 0.35, r * 0.22, -0.4, 0, TAU);
      g.fill();
    });
  }
}
export const TEX = {};
export const TEX_MAKE = {};
export const tex = (k) => TEX[k] || (TEX_MAKE[k] ? (TEX[k] = TEX_MAKE[k]()) : undefined);

/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  Object.assign(TERRAIN, {
    patchy: {
      name: 'Patchy grass (dirt + grass)',
      gen(g, R, S) {
        TERRAIN.dirt.gen(g, R, S);
        overlayTex(g, S, 'grass', R, blobMask(R, S, 46, 9, 30, 5));
        tuftsTex(g, R, S, 70, ['#6f8a38', '#5f7a2e', '#86a040']);
      },
    },
    stonygrass: {
      name: 'Stony grass',
      gen(g, R, S) {
        TERRAIN.grass.gen(g, R, S);
        overlayTex(g, S, 'gravel', R, blobMask(R, S, 30, 8, 26, 5));
        rocksTex(g, R, S, 34, 4, 11);
      },
    },
    stonydirt: {
      name: 'Stony dirt',
      gen(g, R, S) {
        TERRAIN.dirt.gen(g, R, S);
        overlayTex(g, S, 'gravel', R, blobMask(R, S, 34, 8, 26, 5));
        rocksTex(g, R, S, 40, 4, 12);
      },
    },
    dunegrass: {
      name: 'Dune grass (sand + grass)',
      gen(g, R, S) {
        TERRAIN.sand.gen(g, R, S);
        overlayTex(g, S, 'grass', R, blobMask(R, S, 30, 7, 22, 4));
        tuftsTex(g, R, S, 110, ['#8f9a48', '#7a8a3a', '#a6a858']);
      },
    },
    patchysnow: {
      name: 'Patchy snow',
      gen(g, R, S) {
        TERRAIN.grass.gen(g, R, S);
        overlayTex(g, S, 'snow', R, blobMask(R, S, 40, 12, 36, 6));
      },
    },
    ice: {
      name: 'Ice (frozen floor)',
      gen(g, R, S) {
        g.fillStyle = '#8cc3d8';
        g.fillRect(0, 0, S, S);
        speckle(g, R, S, 70, ['#7ab6ce', '#a2d2e4', '#6aa8c4', '#b8e0ee'], 25, 95, 0.45);
        g.lineCap = 'round';
        for (let i = 0; i < 26; i++) {
          const x = R() * S,
            y = R() * S,
            l = 14 + R() * 30,
            lw = 2 + R() * 3;
          wrap(S, x, y, l, (X, Y) => {
            g.strokeStyle = 'rgba(255,255,255,.34)';
            g.lineWidth = lw;
            g.beginPath();
            g.moveTo(X - l, Y + l * 0.6);
            g.lineTo(X + l, Y - l * 0.6);
            g.stroke();
          });
        }
        crackNet(g, R, S, 22, 'rgba(40,90,120,.55)', 1.4, 5);
        crackNet(g, R, S, 30, 'rgba(240,252,255,.8)', 1, 3);
        speckle(g, R, S, 40, ['rgba(40,95,130,1)'], 10, 30, 0.12);
        speckle(g, R, S, 260, ['#ffffff'], 0.8, 2.2, 0.55);
      },
    },
  });
  // v28: open air on an upper level (outside the building): the level below shows through, dimmed (drawBelow)
  TERRAIN.open = {
    name: 'Open air (shows the level below)',
    raw: 1,
    gen(g, R, S) {
      g.fillStyle = '#14171d';
      g.fillRect(0, 0, S, S);
      speckle(g, R, S, 120, ['#181c23', '#101318'], 10, 40, 0.5);
    },
  };
  Object.entries(TERRAIN).forEach(([k, t], i) => {
    TEX_MAKE[k] = () => {
      const c = newCanvas();
      c.width = c.height = TEX_PX;
      t.gen(c.getContext('2d'), mulberry(1000 + i * 77), TEX_PX);
      if (!t.raw) watercolorize(c, 500 + i);
      return c;
    };
  });
  /* v18: textures for the automatic meeting-point bands (not in the palette) */
  (() => {
    const mk = (seed, fn, wc) => () => {
      const c = newCanvas();
      c.width = c.height = TEX_PX;
      fn(c.getContext('2d'), mulberry(seed), TEX_PX);
      if (wc) watercolorize(c, seed);
      return c;
    };
    TEX_MAKE.fx_crust = mk(
      8101,
      (g, R, S) => {
        TERRAIN.basalt.gen(g, R, S);
        g.fillStyle = 'rgba(14,10,14,.4)';
        g.fillRect(0, 0, S, S);
        for (const [col, lw] of [
          ['rgba(150,40,12,.5)', 9],
          ['#e0601e', 3.4],
          ['#ffc060', 1.3],
        ])
          crackNet(g, mulberry(8102), S, 24, col, lw, 5);
      },
      false,
    );
    TEX_MAKE.fx_scorch = mk(
      8111,
      (g, R, S) => {
        g.fillStyle = '#3b2d23';
        g.fillRect(0, 0, S, S);
        speckle(g, R, S, 90, ['#2a1f18', '#4a382a', '#22180f', '#5a4430'], 20, 80, 0.5);
        speckle(g, R, S, 120, ['#8a8580', '#6e6a66'], 2, 7, 0.3);
        hatchClusters(g, R, S, 30, 'rgba(15,8,4,.45)');
        speckle(g, R, S, 220, ['#ff8a30', '#ffc060', '#e0501c'], 0.8, 2, 0.75);
      },
      true,
    );
    TEX_MAKE.fx_ice = mk(
      8121,
      (g, R, S) => {
        g.fillStyle = '#cfe6ee';
        g.fillRect(0, 0, S, S);
        speckle(g, R, S, 80, ['#bfdde8', '#dff0f6', '#b4d6e4', '#ecf7fb'], 20, 90, 0.45);
        crackNet(g, R, S, 30, 'rgba(70,120,145,.6)', 1.5, 5);
        crackNet(g, R, S, 40, 'rgba(255,255,255,.75)', 1.1, 3);
        speckle(g, R, S, 300, ['#ffffff'], 0.8, 2, 0.5);
      },
      false,
    );
    TEX_MAKE.fx_grime = mk(
      8131,
      (g, R, S) => {
        g.fillStyle = '#5e6a2c';
        g.fillRect(0, 0, S, S);
        speckle(g, R, S, 90, ['#4e5a24', '#6e7a36', '#3e4a1c', '#7a8440'], 20, 90, 0.5);
        speckle(g, R, S, 260, ['#2e3612', '#8a9450'], 1, 4, 0.5);
      },
      true,
    );
    TEX_MAKE.fx_weeds = mk(
      8141,
      (g, R, S) => {
        speckle(g, R, S, 130, ['rgba(90,120,40,1)', 'rgba(110,140,52,1)'], 6, 16, 0.6);
        speckle(g, R, S, 500, ['#5a7a2a', '#6a8a34', '#4a6a24'], 1.5, 5, 0.85);
        g.save();
        g.scale(1.7, 1.7);
        tuftsTex(g, R, S / 1.7, 120, ['#5f7a2e', '#6f8a38', '#4f6a28', '#7a9a40']);
        g.restore();
      },
      false,
    );
    TEX_MAKE.fx_pebbles = mk(
      8151,
      (g, R, S) => {
        rocksTex(g, R, S, 50, 10, 18);
        rocksTex(g, R, S, 70, 4, 8);
      },
      false,
    );
  })();
  // layer order (later = painted on top) and palette order: new grasses sit with grass, the bank sits under water
  for (const k of [
    'grass',
    'lush',
    'meadow',
    'patchy',
    'stonygrass',
    'dunegrass',
    'tilled',
    'cropfield',
    'wheatfield',
    'dirt',
    'dirtdark',
    'dirtred',
    'dirtgrey',
    'cracked',
    'stonydirt',
    'sand',
    'pathsand',
    'shore',
    'sunken',
    'shallows',
    'water',
    'deepwater',
    'abyss',
    'flagstone',
    'mossflag',
    'dtiles',
    'cobble',
    'setts',
    'stonepath',
    'brick',
    'wood',
    'cave',
    'damp',
    'scree',
    'fungus',
    'pool',
    'sludge',
    'volcanic',
    'basalt',
    'lavacracks',
    'lava',
    'gravel',
    'patchysnow',
    'snow',
    'ice',
    'forest',
    'marble',
    'mud',
    'void',
    'solid',
    'open',
  ]) {
    const v = TERRAIN[k];
    delete TERRAIN[k];
    TERRAIN[k] = v;
  }
}
