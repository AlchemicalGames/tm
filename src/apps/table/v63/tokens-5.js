// Who sees what, tokens, the ruler, spell areas and their marks and lasting effects, drawing tokens.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import './tokens-4.js'; // load order: this file's code runs after the one before it, as in v63
import { vs } from './vars.js';
import { V } from '../../../viewer/board.js';
import { draw } from '../../../viewer/frame.js';
import { dmStill } from './speed.js';
import { sh42 } from './tokens-2.js';
import {
  FX,
  FXC,
  fr,
  fxBlob,
  fxCells,
  fxEach,
  fxFlame,
  fxLeaf,
  fxOf,
  fxSeed,
  fxStalk,
  fxThorns,
  fxWallPts,
} from './tokens-3.js';
import { FXSTATIC } from './tokens-4.js';
import { dmOn, mkEl, tplOrigin, tplShade, tplVisible } from './tokens.js';
import { renderTplPanel } from './tv-2.js';
import { mapScene, sceneVars } from '../../../engine/scene/index.js';
import { ANIM_STILL, CELL, TAU, WIND, fxPuff } from '../../../stamps/art/index.js';

export const FXLIVE = {
  entangle(g, c) {
    const t = c.t;
    g.lineCap = 'round';
    fxEach(c, (x, y, i) => {
      if (fr(i, c, 20) > 0.6) return;
      const px = x + (fr(i, c, 21) - 0.5) * 0.6,
        py = y + (fr(i, c, 22) - 0.5) * 0.6,
        ph = fr(i, c, 23) * TAU,
        l = 0.4 + fr(i, c, 24) * 0.25;
      const P = fxStalk(
          g,
          px,
          py,
          fr(i, c, 25) * TAU,
          l,
          0.07,
          t * (0.8 + fr(i, c, 26) * 0.5),
          ph,
          i % 2 ? '#5c7a2c' : '#6f5530',
          1.3,
        ),
        e = P[P.length - 1];
      fxLeaf(g, e[0], e[1], t / 900 + ph, 0.06, '#80b04a');
    });
    return true;
  },
  spikes(g, c) {
    const t = c.t;
    g.lineCap = 'round';
    fxEach(c, (x, y, i) => {
      if (fr(i, c, 20) > 0.35) return;
      const a = fr(i, c, 21) * TAU + Math.sin(t / 900 + i) * 0.18;
      fxThorns(g, x + (fr(i, c, 22) - 0.5) * 0.6, y + (fr(i, c, 23) - 0.5) * 0.6, a, 0.3, '#5a6a30', c.sd + i);
    });
    return true;
  },
  grease(g, c) {
    const t = c.t;
    g.globalCompositeOperation = 'lighter';
    sceneVars.additive = 1; // TM0.7.2: a glow (see drawFrame)
    fxEach(c, (x, y, i) => {
      if (fr(i, c, 20) > 0.7) return;
      const h = ((t / 45 + i * 47 + fr(i, c, 21) * 360) % 360) | 0,
        px = x + Math.sin(t / 2300 + i) * 0.18,
        py = y + Math.cos(t / 2900 + i * 1.3) * 0.18;
      const gr = g.createRadialGradient(px, py, 0, px, py, 0.42);
      gr.addColorStop(0, `hsla(${h},85%,62%,.3)`);
      gr.addColorStop(0.6, `hsla(${(h + 70) % 360},85%,58%,.16)`);
      gr.addColorStop(1, `hsla(${(h + 140) % 360},80%,55%,0)`);
      g.fillStyle = gr;
      g.beginPath();
      g.arc(px, py, 0.42, 0, TAU);
      g.fill();
      const p = Math.sin(t / (500 + fr(i, c, 22) * 600) + i * 2.1);
      if (p > 0.93) {
        const r = ((p - 0.93) / 0.07) * 0.07,
          gx = x + (fr(i, c, 23) - 0.5) * 0.6,
          gy = y + (fr(i, c, 24) - 0.5) * 0.6;
        g.strokeStyle = 'rgba(255,255,240,.9)';
        g.lineWidth = 0.015;
        g.beginPath();
        g.moveTo(gx - r, gy);
        g.lineTo(gx + r, gy);
        g.moveTo(gx, gy - r);
        g.lineTo(gx, gy + r);
        g.stroke();
      }
    });
    g.globalCompositeOperation = 'source-over';
    return true;
  },
  web(g, c) {
    const t = c.t;
    fxEach(c, (x, y, i) => {
      if (fr(i, c, 20) > 0.3) return;
      const p = Math.sin(t / (600 + fr(i, c, 21) * 700) + i * 1.9);
      if (p < 0.6) return;
      fxBlob(
        g,
        x + (fr(i, c, 22) - 0.5) * 0.7,
        y + (fr(i, c, 23) - 0.5) * 0.7,
        0.05,
        'rgba(255,255,255,' + ((p - 0.6) * 2).toFixed(2) + ')',
        'rgba(255,255,255,0)',
      );
    });
    return true;
  },
  sleet(g, c) {
    const t = c.t,
      wa = 0.9 + (c.sd % 60) / 100,
      dx = Math.cos(wa),
      dy = Math.sin(wa);
    fxEach(c, (x, y, i) => {
      fxPuff(g, x + Math.sin(t / 3100 + i) * 0.2, y + Math.cos(t / 3700 + i) * 0.2, 0.85, 0.2, '225,232,240');
    });
    g.strokeStyle = 'rgba(240,248,255,.75)';
    g.lineWidth = 0.016;
    g.lineCap = 'round';
    g.beginPath();
    fxEach(c, (x, y, i) => {
      for (let k = 0; k < 4; k++) {
        const j = i * 4 + k,
          e = (t / (700 + fr(j, c, 20) * 300) + fr(j, c, 21)) % 1,
          ox = fr(j, c, 22) - 0.5,
          oy = fr(j, c, 23) - 0.5,
          px = x - 0.5 + ((((ox + 0.5 + dx * e * 1.4) % 1) + 1) % 1),
          py = y - 0.5 + ((((oy + 0.5 + dy * e * 1.4) % 1) + 1) % 1);
        g.moveTo(px, py);
        g.lineTo(px - dx * 0.16, py - dy * 0.16);
      }
    });
    g.stroke();
    return true;
  },
  tentacles(g, c) {
    const t = c.t;
    g.lineCap = 'round';
    fxEach(c, (x, y, i) => {
      if (fr(i, c, 20) > 0.8) return;
      const px = x + (fr(i, c, 1) - 0.5) * 0.4,
        py = y + (fr(i, c, 2) - 0.5) * 0.4,
        ph = fr(i, c, 23) * TAU;
      const P = fxStalk(
        g,
        px,
        py,
        fr(i, c, 25) * TAU,
        0.55 + fr(i, c, 24) * 0.3,
        0.15,
        t * (0.9 + fr(i, c, 26) * 0.6),
        ph,
        '#2c1838',
        1.6,
      );
      g.fillStyle = 'rgba(200,170,230,.55)';
      for (let k = 2; k < P.length - 1; k += 2) {
        g.beginPath();
        g.arc(P[k][0], P[k][1], 0.016 * (1 - k / P.length) + 0.006, 0, TAU);
        g.fill();
      }
    });
    return true;
  },
  _cloud(g, c) {
    const t = c.t,
      F = c.F,
      dk = c.T.fx !== 'fog',
      ws = WIND.s,
      mix = Math.min(1, ws * 2.2),
      ux = Math.cos(WIND.a),
      uy = Math.sin(WIND.a),
      tt = t / 1000;
    fxEach(c, (x, y, i, e) => {
      fxBlob(g, x, y, e ? 0.75 : 0.95, `rgba(${F.cloud},${e ? 0.42 : 0.6})`, `rgba(${F.cloud},0)`);
    });
    // v53: in the wind the puffs stream downwind across each square and start again upwind, so the cloud billows but stays put
    fxEach(c, (x, y, i) => {
      for (let k = 0; k < (mix > 0 ? 3 : 2); k++) {
        const j = i * 2 + k,
          per = 3800 + fr(j, c, 20) * 3000,
          a = (t / per) * TAU + fr(j, c, 21) * TAU,
          cal = 1 - mix * 0.6,
          col = k === 1 && dk ? '70,80,40' : F.cloud,
          r = 0.7 + fr(j, c, 22) * 0.3;
        let px = x + Math.cos(a) * 0.3 * cal,
          py = y + Math.sin(a * 0.8) * 0.3 * cal;
        if (!mix) {
          fxPuff(g, px, py, r, 0.22, col);
          continue;
        }
        const u = (((tt * (0.18 + ws * 0.7) + fr(j, c, 23) + k * 0.33) % 1) + 1) % 1,
          d = (u - 0.5) * 0.85 * mix;
        px += ux * d;
        py += uy * d;
        g.save();
        g.translate(px, py);
        g.rotate(WIND.a);
        g.scale(1 + mix * 0.7, 1 - mix * 0.25);
        fxPuff(g, 0, 0, r, 0.22 * (1 - mix + mix * Math.sin(u * Math.PI)) * (k === 2 ? 0.85 : 1), col);
        g.restore();
      }
    });
    return true;
  },
  fog(g, c) {
    return FXLIVE._cloud(g, c);
  },
  stinking(g, c) {
    return FXLIVE._cloud(g, c);
  },
  cloudkill(g, c) {
    return FXLIVE._cloud(g, c);
  },
  _dark(g, c) {
    const t = c.t,
      T = c.T,
      O = c.O,
      A = vs.ROLE === 'dm' && dmOn() ? 0.62 : 0.95;
    if (T.sh === 'sphere' || T.sh === 'cylinder') {
      const L = T.ft / 5,
        gr = g.createRadialGradient(O.x, O.y, Math.max(0, L - 0.45), O.x, O.y, L + 0.5);
      gr.addColorStop(0, `rgba(4,2,8,${A})`);
      gr.addColorStop(1, 'rgba(4,2,8,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(O.x, O.y, L + 0.5, 0, TAU);
      g.fill();
    } else {
      g.fillStyle = `rgba(4,2,8,${A})`;
      for (const [x, y] of c.cells) g.fillRect(x, y, 1, 1);
      fxEach(c, (x, y, i, e) => {
        if (e) fxBlob(g, x, y, 0.95, `rgba(4,2,8,${(A * 0.7).toFixed(2)})`, 'rgba(4,2,8,0)');
      });
    }
    fxEach(c, (x, y, i) => {
      if (fr(i, c, 20) > 0.35) return;
      const per = 5000 + fr(i, c, 21) * 4000,
        a = (t / per) * TAU + fr(i, c, 22) * TAU;
      fxPuff(g, x + Math.cos(a) * 0.3, y + Math.sin(a) * 0.3, 0.6, 0.1, '70,40,100');
    });
    return true;
  },
  darkness(g, c) {
    return FXLIVE._dark(g, c);
  },
  hunger(g, c) {
    FXLIVE._dark(g, c);
    const t = c.t;
    fxEach(c, (x, y, i, e) => {
      for (let k = 0; k < 2; k++) {
        const j = i * 2 + k,
          p = Math.sin(t / (450 + fr(j, c, 30) * 900) + fr(j, c, 31) * TAU);
        if (p < 0.2) continue;
        const px = x + (fr(j, c, 32) - 0.5) * 0.9,
          py = y + (fr(j, c, 33) - 0.5) * 0.9,
          r = 0.012 + 0.02 * p;
        g.fillStyle = `rgba(235,230,255,${(0.9 * p).toFixed(2)})`;
        g.beginPath();
        g.arc(px, py, r * 0.6, 0, TAU);
        g.fill();
        if (p > 0.85) {
          g.strokeStyle = 'rgba(235,230,255,.6)';
          g.lineWidth = 0.008;
          g.beginPath();
          g.moveTo(px - r * 2.5, py);
          g.lineTo(px + r * 2.5, py);
          g.moveTo(px, py - r * 2.5);
          g.lineTo(px, py + r * 2.5);
          g.stroke();
        }
      }
      if (e) {
        fxPuff(g, x, y, 0.6, 0.14, '120,60,190');
        if (fr(i, c, 34) < 0.4) {
          const open = Math.max(0, Math.sin(t / (380 + fr(i, c, 35) * 300) + i)),
            px = x + (fr(i, c, 36) - 0.5) * 0.4,
            py = y + (fr(i, c, 37) - 0.5) * 0.4,
            rx = 0.2,
            ry = 0.03 + 0.1 * open;
          g.save();
          g.translate(px, py);
          g.rotate(fr(i, c, 38) * TAU);
          g.fillStyle = '#3a0610';
          g.beginPath();
          g.ellipse(0, 0, rx, ry, 0, 0, TAU);
          g.fill();
          g.fillStyle = '#e8e0d0';
          for (let m = 0; m < 5; m++) {
            const tx = -rx * 0.72 + m * rx * 0.36;
            g.beginPath();
            g.moveTo(tx - 0.025, -ry);
            g.lineTo(tx, -ry + 0.06);
            g.lineTo(tx + 0.025, -ry);
            g.fill();
            g.beginPath();
            g.moveTo(tx - 0.025, ry);
            g.lineTo(tx, ry - 0.06);
            g.lineTo(tx + 0.025, ry);
            g.fill();
          }
          g.restore();
        }
      }
    });
    return true;
  },
  silence(g, c) {
    const t = c.t,
      O = c.O,
      L = c.T.ft / 5;
    g.fillStyle = 'rgba(190,205,235,.06)';
    for (const [x, y] of c.cells) g.fillRect(x, y, 1, 1);
    fxEach(c, (x, y, i, e) => {
      if (e) fxPuff(g, x, y, 0.6, 0.12, '200,214,240');
    });
    for (let k = 0; k < 3; k++) {
      const e = (t / 3600 + k / 3) % 1;
      g.strokeStyle = `rgba(215,228,250,${(0.32 * (1 - e)).toFixed(3)})`;
      g.lineWidth = 0.035;
      g.beginPath();
      g.arc(O.x, O.y, Math.max(0.05, e * L), 0, TAU);
      g.stroke();
    }
    return true;
  },
  wallfire(g, c) {
    const t = c.t,
      T = c.T,
      O = c.O,
      L = T.ft / 5,
      pul = 0.75 + 0.25 * Math.sin(t / 300);
    g.globalCompositeOperation = 'lighter';
    sceneVars.additive = 1; // TM0.7.2: a glow (see drawFrame)
    if (T.sh === 'ring') {
      const gr = g.createRadialGradient(O.x, O.y, Math.max(0, L - 2.5), O.x, O.y, L);
      gr.addColorStop(0, 'rgba(255,110,30,0)');
      gr.addColorStop(1, `rgba(255,110,30,${(0.32 * pul).toFixed(3)})`);
      g.fillStyle = gr;
      g.beginPath();
      g.arc(O.x, O.y, L, 0, TAU);
      g.fill();
    } else {
      const a = T.ang || 0,
        C = Math.cos(a),
        S = Math.sin(a),
        w = (T.w || 5) / 10,
        P = (u, v) => [O.x + u * C - v * S, O.y + u * S + v * C],
        p0 = P(0, w),
        p1 = P(0, w + 2),
        gr = g.createLinearGradient(p0[0], p0[1], p1[0], p1[1]);
      gr.addColorStop(0, `rgba(255,110,30,${(0.34 * pul).toFixed(3)})`);
      gr.addColorStop(1, 'rgba(255,110,30,0)');
      g.fillStyle = gr;
      g.beginPath();
      [
        [0, w],
        [L, w],
        [L, w + 2],
        [0, w + 2],
      ].forEach((q, i) => {
        const p = P(q[0], q[1]);
        i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]);
      });
      g.closePath();
      g.fill();
    }
    for (const [x, y, a, k] of fxWallPts(c, 0.34)) fxPuff(g, x, y, 0.7, 0.3, '255,120,30');
    g.globalCompositeOperation = 'source-over';
    for (const [x, y, a, k] of fxWallPts(c, 0.34)) {
      const s = sh42(k, c.sd),
        f = Math.sin(t / (120 + s * 90) + k) * 0.5 + 0.5,
        f2 = Math.sin(t / (70 + (k % 7) * 9) + k * 3) * 0.5 + 0.5,
        px = x + (s - 0.5) * 0.25,
        py = y + (sh42(k, c.sd + 1) - 0.5) * 0.25;
      fxFlame(g, px, py + 0.15, (0.45 + s * 0.3) * (0.8 + 0.35 * f), 0.16, f, f2);
    }
    for (const [x, y, a, k] of fxWallPts(c, 0.5)) {
      const e = (t / (900 + sh42(k, c.sd + 2) * 700) + sh42(k, c.sd + 3)) % 1;
      g.fillStyle = `rgba(255,${(150 + e * 80) | 0},60,${(0.9 * (1 - e)).toFixed(2)})`;
      g.beginPath();
      g.arc(x + Math.sin(e * 5 + k) * 0.15, y - e * 0.8, 0.02, 0, TAU);
      g.fill();
    }
    return true;
  },
  wallice(g, c) {
    const t = c.t;
    for (const [x, y, a, k] of fxWallPts(c, 0.45)) {
      const p = Math.sin(t / (700 + sh42(k, c.sd + 5) * 900) + k * 2.3);
      if (p < 0.9) continue;
      const r = ((p - 0.9) / 0.1) * 0.09,
        px = x + (sh42(k, c.sd + 6) - 0.5) * 0.3,
        py = y + (sh42(k, c.sd + 7) - 0.5) * 0.3;
      g.strokeStyle = 'rgba(255,255,255,.95)';
      g.lineWidth = 0.02;
      g.beginPath();
      g.moveTo(px - r, py);
      g.lineTo(px + r, py);
      g.moveTo(px, py - r);
      g.lineTo(px, py + r);
      g.stroke();
    }
    for (const [x, y, a, k] of fxWallPts(c, 0.8))
      fxPuff(g, x + Math.sin(t / 2500 + k) * 0.3, y + Math.cos(t / 3100 + k) * 0.3, 0.5, 0.1, '230,245,255');
    return true;
  },
  wallthorns(g, c) {
    const t = c.t;
    g.lineCap = 'round';
    for (const [x, y, a, k] of fxWallPts(c, 0.5)) {
      if (sh42(k, c.sd + 10) > 0.5) continue;
      fxThorns(
        g,
        x + (sh42(k, c.sd + 11) - 0.5) * 0.5,
        y + (sh42(k, c.sd + 12) - 0.5) * 0.5,
        sh42(k, c.sd + 13) * TAU + Math.sin(t / 1000 + k) * 0.2,
        0.3,
        '#5a7a30',
        c.sd + k,
      );
    }
    return true;
  },
  moonbeam(g, c) {
    const t = c.t,
      O = c.O,
      L = Math.max(0.5, c.T.ft / 5),
      pul = 0.85 + 0.15 * Math.sin(t / 500);
    g.globalCompositeOperation = 'lighter';
    sceneVars.additive = 1; // TM0.7.2: a glow (see drawFrame)
    const gr = g.createRadialGradient(O.x, O.y, 0, O.x, O.y, L * 1.15);
    gr.addColorStop(0, `rgba(235,242,255,${(0.62 * pul).toFixed(3)})`);
    gr.addColorStop(0.7, `rgba(160,190,255,${(0.3 * pul).toFixed(3)})`);
    gr.addColorStop(1, 'rgba(160,190,255,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(O.x, O.y, L * 1.15, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,.07)';
    for (let k = 0; k < 6; k++) {
      const a = t / 4000 + (k / 6) * TAU;
      g.beginPath();
      g.moveTo(O.x, O.y);
      g.arc(O.x, O.y, L, a, a + 0.22);
      g.closePath();
      g.fill();
    }
    for (let k = 0; k < 10; k++) {
      const e = (t / (2400 + k * 170) + k / 10) % 1,
        a = k * 2.4 + e * 2,
        r = L * (1 - e);
      g.fillStyle = `rgba(255,255,255,${(0.8 * Math.sin(Math.PI * e)).toFixed(2)})`;
      g.beginPath();
      g.arc(O.x + Math.cos(a) * r, O.y + Math.sin(a) * r, 0.025, 0, TAU);
      g.fill();
    }
    g.globalCompositeOperation = 'source-over';
    g.strokeStyle = `rgba(225,236,255,${(0.55 * pul).toFixed(2)})`;
    g.lineWidth = 0.035;
    g.beginPath();
    g.arc(O.x, O.y, L, 0, TAU);
    g.stroke();
    return true;
  },
  flamesphere(g, c) {
    const t = c.t,
      O = c.O,
      k = Math.max(1, c.T.ft / 5),
      r = 0.36 * k,
      pul = 0.85 + 0.15 * Math.sin(t / 180);
    g.globalCompositeOperation = 'lighter';
    sceneVars.additive = 1; // TM0.7.2: a glow (see drawFrame)
    fxPuff(g, O.x, O.y, 1.45 * k, 0.32 * pul, '255,120,30');
    fxPuff(g, O.x, O.y, 0.8 * k, 0.35, '255,170,60');
    g.globalCompositeOperation = 'source-over';
    for (let m = 0; m < 9; m++) {
      const a = t / 700 + (m / 9) * TAU,
        f = Math.sin(t / (90 + m * 13) + m) * 0.5 + 0.5,
        l = r * (0.45 + 0.35 * f),
        bx = O.x + Math.cos(a) * r * 0.8,
        by = O.y + Math.sin(a) * r * 0.8,
        w = r * 0.32;
      g.fillStyle = m % 2 ? 'rgba(255,100,20,.9)' : 'rgba(255,170,50,.9)';
      g.beginPath();
      g.moveTo(bx + Math.cos(a + 1.57) * w, by + Math.sin(a + 1.57) * w);
      g.quadraticCurveTo(
        bx + Math.cos(a) * l * 0.6,
        by + Math.sin(a) * l * 0.6,
        bx + Math.cos(a + 0.3) * l * 1.3,
        by + Math.sin(a + 0.3) * l * 1.3,
      );
      g.quadraticCurveTo(
        bx + Math.cos(a) * l * 0.4,
        by + Math.sin(a) * l * 0.4,
        bx - Math.cos(a + 1.57) * w,
        by - Math.sin(a + 1.57) * w,
      );
      g.fill();
    }
    const gr = g.createRadialGradient(O.x - r * 0.25, O.y - r * 0.25, 0, O.x, O.y, r);
    gr.addColorStop(0, '#fffbe0');
    gr.addColorStop(0.35, '#ffd060');
    gr.addColorStop(0.75, '#ff7a1e');
    gr.addColorStop(1, '#c0300c');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(O.x, O.y, r, 0, TAU);
    g.fill();
    g.save();
    g.beginPath();
    g.arc(O.x, O.y, r, 0, TAU);
    g.clip();
    for (let m = 0; m < 4; m++) {
      const a = t / 400 + m * 1.6;
      fxPuff(g, O.x + Math.cos(a) * r * 0.55, O.y + Math.sin(a * 1.3) * r * 0.5, r * 0.35, 0.35, '190,50,10');
    }
    g.restore();
    for (let m = 0; m < 6; m++) {
      const e = (t / (800 + m * 150) + m / 6) % 1,
        a = m * 1.1 + t / 2000;
      g.fillStyle = `rgba(255,${(160 + e * 80) | 0},60,${(0.9 * (1 - e)).toFixed(2)})`;
      g.beginPath();
      g.arc(O.x + Math.cos(a) * (r + e * 0.5 * k), O.y + Math.sin(a) * (r + e * 0.5 * k), 0.02, 0, TAU);
      g.fill();
    }
    return true;
  },
  spiritweapon(g, c) {
    const t = c.t,
      O = c.O,
      k = Math.max(1, c.T.ft / 5),
      by = Math.sin(t / 700) * 0.05,
      a = fr(0, c, 1) * TAU + Math.sin(t / 1600) * 0.6;
    g.globalCompositeOperation = 'lighter';
    sceneVars.additive = 1; // TM0.7.2: a glow (see drawFrame)
    fxPuff(g, O.x, O.y + by, 0.75 * k, 0.35, '130,160,255');
    g.globalCompositeOperation = 'source-over';
    const sword = (ang, al) => {
      g.save();
      g.translate(O.x, O.y + by);
      g.rotate(ang);
      g.scale(k * 1.45, k * 1.45);
      g.translate(0.04, 0);
      g.globalAlpha = al;
      g.fillStyle = 'rgba(175,205,255,.8)';
      g.strokeStyle = 'rgba(235,244,255,.95)';
      g.lineWidth = 0.015;
      g.beginPath();
      g.moveTo(-0.08, -0.045);
      g.lineTo(0.36, -0.035);
      g.lineTo(0.46, 0);
      g.lineTo(0.36, 0.035);
      g.lineTo(-0.08, 0.045);
      g.closePath();
      g.fill();
      g.stroke();
      g.beginPath();
      g.moveTo(-0.06, 0);
      g.lineTo(0.4, 0);
      g.strokeStyle = 'rgba(255,255,255,.7)';
      g.stroke();
      g.fillStyle = 'rgba(150,180,255,.9)';
      g.fillRect(-0.11, -0.15, 0.04, 0.3);
      g.strokeStyle = 'rgba(235,244,255,.95)';
      g.strokeRect(-0.11, -0.15, 0.04, 0.3);
      g.fillRect(-0.27, -0.025, 0.16, 0.05);
      g.beginPath();
      g.arc(-0.29, 0, 0.04, 0, TAU);
      g.fill();
      g.stroke();
      g.restore();
    };
    sword(a - 0.25, 0.18);
    sword(a - 0.12, 0.32);
    sword(a, 1);
    g.globalAlpha = 1;
    return true;
  },
  daggers(g, c) {
    const t = c.t,
      O = c.O,
      k = Math.max(1, c.T.ft / 5);
    g.fillStyle = 'rgba(200,205,215,.12)';
    g.beginPath();
    g.arc(O.x, O.y, 0.48 * k, 0, TAU);
    g.fill();
    for (let m = 0; m < 7; m++) {
      const r = (0.14 + (m % 3) * 0.13) * k,
        dir = m % 2 ? 1 : -1,
        a = (t / (330 + m * 40)) * dir + (m / 7) * TAU,
        x = O.x + Math.cos(a) * r,
        y = O.y + Math.sin(a) * r,
        ta = a + (dir * Math.PI) / 2 + (t / 150) * dir;
      g.strokeStyle = 'rgba(220,225,235,.25)';
      g.lineWidth = 0.025;
      g.beginPath();
      g.arc(O.x, O.y, r, a - dir * 0.7, a, dir < 0);
      g.stroke();
      g.save();
      g.translate(x, y);
      g.rotate(ta);
      g.scale(1.7, 1.7);
      g.fillStyle = '#d6dbe3';
      g.strokeStyle = 'rgba(40,44,52,.85)';
      g.lineWidth = 0.01;
      g.beginPath();
      g.moveTo(-0.02, -0.022);
      g.lineTo(0.11, 0);
      g.lineTo(-0.02, 0.022);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = '#6a4a2a';
      g.fillRect(-0.07, -0.012, 0.05, 0.024);
      g.fillStyle = '#b0a070';
      g.fillRect(-0.025, -0.035, 0.012, 0.07);
      g.restore();
    }
    const p = Math.sin(t / 240);
    if (p > 0.8) {
      g.globalCompositeOperation = 'lighter';
      sceneVars.additive = 1; // TM0.7.2: a glow (see drawFrame)
      fxPuff(
        g,
        O.x + Math.cos(t / 100) * 0.2 * k,
        O.y + Math.sin(t / 100) * 0.2 * k,
        0.08,
        (0.8 * (p - 0.8)) / 0.2,
        '255,255,255',
      );
      g.globalCompositeOperation = 'source-over';
    }
    return true;
  },
};
// the still picture of an effect's ground, drawn once into its own canvas (redrawn when the area moves or changes)
export function fxStatic(c, pb) {
  const T = c.T,
    key = [T.x, T.y, T.ft, T.sh, T.ang, T.w, (T.gone || []).length].join('|');
  let C = FXC.get(T.id);
  if (C && C.key === key) return C;
  const cw = pb.x1 - pb.x0 + 1,
    ch = pb.y1 - pb.y0 + 1,
    R = Math.max(10, Math.min(44, Math.floor(2400 / Math.max(cw, ch)))),
    k = document.createElement('canvas');
  k.width = cw * R;
  k.height = ch * R;
  const g = k.getContext('2d');
  g.setTransform(R, 0, 0, R, -pb.x0 * R, -pb.y0 * R);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  FXSTATIC[T.fx](g, c);
  C = { key, c: k, b: pb };
  FXC.set(T.id, C);
  return C;
}
export function drawSpellFx(g, s) {
  const L = V.tpls.filter((T) => T.lv === mapScene.cur && fxOf(T) && tplVisible(T));
  for (const id of [...FXC.keys()]) if (!V.tpls.some((T) => T.id === id)) FXC.delete(id);
  if (!L.length) return;
  const t = sceneVars.ANIM_ON ? performance.now() : ANIM_STILL;
  let anim = false;
  for (const T of L) {
    const O = tplOrigin(T);
    if (!O) continue;
    const F = FX[T.fx],
      cells = fxCells(T);
    let x0, y0, x1, y1;
    if (cells.length) {
      x0 = 1e9;
      y0 = 1e9;
      x1 = -1e9;
      y1 = -1e9;
      for (const [x, y] of cells) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
    } else if (F.mv) {
      x0 = x1 = Math.floor(O.x / CELL);
      y0 = y1 = Math.floor(O.y / CELL);
    } else continue;
    const pad = T.fx === 'wallfire' ? 3 : F.mv ? 2 : 1;
    x0 -= pad;
    y0 -= pad;
    x1 += pad;
    y1 += pad;
    g.save();
    g.beginPath();
    let n = 0;
    for (let y = Math.max(0, y0); y <= Math.min(mapScene.rows - 1, y1); y++)
      for (let x = Math.max(0, x0); x <= Math.min(mapScene.cols - 1, x1); x++) {
        if (!tplShade([x, y])) continue;
        g.rect(x * CELL, y * CELL, CELL, CELL);
        n++;
      }
    if (!n) {
      g.restore();
      continue;
    }
    g.clip();
    const c = {
      T,
      F,
      O: { x: O.x / CELL, y: O.y / CELL },
      cells,
      set: new Set(cells.map((q) => q[0] + ',' + q[1])),
      t,
      s,
      sd: fxSeed(T),
    };
    if (FXSTATIC[T.fx]) {
      const st = fxStatic(c, { x0, y0, x1, y1 });
      g.drawImage(st.c, st.b.x0 * CELL, st.b.y0 * CELL, (st.b.x1 - st.b.x0 + 1) * CELL, (st.b.y1 - st.b.y0 + 1) * CELL);
    }
    g.scale(CELL, CELL);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    if (FXLIVE[T.fx] && FXLIVE[T.fx](g, c)) anim = true;
    g.restore();
  }
  if (anim && sceneVars.ANIM_ON && !dmStill() && !vs.fxTO)
    vs.fxTO = setTimeout(() => {
      vs.fxTO = 0;
      draw();
    }, 45);
}
/* spell area panel: what the chosen effect does, and Line / Ring for walls */
export function fxPanelLine(P) {
  const F = FX[vs.TPLC.fx];
  if (!F) return;
  const box = mkEl('div', 'row');
  box.style.cssText = 'gap:6px;align-items:center;flex-wrap:wrap';
  const dot = mkEl('span');
  dot.style.cssText = 'width:10px;height:10px;border-radius:50%;flex:none;background:' + F.col;
  const nm = mkEl('b', null, F.n);
  box.append(dot, nm);
  if (F.dt || F.blk) {
    const tg = mkEl('span', null, F.blk ? 'blocks movement' : F.dt > 2 ? '20 ft per square' : 'difficult terrain');
    tg.style.cssText =
      'font-size:11px;padding:1px 6px;border-radius:8px;background:rgba(255,214,110,.16);color:#ffd66e';
    box.append(tg);
  }
  if (F.shapes && F.shapes.length > 1) {
    const sg = mkEl('span', 'seg');
    F.shapes.forEach((k) => {
      const b = mkEl('button', 'sm' + (vs.TPLC.sh === k ? ' on' : ''), k === 'ring' ? 'Ring' : 'Line');
      b.onclick = () => {
        if (vs.TPLC.sh === k) return;
        vs.TPLC = { ...vs.TPLC, sh: k, ft: k === 'ring' ? 10 : 60 };
        renderTplPanel();
        draw();
      };
      sg.append(b);
    });
    box.append(sg);
  }
  P.append(box);
  P.append(mkEl('p', 'hint', F.tip));
}
