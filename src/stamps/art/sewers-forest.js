// Stamp art: sewers, cave-ins and deep forest.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import { artVars } from '../kit/art-vars.js';
import { TAU } from '../../terrain/art/texture-kit.js';
import { C, INK, L, P, RR, foliage, mute, treeClumps } from '../kit/draw.js';
import { STAMPS, hx, rockShape } from './core-set.js';
import { fixed } from './cabin-town.js';
import { blob } from './wear-details.js';
import { blades } from './foliage-farm.js';
import { PLANK14 } from './ships-roofs-caves.js';

/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  Object.assign(STAMPS, {
    /* ===== sewer & dungeon ===== */
    pipeoutlet: {
      name: 'Sewer pipe outlet',
      cat: 'Dungeon',
      w: 1.4,
      h: 1.6,
      nv: 3,
      noGen: 1,
      hug: 1,
      draw(g) {
        fixed(() => {
          if (artVars.VAR !== 2) {
            const gr = g.createLinearGradient(0, -0.3, 0, 0.8);
            gr.addColorStop(0, 'rgba(120,135,60,.85)');
            gr.addColorStop(1, 'rgba(120,135,60,0)');
            g.beginPath();
            g.moveTo(-0.18, -0.4);
            g.quadraticCurveTo(-0.3, 0.4, -0.15, 0.8);
            g.lineTo(0.2, 0.8);
            g.quadraticCurveTo(0.3, 0.3, 0.18, -0.4);
            g.closePath();
            g.fillStyle = gr;
            g.fill();
          }
          g.beginPath();
          g.arc(0, -0.68, 0.52, 0, Math.PI);
          g.closePath();
          g.fillStyle = mute('#8f8a80');
          g.fill();
          g.strokeStyle = INK;
          g.lineWidth = 0.035;
          g.stroke();
          for (let i = 0; i < 7; i++) {
            const a = (i / 6) * Math.PI;
            L(
              g,
              Math.cos(a) * 0.3,
              -0.68 + Math.sin(a) * 0.3,
              Math.cos(a) * 0.52,
              -0.68 + Math.sin(a) * 0.52,
              'rgba(40,30,20,.5)',
              0.014,
            );
          }
          g.beginPath();
          g.arc(0, -0.68, 0.32, 0, Math.PI);
          g.closePath();
          g.fillStyle = '#0e0b0a';
          g.fill();
          g.strokeStyle = INK;
          g.lineWidth = 0.02;
          g.stroke();
          if (artVars.VAR === 1)
            for (let i = -2; i <= 2; i++)
              L(
                g,
                i * 0.12,
                -0.68,
                i * 0.12,
                -0.68 + Math.sqrt(Math.max(0, 0.1 - (i * 0.12) ** 2)) * 0.95,
                '#6a4a3a',
                0.035,
              );
          if (artVars.VAR === 2) {
            g.save();
            g.translate(0.15, 0.2);
            g.rotate(0.4);
            g.beginPath();
            g.ellipse(0, 0, 0.13, 0.07, 0, 0, TAU);
            g.fillStyle = '#5a4a44';
            g.fill();
            g.strokeStyle = INK;
            g.lineWidth = 0.015;
            g.stroke();
            C(g, 0.12, -0.01, 0.035, '#6a5a54');
            L(g, -0.12, 0, -0.32, 0.08, '#8a6a6a', 0.012);
            g.restore();
          }
        });
      },
    },
    slime: {
      name: 'Slime puddle',
      cat: 'Dungeon',
      decal: 1,
      w: 1.6,
      h: 1.6,
      nv: 3,
      draw(g) {
        fixed(() => {
          const n = [1, 3, 2][artVars.VAR];
          for (let i = 0; i < n; i++) {
            const x = n === 1 ? 0 : (hx(i, 1710) - 0.5) * 0.6,
              y = n === 1 ? 0 : (hx(i, 1711) - 0.5) * 0.6,
              r = n === 1 ? 0.6 : 0.25 + hx(i, 1712) * 0.15;
            blob(g, x, y, r, 1713 + i, 'rgba(110,140,50,.6)', 'rgba(50,70,20,.7)', 0.02);
            blob(g, x - r * 0.15, y - r * 0.15, r * 0.5, 1720 + i, 'rgba(170,200,90,.4)');
          }
          for (let i = 0; i < 6; i++) {
            const a = hx(i, 1725) * TAU,
              d = hx(i, 1726) * 0.45;
            C(g, Math.cos(a) * d, Math.sin(a) * d, 0.03, null, 'rgba(220,240,160,.7)', 0.01);
          }
        });
      },
    },
    lumber: {
      name: 'Loose lumber',
      cat: 'Clutter & details',
      w: 1.6,
      h: 1.2,
      nv: 3,
      noGen: 1,
      draw(g) {
        fixed(() => {
          if (artVars.VAR === 0)
            for (let i = 0; i < 6; i++) {
              const y = -0.4 + i * 0.16;
              RR(g, -0.7 + (i % 2) * 0.05, y, 1.35, 0.13, 0.01, PLANK14[i % 3], INK, 0.015);
            }
          if (artVars.VAR === 1)
            for (let i = 0; i < 6; i++) {
              g.save();
              g.translate((hx(i, 1730) - 0.5) * 0.6, (hx(i, 1731) - 0.5) * 0.5);
              g.rotate((hx(i, 1732) - 0.5) * 2);
              RR(g, -0.6, -0.06, 1.2, 0.12, 0.01, PLANK14[i % 3], INK, 0.015);
              g.restore();
            }
          if (artVars.VAR === 2)
            for (let i = 0; i < 5; i++) {
              g.save();
              g.translate((hx(i, 1733) - 0.5) * 0.7, (hx(i, 1734) - 0.5) * 0.5);
              g.rotate((hx(i, 1735) - 0.5) * 3);
              P(
                g,
                [
                  [-0.4, -0.06],
                  [0.3, -0.06],
                  [0.36, 0],
                  [0.28, 0.06],
                  [-0.4, 0.06],
                ],
                PLANK14[i % 3],
                INK,
                0.015,
              );
              C(g, -0.3, 0, 0.02, '#5a5f68');
              g.restore();
            }
        });
      },
    },
    cavein: {
      name: 'Cave-in rock pile',
      cat: 'Rocks & caves',
      nat: 1,
      w: 3,
      h: 3,
      nv: 3,
      noGen: 1,
      draw(g) {
        fixed(() => {
          const n = [14, 18, 10][artVars.VAR];
          const pts = [];
          for (let i = 0; i < n; i++) {
            const a = hx(i, 1740 + artVars.VAR) * TAU,
              d = Math.sqrt(hx(i, 1741 + artVars.VAR)) * 1.0;
            pts.push([Math.cos(a) * d, Math.sin(a) * d * 0.85, 0.25 + hx(i, 1742) * 0.22]);
          }
          pts.sort((a, b) => a[1] - b[1]);
          for (const [x, y, r] of pts) {
            g.save();
            g.translate(x + 0.04, y + 0.07);
            rockShape(g, 0, 0, r, Math.round(x * 100 + y * 37), '#4a4640');
            g.restore();
            rockShape(
              g,
              x,
              y,
              r,
              Math.round(x * 100 + y * 37),
              ['#d6d2c8', '#c8c4b8', '#e0dcd2'][Math.abs(Math.round(x * 10)) % 3],
            );
          }
          for (let i = 0; i < 12; i++)
            C(g, (hx(i, 1745) - 0.5) * 2.4, (hx(i, 1746) - 0.5) * 2.2, 0.03 + hx(i, 1747) * 0.03, '#bcb8ae', INK, 0.01);
        });
      },
    },
    /* ===== forest, camp & road ===== */
    butterflies: {
      name: 'Flower clump',
      cat: 'Trees & plants',
      nat: 1,
      noOutline: 1,
      sh: 'none',
      w: 1,
      h: 1,
      nv: 4,
      vn: ['Blue cornflowers', 'Orange marigolds', 'Mixed wildflowers', 'White daisies'],
      noGen: 1,
      draw(g) {
        fixed(() => {
          const P0 = [
            [['#4a84d8', '#2f62b8'], '#2a2a5a'],
            [['#f09a30', '#e07a20'], '#8a4a10'],
            [['#e85a8a', '#f0d040', '#a070d8', '#f4f0e0'], '#e0b030'],
            [['#f6f4ec', '#ece8dc'], '#e8b830'],
          ][artVars.VAR];
          for (let i = 0; i < 15; i++) {
            const a = hx(i, 2300) * TAU,
              l = 0.28 + hx(i, 2301) * 0.22;
            g.save();
            g.rotate(a);
            g.beginPath();
            g.moveTo(0.02, 0);
            g.quadraticCurveTo(l * 0.5, -l * 0.22, l, 0);
            g.quadraticCurveTo(l * 0.5, l * 0.22, 0.02, 0);
            g.fillStyle = i % 2 ? '#4f8a34' : '#3e7428';
            g.fill();
            g.strokeStyle = INK;
            g.lineWidth = 0.016;
            g.stroke();
            g.restore();
          }
          for (let i = 0; i < 15; i++) {
            const a = hx(i, 2310) * TAU,
              d = Math.sqrt(hx(i, 2311)) * 0.34,
              x = Math.cos(a) * d,
              y = Math.sin(a) * d,
              r = 0.045 + hx(i, 2312) * 0.025,
              col = P0[0][i % P0[0].length],
              np = artVars.VAR === 3 ? 9 : artVars.VAR === 0 ? 7 : 5;
            for (let k = 0; k < np; k++) {
              const b = (k / np) * TAU + hx(i, 2313);
              g.beginPath();
              g.ellipse(x + Math.cos(b) * r * 0.75, y + Math.sin(b) * r * 0.75, r * 0.55, r * 0.3, b, 0, TAU);
              g.fillStyle = col;
              g.fill();
              g.strokeStyle = 'rgba(42,32,23,.55)';
              g.lineWidth = 0.008;
              g.stroke();
            }
            g.beginPath();
            g.arc(x, y, r * 0.36, 0, TAU);
            g.fillStyle = P0[1];
            g.fill();
          }
        });
      },
    },
    bigleaf: {
      name: 'Big-leaf plant',
      cat: 'Trees & plants',
      nat: 1,
      noOutline: 1,
      sh: 'none',
      w: 1.4,
      h: 1.4,
      nv: 4,
      draw(g) {
        const pal = [
          ['#3f7a2c', '#5f9a3c'],
          ['#3f7a2c', '#5f9a3c'],
          ['#3f7a2c', '#5f9a3c'],
          ['#1f5a4a', '#2f7a62'],
        ][artVars.VAR];
        const n = 7;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + hx(i, 1760) * 0.4,
            l = 0.42 + hx(i, 1761) * 0.16;
          g.save();
          g.rotate(a);
          g.beginPath();
          g.moveTo(0, 0);
          g.quadraticCurveTo(l * 0.5, -l * 0.32, l, 0);
          g.quadraticCurveTo(l * 0.5, l * 0.32, 0, 0);
          g.fillStyle = mute(pal[i % 2]);
          g.fill();
          g.strokeStyle = INK;
          g.lineWidth = 0.022;
          g.stroke();
          L(g, 0.02, 0, l * 0.92, 0, 'rgba(220,240,180,.5)', 0.012);
          for (let k = 1; k < 4; k++) {
            const x = (l * k) / 4;
            L(g, x, 0, x + l * 0.08, -l * 0.12, 'rgba(30,50,20,.35)', 0.008);
            L(g, x, 0, x + l * 0.08, l * 0.12, 'rgba(30,50,20,.35)', 0.008);
          }
          g.restore();
        }
        if (artVars.VAR === 1 || artVars.VAR === 2)
          fixed(() => {
            for (let i = 0; i < 4; i++) {
              const a = hx(i, 1763) * TAU,
                d = 0.15 + hx(i, 1764) * 0.15,
                x = Math.cos(a) * d,
                y = Math.sin(a) * d;
              for (let k = 0; k < 5; k++) {
                const b = (k / 5) * TAU;
                C(g, x + Math.cos(b) * 0.045, y + Math.sin(b) * 0.045, 0.035, artVars.VAR === 1 ? '#f2c030' : '#f4f0e8');
              }
              C(g, x, y, 0.03, artVars.VAR === 1 ? '#c87a20' : '#e8c040');
            }
          });
      },
    },
    mossyboulder: {
      name: 'Mossy boulder',
      cat: 'Rocks & caves',
      nat: 1,
      w: 2,
      h: 1.6,
      nv: 4,
      noGen: 1,
      draw(g) {
        fixed(() => {
          g.save();
          g.scale(1.25, 1);
          rockShape(g, 0, 0, 0.62, 1770 + artVars.VAR, ['#8f8a80', '#9a948a', '#7f7a72', '#a39d90'][artVars.VAR]);
          g.restore();
          for (let i = 0; i < [9, 14, 5, 18][artVars.VAR]; i++) {
            const a = hx(i, 1771) * Math.PI * 1.4 + Math.PI * 0.8,
              d = hx(i, 1772) * 0.45;
            blob(
              g,
              Math.cos(a) * d * 1.2,
              Math.sin(a) * d - 0.08,
              0.07 + hx(i, 1773) * 0.08,
              1774 + i,
              i % 3 ? 'rgba(95,135,50,.85)' : 'rgba(130,165,70,.85)',
            );
          }
          blades(g, -0.6, 0.5, 6, 0.12, 0.22, ['#6f9a3c', '#86b04c'], 1780, 1, -Math.PI / 2);
          blades(g, 0.65, 0.45, 5, 0.12, 0.2, ['#6f9a3c', '#86b04c'], 1781, 1, -Math.PI / 2);
        });
      },
    },
    canopytree: {
      name: 'Canopy tree (tinted)',
      cat: 'Trees & plants',
      nat: 1,
      w: 3,
      h: 3,
      nv: 6,
      noGen: 1,
      draw(g) {
        const P6 = [
          ['#1f5a4a', '#2f7a62', '#5aa88a'],
          ['#6a6a24', '#9a9a34', '#cfc260'],
          ['#2f4a1c', '#4a6a26', '#6f8f36'],
          ['#8a5a1a', '#c08a2a', '#e8c050'],
          ['#4f7a1c', '#7aa82a', '#b0d04a'],
          ['#1a3a3a', '#2a5a52', '#3f7a6a'],
        ];
        fixed(() => foliage(g, treeClumps(1.3, 8, 1790, 0.52), P6[artVars.VAR % 6]));
      },
    },
    shadowpool: {
      name: 'Soft shadow',
      cat: 'Wear & decals',
      decal: 1,
      w: 3,
      h: 3,
      nv: 3,
      draw(g) {
        fixed(() => {
          const sp =
            artVars.VAR === 2
              ? [
                  [-0.5, -0.3, 0.8],
                  [0.5, 0.2, 0.9],
                  [-0.1, 0.6, 0.7],
                ]
              : [[0, 0, 1.35]];
          for (const [x, y, r] of sp) {
            const sx = artVars.VAR === 1 ? 1 : 1,
              sy = artVars.VAR === 1 ? 0.55 : 1;
            g.save();
            g.translate(x, y);
            g.scale(sx, sy);
            const gr = g.createRadialGradient(0, 0, 0, 0, 0, r);
            gr.addColorStop(0, 'rgba(28,18,40,.5)');
            gr.addColorStop(0.6, 'rgba(28,18,40,.3)');
            gr.addColorStop(1, 'rgba(28,18,40,0)');
            blob(g, 0, 0, r, 1800 + Math.round(x * 10), gr);
            g.restore();
          }
        });
      },
    },
    cookspit: {
      name: 'Cooking spit / pot',
      cat: 'Travel & camp',
      w: 1.4,
      h: 1.4,
      sh: 'none',
      nv: 3,
      noGen: 1,
      draw(g) {
        fixed(() => {
          if (artVars.VAR === 0) {
            for (let i = 0; i < 3; i++) {
              const a = (i / 3) * TAU - Math.PI / 2;
              L(g, 0, 0, Math.cos(a) * 0.6, Math.sin(a) * 0.6, '#6b4524', 0.045);
            }
            C(g, 0, 0, 0.24, '#2f2f32', INK, 0.025);
            C(g, 0, 0, 0.18, '#8a5a32');
            for (let i = 0; i < 4; i++) C(g, (hx(i, 1810) - 0.5) * 0.2, (hx(i, 1811) - 0.5) * 0.2, 0.03, '#c8a060');
          }
          if (artVars.VAR === 1) {
            for (const s of [-1, 1]) {
              L(g, s * 0.6, -0.12, s * 0.6, 0.12, '#6b4524', 0.045);
              C(g, s * 0.6, 0, 0.05, '#5a3a1e', INK, 0.012);
            }
            L(g, -0.62, 0, 0.62, 0, '#5a5f68', 0.025);
            RR(g, -0.28, -0.12, 0.56, 0.24, 0.11, '#9a5a30', INK, 0.02);
            L(g, -0.2, -0.05, 0.2, -0.05, 'rgba(255,220,160,.4)', 0.015);
          }
          if (artVars.VAR === 2) {
            for (let i = 0; i < 3; i++) {
              const a = (i / 3) * TAU;
              rockShape(g, Math.cos(a) * 0.26, Math.sin(a) * 0.26, 0.09, 1812 + i, '#8a857c');
            }
            C(g, 0, 0, 0.22, '#2f2f32', INK, 0.025);
            C(g, 0, 0, 0.16, '#6a8a3a');
            L(g, 0.1, -0.1, 0.35, -0.35, '#8a6238', 0.025);
          }
        });
      },
    },
    sinkhole: {
      name: 'Sinkhole / cave mouth',
      cat: 'Rocks & caves',
      w: 4,
      h: 3,
      nv: 3,
      noGen: 1,
      nojit: 1,
      draw(g) {
        fixed(() => {
          const rx = [1.5, 1.2, 1.6][artVars.VAR],
            ry = [1.0, 1.1, 0.9][artVars.VAR];
          const gr = g.createRadialGradient(0, 0.1, 0, 0, 0, rx);
          gr.addColorStop(0, '#0c0808');
          gr.addColorStop(0.6, '#1e1614');
          gr.addColorStop(1, '#3a302a');
          blob(g, 0, 0, rx, 1820 + artVars.VAR, gr, INK, 0.04, ry / rx);
          for (let i = 0; i < 24; i++) {
            const a = (i / 24) * TAU,
              x = Math.cos(a) * rx * 0.92,
              y = Math.sin(a) * ry * 0.92;
            L(g, x, y, x * 0.7, y * 0.7, 'rgba(120,100,80,.35)', 0.015);
          }
          const n = artVars.VAR === 1 ? 16 : 10;
          for (let i = 0; i < n; i++) {
            const a = artVars.VAR === 1 ? (i / n) * TAU : Math.PI * (1.05 + (i / (n - 1)) * 0.9),
              x = Math.cos(a) * rx * 1.02,
              y = Math.sin(a) * ry * 1.02;
            rockShape(g, x, y, 0.18 + hx(i, 1825) * 0.1, 1826 + i, ['#c9c2b4', '#b7b0a3', '#d6cfc2'][i % 3]);
          }
          if (artVars.VAR !== 1)
            for (let i = 0; i < 10; i++) {
              const a = hx(i, 1830) * TAU,
                d = 1.3 + hx(i, 1831) * 0.5;
              C(
                g,
                Math.cos(a) * d * rx * 0.8,
                Math.sin(a) * d * ry * 0.8,
                0.05 + hx(i, 1832) * 0.04,
                '#b7b0a3',
                INK,
                0.012,
              );
            }
          if (artVars.VAR === 2) {
            for (let i = 0; i < 4; i++) {
              g.beginPath();
              const x0 = -1 + i * 0.6;
              g.moveTo(x0, -ry * 0.9);
              g.quadraticCurveTo(x0 + 0.1, -0.2, x0 - 0.05, 0.3);
              g.strokeStyle = mute('#6b4a2b');
              g.lineWidth = 0.04;
              g.stroke();
            }
          }
        });
      },
    },
  });
}
