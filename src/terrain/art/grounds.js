// The ground table: every ground (terrain) with its name and the function that paints its texture.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import './texture-kit.js'; // load order: this file's code runs after the one before it, as in v63
import { TAU, TINK, gridTiles, hatchClusters, scratches, speckle, ticks, wrap } from './texture-kit.js';

export const TERRAIN = {
  grass: {
    name: 'Grass',
    gen(g, R, S) {
      g.fillStyle = '#a3c457';
      g.fillRect(0, 0, S, S);
      speckle(g, R, S, 70, ['#b8d067', '#c8da76', '#90b64c', '#89ad47'], 30, 110, 0.28);
      speckle(g, R, S, 220, ['#9abf52', '#b2cd63'], 8, 26, 0.3);
      ticks(g, R, S, 150, [TINK + '.5)', 'rgba(80,105,30,.55)'], 7);
      hatchClusters(g, R, S, 22, 'rgba(60,80,20,.35)');
      speckle(g, R, S, 120, ['#6a7a2a'], 1, 1.8, 0.45);
    },
  },
  dirt: {
    name: 'Dirt path',
    gen(g, R, S) {
      g.fillStyle = '#e0cc95';
      g.fillRect(0, 0, S, S);
      speckle(g, R, S, 70, ['#d4bc80', '#ecdcab', '#cdb377'], 25, 90, 0.35);
      scratches(g, R, S, 55, TINK + '.35)', 20, 60, 1.6);
      hatchClusters(g, R, S, 18, TINK + '.28)');
      for (let i = 0; i < 26; i++) {
        const x = R() * S,
          y = R() * S,
          r = 2 + R() * 3.5;
        wrap(S, x, y, r, (X, Y) => {
          g.beginPath();
          g.ellipse(X, Y, r * 1.2, r, R() * 3, 0, TAU);
          g.fillStyle = '#d2c8b4';
          g.fill();
          g.strokeStyle = TINK + '.8)';
          g.lineWidth = 1.4;
          g.stroke();
        });
      }
    },
  },
  sand: {
    name: 'Sand',
    gen(g, R, S) {
      g.fillStyle = '#eedba4';
      g.fillRect(0, 0, S, S);
      speckle(g, R, S, 80, ['#e2cb8c', '#f6e8bd'], 20, 70, 0.4);
      speckle(g, R, S, 700, ['rgba(120,85,40,1)'], 0.8, 1.6, 0.35);
      scratches(g, R, S, 20, TINK + '.2)', 30, 70, 1.4);
    },
  },
  water: {
    name: 'Water',
    gen(g, R, S) {
      g.fillStyle = '#69aec6';
      g.fillRect(0, 0, S, S);
      speckle(g, R, S, 90, ['#7cbfd3', '#579fba', '#8dc9d8'], 20, 70, 0.35);
      g.lineCap = 'round';
      for (let i = 0; i < 70; i++) {
        const x = R() * S,
          y = R() * S,
          l = 12 + R() * 22;
        wrap(S, x, y, l, (X, Y) => {
          g.strokeStyle = 'rgba(35,85,110,.5)';
          g.lineWidth = 2;
          g.beginPath();
          g.moveTo(X - l, Y);
          g.quadraticCurveTo(X, Y - 6, X + l, Y);
          g.stroke();
          g.strokeStyle = 'rgba(255,255,255,.35)';
          g.lineWidth = 1.5;
          g.beginPath();
          g.moveTo(X - l * 0.6, Y - 3);
          g.quadraticCurveTo(X, Y - 8, X + l * 0.5, Y - 3);
          g.stroke();
        });
      }
    },
  },
  flagstone: {
    name: 'Flagstone',
    gen(g, R, S) {
      gridTiles(g, R, S, '#6c5a49', ['#c9bfae', '#bfb4a2', '#d3cab9', '#b5aa97'], 4, 7, [0.16, 0.03, 0.07]);
    },
  },
  cobble: {
    name: 'Cobblestone',
    gen(g, R, S) {
      g.fillStyle = '#6c5a49';
      g.fillRect(0, 0, S, S);
      const n = 12,
        s = S / n;
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const x = (i + 0.5 + (R() - 0.5) * 0.35) * s,
            y = (j + 0.5 + (R() - 0.5) * 0.35) * s,
            r = s * (0.38 + R() * 0.1),
            rot = R() * 3,
            c = ['#c2b8a6', '#b3a895', '#cfc5b3', '#bdb19c'][(R() * 4) | 0];
          wrap(S, x, y, r, (X, Y) => {
            g.beginPath();
            g.ellipse(X, Y, r, r * 0.86, rot, 0, TAU);
            g.fillStyle = c;
            g.fill();
            g.fillStyle = 'rgba(255,250,225,.22)';
            g.beginPath();
            g.arc(X - r * 0.25, Y - r * 0.3, r * 0.45, 0, TAU);
            g.fill();
            g.beginPath();
            g.ellipse(X, Y, r, r * 0.86, rot, 0, TAU);
            g.strokeStyle = TINK + '.85)';
            g.lineWidth = 2.5;
            g.stroke();
          });
        }
    },
  },
  wood: {
    name: 'Wood floor',
    gen(g, R, S) {
      const h = S / 8,
        cols = ['#c08a52', '#b57f49', '#c9945c', '#ad7843'];
      for (let j = 0; j < 8; j++) {
        let x = -R() * 200;
        while (x < S) {
          const l = 110 + R() * 170,
            c = cols[(R() * 4) | 0];
          for (const dx of [-S, 0, S]) {
            g.fillStyle = c;
            g.fillRect(x + dx, j * h, l, h);
          }
          g.strokeStyle = 'rgba(110,55,25,.35)';
          g.lineWidth = 1.3;
          for (let k = 0; k < 3; k++) {
            const yy = j * h + 8 + R() * (h - 16);
            g.beginPath();
            g.moveTo(x, yy);
            g.bezierCurveTo(x + l * 0.3, yy + (R() - 0.5) * 6, x + l * 0.6, yy + (R() - 0.5) * 6, x + l, yy);
            g.stroke();
          }
          g.fillStyle = TINK + '.9)';
          const sx = (((x + l) % S) + S) % S;
          g.fillRect(sx - 1.5, j * h, 3, h);
          x += l;
        }
        g.fillStyle = TINK + '.9)';
        g.fillRect(0, j * h, S, 3);
      }
    },
  },
  cave: {
    name: 'Cave floor',
    gen(g, R, S) {
      g.fillStyle = '#a2988a';
      g.fillRect(0, 0, S, S);
      speckle(g, R, S, 80, ['#94897a', '#b0a698', '#877c6d'], 20, 80, 0.35);
      speckle(g, R, S, 400, ['#6e6456', '#c4bbae'], 1, 3, 0.5);
      g.lineCap = 'round';
      for (let i = 0; i < 22; i++) {
        let x = R() * S,
          y = R() * S;
        g.strokeStyle = TINK + '.4)';
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(x, y);
        for (let k = 0; k < 4; k++) {
          x += (R() - 0.5) * 40;
          y += (R() - 0.5) * 40;
          g.lineTo(x, y);
        }
        g.stroke();
      }
    },
  },
  lava: {
    name: 'Lava',
    light: { r: 1.2, c: '255,120,50' },
    gen(g, R, S) {
      g.fillStyle = '#c4421a';
      g.fillRect(0, 0, S, S);
      speckle(g, R, S, 120, ['#e0661f', '#ef8a2a'], 15, 50, 0.6);
      speckle(g, R, S, 140, ['#ffc04a', '#ffe27a'], 4, 14, 0.55);
      speckle(g, R, S, 60, ['#5a1a0c'], 8, 24, 0.5);
      scratches(g, R, S, 30, TINK + '.5)', 20, 60, 2);
    },
  },
  gravel: {
    name: 'Gravel',
    gen(g, R, S) {
      g.fillStyle = '#b9ae99';
      g.fillRect(0, 0, S, S);
      speckle(g, R, S, 60, ['#aa9f8a', '#c7bda9'], 20, 70, 0.35);
      for (let i = 0; i < 420; i++) {
        const x = R() * S,
          y = R() * S,
          r = 2.5 + R() * 5,
          rot = R() * 3,
          c = ['#cfc6b3', '#a89d88', '#bdb39f', '#958a76'][(R() * 4) | 0];
        wrap(S, x, y, r * 1.3, (X, Y) => {
          g.beginPath();
          g.ellipse(X, Y, r * 1.25, r, rot, 0, TAU);
          g.fillStyle = c;
          g.fill();
          g.strokeStyle = TINK + '.7)';
          g.lineWidth = 1.3;
          g.stroke();
        });
      }
    },
  },
  snow: {
    name: 'Snow',
    gen(g, R, S) {
      g.fillStyle = '#eceff1';
      g.fillRect(0, 0, S, S);
      speckle(g, R, S, 60, ['#dfe6ee', '#f7f8f8', '#d6dfe9'], 25, 90, 0.45);
      g.lineCap = 'round';
      for (let i = 0; i < 40; i++) {
        const x = R() * S,
          y = R() * S;
        wrap(S, x, y, 20, (X, Y) => {
          g.strokeStyle = 'rgba(95,115,155,.28)';
          g.lineWidth = 1.3;
          g.beginPath();
          for (let k = 0; k < 4; k++) {
            g.moveTo(X + k * 4, Y);
            g.lineTo(X + k * 4 + 9, Y - 9);
          }
          g.stroke();
        });
      }
      scratches(g, R, S, 25, 'rgba(95,115,155,.3)', 20, 60, 1.4);
      speckle(g, R, S, 200, ['#ffffff'], 1, 2, 0.8);
    },
  },
  forest: {
    name: 'Forest floor',
    gen(g, R, S) {
      g.fillStyle = '#7f7a42';
      g.fillRect(0, 0, S, S);
      speckle(g, R, S, 80, ['#6d6835', '#8f8a4b', '#76703a'], 20, 80, 0.4);
      for (let i = 0; i < 240; i++) {
        const x = R() * S,
          y = R() * S,
          l = 5 + R() * 5,
          rot = R() * TAU,
          c = ['#a86a32', '#8e5a2a', '#b48a3c', '#6f7a34'][(R() * 4) | 0];
        wrap(S, x, y, l, (X, Y) => {
          g.save();
          g.translate(X, Y);
          g.rotate(rot);
          g.beginPath();
          g.ellipse(0, 0, l, l * 0.45, 0, 0, TAU);
          g.fillStyle = c;
          g.fill();
          g.strokeStyle = TINK + '.6)';
          g.lineWidth = 1.1;
          g.stroke();
          g.beginPath();
          g.moveTo(-l, 0);
          g.lineTo(l, 0);
          g.stroke();
          g.restore();
        });
      }
      scratches(g, R, S, 30, TINK + '.55)', 14, 34, 1.6);
    },
  },
  marble: {
    name: 'Marble tiles',
    gen(g, R, S) {
      const n = 4,
        t = S / n;
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          g.fillStyle = (i + j) % 2 ? '#ddd6c8' : '#bfb6a6';
          g.fillRect(i * t, j * t, t, t);
          g.strokeStyle = 'rgba(120,105,95,.35)';
          g.lineWidth = 1.4;
          g.beginPath();
          let x = i * t + R() * t,
            y = j * t;
          g.moveTo(x, y);
          for (let k = 0; k < 5; k++) {
            x += (R() - 0.5) * 40;
            y += t / 5;
            g.lineTo(Math.max(i * t, Math.min(i * t + t, x)), y);
          }
          g.stroke();
          g.strokeStyle = TINK + '.85)';
          g.lineWidth = 3;
          g.strokeRect(i * t + 1.5, j * t + 1.5, t - 3, t - 3);
        }
    },
  },
  mud: {
    name: 'Mud / swamp',
    gen(g, R, S) {
      g.fillStyle = '#6f6248';
      g.fillRect(0, 0, S, S);
      speckle(g, R, S, 70, ['#62573f', '#7c6f52', '#5d6650'], 25, 80, 0.45);
      for (let i = 0; i < 14; i++) {
        const x = R() * S,
          y = R() * S,
          rx = 18 + R() * 30,
          ry = rx * (0.4 + R() * 0.3);
        wrap(S, x, y, rx, (X, Y) => {
          g.beginPath();
          g.ellipse(X, Y, rx, ry, 0, 0, TAU);
          g.fillStyle = '#56695f';
          g.fill();
          g.strokeStyle = TINK + '.75)';
          g.lineWidth = 2;
          g.stroke();
          g.strokeStyle = 'rgba(255,255,255,.3)';
          g.lineWidth = 1.3;
          g.beginPath();
          g.ellipse(X - rx * 0.15, Y - ry * 0.2, rx * 0.55, ry * 0.4, 0, Math.PI * 1.1, Math.PI * 1.8);
          g.stroke();
        });
      }
      scratches(g, R, S, 40, TINK + '.4)', 14, 40, 1.4);
    },
  },
  void: {
    name: 'Pit / void',
    gen(g, R, S) {
      g.fillStyle = '#231a24';
      g.fillRect(0, 0, S, S);
      speckle(g, R, S, 300, ['#2e2330', '#150f16'], 4, 24, 0.6);
    },
  },
  lush: {
    name: 'Lush grass',
    gen(g, R, S) {
      g.fillStyle = '#6f9a3c';
      g.fillRect(0, 0, S, S);
      speckle(g, R, S, 80, ['#5f8a32', '#7fab46', '#567f2c', '#86b04c'], 30, 110, 0.32);
      speckle(g, R, S, 260, ['#689338', '#7aa443'], 8, 24, 0.35);
      ticks(g, R, S, 260, [TINK + '.55)', 'rgba(40,70,20,.6)'], 9);
      hatchClusters(g, R, S, 30, 'rgba(30,55,15,.4)');
      speckle(g, R, S, 160, ['#3e5a1e'], 1, 2, 0.5);
    },
  },
  meadow: {
    name: 'Meadow',
    gen(g, R, S) {
      g.fillStyle = '#bdd06a';
      g.fillRect(0, 0, S, S);
      speckle(g, R, S, 70, ['#c9d978', '#d6df88', '#aac45c'], 30, 110, 0.3);
      ticks(g, R, S, 110, [TINK + '.4)', 'rgba(90,115,35,.5)'], 7);
      hatchClusters(g, R, S, 14, 'rgba(70,90,25,.3)');
      for (let i = 0; i < 170; i++) {
        const x = R() * S,
          y = R() * S,
          c = ['#f4f0e0', '#f2d14b', '#e8a0b0', '#c9a6e8'][(R() * 4) | 0],
          r = 3 + R() * 2;
        wrap(S, x, y, r * 2, (X, Y) => {
          g.fillStyle = c;
          for (let k = 0; k < 5; k++) {
            const a = (k / 5) * TAU;
            g.beginPath();
            g.arc(X + Math.cos(a) * r * 0.8, Y + Math.sin(a) * r * 0.8, r * 0.6, 0, TAU);
            g.fill();
          }
          g.fillStyle = '#d8a030';
          g.beginPath();
          g.arc(X, Y, r * 0.45, 0, TAU);
          g.fill();
        });
      }
    },
  },
  shore: {
    name: 'Riverbank',
    gen(g, R, S) {
      g.fillStyle = '#b9a67a';
      g.fillRect(0, 0, S, S);
      speckle(g, R, S, 70, ['#a8946a', '#c8b88e', '#9c8a64', '#8f8a6a'], 25, 90, 0.4);
      speckle(g, R, S, 500, ['rgba(90,70,40,1)'], 0.8, 1.6, 0.35);
      for (let i = 0; i < 120; i++) {
        const x = R() * S,
          y = R() * S,
          r = 2.5 + R() * 4.5,
          rot = R() * 3,
          c = ['#cfc6b3', '#a89d88', '#bdb39f', '#958a76'][(R() * 4) | 0];
        wrap(S, x, y, r * 1.3, (X, Y) => {
          g.beginPath();
          g.ellipse(X, Y, r * 1.25, r, rot, 0, TAU);
          g.fillStyle = c;
          g.fill();
          g.strokeStyle = TINK + '.7)';
          g.lineWidth = 1.3;
          g.stroke();
        });
      }
      scratches(g, R, S, 30, TINK + '.3)', 16, 44, 1.4);
    },
  },
  solid: {
    name: 'Solid rock (unseen)',
    raw: 1,
    gen(g, R, S) {
      g.fillStyle = '#050405';
      g.fillRect(0, 0, S, S);
      speckle(g, R, S, 260, ['#0b090a', '#020102'], 6, 30, 0.5);
    },
  },
  damp: {
    name: 'Damp earth',
    gen(g, R, S) {
      g.fillStyle = '#7a6a52';
      g.fillRect(0, 0, S, S);
      speckle(g, R, S, 80, ['#6c5d47', '#86775e', '#5f5240'], 22, 85, 0.4);
      speckle(g, R, S, 500, ['#4a3f31', '#9a8a70'], 1, 2.6, 0.45);
      for (let i = 0; i < 16; i++) {
        const x = R() * S,
          y = R() * S,
          rx = 10 + R() * 22,
          ry = rx * (0.45 + R() * 0.3),
          rot = R() * 3;
        wrap(S, x, y, rx, (X, Y) => {
          g.beginPath();
          g.ellipse(X, Y, rx, ry, rot, 0, TAU);
          g.fillStyle = '#4f5452';
          g.fill();
          g.strokeStyle = TINK + '.6)';
          g.lineWidth = 1.6;
          g.stroke();
          g.strokeStyle = 'rgba(235,240,240,.35)';
          g.lineWidth = 1.2;
          g.beginPath();
          g.ellipse(X - rx * 0.2, Y - ry * 0.2, rx * 0.5, ry * 0.35, rot, Math.PI * 1.1, Math.PI * 1.7);
          g.stroke();
        });
      }
      scratches(g, R, S, 40, TINK + '.35)', 14, 40, 1.4);
      hatchClusters(g, R, S, 16, TINK + '.25)');
    },
  },
  scree: {
    name: 'Rubble / scree',
    gen(g, R, S) {
      g.fillStyle = '#8f877a';
      g.fillRect(0, 0, S, S);
      speckle(g, R, S, 70, ['#837b6e', '#9d9586', '#7a7266'], 20, 70, 0.4);
      for (let i = 0; i < 300; i++) {
        const x = R() * S,
          y = R() * S,
          r = 3 + R() * 8,
          n = 3 + ((R() * 3) | 0),
          a0 = R() * TAU,
          c = ['#b9b1a2', '#a39b8c', '#c7bfb0', '#8e8678'][(R() * 4) | 0];
        wrap(S, x, y, r * 1.3, (X, Y) => {
          g.beginPath();
          for (let k = 0; k < n; k++) {
            const a = a0 + (k / n) * TAU + (R() - 0.5) * 0.5,
              rr = r * (0.6 + R() * 0.5);
            k
              ? g.lineTo(X + Math.cos(a) * rr, Y + Math.sin(a) * rr)
              : g.moveTo(X + Math.cos(a) * rr, Y + Math.sin(a) * rr);
          }
          g.closePath();
          g.fillStyle = c;
          g.fill();
          g.strokeStyle = TINK + '.8)';
          g.lineWidth = 1.4;
          g.stroke();
        });
      }
      speckle(g, R, S, 400, ['#5d564c'], 1, 2, 0.5);
    },
  },
};
