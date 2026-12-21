// Stamp art: tents and round huts with curtain doors, and the DM-only markers.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import { artVars } from '../kit/art-vars.js';
import { TAU } from '../../terrain/art/texture-kit.js';
import { C, INK, L, P, RR, mute } from '../kit/draw.js';
import { STAMPS, hx } from './core-set.js';
import { fixed } from './cabin-town.js';
import { blob } from './wear-details.js';
import { coneRoof } from './ships-roofs-caves.js';
export function knownIcon(g, fill, line, ink) {
  g.fillStyle = fill;
  g.strokeStyle = line;
  g.lineWidth = 0.04;
  g.setLineDash([0.11, 0.07]);
  g.beginPath();
  g.roundRect(-0.46, -0.46, 0.92, 0.92, 0.12);
  g.fill();
  g.stroke();
  g.setLineDash([]);
  g.strokeStyle = ink;
  g.lineWidth = 0.05;
  g.beginPath();
  g.moveTo(-0.3, 0);
  g.quadraticCurveTo(0, -0.27, 0.3, 0);
  g.quadraticCurveTo(0, 0.27, -0.3, 0);
  g.stroke();
  g.fillStyle = ink;
  g.beginPath();
  g.arc(0, 0, 0.09, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(0,0,0,.35)';
  g.beginPath();
  g.arc(0, 0, 0.2, -Math.PI / 2, Math.PI / 2);
  g.fill();
}
/* v33: tents and round huts are shelters with a curtain door built in at the front (local +y, so turn the stamp to
   aim the doorway). In the viewer the roof stays on until the DM opens the curtain; hovering lifts the roof to show the
   inside still dark. Open = walls + the curtain tied back, showing whatever was placed under the shelter.
   The editor shows the open view while you hover a shelter or when roofs are hidden. */
export const SHELTERS = new Set(['tent', 'ridgetent', 'roundhut']);
export const RIDGE_CV = [
  ['#7f9488', '#a9bcae'],
  ['#b59a6a', '#d6c08e'],
  ['#cfc8b4', '#ece6d4'],
  ['#7f9488', '#a9bcae'],
  ['#8a6a48', '#b08c62'],
];
export const HUT_WALL = ['#8f6e4a', '#9a7a58', '#6b4a2b', '#7d786f'];
export const HUT_CUR = ['#9a4a2e', '#6a4a30', '#3d5a3a', '#5a4a6b'];
export function shelterGeo(t) {
  if (t === 'tent') return { rect: 1, hw: 0.85, hh: 0.85, dw: 0.3 };
  if (t === 'ridgetent') return { rect: 1, hw: 0.72, hh: 1.15, dw: 0.26 };
  return { r: 1.06, dw: 0.3 };
}
export function shelterCols(t, v) {
  if (t === 'tent') return { wall: '#c2ab7f', ink: '#4a3a22', cur: '#a8915f' };
  if (t === 'ridgetent') {
    const c = RIDGE_CV[v % 5];
    return { wall: c[1], ink: INK, cur: c[0] };
  }
  return { wall: HUT_WALL[v % 4], ink: INK, cur: HUT_CUR[v % 4] };
}
// a closed curtain across the doorway, seen from above (hangs a little past the front edge so players see the way in)
export function curtainFlap(g, x0, x1, y, c, ink) {
  const w = x1 - x0,
    m = (x0 + x1) / 2;
  RR(g, x0 - 0.02, y - 0.06, w + 0.04, 0.18, 0.035, c, ink, 0.022);
  const gr = g.createLinearGradient(0, y - 0.06, 0, y + 0.12);
  gr.addColorStop(0, 'rgba(0,0,0,.25)');
  gr.addColorStop(0.4, 'rgba(0,0,0,0)');
  gr.addColorStop(1, 'rgba(255,240,210,.12)');
  g.fillStyle = gr;
  g.fillRect(x0, y - 0.05, w, 0.16);
  for (let i = 1; i < 7; i++) {
    const x = x0 + (w * i) / 7;
    L(g, x, y - 0.045, x + (hx(i, 1730) - 0.5) * 0.02, y + 0.105, 'rgba(30,18,8,.32)', 0.011);
  }
  L(g, m, y - 0.06, m, y + 0.12, ink, 0.024);
  C(g, m - 0.05, y + 0.03, 0.022, '#e0cc94', ink, 0.009);
  C(g, m + 0.05, y + 0.03, 0.022, '#e0cc94', ink, 0.009);
}
// the curtain gathered to one side and tied; drawn along +x from 0,0
export function curtainBunch(g, x, y, ang, c, ink) {
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  g.scale(1.35, 1.35);
  P(
    g,
    [
      [0, -0.06],
      [0.09, -0.085],
      [0.2, -0.07],
      [0.27, -0.02],
      [0.26, 0.05],
      [0.17, 0.085],
      [0.07, 0.075],
      [0, 0.06],
    ],
    c,
    ink,
    0.016,
  );
  for (const yy of [-0.05, -0.015, 0.02, 0.055]) L(g, 0.02, yy, 0.24, yy * 1.15, 'rgba(30,18,8,.32)', 0.009);
  P(
    g,
    [
      [0.08, -0.09],
      [0.13, -0.09],
      [0.13, 0.09],
      [0.08, 0.09],
    ],
    '#d8c28a',
    ink,
    0.01,
  );
  g.restore();
}
export function shelterWalls(g, t, v, shut) {
  const G = shelterGeo(t),
    K = shelterCols(t, v),
    pole = '#5a3a1e';
  if (G.rect) {
    const { hw, hh, dw } = G;
    // canvas sides slope in, so the inside edge is in shade
    g.save();
    g.beginPath();
    g.rect(-hw, -hh, 2 * hw, 2 * hh);
    g.clip();
    g.strokeStyle = 'rgba(0,0,0,.1)';
    g.lineWidth = 0.34;
    g.strokeRect(-hw, -hh, 2 * hw, 2 * hh);
    g.strokeStyle = 'rgba(0,0,0,.1)';
    g.lineWidth = 0.16;
    g.strokeRect(-hw, -hh, 2 * hw, 2 * hh);
    g.restore();
    if (t === 'ridgetent')
      fixed(() => {
        for (const sx of [-1, 1])
          for (const sy of [-1, 0, 1]) {
            const ax = sx * hw,
              ay = sy * hh * 0.85,
              px = sx * (hw + 0.32),
              py = sy * (hh * 0.85 + 0.22);
            L(g, ax, ay, px, py, 'rgba(60,45,30,.8)', 0.014);
            C(g, px, py, 0.035, pole, INK, 0.01);
          }
        L(g, 0, -hh, 0, -hh - 0.3, 'rgba(60,45,30,.8)', 0.014);
        C(g, 0, -hh - 0.3, 0.035, pole, INK, 0.01);
        for (const s of [-1, 1]) {
          L(g, s * dw, hh, s * (dw + 0.22), hh + 0.28, 'rgba(60,45,30,.8)', 0.014);
          C(g, s * (dw + 0.22), hh + 0.28, 0.035, pole, INK, 0.01);
        }
      });
    else
      for (const [x, y] of [
        [-0.95, -0.95],
        [0.95, -0.95],
        [-0.95, 0.95],
        [0.95, 0.95],
      ])
        C(g, x, y, 0.04, pole);
    const pts = [
      [-dw, hh],
      [-hw, hh],
      [-hw, -hh],
      [hw, -hh],
      [hw, hh],
      [dw, hh],
    ];
    const line = (c, w) => {
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.strokeStyle = c;
      g.lineWidth = w;
      g.lineJoin = 'round';
      g.lineCap = 'round';
      g.stroke();
    };
    line(K.ink, 0.11);
    line(mute(K.wall), 0.065);
    C(g, 0, -hh, 0.055, pole, INK, 0.015);
    for (const s of [-1, 1]) C(g, s * dw, hh, 0.05, pole, INK, 0.015);
    if (shut) curtainFlap(g, -dw, dw, hh - 0.02, mute(K.cur), K.ink);
    else for (const s of [-1, 1]) curtainBunch(g, s * (dw - 0.02), hh - 0.1, s > 0 ? 0 : Math.PI, mute(K.cur), K.ink);
    return;
  }
  const { r, dw } = G,
    ga = Math.asin(dw / r),
    a0 = Math.PI / 2 + ga,
    a1 = Math.PI / 2 - ga + TAU;
  fixed(() => {
    g.save();
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    g.clip();
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    g.strokeStyle = 'rgba(0,0,0,.2)';
    g.lineWidth = 0.42;
    g.stroke();
    g.restore();
    const arc = (c, w) => {
      g.beginPath();
      g.arc(0, 0, r, a0, a1);
      g.strokeStyle = c;
      g.lineWidth = w;
      g.lineCap = 'butt';
      g.stroke();
    };
    arc(INK, 0.18);
    arc(mute(K.wall), 0.13);
    const at = (f, rr) => {
      const a = a0 + (a1 - a0) * f;
      return [Math.cos(a) * rr, Math.sin(a) * rr, a];
    };
    if (v === 0) {
      for (let i = 0; i < 46; i++) {
        const [x, y] = at(hx(i, 1700), r + (hx(i, 1701) - 0.5) * 0.08);
        C(g, x, y, 0.012 + hx(i, 1702) * 0.012, i % 2 ? 'rgba(60,40,20,.4)' : 'rgba(190,160,110,.45)');
      }
      for (let i = 1; i < 24; i++) {
        const [x, y, a] = at(i / 24, r);
        L(
          g,
          x - Math.cos(a) * 0.06,
          y - Math.sin(a) * 0.06,
          x + Math.cos(a) * 0.06,
          y + Math.sin(a) * 0.06,
          'rgba(50,30,15,.3)',
          0.01,
        );
      }
    } else if (v === 1) {
      for (let i = 1; i < 14; i++) {
        const [x, y] = at(i / 14, r);
        C(g, x, y, 0.04, pole, INK, 0.012);
      }
      for (let i = 0; i < 13; i++) {
        const [x, y, a] = at((i + 0.5) / 14, r);
        for (const d of [-0.03, 0.03])
          L(
            g,
            x - Math.cos(a) * 0.05 + Math.cos(a + 1.57) * d,
            y - Math.sin(a) * 0.05 + Math.sin(a + 1.57) * d,
            x + Math.cos(a) * 0.05 + Math.cos(a + 1.57) * d,
            y + Math.sin(a) * 0.05 + Math.sin(a + 1.57) * d,
            'rgba(230,215,180,.5)',
            0.008,
          );
      }
    } else if (v === 2) {
      for (let i = 1; i < 26; i++) {
        const [x, y, a] = at(i / 26, r);
        L(
          g,
          x - Math.cos(a) * 0.065,
          y - Math.sin(a) * 0.065,
          x + Math.cos(a) * 0.065,
          y + Math.sin(a) * 0.065,
          'rgba(30,18,8,.55)',
          0.012,
        );
      }
    } else {
      const n = 20;
      for (let i = 0; i < n; i++) {
        const [x, y, a] = at((i + 0.5) / n, r + (hx(i, 1705) - 0.5) * 0.03);
        g.save();
        g.translate(x, y);
        g.rotate(a + 1.57);
        g.beginPath();
        g.ellipse(0, 0, 0.13 + hx(i, 1706) * 0.03, 0.07, 0, 0, TAU);
        g.fillStyle = mute(i % 3 ? '#8a857c' : '#6e6a64');
        g.fill();
        g.strokeStyle = INK;
        g.lineWidth = 0.016;
        g.stroke();
        g.restore();
      }
    }
    for (const a of [a0, a1]) C(g, Math.cos(a) * r, Math.sin(a) * r, 0.07, pole, INK, 0.015);
    if (shut) {
      for (const [c, w] of [
        [INK, 0.15],
        [mute(K.cur), 0.11],
      ]) {
        g.beginPath();
        g.arc(0, 0, r, Math.PI / 2 - ga, Math.PI / 2 + ga);
        g.strokeStyle = c;
        g.lineWidth = w;
        g.lineCap = 'butt';
        g.stroke();
      }
      for (let i = 1; i < 6; i++) {
        const a = Math.PI / 2 - ga + (2 * ga * i) / 6;
        L(
          g,
          Math.cos(a) * (r - 0.045),
          Math.sin(a) * (r - 0.045),
          Math.cos(a) * (r + 0.045),
          Math.sin(a) * (r + 0.045),
          'rgba(30,18,8,.3)',
          0.01,
        );
      }
      L(g, 0, r - 0.055, 0, r + 0.055, INK, 0.02);
    } else
      for (const s of [1, -1]) {
        const ph = Math.PI / 2 - s * (ga - 0.02),
          rr = r - 0.13,
          x = Math.cos(ph) * rr,
          y = Math.sin(ph) * rr,
          dx = s * Math.sin(ph),
          dy = -s * Math.cos(ph);
        curtainBunch(g, x, y, Math.atan2(dy, dx), mute(K.cur), INK);
      }
  });
}
export function shelterDark(g, t, v) {
  const G = shelterGeo(t);
  g.fillStyle = 'rgba(5,6,9,.95)';
  g.beginPath();
  if (G.rect) g.rect(-G.hw, -G.hh, 2 * G.hw, 2 * G.hh);
  else g.arc(0, 0, G.r, 0, TAU);
  g.fill();
  shelterWalls(g, t, v, true);
}
export function tentRoof(g) {
  RR(g, -0.85, -0.85, 1.7, 1.7, 0.05, '#c2ab7f', '#4a3a22', 0.04);
  P(
    g,
    [
      [-0.85, -0.85],
      [0, -0.85],
      [0, 0.85],
      [-0.85, 0.85],
    ],
    'rgba(0,0,0,.16)',
  );
  L(g, 0, -0.88, 0, 0.88, '#4a3a22', 0.05);
  for (const [x, y] of [
    [-0.95, -0.95],
    [0.95, -0.95],
    [-0.95, 0.95],
    [0.95, 0.95],
  ])
    C(g, x, y, 0.04, '#5a3a1e');
  curtainFlap(g, -0.3, 0.3, 0.85, mute('#a8915f'), '#4a3a22');
}
export function hutRoof(g) {
  const v = artVars.VAR % 4,
    r = 1.12;
  if (v === 0) coneRoof(g, r, 'thatch', 1610);
  else if (v === 2) coneRoof(g, r, 'shake', 1611);
  else if (v === 1)
    fixed(() => {
      const n = 8;
      for (let i = 0; i < n; i++) {
        const b0 = (i / n) * TAU,
          b1 = ((i + 1) / n) * TAU,
          c = ['#8a6a4a', '#a08060', '#7a5a3e', '#9a7a58'][i % 4];
        g.beginPath();
        g.moveTo(0, 0);
        for (let k = 0; k <= 8; k++) {
          const a = b0 + ((b1 - b0) * k) / 8,
            rr = r - 0.02 + 0.025 * Math.sin(a * 9);
          g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        g.closePath();
        g.fillStyle = mute(c);
        g.fill();
        g.strokeStyle = INK;
        g.lineWidth = 0.025;
        g.stroke();
      }
      g.save();
      g.setLineDash([0.035, 0.035]);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + 0.04;
        L(
          g,
          Math.cos(a) * 0.26,
          Math.sin(a) * 0.26,
          Math.cos(a) * (r - 0.08),
          Math.sin(a) * (r - 0.08),
          '#e3dcc8',
          0.012,
        );
      }
      g.restore();
      g.save();
      g.beginPath();
      g.arc(0, 0, r, 0, TAU);
      g.clip();
      const gr = g.createLinearGradient(-r, -r, r, r);
      gr.addColorStop(0, 'rgba(255,246,220,.2)');
      gr.addColorStop(0.5, 'rgba(0,0,0,0)');
      gr.addColorStop(1, 'rgba(28,20,44,.38)');
      g.fillStyle = gr;
      g.fillRect(-r, -r, 2 * r, 2 * r);
      g.restore();
      C(g, 0, 0, 0.23, '#5a3a1e', INK, 0.025);
      C(g, 0, 0, 0.13, '#1e140c', INK, 0.015);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        L(g, Math.cos(a) * 0.13, Math.sin(a) * 0.13, Math.cos(a) * 0.23, Math.sin(a) * 0.23, '#8a6a44', 0.02);
      }
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + 0.8;
        L(g, Math.cos(a) * 0.3, Math.sin(a) * 0.3, Math.cos(a) * 1.17, Math.sin(a) * 1.17, 'rgba(60,40,20,.7)', 0.014);
        C(g, Math.cos(a) * 1.17, Math.sin(a) * 1.17, 0.035, '#5a3a1e', INK, 0.01);
      }
    });
  else
    fixed(() => {
      C(g, 0, 0, r, '#6d7444', INK, 0.04);
      g.save();
      g.beginPath();
      g.arc(0, 0, r, 0, TAU);
      g.clip();
      for (let i = 0; i < 5; i++)
        blob(
          g,
          (hx(i, 1723) - 0.5) * 1.3,
          (hx(i, 1724) - 0.5) * 1.3,
          0.14 + hx(i, 1725) * 0.12,
          1726 + i,
          'rgba(70,95,35,.45)',
        );
      for (let i = 0; i < 240; i++) {
        const a = hx(i, 1720) * TAU,
          d = Math.sqrt(hx(i, 1721)) * r,
          x = Math.cos(a) * d,
          y = Math.sin(a) * d,
          an = hx(i, 1722) * TAU;
        L(
          g,
          x,
          y,
          x + Math.cos(an) * 0.07,
          y + Math.sin(an) * 0.07,
          ['rgba(55,75,28,.6)', 'rgba(150,160,85,.55)', 'rgba(95,72,40,.45)'][i % 3],
          0.014,
        );
      }
      for (let k = 1; k < 4; k++) C(g, 0, 0, (r * k) / 4, null, 'rgba(40,35,20,.22)', 0.012);
      const gr = g.createLinearGradient(-r, -r, r, r);
      gr.addColorStop(0, 'rgba(255,246,220,.18)');
      gr.addColorStop(0.5, 'rgba(0,0,0,0)');
      gr.addColorStop(1, 'rgba(28,20,44,.38)');
      g.fillStyle = gr;
      g.fillRect(-r, -r, 2 * r, 2 * r);
      g.restore();
      C(g, 0, 0, r, null, INK, 0.04);
      C(g, 0, 0, 0.19, '#7d786f', INK, 0.02);
      C(g, 0, 0, 0.1, '#1a1512', INK, 0.012);
    });
  fixed(() => curtainFlap(g, -0.3, 0.3, r - 0.02, mute(HUT_CUR[v]), INK));
}

/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  STAMPS.knownarea = {
    name: 'Known area · half dark (DM only)',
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
        knownIcon(g, 'rgba(60,120,210,.3)', '#3d7fd6', '#1b3f73');
      });
    },
  };
  for (const t of SHELTERS) {
    const b = STAMPS[t];
    if (!b) continue;
    STAMPS[t + '~open'] = Object.assign({}, b, {
      shelter: 0,
      shOpen: 1,
      sh: 'none',
      noGen: 1,
      draw(g) {
        shelterWalls(g, t, artVars.VAR, false);
      },
    });
    STAMPS[t + '~dark'] = Object.assign({}, b, {
      shelter: 0,
      shOpen: 1,
      sh: 'none',
      noGen: 1,
      draw(g) {
        shelterDark(g, t, artVars.VAR);
      },
    });
  }
}
