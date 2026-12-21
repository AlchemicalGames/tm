// Grounds: dark and red dirt, paths, paving, fields, water, sludge, volcanic and cracked ground.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import {
  TAU,
  TINK,
  bondSegs,
  bondTiles,
  gridTiles,
  hatchClusters,
  mulberry,
  scratches,
  speckle,
  wrap,
} from './texture-kit.js';
import { TERRAIN } from './grounds.js';
import { hash2 } from '../../stamps/kit/tables.js';
export function dirtGen(g, R, S, base, cols, peb) {
  g.fillStyle = base;
  g.fillRect(0, 0, S, S);
  speckle(g, R, S, 70, cols, 25, 90, 0.35);
  scratches(g, R, S, 55, TINK + '.35)', 20, 60, 1.6);
  hatchClusters(g, R, S, 18, TINK + '.28)');
  for (let i = 0; i < 26; i++) {
    const x = R() * S,
      y = R() * S,
      r = 2 + R() * 3.5,
      rot = R() * 3;
    wrap(S, x, y, r * 1.3, (X, Y) => {
      g.beginPath();
      g.ellipse(X, Y, r * 1.2, r, rot, 0, TAU);
      g.fillStyle = peb;
      g.fill();
      g.strokeStyle = TINK + '.8)';
      g.lineWidth = 1.4;
      g.stroke();
    });
  }
}
// v14: water family (blends into each other), sunken ruins, sewer sludge, volcanic floors, dry cracked earth (appended so older textures keep their seeds)
export function ripples(g, R, S, n, dark, light, l0, l1) {
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = R() * S,
      y = R() * S,
      l = l0 + R() * (l1 - l0);
    wrap(S, x, y, l, (X, Y) => {
      g.strokeStyle = dark;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(X - l, Y);
      g.quadraticCurveTo(X, Y - 6, X + l, Y);
      g.stroke();
      g.strokeStyle = light;
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(X - l * 0.6, Y - 3);
      g.quadraticCurveTo(X, Y - 8, X + l * 0.5, Y - 3);
      g.stroke();
    });
  }
}
// caustic light: a loose net of pale wavy cells, like sun on a shallow bed
export function caustics(g, R, S, n, col, lw) {
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = col;
  g.lineWidth = lw;
  for (let i = 0; i < n; i++) {
    const x = R() * S,
      y = R() * S,
      r = 10 + R() * 16,
      k = 5 + ((R() * 3) | 0),
      a0 = R() * TAU;
    wrap(S, x, y, r * 1.4, (X, Y) => {
      g.beginPath();
      for (let j = 0; j <= k; j++) {
        const a = a0 + (j / k) * TAU,
          rr = r * (0.7 + 0.5 * hash2(i, j));
        j ? g.lineTo(X + Math.cos(a) * rr, Y + Math.sin(a) * rr) : g.moveTo(X + Math.cos(a) * rr, Y + Math.sin(a) * rr);
      }
      g.stroke();
    });
  }
}
export function crackNet(g, R, S, n, col, lw, seg) {
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (let i = 0; i < n; i++) {
    let x = R() * S,
      y = R() * S,
      a = R() * TAU;
    const pts = [[x, y]];
    for (let k = 0; k < seg; k++) {
      a += (R() - 0.5) * 1.3;
      x += Math.cos(a) * (10 + R() * 16);
      y += Math.sin(a) * (10 + R() * 16);
      pts.push([x, y]);
    }
    wrap(S, pts[0][0], pts[0][1], seg * 26, (X, Y) => {
      const dx = X - pts[0][0],
        dy = Y - pts[0][1];
      g.strokeStyle = col;
      g.lineWidth = lw;
      g.beginPath();
      pts.forEach(([px, py], k) => (k ? g.lineTo(px + dx, py + dy) : g.moveTo(px + dx, py + dy)));
      g.stroke();
      if (R() < 0.6) {
        const m = pts[(pts.length / 2) | 0],
          b = a + (R() < 0.5 ? 1 : -1) * (0.8 + R() * 0.6);
        g.lineWidth = lw * 0.6;
        g.beginPath();
        g.moveTo(m[0] + dx, m[1] + dy);
        g.lineTo(m[0] + dx + Math.cos(b) * 18, m[1] + dy + Math.sin(b) * 18);
        g.stroke();
      }
    });
  }
}

/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  Object.assign(TERRAIN, {
    fungus: {
      name: 'Glowing fungus',
      light: { r: 0.9, c: '110,230,190' },
      gen(g, R, S) {
        g.fillStyle = '#4e4a3e';
        g.fillRect(0, 0, S, S);
        speckle(g, R, S, 80, ['#45423a', '#58533f', '#3f4a40'], 20, 80, 0.45);
        for (let i = 0; i < 34; i++) {
          const x = R() * S,
            y = R() * S,
            r = 14 + R() * 26;
          wrap(S, x, y, r, (X, Y) => {
            const gr = g.createRadialGradient(X, Y, 0, X, Y, r);
            gr.addColorStop(0, 'rgba(120,230,195,.32)');
            gr.addColorStop(1, 'rgba(120,230,195,0)');
            g.fillStyle = gr;
            g.fillRect(X - r, Y - r, 2 * r, 2 * r);
          });
        }
        for (let i = 0; i < 260; i++) {
          const x = R() * S,
            y = R() * S,
            r = 2 + R() * 4.5,
            c = R() < 0.7 ? ['#7fe0c4', '#5cc8b0', '#a8f0dc'][(R() * 3) | 0] : ['#b48ae8', '#d0a8f4'][(R() * 2) | 0];
          wrap(S, x, y, r, (X, Y) => {
            g.beginPath();
            g.arc(X, Y, r, 0, TAU);
            g.fillStyle = c;
            g.fill();
            g.strokeStyle = TINK + '.75)';
            g.lineWidth = 1.1;
            g.stroke();
            g.fillStyle = 'rgba(255,255,255,.55)';
            g.beginPath();
            g.arc(X - r * 0.3, Y - r * 0.3, r * 0.3, 0, TAU);
            g.fill();
          });
        }
      },
    },
    pool: {
      name: 'Underground pool',
      gen(g, R, S) {
        g.fillStyle = '#2f5866';
        g.fillRect(0, 0, S, S);
        speckle(g, R, S, 90, ['#284d5a', '#376574', '#22424e'], 20, 70, 0.4);
        g.lineCap = 'round';
        for (let i = 0; i < 55; i++) {
          const x = R() * S,
            y = R() * S,
            l = 10 + R() * 18;
          wrap(S, x, y, l, (X, Y) => {
            g.strokeStyle = 'rgba(10,30,40,.55)';
            g.lineWidth = 2;
            g.beginPath();
            g.moveTo(X - l, Y);
            g.quadraticCurveTo(X, Y - 5, X + l, Y);
            g.stroke();
            g.strokeStyle = 'rgba(190,235,240,.3)';
            g.lineWidth = 1.3;
            g.beginPath();
            g.moveTo(X - l * 0.5, Y - 3);
            g.quadraticCurveTo(X, Y - 7, X + l * 0.4, Y - 3);
            g.stroke();
          });
        }
      },
    },
    dtiles: {
      name: 'Dungeon tiles',
      gen(g, R, S) {
        gridTiles(g, R, S, '#3f3a35', ['#8d8a83', '#817e77', '#99968e', '#77746e'], 4, 3, [0, 0, 0], 0.4);
        scratches(g, R, S, 40, TINK + '.45)', 10, 30, 1.4);
        speckle(g, R, S, 300, ['#5a5650'], 1, 2, 0.4);
      },
    },
    // v12: path colours, stone paths, fields (appended so older textures keep their seeds)
    dirtdark: {
      name: 'Dark earth path',
      gen(g, R, S) {
        dirtGen(g, R, S, '#9a7a52', ['#8a6a44', '#a8885e', '#7e6040'], '#b8a890');
      },
    },
    dirtred: {
      name: 'Red clay path',
      gen(g, R, S) {
        dirtGen(g, R, S, '#c8906a', ['#bc8058', '#d4a07a', '#ae7450'], '#dcc4ac');
      },
    },
    dirtgrey: {
      name: 'Grey ash path',
      gen(g, R, S) {
        dirtGen(g, R, S, '#bab2a2', ['#aaa292', '#cac2b2', '#9e9686'], '#dad6ce');
      },
    },
    pathsand: {
      name: 'Pale sand path',
      gen(g, R, S) {
        dirtGen(g, R, S, '#efe2bc', ['#e6d6aa', '#f6ecd0', '#dccc9c'], '#e8e0cc');
      },
    },
    stonepath: {
      name: 'Crazy paving',
      gen(g, R, S) {
        g.fillStyle = '#5a5e3a';
        g.fillRect(0, 0, S, S);
        speckle(g, R, S, 120, ['#7a8a3a', '#5e6a34'], 3, 9, 0.45);
        const n = 8,
          c = S / n,
          L0 = [];
        for (let i = 0; i < n; i++) {
          L0[i] = [];
          for (let j = 0; j < n; j++) L0[i][j] = [(i + (R() - 0.5) * 0.62) * c, (j + (R() - 0.5) * 0.62) * c];
        }
        const pt = (i, j) => {
            const p = L0[((i % n) + n) % n][((j % n) + n) % n];
            return [p[0] + Math.floor(i / n) * S, p[1] + Math.floor(j / n) * S];
          },
          cols = ['#c4baa6', '#b4aa96', '#cfc5b2', '#aea48f', '#bdb5a6', '#a89e8a'];
        for (let i = 0; i < n; i++)
          for (let j = 0; j < n; j++) {
            const q = [pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)],
              parts =
                R() < 0.22
                  ? R() < 0.5
                    ? [
                        [q[0], q[1], q[2]],
                        [q[0], q[2], q[3]],
                      ]
                    : [
                        [q[0], q[1], q[3]],
                        [q[1], q[2], q[3]],
                      ]
                  : [q];
            for (const pp of parts) {
              const col = cols[(R() * cols.length) | 0],
                crack = R() < 0.3,
                mx = pp.reduce((a, p) => a + p[0], 0) / pp.length,
                my = pp.reduce((a, p) => a + p[1], 0) / pp.length,
                sh = pp.map(([x, y]) => [mx + (x - mx) * 0.88, my + (y - my) * 0.88]);
              for (const dx of [-S, 0, S])
                for (const dy of [-S, 0, S]) {
                  if (mx + dx < -c * 1.5 || mx + dx > S + c * 1.5 || my + dy < -c * 1.5 || my + dy > S + c * 1.5)
                    continue;
                  const path = () => {
                    g.beginPath();
                    sh.forEach(([x, y], k) => (k ? g.lineTo(x + dx, y + dy) : g.moveTo(x + dx, y + dy)));
                    g.closePath();
                  };
                  path();
                  g.fillStyle = col;
                  g.fill();
                  const gr = g.createLinearGradient(
                    mx + dx - c * 0.4,
                    my + dy - c * 0.4,
                    mx + dx + c * 0.4,
                    my + dy + c * 0.4,
                  );
                  gr.addColorStop(0, 'rgba(255,250,225,.25)');
                  gr.addColorStop(1, 'rgba(60,30,40,.2)');
                  g.fillStyle = gr;
                  g.fill();
                  g.strokeStyle = TINK + '.85)';
                  g.lineWidth = 2.6;
                  g.stroke();
                  if (crack) {
                    g.lineWidth = 1.3;
                    g.beginPath();
                    g.moveTo(sh[0][0] * 0.6 + mx * 0.4 + dx, sh[0][1] * 0.6 + my * 0.4 + dy);
                    g.lineTo(mx + dx + 5, my + dy - 3);
                    g.stroke();
                  }
                }
            }
          }
      },
    },
    brick: {
      name: 'Brick path',
      gen(g, R, S) {
        g.fillStyle = '#6a5244';
        g.fillRect(0, 0, S, S);
        const rows = 16,
          bh = S / rows,
          bw = bh * 2,
          cols = ['#b0604a', '#a45640', '#bc6c52', '#985040', '#c47a5a', '#a8664c'];
        for (let j = 0; j < rows; j++) {
          for (const [bx, bwi] of bondSegs(S, 2, j % 2)) {
            const c = cols[(R() * cols.length) | 0],
              chip = bwi > bw * 0.75 && R() < 0.2;
            {
              const X = bx + 2,
                Y = j * bh + 2,
                w = bwi - 4,
                h = bh - 4;
              g.beginPath();
              g.roundRect(X, Y, w, h, 2);
              g.fillStyle = c;
              g.fill();
              const gr = g.createLinearGradient(X, Y, X + w, Y + h);
              gr.addColorStop(0, 'rgba(255,240,210,.22)');
              gr.addColorStop(1, 'rgba(60,20,20,.2)');
              g.fillStyle = gr;
              g.fill();
              g.strokeStyle = TINK + '.8)';
              g.lineWidth = 2.2;
              g.stroke();
              if (chip) {
                g.fillStyle = '#6a5244';
                g.beginPath();
                g.moveTo(X + w - 10, Y);
                g.lineTo(X + w, Y);
                g.lineTo(X + w, Y + 8);
                g.fill();
              }
            }
          }
        }
        speckle(g, R, S, 300, ['#5a3a30', '#d89a80'], 1, 2, 0.4);
      },
    },
    setts: {
      name: 'Granite setts',
      gen(g, R, S) {
        bondTiles(g, R, S, '#4a4844', ['#9a9a96', '#8a8c8a', '#a6a6a0', '#7e807e'], 4, 2.5, 3);
        speckle(g, R, S, 300, ['#5a5a58', '#c0c0bc'], 1, 2, 0.4);
      },
    },
    mossflag: {
      name: 'Mossy flagstone',
      gen(g, R, S) {
        gridTiles(g, R, S, '#56663a', ['#b8b4a2', '#aeaa98', '#c2bead', '#a4a08e'], 4, 7, [0.16, 0.03, 0.07]);
        speckle(g, R, S, 110, ['#6f8a3a', '#7f9a46', '#5f7a30'], 4, 13, 0.45);
        speckle(g, R, S, 300, ['#4e6a2a'], 1, 2.5, 0.5);
      },
    },
    tilled: {
      name: 'Ploughed field',
      gen(g, R, S) {
        g.fillStyle = '#7a5c3a';
        g.fillRect(0, 0, S, S);
        const n = 8,
          h = S / n;
        for (let j = 0; j < n; j++) {
          const y = j * h,
            gr = g.createLinearGradient(0, y, 0, y + h);
          gr.addColorStop(0, '#5e4428');
          gr.addColorStop(0.35, '#8e6e48');
          gr.addColorStop(0.6, '#7a5c3a');
          gr.addColorStop(1, '#5a4026');
          g.fillStyle = gr;
          g.fillRect(0, y, S, h);
          g.strokeStyle = TINK + '.55)';
          g.lineWidth = 2;
          g.beginPath();
          for (let x = 0; x <= S; x += 16) {
            const yy = y + h * 0.92 + Math.sin((x / S) * TAU * 3 + j) * 2;
            x ? g.lineTo(x, yy) : g.moveTo(x, yy);
          }
          g.stroke();
        }
        speckle(g, R, S, 400, ['#4a3420', '#a08060'], 1, 3, 0.5);
        scratches(g, R, S, 40, TINK + '.3)', 10, 30, 1.2);
      },
    },
    cropfield: {
      name: 'Crop field (sprouting)',
      gen(g, R, S) {
        TERRAIN.tilled.gen(g, R, S);
        const n = 8,
          h = S / n;
        for (let j = 0; j < n; j++)
          for (let i = 0; i < 24; i++) {
            const px = ((i + 0.4) * S) / 24 + (R() - 0.5) * 5,
              py = j * h + h * 0.45;
            for (let k = 0; k < 5; k++) {
              const a = -Math.PI / 2 + (k - 2) * 0.5 + (R() - 0.5) * 0.3,
                l = 7 + R() * 6;
              g.strokeStyle = TINK + '.7)';
              g.lineWidth = 3.4;
              g.beginPath();
              g.moveTo(px, py);
              g.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l);
              g.stroke();
              g.strokeStyle = ['#6f9a3c', '#86b04c', '#5f8a32'][k % 3];
              g.lineWidth = 2.1;
              g.stroke();
            }
          }
      },
    },
    wheatfield: {
      name: 'Wheat field',
      gen(g, R, S) {
        g.fillStyle = '#d6b45a';
        g.fillRect(0, 0, S, S);
        speckle(g, R, S, 80, ['#c8a448', '#e0c470', '#bc9a40'], 20, 70, 0.4);
        for (let i = 0; i < 900; i++) {
          const x = R() * S,
            y = R() * S,
            a = -Math.PI / 2 + (R() - 0.5) * 0.8,
            l = 8 + R() * 8;
          wrap(S, x, y, l + 4, (X, Y) => {
            g.strokeStyle = TINK + '.45)';
            g.lineWidth = 1.4;
            g.beginPath();
            g.moveTo(X, Y);
            g.lineTo(X + Math.cos(a) * l, Y + Math.sin(a) * l);
            g.stroke();
            g.fillStyle = '#e8cc78';
            g.beginPath();
            g.ellipse(X + Math.cos(a) * l, Y + Math.sin(a) * l, 2.2, 4, a + Math.PI / 2, 0, TAU);
            g.fill();
          });
        }
        for (let j = 0; j < 8; j++) {
          g.fillStyle = 'rgba(110,80,20,.18)';
          g.fillRect(0, (j * S) / 8 + (S / 8) * 0.85, S, (S / 8) * 0.12);
        }
      },
    },
  });
  Object.assign(TERRAIN, {
    shallows: {
      name: 'Shallow water',
      gen(g, R, S) {
        g.fillStyle = '#86cbc4';
        g.fillRect(0, 0, S, S);
        speckle(g, R, S, 70, ['#a6d6c2', '#94d0c6', '#74bdbb', '#b4dcc4'], 25, 90, 0.4);
        speckle(g, R, S, 300, ['rgba(140,120,80,1)'], 1, 2.2, 0.18);
        caustics(g, R, S, 60, 'rgba(255,255,240,.32)', 1.4);
        ripples(g, R, S, 40, 'rgba(40,100,110,.35)', 'rgba(255,255,255,.4)', 10, 20);
      },
    },
    deepwater: {
      name: 'Deep water',
      gen(g, R, S) {
        g.fillStyle = '#3f7f98';
        g.fillRect(0, 0, S, S);
        speckle(g, R, S, 90, ['#386f88', '#4a8ca4', '#326680', '#4f93a6'], 25, 90, 0.45);
        ripples(g, R, S, 70, 'rgba(20,50,75,.55)', 'rgba(220,240,250,.3)', 12, 26);
      },
    },
    abyss: {
      name: 'Dark sea',
      gen(g, R, S) {
        g.fillStyle = '#1b2733';
        g.fillRect(0, 0, S, S);
        speckle(g, R, S, 90, ['#16202b', '#22303d', '#121a24', '#26384a'], 25, 100, 0.5);
        ripples(g, R, S, 45, 'rgba(5,10,16,.6)', 'rgba(140,170,200,.18)', 14, 30);
        speckle(g, R, S, 60, ['#6a1e1e', '#8a2a22'], 1.2, 2.8, 0.5);
      },
    },
    sunken: {
      name: 'Sunken ruins',
      gen(g, R, S) {
        gridTiles(g, R, S, '#5a6a60', ['#b8b8a6', '#a9ab9a', '#c2c3b2', '#9ea395'], 4, 6, [0.16, 0.03, 0.07]);
        speckle(g, R, S, 90, ['#6f8a3a', '#5f7a40'], 3, 10, 0.4);
        g.fillStyle = 'rgba(96,178,182,.58)';
        g.fillRect(0, 0, S, S);
        caustics(g, R, S, 55, 'rgba(255,255,240,.3)', 1.3);
        ripples(g, R, S, 30, 'rgba(40,100,110,.3)', 'rgba(255,255,255,.35)', 10, 20);
      },
    },
    sludge: {
      name: 'Sewer sludge',
      gen(g, R, S) {
        g.fillStyle = '#6f7a3e';
        g.fillRect(0, 0, S, S);
        speckle(g, R, S, 80, ['#64703a', '#7c8846', '#5a6232', '#828a4a'], 22, 80, 0.45);
        for (let i = 0; i < 70; i++) {
          const x = R() * S,
            y = R() * S,
            r = 2 + R() * 4;
          wrap(S, x, y, r, (X, Y) => {
            g.beginPath();
            g.arc(X, Y, r, 0, TAU);
            g.strokeStyle = 'rgba(40,50,20,.6)';
            g.lineWidth = 1.2;
            g.stroke();
            g.fillStyle = 'rgba(230,240,190,.35)';
            g.beginPath();
            g.arc(X - r * 0.3, Y - r * 0.3, r * 0.35, 0, TAU);
            g.fill();
          });
        }
        ripples(g, R, S, 30, 'rgba(40,48,20,.45)', 'rgba(220,230,170,.3)', 10, 22);
      },
    },
    volcanic: {
      name: 'Volcanic rock',
      gen(g, R, S) {
        g.fillStyle = '#5e2e26';
        g.fillRect(0, 0, S, S);
        speckle(g, R, S, 80, ['#542820', '#6a362c', '#4a221c', '#70402e'], 20, 80, 0.45);
        speckle(g, R, S, 500, ['#2e1410', '#8a5040'], 1, 2.6, 0.45);
        crackNet(g, R, S, 26, 'rgba(30,10,8,.55)', 1.6, 5);
        hatchClusters(g, R, S, 14, 'rgba(30,10,8,.3)');
      },
    },
    basalt: {
      name: 'Basalt / obsidian',
      gen(g, R, S) {
        g.fillStyle = '#2e2a2e';
        g.fillRect(0, 0, S, S);
        speckle(g, R, S, 70, ['#26232a', '#38333a', '#221e24'], 20, 70, 0.5);
        for (let i = 0; i < 220; i++) {
          const x = R() * S,
            y = R() * S,
            r = 5 + R() * 11,
            n = 4 + ((R() * 3) | 0),
            a0 = R() * TAU,
            c = ['#3a363e', '#2a262e', '#46404a', '#332e36'][(R() * 4) | 0];
          wrap(S, x, y, r * 1.3, (X, Y) => {
            g.beginPath();
            for (let k = 0; k < n; k++) {
              const a = a0 + (k / n) * TAU,
                rr = r * (0.7 + hash2(i, k) * 0.4);
              k
                ? g.lineTo(X + Math.cos(a) * rr, Y + Math.sin(a) * rr)
                : g.moveTo(X + Math.cos(a) * rr, Y + Math.sin(a) * rr);
            }
            g.closePath();
            g.fillStyle = c;
            g.fill();
            g.strokeStyle = 'rgba(10,6,10,.85)';
            g.lineWidth = 1.4;
            g.stroke();
            g.strokeStyle = 'rgba(200,180,220,.16)';
            g.lineWidth = 1;
            g.beginPath();
            g.moveTo(X + Math.cos(a0) * r * 0.7, Y + Math.sin(a0) * r * 0.7);
            g.lineTo(X + Math.cos(a0 + 1) * r * 0.7, Y + Math.sin(a0 + 1) * r * 0.7);
            g.stroke();
          });
        }
      },
    },
    lavacracks: {
      name: 'Lava-cracked rock',
      light: { r: 0.7, c: '255,110,45' },
      gen(g, R, S) {
        g.fillStyle = '#3a1e1a';
        g.fillRect(0, 0, S, S);
        speckle(g, R, S, 80, ['#341a16', '#462620', '#2c1612'], 20, 80, 0.5);
        speckle(g, R, S, 400, ['#1e0c0a', '#5a3a30'], 1, 2.4, 0.45);
        for (const [col, lw] of [
          ['rgba(120,30,10,.55)', 16],
          ['#d2501c', 7],
          ['#ffb040', 3],
        ]) {
          const R2 = mulberry(77);
          crackNet(g, R2, S, 22, col, lw, 6);
        }
      },
    },
    cracked: {
      name: 'Dry cracked earth',
      gen(g, R, S) {
        g.fillStyle = '#cdb487';
        g.fillRect(0, 0, S, S);
        speckle(g, R, S, 70, ['#c2a878', '#d8c296', '#b89c6c'], 25, 90, 0.4);
        speckle(g, R, S, 500, ['rgba(110,80,40,1)'], 0.8, 1.6, 0.3);
        crackNet(g, R, S, 40, TINK + '.7)', 2, 6);
        crackNet(g, R, S, 60, TINK + '.4)', 1.2, 3);
      },
    },
  });
}
