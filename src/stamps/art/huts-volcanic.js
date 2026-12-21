// Stamp art: dormers, awnings, round huts and volcanic caves.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import { artVars } from '../kit/art-vars.js';
import { TAU, mulberry } from '../../terrain/art/texture-kit.js';
import { C, INK, L, P, RR, mute } from '../kit/draw.js';
import { STAMPS, glowC, hx, rockShape } from './core-set.js';
import { fixed } from './cabin-town.js';
import { blob } from './wear-details.js';
import { lavaBlob, ridge, roofFacet, stake } from './ships-roofs-caves.js';
import { hutRoof } from './shelters.js';

/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  Object.assign(STAMPS, {
    dormer: {
      name: 'Dormer window',
      cat: 'Buildings & town',
      roof: 1,
      w: 1,
      h: 1,
      nv: 3,
      noGen: 1,
      draw(g) {
        const mat = ['slate', 'shingle', 'thatch'][artVars.VAR];
        fixed(() => {
          roofFacet(
            g,
            [
              [-0.45, -0.45],
              [0, -0.45],
              [0, 0.25],
              [-0.45, 0.25],
            ],
            mat,
            [-1, 0],
            3,
          );
          roofFacet(
            g,
            [
              [0, -0.45],
              [0.45, -0.45],
              [0.45, 0.25],
              [0, 0.25],
            ],
            mat,
            [1, 0],
            4,
          );
          ridge(
            g,
            [
              [0, -0.45],
              [0, 0.25],
            ],
            mat,
          );
          RR(g, -0.32, 0.25, 0.64, 0.2, 0.02, '#5a3a1e', INK, 0.02);
          RR(g, -0.24, 0.28, 0.48, 0.13, 0.01, '#2a3440', INK, 0.012);
          L(g, 0, 0.28, 0, 0.41, '#5a3a1e', 0.015);
        });
      },
    },
    /* ===== town ===== */
    ruts: {
      name: 'Cart-track ruts',
      cat: 'Paths',
      decal: 1,
      nat: 1,
      nojit: 1,
      w: 1.4,
      h: 1,
      nv: 3,
      draw(g) {
        fixed(() => {
          const bend = artVars.VAR === 2 ? 0.25 : 0;
          for (const s of [-1, 1]) {
            g.beginPath();
            for (let i = 0; i <= 20; i++) {
              const t = i / 20,
                x = -0.7 + t * 1.4,
                y = s * 0.27 + bend * (t * t) + 0.02 * Math.sin(t * 9 + s);
              i ? g.lineTo(x, y) : g.moveTo(x, y);
            }
            g.strokeStyle = 'rgba(80,52,30,.5)';
            g.lineWidth = 0.15;
            g.lineCap = 'round';
            g.stroke();
            g.strokeStyle = 'rgba(74,34,22,.7)';
            g.lineWidth = 0.03;
            g.stroke();
          }
          if (artVars.VAR === 1)
            for (let i = 0; i < 3; i++)
              blob(
                g,
                -0.5 + i * 0.5,
                i % 2 ? 0.27 : -0.27,
                0.1,
                1600 + i,
                'rgba(90,120,130,.5)',
                'rgba(74,34,22,.4)',
                0.012,
                0.5,
              );
          for (let i = 0; i < 8; i++)
            C(g, -0.65 + hx(i, 1605) * 1.3, (hx(i, 1606) - 0.5) * 0.2, 0.02, 'rgba(110,80,40,.5)');
        });
      },
    },
    awning: {
      name: 'Market awning',
      cat: 'Buildings & town',
      w: 2,
      h: 1.3,
      sh: 'rect',
      nv: 6,
      noGen: 1,
      draw(g) {
        const AW = [
          ['#c44a3a', '#efe2c0'],
          ['#2f4a7a', '#efe2c0'],
          ['#3d6a3a', '#e0c98a'],
          ['#c9a234', '#efe2c0'],
          ['#5a3a6b', '#d2a54c'],
          ['#d88a2a', '#7a2431'],
        ][artVars.VAR];
        fixed(() => {
          RR(g, -1, -0.6, 2, 1.05, 0.02, AW[1], INK, 0.035);
          g.save();
          g.beginPath();
          g.rect(-1, -0.6, 2, 1.05);
          g.clip();
          for (let x = -1; x < 1; x += 0.4) RR(g, x, -0.6, 0.2, 1.05, 0, AW[0]);
          const gr = g.createLinearGradient(0, -0.6, 0, 0.45);
          gr.addColorStop(0, 'rgba(255,250,230,.2)');
          gr.addColorStop(1, 'rgba(30,20,40,.25)');
          g.fillStyle = gr;
          g.fillRect(-1, -0.6, 2, 1.05);
          g.restore();
          for (let i = 0; i < 10; i++) {
            const x = -1 + i * 0.2;
            g.beginPath();
            g.arc(x + 0.1, 0.45, 0.1, 0, Math.PI);
            g.fillStyle = mute(i % 2 ? AW[1] : AW[0]);
            g.fill();
            g.strokeStyle = INK;
            g.lineWidth = 0.02;
            g.stroke();
          }
          RR(g, -1, -0.6, 2, 1.05, 0.02, null, INK, 0.035);
          for (const s of [-1, 1]) C(g, s * 0.95, 0.5, 0.05, '#6b4524', INK, 0.015);
        });
      },
    },
    roundhut: {
      name: 'Round hut',
      cat: 'Buildings & town',
      w: 2.4,
      h: 2.4,
      nv: 4,
      noGen: 1,
      shelter: 1,
      draw(g) {
        hutRoof(g);
      },
    },
    /* ===== volcanic ===== */
    lavaface: {
      name: 'Lava-spouting face',
      cat: 'Rocks & caves',
      w: 2,
      h: 2.4,
      nv: 3,
      noGen: 1,
      light: { r: 2.6, c: '255,140,50' },
      draw(g) {
        fixed(() => {
          const st = ['#d0a040', '#6a5a52', '#7a6a60'][artVars.VAR];
          glowC(g, 1.2, 0.3, '255,140,50');
          g.beginPath();
          g.moveTo(-0.85, -1.0);
          g.quadraticCurveTo(0, -1.35, 0.85, -1.0);
          g.quadraticCurveTo(1.0, -0.2, 0.6, 0.3);
          g.quadraticCurveTo(0, 0.55, -0.6, 0.3);
          g.quadraticCurveTo(-1.0, -0.2, -0.85, -1.0);
          g.fillStyle = mute(st);
          g.fill();
          g.strokeStyle = INK;
          g.lineWidth = 0.045;
          g.stroke();
          g.save();
          g.clip();
          const gr = g.createLinearGradient(-1, -1.2, 1, 0.5);
          gr.addColorStop(0, 'rgba(255,250,220,.3)');
          gr.addColorStop(1, 'rgba(40,20,10,.35)');
          g.fillStyle = gr;
          g.fillRect(-1.1, -1.4, 2.2, 2);
          g.restore();
          if (artVars.VAR === 1)
            for (const s of [-1, 1])
              P(
                g,
                [
                  [s * 0.55, -1.0],
                  [s * 0.95, -1.5],
                  [s * 0.78, -0.85],
                ],
                '#4a3a34',
                INK,
                0.025,
              );
          for (const s of [-1, 1]) {
            P(
              g,
              [
                [s * 0.15, -0.58],
                [s * 0.5, -0.66],
                [s * 0.46, -0.5],
                [s * 0.18, -0.46],
              ],
              '#ffd860',
              INK,
              0.02,
            );
            L(g, s * 0.1, -0.75, s * 0.55, -0.85, INK, 0.04);
          }
          P(
            g,
            [
              [-0.06, -0.45],
              [0.06, -0.45],
              [0.1, -0.2],
              [-0.1, -0.2],
            ],
            null,
            'rgba(40,20,10,.6)',
            0.02,
          );
          if (artVars.VAR === 0) {
            for (let i = 0; i < 5; i++) {
              const x = -0.45 + i * 0.225;
              L(g, x, 0.05, x * 0.8, 0.45, '#a07a2a', 0.07);
              L(g, x, 0.05, x * 0.8, 0.45, 'rgba(255,240,180,.4)', 0.02);
            }
          }
          RR(g, -0.3, -0.12, 0.6, 0.26, 0.1, '#2a1210', INK, 0.03);
          const lg = g.createLinearGradient(0, 0, 0, 1.2);
          lg.addColorStop(0, '#ffe27a');
          lg.addColorStop(0.5, '#f5902a');
          lg.addColorStop(1, '#c8401a');
          g.beginPath();
          g.moveTo(-0.22, 0);
          g.quadraticCurveTo(-0.3, 0.6, -0.35, 1.2);
          g.lineTo(0.35, 1.2);
          g.quadraticCurveTo(0.3, 0.6, 0.22, 0);
          g.closePath();
          g.fillStyle = lg;
          g.fill();
          g.strokeStyle = 'rgba(120,30,10,.8)';
          g.lineWidth = 0.02;
          g.stroke();
          for (let i = 0; i < 4; i++) L(g, -0.15 + i * 0.1, 0.1, -0.18 + i * 0.12, 1.1, 'rgba(255,240,160,.6)', 0.015);
          if (artVars.VAR === 2) {
            blob(g, 0.55, -0.6, 0.35, 1620, '#1a1210', INK, 0.025);
            for (let i = 0; i < 4; i++)
              rockShape(g, 0.9 + hx(i, 1621) * 0.2, -0.2 + hx(i, 1622) * 0.4, 0.08, 1623 + i, st);
          }
        });
      },
    },
    rockbridge: {
      name: 'Natural rock bridge',
      cat: 'Rocks & caves',
      w: 4,
      h: 2,
      nv: 3,
      noGen: 1,
      nojit: 1,
      draw(g) {
        fixed(() => {
          const col = ['#3a3236', '#7a7468', '#3a3236'][artVars.VAR],
            hi = ['#5a5056', '#9a9488', '#5a5056'][artVars.VAR];
          const top = [],
            bot = [];
          for (let i = 0; i <= 12; i++) {
            const x = -1.95 + (i * 3.9) / 12,
              w = 0.62 + 0.18 * Math.cos(x * 1.4) + 0.06 * Math.sin(i * 2.3);
            top.push([x, -w - (hx(i, 1630) - 0.5) * 0.1]);
            bot.push([x, w + (hx(i, 1631) - 0.5) * 0.1]);
          }
          const bd = [...top, ...bot.reverse()];
          g.save();
          g.translate(0.12, 0.18);
          P(g, bd, 'rgba(10,6,8,.45)', null);
          g.restore();
          P(g, bd, col, INK, 0.05);
          P(
            g,
            top
              .map(([x, y]) => [x, y + 0.06])
              .concat(
                top
                  .slice()
                  .reverse()
                  .map(([x, y]) => [x, y + 0.28]),
              ),
            hi,
            null,
          );
          for (let i = 0; i < 9; i++) {
            const x = -1.7 + i * 0.42,
              y = (hx(i, 1632) - 0.5) * 0.6;
            L(g, x, y, x + 0.2 + hx(i, 1633) * 0.2, y + (hx(i, 1634) - 0.5) * 0.3, 'rgba(10,6,8,.6)', 0.02);
          }
          for (let i = 0; i < 8; i++) {
            const s = i % 2 ? 1 : -1;
            rockShape(
              g,
              s * (1.9 + hx(i, 1635) * 0.2),
              (hx(i, 1636) - 0.5) * 1.2,
              0.1 + hx(i, 1637) * 0.1,
              1638 + i,
              col,
            );
          }
          if (artVars.VAR === 2) {
            P(
              g,
              [
                [-0.15, -0.9],
                [0.12, -0.85],
                [0.2, 0.0],
                [0.1, 0.85],
                [-0.18, 0.9],
                [-0.05, 0],
              ],
              '#120a0a',
              INK,
              0.025,
            );
          }
        });
      },
    },
    embers: {
      name: 'Floating embers',
      cat: 'Rocks & caves',
      w: 2,
      h: 2,
      sh: 'none',
      noOutline: 1,
      nv: 3,
      noGen: 1,
      light: { r: 1, c: '255,120,50', cv: ['255,140,60', '220,50,40', '255,140,60'], off: [2] },
      draw(g) {
        fixed(() => {
          const n = [18, 26, 8][artVars.VAR];
          for (let i = 0; i < n; i++) {
            const x = (hx(i, 1640) - 0.5) * 1.8,
              y = (hx(i, 1641) - 0.5) * 1.8,
              r = 0.012 + hx(i, 1642) * 0.03,
              c =
                artVars.VAR === 1
                  ? ['230,60,50', '200,40,40', '255,90,70'][i % 3]
                  : ['255,150,60', '255,200,110', '240,100,40'][i % 3];
            const gr = g.createRadialGradient(x, y, 0, x, y, r * 4);
            gr.addColorStop(0, `rgba(${c},.55)`);
            gr.addColorStop(1, `rgba(${c},0)`);
            g.fillStyle = gr;
            g.fillRect(x - r * 4, y - r * 4, r * 8, r * 8);
            g.beginPath();
            g.arc(x, y, r, 0, TAU);
            g.fillStyle = `rgba(${c},.95)`;
            g.fill();
          }
        });
      },
    },
    fireorb: {
      name: 'Fire orb',
      cat: 'Rocks & caves',
      w: 1.4,
      h: 1.4,
      sh: 'none',
      noOutline: 1,
      nv: 3,
      noGen: 1,
      light: { r: 3, c: '255,150,60' },
      draw(g) {
        fixed(() => {
          const r = [0.38, 0.3, 0.22][artVars.VAR];
          const gr = g.createRadialGradient(0, 0, 0, 0, 0, r * 1.9);
          gr.addColorStop(0, 'rgba(255,200,90,.7)');
          gr.addColorStop(1, 'rgba(255,120,40,0)');
          g.fillStyle = gr;
          g.fillRect(-r * 2, -r * 2, r * 4, r * 4);
          for (let i = 0; i < 7; i++) {
            const a = hx(i, 1650) * TAU;
            g.save();
            g.rotate(a);
            g.beginPath();
            g.moveTo(r * 0.6, -r * 0.25);
            g.quadraticCurveTo(r * 1.4, 0, r * 1.5 + hx(i, 1651) * r * 0.5, r * 0.3);
            g.quadraticCurveTo(r * 1.1, r * 0.2, r * 0.6, r * 0.25);
            g.fillStyle = 'rgba(245,130,40,.75)';
            g.fill();
            g.restore();
          }
          const cg = g.createRadialGradient(-r * 0.2, -r * 0.2, 0, 0, 0, r);
          cg.addColorStop(0, '#fffbe0');
          cg.addColorStop(0.4, '#ffd060');
          cg.addColorStop(0.8, '#f08a2a');
          cg.addColorStop(1, '#c84a1a');
          g.beginPath();
          g.arc(0, 0, r, 0, TAU);
          g.fillStyle = cg;
          g.fill();
          if (artVars.VAR === 1)
            for (let i = 0; i < 10; i++) {
              const a = hx(i, 1652) * TAU,
                d = r * (1.6 + hx(i, 1653));
              L(
                g,
                Math.cos(a) * r * 1.1,
                Math.sin(a) * r * 1.1,
                Math.cos(a) * d,
                Math.sin(a) * d,
                'rgba(255,210,110,.7)',
                0.018,
              );
            }
        });
      },
    },
    lavapool: {
      name: 'Lava pool',
      cat: 'Rocks & caves',
      w: 3,
      h: 2,
      nv: 3,
      noGen: 1,
      light: { r: 2.6, c: '255,130,50' },
      draw(g) {
        lavaBlob(g, 0, 0, [1.05, 0.8, 1.2][artVars.VAR], 1660 + artVars.VAR, 0.62);
        if (artVars.VAR === 2)
          fixed(() => {
            for (let i = 0; i < 5; i++)
              rockShape(
                g,
                (hx(i, 1665) - 0.5) * 1.4,
                (hx(i, 1666) - 0.5) * 0.6,
                0.1 + hx(i, 1667) * 0.08,
                1668 + i,
                '#2a2224',
              );
          });
      },
    },
    lavacrack: {
      name: 'Lava fissures',
      cat: 'Rocks & caves',
      decal: 1,
      w: 2,
      h: 2,
      nv: 3,
      light: { r: 1.5, c: '255,120,45' },
      draw(g) {
        fixed(() => {
          const R = mulberry(1670 + artVars.VAR * 13);
          const paths = [];
          for (let k = 0; k < [3, 5, 2][artVars.VAR]; k++) {
            let x = (R() - 0.5) * 1.4,
              y = (R() - 0.5) * 1.4,
              a = R() * TAU;
            const p = [[x, y]];
            for (let i = 0; i < 6; i++) {
              a += (R() - 0.5) * 1.2;
              x += Math.cos(a) * 0.16;
              y += Math.sin(a) * 0.16;
              p.push([x, y]);
            }
            paths.push(p);
          }
          for (const [c, w] of [
            ['rgba(40,14,10,.7)', 0.17],
            ['rgba(200,70,25,.9)', 0.085],
            ['rgba(255,210,110,.95)', 0.035],
          ]) {
            g.strokeStyle = c;
            g.lineWidth = w;
            g.lineCap = 'round';
            g.lineJoin = 'round';
            for (const p of paths) {
              g.beginPath();
              p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
              g.stroke();
            }
          }
        });
      },
    },
    redcrystals: {
      name: 'Red crystals',
      cat: 'Rocks & caves',
      nat: 1,
      w: 1.4,
      h: 1.4,
      nv: 3,
      noGen: 1,
      light: { r: 2, c: '255,70,60' },
      draw(g) {
        fixed(() => {
          glowC(g, 1, 0.3, '255,70,60');
          const n = [6, 4, 9][artVars.VAR];
          for (let i = 0; i < n; i++) {
            const a = artVars.VAR === 2 ? -Math.PI / 2 + (hx(i, 1680) - 0.5) * 2.2 : hx(i, 1680) * TAU,
              l = (artVars.VAR === 1 ? 0.45 : 0.25) + hx(i, 1681) * 0.25,
              w = artVars.VAR === 1 ? 0.12 : 0.08;
            g.save();
            g.rotate(a);
            P(
              g,
              [
                [0, -w],
                [l, 0],
                [0, w],
                [-0.05, 0],
              ],
              ['#c8303a', '#e0505a', '#a82030'][i % 3],
              '#3a0a10',
              0.02,
            );
            P(
              g,
              [
                [0, -w],
                [l, 0],
                [0, 0],
              ],
              'rgba(255,200,200,.35)',
            );
            g.restore();
          }
        });
      },
    },
    spikepen: {
      name: 'Spiked pen',
      cat: 'Rocks & caves',
      w: 3,
      h: 3,
      sh: 'none',
      nv: 3,
      noGen: 1,
      nojit: 1,
      draw(g) {
        fixed(() => {
          const n = 26,
            r = 1.2;
          g.beginPath();
          g.arc(0, 0, r, 1.78, 1.17 + TAU);
          g.strokeStyle = INK;
          g.lineWidth = 0.12;
          g.stroke();
          g.strokeStyle = mute('#6b4a2b');
          g.lineWidth = 0.08;
          g.stroke();
          for (let i = 0; i < n; i++) {
            const a = (i / n) * TAU;
            if (a > 1.2 && a < 1.75) continue;
            if (artVars.VAR === 1 && hx(i, 1690) < 0.3) continue;
            stake(g, Math.cos(a) * r, Math.sin(a) * r, a + (hx(i, 1691) - 0.5) * 0.3, 0.32 + hx(i, 1692) * 0.1);
          }
          if (artVars.VAR === 1)
            for (let i = 0; i < 4; i++) {
              const a = hx(i, 1693) * TAU;
              stake(g, Math.cos(a) * (r + 0.25), Math.sin(a) * (r + 0.25), a + 1.4, 0.4);
            }
          if (artVars.VAR === 2) {
            g.beginPath();
            g.arc(0, 0, r - 0.05, Math.PI * 1.1, Math.PI * 1.9);
            g.lineTo(0, 0);
            g.closePath();
            g.fillStyle = mute('#8a6a4a');
            g.fill();
            g.strokeStyle = INK;
            g.lineWidth = 0.025;
            g.stroke();
            for (let i = 0; i < 3; i++) {
              const a = Math.PI * (1.25 + i * 0.2);
              L(g, 0, 0, Math.cos(a) * (r - 0.05), Math.sin(a) * (r - 0.05), 'rgba(40,25,10,.4)', 0.012);
            }
            const bone = (x, y, a) => {
              g.save();
              g.translate(x, y);
              g.rotate(a);
              L(g, -0.12, 0, 0.12, 0, '#e3dcc8', 0.035);
              for (const s of [-1, 1]) {
                C(g, s * 0.12, -0.02, 0.025, '#e3dcc8');
                C(g, s * 0.12, 0.02, 0.025, '#e3dcc8');
              }
              g.restore();
            };
            bone(0.3, 0.4, 0.5);
            bone(-0.2, 0.6, 2);
            bone(0.55, 0.1, 1.2);
          }
        });
      },
    },
    basaltrock: {
      name: 'Basalt rocks',
      cat: 'Rocks & caves',
      nat: 1,
      w: 1.6,
      h: 1.6,
      nv: 3,
      noGen: 1,
      draw(g) {
        fixed(() => {
          const n = [3, 5, 1][artVars.VAR];
          for (let i = 0; i < n; i++) {
            const x = n === 1 ? 0 : (hx(i, 1700) - 0.5) * 0.9,
              y = n === 1 ? 0 : (hx(i, 1701) - 0.5) * 0.9,
              r = n === 1 ? 0.55 : 0.2 + hx(i, 1702) * 0.15;
            g.save();
            g.translate(x + 0.03, y + 0.05);
            rockShape(g, 0, 0, r, 1703 + i, '#2a1a18');
            g.restore();
            rockShape(g, x, y, r, 1703 + i, ['#3a3438', '#2e2a2e', '#44404a'][i % 3]);
            L(g, x - r * 0.5, y + r * 0.6, x + r * 0.4, y + r * 0.7, 'rgba(240,100,40,.7)', 0.02);
          }
        });
      },
    },
  });
}
