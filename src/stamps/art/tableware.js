// Stamp art: tableware, books and scrolls, pegs, laundry, boots and herbs.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import { artVars } from '../kit/art-vars.js';
import { TAU } from '../../terrain/art/texture-kit.js';
import { C, INK, INK_RGB, L, P, RR, WOOD, WOOD_D, book, mute } from '../kit/draw.js';
import { STAMPS, hx } from './core-set.js';
import { BLANKETS, fixed } from './cabin-town.js';
import { MUD, ROPE, blob } from './wear-details.js';

/** Adds what this file sets up at start (stamps, tables, defaults). stamps/art/index.js calls it once, in v63's order. */
export function register() {
  Object.assign(STAMPS, {
    /* ----- Lived-in details ----- */
    plate: {
      name: 'Plate of food',
      cat: 'Clutter & details',
      w: 0.6,
      h: 0.6,
      sh: 'none',
      nv: 4,
      noGen: 1,
      draw(g) {
        C(g, 0, 0, 0.26, '#e8e2d0', '#6a5a45', 0.015);
        C(g, 0, 0, 0.19, null, 'rgba(106,90,69,.4)', 0.01);
        fixed(() => {
          if (artVars.VAR === 0) {
            C(g, 0, 0, 0.17, '#8a5a32');
            for (let i = 0; i < 7; i++)
              C(g, (hx(i, 710) - 0.5) * 0.22, (hx(i, 711) - 0.5) * 0.22, 0.025, i % 2 ? '#d8742a' : '#e0c070');
          } else if (artVars.VAR === 1) {
            L(g, -0.12, 0.1, 0.12, -0.1, '#efe6d0', 0.03);
            blob(g, -0.02, 0.02, 0.12, 712, '#8a4a28', '#3a1a0c', 0.012);
            for (let i = 0; i < 5; i++)
              C(g, 0.12 + (hx(i, 713) - 0.5) * 0.06, 0.1 + (hx(i, 714) - 0.5) * 0.06, 0.018, '#6f9a3c');
          } else if (artVars.VAR === 2) {
            for (let i = 0; i < 10; i++) C(g, (hx(i, 715) - 0.5) * 0.24, (hx(i, 716) - 0.5) * 0.24, 0.008, '#b08a5a');
            blob(g, 0.06, -0.04, 0.05, 717, '#c8904a');
          } else {
            g.beginPath();
            g.ellipse(-0.02, 0, 0.15, 0.06, 0, 0, TAU);
            g.fillStyle = '#9aa4a8';
            g.fill();
            g.strokeStyle = INK;
            g.lineWidth = 0.01;
            g.stroke();
            P(
              g,
              [
                [0.12, 0],
                [0.2, -0.06],
                [0.2, 0.06],
              ],
              '#9aa4a8',
              INK,
              0.01,
            );
            C(g, -0.12, -0.01, 0.012, '#151515');
          }
        });
      },
    },
    mug: {
      name: 'Mugs & cups',
      cat: 'Clutter & details',
      w: 0.5,
      h: 0.5,
      nv: 4,
      noGen: 1,
      draw(g) {
        const tank = (x, y) => {
          RR(g, x + 0.1, y - 0.03, 0.07, 0.06, 0.02, '#6b4524', '#24150a', 0.012);
          C(g, x, y, 0.12, '#8a5a32', '#24150a', 0.018);
          fixed(() => {
            C(g, x, y, 0.09, '#c9a040');
            C(g, x - 0.02, y - 0.02, 0.05, '#f4ecd6');
          });
        };
        if (artVars.VAR === 0) tank(0, 0);
        else if (artVars.VAR === 1) {
          tank(-0.1, -0.08);
          tank(0.1, 0.1);
        } else if (artVars.VAR === 2) {
          fixed(() => blob(g, 0.08, 0.08, 0.16, 720, 'rgba(170,130,50,.45)'));
          g.save();
          g.rotate(0.5);
          RR(g, -0.14, -0.08, 0.24, 0.16, 0.04, '#8a5a32', '#24150a', 0.016);
          g.restore();
        } else {
          fixed(() => {
            C(g, 0, 0, 0.1, '#b8b8c0', '#3a3a40', 0.015);
            C(g, 0, 0, 0.07, '#6a1a2a');
          });
        }
      },
    },
    jug: {
      name: 'Jug & bottle',
      cat: 'Clutter & details',
      w: 0.6,
      h: 0.6,
      nv: 3,
      noGen: 1,
      draw(g) {
        if (artVars.VAR === 2) {
          fixed(() => {
            C(g, -0.06, 0, 0.1, '#3a5a3a', '#151f15', 0.015);
            C(g, -0.06, 0, 0.04, '#b08a5a');
            C(g, -0.09, -0.03, 0.025, 'rgba(255,255,255,.35)');
            C(g, 0.14, 0.1, 0.08, '#b8b8c0', '#3a3a40', 0.012);
            C(g, 0.14, 0.1, 0.05, '#6a1a2a');
          });
        } else {
          const c = artVars.VAR ? '#8a8d92' : '#a8572e';
          P(
            g,
            [
              [0.17, -0.04],
              [0.27, 0],
              [0.17, 0.04],
            ],
            c,
            INK,
            0.012,
          );
          RR(g, -0.27, -0.04, 0.1, 0.08, 0.03, c, INK, 0.012);
          C(g, 0, 0, 0.2, c, INK, 0.02);
          C(g, 0, 0, 0.08, '#2a1408');
          C(g, -0.07, -0.07, 0.06, 'rgba(255,255,255,.18)');
        }
      },
    },
    bread: {
      name: 'Bread',
      cat: 'Clutter & details',
      w: 0.7,
      h: 0.5,
      nv: 3,
      noGen: 1,
      draw(g) {
        fixed(() => {
          if (artVars.VAR === 2) {
            C(g, 0, 0, 0.24, '#9a7040', '#3a2410', 0.018);
            for (const [x, y] of [
              [-0.08, -0.05],
              [0.08, -0.06],
              [0, 0.08],
            ])
              C(g, x, y, 0.08, '#c8904a', '#5a3a1a', 0.01);
          } else {
            g.beginPath();
            g.ellipse(0, 0, 0.28, 0.16, 0, 0, TAU);
            g.fillStyle = '#c8904a';
            g.fill();
            g.strokeStyle = INK;
            g.lineWidth = 0.015;
            g.stroke();
            for (const x of [-0.12, 0, 0.12]) L(g, x - 0.04, -0.08, x + 0.04, 0.08, 'rgba(90,50,20,.6)', 0.012);
            g.beginPath();
            g.ellipse(-0.06, -0.05, 0.14, 0.05, 0, 0, TAU);
            g.fillStyle = 'rgba(255,230,180,.25)';
            g.fill();
            if (artVars.VAR === 1) {
              for (let i = 0; i < 2; i++) {
                g.beginPath();
                g.ellipse(0.32 + i * 0.06, 0.04, 0.03, 0.12, 0, 0, TAU);
                g.fillStyle = '#f0dcb0';
                g.fill();
                g.strokeStyle = '#8a5a28';
                g.lineWidth = 0.01;
                g.stroke();
              }
              L(g, -0.2, 0.2, 0.15, 0.22, '#b8bcc2', 0.02);
              L(g, -0.32, 0.19, -0.2, 0.2, '#5a3a1e', 0.03);
            }
          }
        });
      },
    },
    cutlery: {
      name: 'Cutlery',
      cat: 'Clutter & details',
      w: 0.5,
      h: 0.5,
      sh: 'none',
      nv: 3,
      noGen: 1,
      draw(g) {
        const knife = (x, y, a) => {
          g.save();
          g.translate(x, y);
          g.rotate(a);
          L(g, 0, -0.2, 0, 0.02, '#b8bcc2', 0.025);
          L(g, 0, 0.02, 0, 0.18, '#5a3a1e', 0.035);
          g.restore();
        };
        const fork = (x, y, a) => {
          g.save();
          g.translate(x, y);
          g.rotate(a);
          L(g, 0, -0.08, 0, 0.18, '#b8bcc2', 0.022);
          for (const d of [-0.025, 0, 0.025]) L(g, d, -0.2, d, -0.08, '#b8bcc2', 0.01);
          L(g, -0.025, -0.08, 0.025, -0.08, '#b8bcc2', 0.014);
          g.restore();
        };
        const spoon = (x, y, a) => {
          g.save();
          g.translate(x, y);
          g.rotate(a);
          L(g, 0, -0.05, 0, 0.18, '#b8bcc2', 0.022);
          g.beginPath();
          g.ellipse(0, -0.12, 0.04, 0.06, 0, 0, TAU);
          g.fillStyle = '#b8bcc2';
          g.fill();
          g.strokeStyle = INK;
          g.lineWidth = 0.008;
          g.stroke();
          g.restore();
        };
        if (artVars.VAR === 0) {
          knife(-0.06, 0, 0);
          fork(0.06, 0, 0);
        } else if (artVars.VAR === 1) {
          spoon(0, 0, 0.5);
          knife(0, 0, -0.5);
        } else {
          knife(-0.1, 0.02, 0.9);
          fork(0.08, -0.05, -0.4);
          spoon(0.12, 0.12, 2);
        }
      },
    },
    openbook: {
      name: 'Book & quill',
      cat: 'Clutter & details',
      w: 0.7,
      h: 0.5,
      sh: 'none',
      nv: 3,
      noGen: 1,
      draw(g) {
        if (artVars.VAR === 2) {
          book(g, 0, 0.04, 0.1, '#7a2431');
          book(g, 0.02, 0, -0.15, '#2f4a6b');
          book(g, -0.01, -0.04, 0.3, '#3d6a3a');
          return;
        }
        RR(g, -0.3, -0.2, 0.6, 0.4, 0.02, '#5a2a1e', INK, 0.015);
        RR(g, -0.28, -0.18, 0.27, 0.36, 0.01, '#efe6d0', `rgba(${INK_RGB},.6)`, 0.008);
        RR(g, 0.01, -0.18, 0.27, 0.36, 0.01, '#efe6d0', `rgba(${INK_RGB},.6)`, 0.008);
        for (let i = 0; i < 6; i++) {
          L(g, -0.25, -0.12 + i * 0.05, -0.05, -0.12 + i * 0.05, 'rgba(60,40,30,.45)', 0.006);
          L(g, 0.04, -0.12 + i * 0.05, 0.24, -0.12 + i * 0.05, 'rgba(60,40,30,.45)', 0.006);
        }
        if (artVars.VAR === 1) {
          C(g, 0.3, 0.2, 0.05, '#1a1a22', INK, 0.01);
          L(g, 0.3, 0.2, 0.12, -0.08, '#efe8dc', 0.02);
          L(g, 0.18, 0.02, 0.12, -0.08, '#d8d0c0', 0.035);
        }
      },
    },
    scroll: {
      name: 'Scroll & map',
      cat: 'Clutter & details',
      w: 0.8,
      h: 0.5,
      sh: 'none',
      nv: 3,
      noGen: 1,
      draw(g) {
        if (artVars.VAR === 1) {
          for (let i = 0; i < 3; i++) {
            g.save();
            g.translate(0, -0.1 + i * 0.1);
            g.rotate((i - 1) * 0.15);
            RR(g, -0.3, -0.04, 0.6, 0.08, 0.04, '#e8dcc0', INK, 0.012);
            C(g, -0.3, 0, 0.035, '#d8ccb0', INK, 0.008);
            g.restore();
          }
          L(g, 0.02, -0.16, 0.02, 0.16, '#a8452a', 0.02);
          return;
        }
        RR(g, -0.3, -0.18, 0.6, 0.36, 0.01, artVars.VAR === 2 ? '#e0d0a8' : '#efe6d0', `rgba(${INK_RGB},.6)`, 0.01);
        for (const x of [-0.32, 0.32]) RR(g, x - 0.04, -0.21, 0.08, 0.42, 0.03, '#d8ccb0', INK, 0.012);
        if (artVars.VAR === 0)
          for (let i = 0; i < 5; i++)
            L(g, -0.22, -0.1 + i * 0.05, 0.2 - (i % 2) * 0.08, -0.1 + i * 0.05, 'rgba(60,40,30,.5)', 0.007);
        else {
          g.beginPath();
          g.moveTo(-0.2, -0.1);
          g.quadraticCurveTo(0, -0.02, -0.05, 0.12);
          g.strokeStyle = 'rgba(60,90,110,.7)';
          g.lineWidth = 0.01;
          g.stroke();
          L(g, 0.1, -0.03, 0.16, 0.03, '#a8452a', 0.012);
          L(g, 0.16, -0.03, 0.1, 0.03, '#a8452a', 0.012);
          C(g, 0.22, -0.1, 0.02, null, 'rgba(60,40,30,.6)', 0.006);
        }
      },
    },
    cards: {
      name: 'Cards & dice',
      cat: 'Clutter & details',
      w: 0.6,
      h: 0.6,
      sh: 'none',
      nv: 3,
      noGen: 1,
      draw(g) {
        const card = (x, y, a) => {
          g.save();
          g.translate(x, y);
          g.rotate(a);
          RR(g, -0.05, -0.07, 0.1, 0.14, 0.01, '#f4ecd8', INK, 0.008);
          C(g, 0, 0, 0.018, a > 0 ? '#a8452a' : '#1a1a22');
          g.restore();
        };
        const die = (x, y, a) => {
          g.save();
          g.translate(x, y);
          g.rotate(a);
          RR(g, -0.035, -0.035, 0.07, 0.07, 0.012, '#efe6d0', INK, 0.008);
          C(g, 0, 0, 0.008, '#1a1a1a');
          C(g, -0.018, -0.018, 0.008, '#1a1a1a');
          C(g, 0.018, 0.018, 0.008, '#1a1a1a');
          g.restore();
        };
        const coins = () => {
          for (let i = 0; i < 5; i++)
            C(g, 0.14 + (hx(i, 730) - 0.5) * 0.12, 0.12 + (hx(i, 731) - 0.5) * 0.1, 0.03, '#e0bc4a', '#7a5a12', 0.008);
        };
        if (artVars.VAR !== 1) for (let i = 0; i < 5; i++) card(-0.1 + i * 0.04, -0.02, -0.5 + i * 0.25);
        if (artVars.VAR !== 0) {
          die(-0.15, 0.15, 0.3);
          die(-0.05, 0.18, -0.4);
          coins();
        }
      },
    },
    cloakpeg: {
      name: 'Cloak on peg',
      cat: 'Clutter & details',
      hug: 1,
      w: 0.8,
      h: 0.5,
      sh: 'none',
      nv: 4,
      noGen: 1,
      draw(g) {
        RR(g, -0.38, -0.25, 0.76, 0.07, 0.02, '#6b4524', INK, 0.015);
        for (const x of [-0.2, 0.2]) C(g, x, -0.18, 0.03, '#4a2e16');
        fixed(() => {
          const c = ['#6a4a2a', '#3d5a32', '#7a2431', '#2f4a6b'][artVars.VAR];
          P(
            g,
            [
              [-0.12, -0.2],
              [0.12, -0.2],
              [0.24, 0.22],
              [-0.24, 0.22],
            ],
            c,
            INK,
            0.018,
          );
          L(g, 0, -0.18, 0, 0.2, 'rgba(0,0,0,.25)', 0.012);
          C(g, -0.2, -0.06, 0.07, c, INK, 0.012);
          if (artVars.VAR === 3) {
            C(g, 0.2, -0.08, 0.1, '#3a2a1a', INK, 0.015);
            C(g, 0.2, -0.08, 0.055, '#5a4028');
          }
        });
      },
    },
    laundry: {
      name: 'Laundry pile',
      cat: 'Clutter & details',
      nat: 1,
      w: 1,
      h: 1,
      nv: 4,
      noGen: 1,
      draw(g) {
        fixed(() => {
          const pal = [
            ['#efe6d0', '#8a5a32', '#2f4a6b'],
            ['#7a2431', '#e0d8c0', '#5a6a3a'],
            ['#c9a234', '#8a8478', '#efe6d0'],
            ['#5a3a6b', '#efe6d0', '#3d6a3a'],
          ][artVars.VAR];
          for (let i = 0; i < 6; i++) {
            const a = hx(i, 740) * TAU,
              d = hx(i, 741) * 0.2;
            blob(g, Math.cos(a) * d, Math.sin(a) * d, 0.14 + hx(i, 742) * 0.08, 745 + i, mute(pal[i % 3]), INK, 0.014);
          }
          for (let i = 0; i < 4; i++) {
            const a = hx(i, 743) * TAU;
            L(g, Math.cos(a) * 0.08, Math.sin(a) * 0.08, Math.cos(a) * 0.2, Math.sin(a) * 0.2, 'rgba(0,0,0,.25)', 0.01);
          }
        });
      },
    },
    draped: {
      name: 'Chair with blanket',
      cat: 'Clutter & details',
      w: 1,
      h: 1,
      sh: 'rect',
      nv: 4,
      noGen: 1,
      draw(g) {
        RR(g, -0.26, -0.2, 0.52, 0.48, 0.05, WOOD, WOOD_D, 0.04);
        RR(g, -0.3, -0.36, 0.6, 0.14, 0.04, '#6c4524', WOOD_D, 0.04);
        const [b1, b2] = BLANKETS[[0, 2, 3, 4][artVars.VAR]];
        fixed(() => {
          P(
            g,
            [
              [-0.34, -0.4],
              [0.34, -0.4],
              [0.3, -0.1],
              [0.18, 0.1],
              [-0.05, 0.02],
              [-0.3, 0.12],
            ],
            b1,
            '#3a1a14',
            0.02,
          );
          L(g, -0.3, -0.3, 0.3, -0.3, b2, 0.03);
          L(g, -0.2, -0.05, 0.2, -0.02, 'rgba(0,0,0,.2)', 0.012);
        });
      },
    },
    boots: {
      name: 'Boots',
      cat: 'Clutter & details',
      nat: 1,
      w: 0.6,
      h: 0.6,
      nv: 4,
      noGen: 1,
      draw(g) {
        fixed(() => {
          const c = ['#6b4524', '#2a2a2c', '#6b4524', '#5a3a20'][artVars.VAR];
          if (artVars.VAR === 3) blob(g, 0, 0.04, 0.26, 750, MUD);
          const boot = (x, y, a, tip) => {
            g.save();
            g.translate(x, y);
            g.rotate(a);
            if (tip) {
              RR(g, -0.06, -0.16, 0.12, 0.3, 0.05, c, INK, 0.015);
              RR(g, -0.05, -0.16, 0.1, 0.08, 0.04, 'rgba(0,0,0,.35)');
            } else {
              g.beginPath();
              g.ellipse(0, 0.05, 0.055, 0.1, 0, 0, TAU);
              g.fillStyle = c;
              g.fill();
              g.strokeStyle = INK;
              g.lineWidth = 0.014;
              g.stroke();
              C(g, 0, -0.04, 0.06, c, INK, 0.014);
              C(g, 0, -0.04, 0.04, '#1a120c');
            }
            g.restore();
          };
          boot(-0.08, 0, -0.1, false);
          boot(0.1, 0.02, artVars.VAR === 2 ? 1.3 : 0.08, artVars.VAR === 2);
        });
      },
    },
    potpegs: {
      name: 'Hanging pots',
      cat: 'Clutter & details',
      hug: 1,
      w: 1.2,
      h: 0.5,
      sh: 'none',
      nv: 3,
      noGen: 1,
      draw(g) {
        RR(g, -0.58, -0.25, 1.16, 0.07, 0.02, '#6b4524', INK, 0.015);
        const cu = artVars.VAR === 2;
        const pot = (x, r) => {
          L(g, x, -0.2, x, -0.12 + (0.17 - r), '#3a3a3e', 0.012);
          C(g, x, 0.07, r, cu ? '#c27a3a' : '#3a3a3e', INK, 0.015);
          C(g, x, 0.07, r * 0.6, cu ? '#8a4a20' : '#1e1e22');
        };
        const pan = (x) => {
          L(g, x, -0.2, x, -0.02, '#3a3a3e', 0.03);
          C(g, x, 0.1, 0.13, '#2a2a2c', INK, 0.015);
          C(g, x, 0.1, 0.09, '#3a3a3e');
        };
        if (artVars.VAR === 1) {
          pan(-0.35);
          L(g, 0, -0.2, 0, 0.15, '#8a8d92', 0.02);
          C(g, 0, 0.17, 0.04, '#8a8d92', INK, 0.01);
          pan(0.33);
        } else {
          pot(-0.38, 0.13);
          pot(-0.04, 0.16);
          pot(0.3, 0.11);
        }
      },
    },
    herbs: {
      name: 'Drying herbs',
      cat: 'Clutter & details',
      hug: 1,
      w: 1,
      h: 0.45,
      sh: 'none',
      nv: 3,
      noGen: 1,
      draw(g) {
        L(g, -0.5, -0.18, 0.5, -0.18, ROPE, 0.015);
        fixed(() => {
          if (artVars.VAR === 1) {
            for (let i = 0; i < 7; i++) {
              const x = -0.36 + i * 0.12,
                y = -0.1 + (i % 2) * 0.06;
              C(g, x, y, 0.05, '#efe8d8', INK, 0.01);
              L(g, x, y - 0.05, x, y - 0.02, '#d8c8a0', 0.01);
            }
            L(g, -0.4, -0.18, 0.4, -0.18, '#c8b080', 0.02);
            return;
          }
          for (let i = 0; i < 5; i++) {
            const x = -0.38 + i * 0.19,
              c = ['#6f8a3a', '#8a9a4a', '#5f7a3a'][i % 3];
            L(g, x, -0.18, x, -0.1, ROPE, 0.012);
            P(
              g,
              [
                [x - 0.03, -0.11],
                [x + 0.03, -0.11],
                [x + 0.07, 0.12],
                [x - 0.07, 0.12],
              ],
              c,
              INK,
              0.012,
            );
            for (let k = 0; k < 3; k++) L(g, x, -0.08, x + (k - 1) * 0.05, 0.1, 'rgba(40,60,20,.45)', 0.008);
          }
          if (artVars.VAR === 2)
            for (let i = 0; i < 4; i++)
              P(
                g,
                [
                  [-0.3 + i * 0.19, -0.16],
                  [-0.27 + i * 0.19, -0.16],
                  [-0.285 + i * 0.19, 0.02],
                ],
                '#b8352a',
                INK,
                0.008,
              );
        });
      },
    },
  });
}
