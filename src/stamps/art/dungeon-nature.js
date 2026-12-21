// Stamp art: doors and gates, lights, dungeon dressing, trees, plants and rocks.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import { artVars } from '../kit/art-vars.js';
import { TAU } from '../../terrain/art/texture-kit.js';
import { C, GOLD, INK, L, P, PAL, RR, doorFrame, doorLeaf, flame, foliage, inkify, treeClumps } from '../kit/draw.js';
import { STAMPS, glowC, hx, rockShape } from './core-set.js';
import { fixed } from './cabin-town.js';
import { ddDraw } from './stairs-doors.js';

/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  Object.assign(STAMPS, {
    doubledoor: {
      name: 'Double door (2 wide)',
      cat: 'Walls & doors',
      w: 2,
      h: 0.24,
      snap: 'half',
      sh: 'rect',
      nv: 4,
      vn: ['Wooden double door', 'Castle gate (iron-banded)', 'Dungeon stone door', 'Iron double door'],
      draw(g) {
        ddDraw(g, artVars.VAR);
      },
    },
    irondoor: {
      name: 'Iron door',
      cat: 'Walls & doors',
      w: 1,
      h: 0.24,
      snap: 'half',
      sh: 'rect',
      draw(g) {
        doorFrame(g, 0.5, '#4a4640', '#1c1b19');
        doorLeaf(g, -0.4, 0.04, 0.8, 0.45, '#4a4e55', '#141518', 1);
      },
    },
    archway: {
      name: 'Open archway',
      cat: 'Walls & doors',
      w: 1,
      h: 0.32,
      snap: 'half',
      sh: 'none',
      draw(g) {
        RR(g, -0.5, -0.12, 1, 0.24, 0.02, 'rgba(0,0,0,.18)');
        for (const s of [-1, 1]) RR(g, s > 0 ? 0.38 : -0.66, -0.17, 0.28, 0.34, 0.03, '#5a554e', '#1c1b19', 0.04);
      },
    },
    portcullis: {
      name: 'Portcullis',
      cat: 'Walls & doors',
      w: 1,
      h: 0.16,
      snap: 'half',
      sh: 'none',
      draw(g) {
        RR(g, -0.5, -0.04, 1, 0.08, 0.02, '#3a3d42', '#111214', 0.02);
        for (let x = -0.42; x <= 0.43; x += 0.12) C(g, x, 0, 0.035, '#6a7078', '#111214', 0.012);
      },
    },
    torch: {
      name: 'Wall torch',
      cat: 'Dungeon',
      w: 0.5,
      h: 0.5,
      snap: 'half',
      sh: 'none',
      light: { r: 2.5, c: '255,170,80' },
      draw(g) {
        glowC(g, 0.9, 0.35, '255,170,70');
        RR(g, -0.06, -0.16, 0.12, 0.32, 0.03, '#3a3a3a', '#111', 0.02);
        flame(g, 0.13);
      },
    },
    lantern: {
      name: 'Lantern',
      cat: 'Travel & camp',
      w: 0.5,
      h: 0.5,
      light: { r: 2.5, c: '255,200,110' },
      draw(g) {
        glowC(g, 0.8, 0.3, '255,200,110');
        C(g, 0, 0, 0.15, '#2f2f2f', '#0d0d0d', 0.03);
        C(g, 0, 0, 0.09, '#ffd76a');
      },
    },
    coffin: {
      name: 'Coffin',
      cat: 'Dungeon',
      w: 1,
      h: 2,
      sh: 'rect',
      draw(g) {
        P(
          g,
          [
            [-0.25, -0.95],
            [0.25, -0.95],
            [0.42, -0.5],
            [0.3, 0.95],
            [-0.3, 0.95],
            [-0.42, -0.5],
          ],
          '#5a3a20',
          '#1e1208',
          0.05,
        );
        L(g, 0, -0.65, 0, 0.15, GOLD, 0.05);
        L(g, -0.18, -0.4, 0.18, -0.4, GOLD, 0.05);
      },
    },
    sarcophagus: {
      name: 'Sarcophagus',
      cat: 'Dungeon',
      w: 1.1,
      h: 2.1,
      sh: 'rect',
      draw(g) {
        RR(g, -0.52, -1.02, 1.04, 2.04, 0.08, '#8d877c', '#2f2c28', 0.05);
        RR(g, -0.4, -0.9, 0.8, 1.8, 0.05, null, 'rgba(0,0,0,.3)', 0.025);
        C(g, 0, -0.55, 0.15, '#a39d92', 'rgba(0,0,0,.3)', 0.02);
        RR(g, -0.22, -0.36, 0.44, 1.05, 0.16, '#a39d92', 'rgba(0,0,0,.3)', 0.02);
        L(g, -0.12, -0.1, 0.12, 0.1, 'rgba(0,0,0,.25)', 0.03);
        L(g, 0.12, -0.1, -0.12, 0.1, 'rgba(0,0,0,.25)', 0.03);
      },
    },
    cage: {
      name: 'Iron cage',
      cat: 'Dungeon',
      w: 1,
      h: 1,
      draw(g) {
        RR(g, -0.42, -0.42, 0.84, 0.84, 0.04, 'rgba(0,0,0,.25)', '#3a3d42', 0.05);
        for (const v of [-0.21, 0, 0.21]) {
          L(g, v, -0.42, v, 0.42, '#4d5157', 0.03);
          L(g, -0.42, v, 0.42, v, '#4d5157', 0.03);
        }
      },
    },
    trapdoor: {
      name: 'Trapdoor',
      cat: 'Dungeon',
      w: 1,
      h: 1,
      sh: 'none',
      draw(g) {
        RR(g, -0.4, -0.4, 0.8, 0.8, 0.03, '#6b4a2b', '#24150a', 0.05);
        for (const x of [-0.2, 0, 0.2]) L(g, x, -0.38, x, 0.38, 'rgba(36,21,10,.5)', 0.02);
        for (const x of [-0.25, 0.25]) RR(g, x - 0.07, -0.42, 0.14, 0.1, 0.02, '#2a2a2c');
        C(g, 0, 0.25, 0.07, null, '#9a9a9a', 0.025);
      },
    },
    pit: {
      name: 'Pit',
      cat: 'Rocks & caves',
      w: 1,
      h: 1,
      sh: 'none',
      draw(g) {
        const gr = g.createRadialGradient(0, 0, 0, 0, 0, 0.45);
        gr.addColorStop(0, '#000');
        gr.addColorStop(0.7, '#0d0b0a');
        gr.addColorStop(1, '#2e2924');
        C(g, 0, 0, 0.45, gr, '#1a1715', 0.04);
      },
    },
    spikes: {
      name: 'Spike trap',
      cat: 'Dungeon',
      w: 1,
      h: 1,
      sh: 'none',
      draw(g) {
        RR(g, -0.45, -0.45, 0.9, 0.9, 0.03, '#3a3a3c', '#151516', 0.04);
        for (let i = 0; i < 4; i++)
          for (let j = 0; j < 4; j++) {
            const x = -0.3 + i * 0.2,
              y = -0.3 + j * 0.2;
            C(g, x, y, 0.06, '#9a9ca0', '#2a2a2c', 0.015);
            C(g, x - 0.015, y - 0.015, 0.02, '#e0e2e6');
          }
      },
    },
    lever: {
      name: 'Lever',
      cat: 'Dungeon',
      w: 0.6,
      h: 0.6,
      draw(g) {
        RR(g, -0.16, -0.1, 0.32, 0.2, 0.03, '#3a3a3c', '#111', 0.02);
        L(g, 0, 0, 0.18, -0.22, '#8a8d92', 0.05);
        C(g, 0.18, -0.22, 0.06, '#a33a2a', '#3a100a', 0.015);
      },
    },
    cobweb: {
      name: 'Cobweb',
      cat: 'Dungeon',
      w: 1,
      h: 1,
      sh: 'none',
      draw(g) {
        const c = 'rgba(235,235,235,.6)',
          o = -0.5,
          n = 6;
        for (let i = 0; i <= n; i++) {
          const a = ((i / n) * Math.PI) / 2;
          L(g, o, o, o + Math.cos(a) * 0.85, o + Math.sin(a) * 0.85, c, 0.012);
        }
        for (const r of [0.2, 0.38, 0.56, 0.74]) {
          g.beginPath();
          for (let i = 0; i <= n; i++) {
            const a = ((i / n) * Math.PI) / 2,
              rr = r * (i % 2 ? 0.92 : 1);
            g.lineTo(o + Math.cos(a) * rr, o + Math.sin(a) * rr);
          }
          g.strokeStyle = c;
          g.lineWidth = 0.012;
          g.stroke();
        }
      },
    },
    magiccircle: {
      name: 'Magic circle',
      cat: 'Dungeon',
      w: 2,
      h: 2,
      sh: 'none',
      light: { r: 2.5, c: '180,130,255' },
      draw(g) {
        glowC(g, 1.1, 0.25, '180,130,255');
        const c = '#c7a6ff';
        C(g, 0, 0, 0.92, null, c, 0.04);
        C(g, 0, 0, 0.74, null, c, 0.02);
        g.beginPath();
        for (let i = 0; i <= 5; i++) {
          const a = -Math.PI / 2 + (i * 2 * TAU) / 5;
          g.lineTo(Math.cos(a) * 0.74, Math.sin(a) * 0.74);
        }
        g.strokeStyle = c;
        g.lineWidth = 0.025;
        g.stroke();
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * TAU;
          C(g, Math.cos(a) * 0.83, Math.sin(a) * 0.83, 0.022, c);
        }
      },
    },
    treasure: {
      name: 'Treasure pile',
      cat: 'Dungeon',
      w: 1,
      h: 1,
      draw(g) {
        for (let i = 0; i < 34; i++) {
          const a = hx(i, 20) * TAU,
            r = Math.sqrt(hx(i, 21)) * 0.36;
          C(
            g,
            Math.cos(a) * r,
            Math.sin(a) * r,
            0.07,
            i % 9 === 0 ? '#c0304a' : i % 11 === 0 ? '#2f7fd0' : '#e8c34a',
            '#7a5a12',
            0.012,
          );
        }
        C(g, -0.06, -0.08, 0.025, '#fff8d0');
        C(g, 0.12, 0.06, 0.02, '#fff8d0');
      },
    },
    statue: {
      name: 'Statue',
      cat: 'Dungeon',
      w: 1,
      h: 1,
      draw(g) {
        RR(g, -0.42, -0.42, 0.84, 0.84, 0.04, '#7d786f', '#2c2a26', 0.04);
        g.beginPath();
        g.ellipse(0, 0.06, 0.3, 0.17, 0, 0, TAU);
        g.fillStyle = '#a7a196';
        g.fill();
        g.strokeStyle = inkify('#3a3833');
        g.lineWidth = 0.03;
        g.stroke();
        C(g, 0, -0.02, 0.13, '#b9b3a7', '#3a3833', 0.025);
      },
    },
    fountain: {
      name: 'Fountain',
      cat: 'Dungeon',
      w: 2,
      h: 2,
      draw(g) {
        C(g, 0, 0, 0.95, '#8a857c', '#2f2c28', 0.05);
        C(g, 0, 0, 0.78, '#2f6a8c', '#22201d', 0.03);
        for (const r of [0.6, 0.42]) C(g, 0, 0, r, null, 'rgba(255,255,255,.22)', 0.02);
        C(g, 0, 0, 0.22, '#9a958b', '#2f2c28', 0.04);
        C(g, 0, 0, 0.09, '#bfe6ff');
      },
    },
    grate: {
      name: 'Drain grate',
      cat: 'Dungeon',
      w: 1,
      h: 1,
      sh: 'none',
      draw(g) {
        RR(g, -0.35, -0.35, 0.7, 0.7, 0.04, '#141416', '#4a4c50', 0.06);
        for (const x of [-0.18, 0, 0.18]) L(g, x, -0.33, x, 0.33, '#4a4c50', 0.05);
      },
    },
    blood: {
      name: 'Blood stain',
      cat: 'Dungeon',
      w: 1,
      h: 1,
      nat: 1,
      sh: 'none',
      draw(g) {
        for (let i = 0; i < 9; i++) {
          const a = hx(i, 30) * TAU,
            r = hx(i, 31) * 0.25;
          C(g, Math.cos(a) * r, Math.sin(a) * r, 0.06 + hx(i, 32) * 0.14, 'rgba(110,10,14,.7)');
        }
      },
    },
    altar: {
      name: 'Altar',
      cat: 'Dungeon',
      w: 2,
      h: 1,
      sh: 'rect',
      light: { r: 1.6, c: '255,200,120' },
      draw(g) {
        RR(g, -0.9, -0.42, 1.8, 0.84, 0.04, '#8d877d', '#2f2c28', 0.05);
        g.fillStyle = '#7a2431';
        g.fillRect(-0.25, -0.42, 0.5, 0.84);
        for (const x of [-0.7, 0.7]) {
          C(g, x, -0.22, 0.07, '#f4ecd6', '#a89c80', 0.015);
          C(g, x, -0.22, 0.03, '#ffcf5a');
        }
      },
    },
    // trees, plants, rocks
    bigtree: {
      name: 'Large tree',
      cat: 'Trees & plants',
      w: 3,
      h: 3,
      nat: 1,
      draw(g) {
        foliage(g, treeClumps(1.25, 9, 5, 0.52), PAL.oak);
      },
    },
    darktree: {
      name: 'Dark oak',
      cat: 'Trees & plants',
      w: 2,
      h: 2,
      nat: 1,
      draw(g) {
        foliage(g, treeClumps(0.8, 6, 7, 0.5), PAL.dark);
      },
    },
    grove: {
      name: 'Tree cluster',
      cat: 'Trees & plants',
      w: 3,
      h: 2.4,
      nat: 1,
      draw(g) {
        const b = [];
        for (const [ox, oy, R, sd] of [
          [-0.7, 0.15, 0.62, 11],
          [0.55, -0.2, 0.7, 12],
          [0.15, 0.55, 0.5, 13],
        ])
          for (const [x, y, r] of treeClumps(R, 6, sd, 0.5)) b.push([x + ox, y + oy, r]);
        foliage(g, b, PAL.oak);
      },
    },
    shrubs: {
      name: 'Shrubs',
      cat: 'Trees & plants',
      w: 1.4,
      h: 1,
      nat: 1,
      draw(g) {
        const b = [];
        for (const [ox, oy, R, sd] of [
          [-0.3, 0.05, 0.26, 21],
          [0.28, -0.05, 0.3, 22],
        ])
          for (const [x, y, r] of treeClumps(R, 4, sd, 0.45)) b.push([x + ox, y + oy, r]);
        foliage(g, b, PAL.bush);
      },
    },
    deadtree: {
      name: 'Dead tree',
      cat: 'Trees & plants',
      w: 2,
      h: 2,
      nat: 1,
      draw(g) {
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * TAU + 0.3,
            l = 0.6 + ((i * 37) % 5) * 0.06,
            ex = Math.cos(a) * l,
            ey = Math.sin(a) * l;
          L(g, 0, 0, ex, ey, '#3d2f22', 0.11);
          L(g, 0, 0, ex, ey, '#5a4532', 0.06);
          const mx = ex * 0.55,
            my = ey * 0.55;
          for (const s of [-0.6, 0.6])
            L(g, mx, my, mx + Math.cos(a + s) * 0.28, my + Math.sin(a + s) * 0.28, '#4a3a2a', 0.04);
        }
        C(g, 0, 0, 0.16, '#4a3828', '#2a1f15', 0.03);
      },
    },
    palm: {
      name: 'Palm tree',
      cat: 'Trees & plants',
      w: 2,
      h: 2,
      nat: 1,
      draw(g) {
        for (let i = 0; i < 9; i++) {
          g.save();
          g.rotate((i / 9) * TAU);
          const lf = [];
          for (let k = 0; k < 16; k++) {
            const t = (k / 16) * TAU;
            lf.push([0.46 + Math.cos(t) * 0.48, Math.sin(t) * 0.13 * (1 + 0.25 * Math.sin(t * 5))]);
          }
          P(g, lf, i % 2 ? '#5b8a3e' : '#6a9748', INK, 0.03);
          L(g, 0.06, 0, 0.9, 0, '#2f5a22', 0.025);
          g.restore();
        }
        C(g, 0, 0, 0.13, '#7a5a32', '#3a2a14', 0.03);
      },
    },
    willow: {
      name: 'Willow',
      cat: 'Trees & plants',
      w: 2,
      h: 2,
      nat: 1,
      draw(g) {
        foliage(g, treeClumps(0.86, 9, 3, 0.55), PAL.willow);
      },
    },
    stump: {
      name: 'Tree stump',
      cat: 'Trees & plants',
      w: 1,
      h: 1,
      nat: 1,
      draw(g) {
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * TAU + 0.4;
          L(g, Math.cos(a) * 0.25, Math.sin(a) * 0.25, Math.cos(a) * 0.44, Math.sin(a) * 0.44, '#5a3d22', 0.08);
        }
        C(g, 0, 0, 0.32, '#6b4a2b', '#2e1d0e', 0.05);
        C(g, 0, 0, 0.25, '#b8915e');
        for (const r of [0.17, 0.09]) C(g, 0, 0, r, null, 'rgba(90,60,30,.6)', 0.02);
      },
    },
    reeds: {
      name: 'Reeds',
      cat: 'Trees & plants',
      w: 1,
      h: 1,
      nat: 1,
      sh: 'none',
      draw(g) {
        for (let i = 0; i < 28; i++) {
          const a = hx(i, 3) * TAU,
            l = 0.15 + hx(i, 7) * 0.3;
          L(
            g,
            Math.cos(a) * 0.04,
            Math.sin(a) * 0.04,
            Math.cos(a) * l,
            Math.sin(a) * l,
            i % 3 ? '#6f8f3a' : '#a39a5a',
            0.035,
          );
        }
      },
    },
    flowers: {
      name: 'Flowers',
      cat: 'Trees & plants',
      w: 1,
      h: 1,
      nat: 1,
      draw(g) {
        foliage(
          g,
          [
            [0, 0, 0.2],
            [0.18, 0.1, 0.14],
            [-0.17, 0.12, 0.14],
            [0, -0.2, 0.14],
          ],
          PAL.bush,
        );
        for (let i = 0; i < 9; i++) {
          const a = hx(i, 11) * TAU,
            r = hx(i, 12) * 0.28;
          C(
            g,
            Math.cos(a) * r,
            Math.sin(a) * r,
            0.05,
            ['#e85d75', '#f2d14b', '#ffffff', '#b07ce0'][i % 4],
            'rgba(0,0,0,.3)',
            0.01,
          );
        }
      },
    },
    boulders: {
      name: 'Boulders',
      cat: 'Rocks & caves',
      w: 2,
      h: 2,
      nat: 1,
      draw(g) {
        rockShape(g, -0.35, -0.2, 0.5, 1);
        rockShape(g, 0.42, 0.15, 0.42, 2, '#aaa396');
        rockShape(g, -0.1, 0.52, 0.3, 3, '#cbc4b6');
      },
    },
    pebbles: {
      name: 'Small stones',
      cat: 'Rocks & caves',
      w: 1,
      h: 1,
      nat: 1,
      sh: 'none',
      draw(g) {
        for (let i = 0; i < 10; i++)
          rockShape(
            g,
            (hx(i, 40) - 0.5) * 0.75,
            (hx(i, 41) - 0.5) * 0.75,
            0.06 + hx(i, 42) * 0.07,
            i + 10,
            ['#bfb8aa', '#a59e91', '#c4bdaf'][i % 3],
          );
      },
    },
    stalagmite: {
      name: 'Stalagmite',
      cat: 'Rocks & caves',
      w: 1,
      h: 1,
      nat: 1,
      draw(g) {
        C(g, 0, 0, 0.38, '#5e564c', '#221e1a', 0.04);
        C(g, 0.03, 0.03, 0.26, '#776d60');
        C(g, 0.05, 0.05, 0.14, '#948a7b');
        C(g, 0.06, 0.06, 0.05, '#b3a998');
      },
    },
    glowshroom: {
      name: 'Glowing fungi',
      cat: 'Rocks & caves',
      w: 1,
      h: 1,
      nat: 1,
      nv: 3,
      noGen: 1,
      light: { r: 1.8, c: '110,230,190', cv: ['110,230,190', '190,140,255', '255,200,110'] },
      draw(g) {
        const P3 = [
          ['#6fdcc0', '#2c6b5e', '110,230,190'],
          ['#b892f0', '#4e3378', '190,140,255'],
          ['#f2c66a', '#7a5420', '255,200,110'],
        ][artVars.VAR % 3];
        fixed(() => {
          glowC(g, 0.85, 0.35, P3[2]);
          for (let i = 0; i < 7; i++) {
            const a = hx(i, 61) * TAU,
              d = 0.08 + hx(i, 62) * 0.28,
              r = 0.05 + hx(i, 63) * 0.09,
              x = Math.cos(a) * d,
              y = Math.sin(a) * d;
            C(g, x, y, r, P3[0], P3[1], 0.018);
            C(g, x - r * 0.3, y - r * 0.3, r * 0.35, 'rgba(255,255,255,.6)');
            if (r > 0.09) {
              C(g, x + r * 0.35, y + r * 0.2, r * 0.14, 'rgba(255,255,255,.7)');
            }
          }
        });
      },
    },
    crystals: {
      name: 'Crystals',
      cat: 'Rocks & caves',
      w: 1,
      h: 1,
      nat: 1,
      light: { r: 2, c: '120,200,255' },
      draw(g) {
        glowC(g, 0.9, 0.3, '120,200,255');
        for (let i = 0; i < 6; i++) {
          const a = hx(i, 50) * TAU,
            l = 0.22 + hx(i, 51) * 0.22;
          g.save();
          g.rotate(a);
          P(
            g,
            [
              [0, -0.07],
              [l, 0],
              [0, 0.07],
              [-0.05, 0],
            ],
            '#6fc6f0',
            '#1d4a66',
            0.02,
          );
          P(
            g,
            [
              [0, -0.07],
              [l, 0],
              [0, 0],
            ],
            'rgba(255,255,255,.35)',
          );
          g.restore();
        }
      },
    },
    rubble: {
      name: 'Rubble',
      cat: 'Rocks & caves',
      w: 1,
      h: 1,
      nat: 1,
      sh: 'none',
      draw(g) {
        for (let i = 0; i < 9; i++) C(g, (hx(i, 70) - 0.5) * 0.7, (hx(i, 71) - 0.5) * 0.7, 0.1, 'rgba(120,112,100,.25)');
        for (let i = 0; i < 14; i++)
          rockShape(
            g,
            (hx(i, 72) - 0.5) * 0.75,
            (hx(i, 73) - 0.5) * 0.75,
            0.05 + hx(i, 74) * 0.08,
            i + 80,
            ['#6e6a64', '#7d7870', '#5a564f'][i % 3],
          );
      },
    },
  });
}
