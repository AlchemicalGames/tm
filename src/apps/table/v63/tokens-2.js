// Who sees what, tokens, the ruler, spell areas and their marks and lasting effects, drawing tokens.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import './tokens.js'; // load order: this file's code runs after the one before it, as in v63
import { vs } from './vars.js';
import { $ } from './basics.js';
import { V } from '../../../viewer/board.js';
import { draw } from '../../../viewer/frame.js';
import { toast } from './session.js';
import { spellSfx } from './sound.js';
import { dmStill } from './speed.js';
import { FX, fxFire, fxOf, fxSnap, fxSound } from './tokens-3.js';
import { tokAt, tokChanged, tokId, tplCells, tplIn, tplOrigin, tplShade } from './tokens.js';
import { renderTplPanel } from './tv-2.js';
import { liveSend } from './tv.js';
import { mapScene, sceneVars } from '../../../engine/scene/index.js';
import { ANIM_STILL, CELL, TAU, fxPuff } from '../../../stamps/art/index.js';

export function tplAt(p) {
  for (let i = V.tpls.length - 1; i >= 0; i--) {
    const T = V.tpls[i];
    if (
      T.lv === mapScene.cur &&
      (tplIn(T, p.x, p.y) ||
        Math.hypot(p.x - (tplOrigin(T) || { x: 1e9 }).x, p.y - (tplOrigin(T) || { y: 1e9 }).y) < CELL * 0.4)
    )
      return T;
  }
  return null;
}
export function tplDown(p) {
  if (vs.TPLC.sh === 'emanation') {
    const t = tokAt(p);
    if (!t) {
      toast('Click a token: an emanation spreads out from a creature and moves with it.');
      return false;
    }
    spellSfx(vs.TPLC.dmg);
    V.tpls.push({
      id: tokId(),
      lv: mapScene.cur,
      sh: 'emanation',
      tok: t.id,
      x: t.x,
      y: t.y,
      ang: 0,
      ft: vs.TPLC.ft,
      w: vs.TPLC.w,
      dmg: vs.TPLC.dmg,
      nm: vs.TPLC.nm,
    });
    tokChanged();
    return false;
  }
  const q0 = fxSnap(vs.TPLC, p);
  vs.TPLP = {
    id: tokId(),
    lv: mapScene.cur,
    sh: vs.TPLC.sh,
    x: q0[0],
    y: q0[1],
    ang: vs.TPLC.ang || 0,
    ft: vs.TPLC.ft,
    w: vs.TPLC.w,
    dmg: vs.TPLC.dmg,
    nm: vs.TPLC.nm,
  };
  if (vs.TPLC.fx && FX[vs.TPLC.fx]) vs.TPLP.fx = vs.TPLC.fx;
  liveSend();
  draw();
  return true;
}
export function tplMove(p, e) {
  if (!vs.TPLP) return;
  const dx = p.x - vs.TPLP.x,
    dy = p.y - vs.TPLP.y;
  if (Math.hypot(dx, dy) > CELL * 0.3) {
    let a = Math.atan2(dy, dx);
    if (e.shiftKey) a = (Math.round(a / (Math.PI / 4)) * Math.PI) / 4;
    vs.TPLP.ang = a;
  }
  liveSend();
  draw();
}
export function tplUp() {
  if (!vs.TPLP) return;
  fxSound(vs.TPLP);
  fxFire(vs.TPLP);
  V.tpls.push(vs.TPLP);
  addScar(vs.TPLP);
  vs.TPLC.ang = vs.TPLP.ang;
  vs.TPLP = null;
  liveSend();
  tokChanged();
  if (!$('tplPanel').hidden) renderTplPanel();
}
/* ---------- v42: spell ground effects. When a spell area is cast it leaves marks on the ground (Fireball: ash, scorch and
   little flames; cold: frost and ice; acid: sizzling pools …) until the map is reloaded or Reset. Kept in memory only
   (never in the saved session), pushed to the TV with the rest of the table state. Each spell's area and marks can be
   removed on their own from the Spell areas panel, or by right-clicking them. ---------- */
vs.SCAR_ON = true;
vs.scarTO = 0;
export const SCARC = new Map();
export const SCAR_NONE = new Set(['Darkness', 'Fog Cloud', 'Web']);
export const scarable = (T) =>
  vs.SCAR_ON && T && !T.fx && T.sh !== 'emanation' && T.dmg && T.dmg !== 'other' && !SCAR_NONE.has(T.nm);
export const SCAR_WET = new Set(['water', 'pool', 'shallows', 'deepwater', 'abyss', 'sunken', 'lava']);
export const CASTN = new Map();
vs.castN = 0;
export const scarWet = (x, y) => SCAR_WET.has(mapScene.terrain[x + ',' + y] || mapScene.bg);
export function addScar(T) {
  CASTN.set(T.id, ++vs.castN);
  if (!scarable(T)) return;
  const cells = tplCells(T).filter(([x, y]) => T.dmg === 'cold' || !scarWet(x, y));
  if (!cells.length) return;
  V.scars = V.scars || [];
  V.scars = V.scars.filter((S) => S.id !== T.id);
  V.scars.push({
    id: T.id,
    lv: T.lv,
    dmg: T.dmg,
    nm: T.nm || '',
    ft: T.ft,
    sh: T.sh,
    cells,
    sd: (Math.random() * 1e4) | 0,
  });
}
export const sh42 = (i, s) => {
  let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(s + 7, 0xc2b2ae35);
  h ^= h >>> 13;
  h = Math.imul(h, 0x27d4eb2f);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
};
export function scarBox(S) {
  let x0 = 1e9,
    y0 = 1e9,
    x1 = -1e9,
    y1 = -1e9;
  for (const [x, y] of S.cells) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  return { x0: x0 - 1, y0: y0 - 1, x1: x1 + 1, y1: y1 + 1 };
}
export function scarJag(g, x, y, len, a, w, col, sd, branch) {
  g.strokeStyle = col;
  g.lineWidth = w;
  g.beginPath();
  g.moveTo(x, y);
  let cx = x,
    cy = y;
  const n = 5;
  for (let k = 1; k <= n; k++) {
    const aa = a + (sh42(k, sd) - 0.5) * 0.9;
    cx += (Math.cos(aa) * len) / n;
    cy += (Math.sin(aa) * len) / n;
    g.lineTo(cx, cy);
    if (branch && sh42(k, sd + 3) < 0.3) {
      g.stroke();
      scarJag(g, cx, cy, len * 0.4, aa + (sh42(k, sd + 5) < 0.5 ? -0.8 : 0.8), w * 0.6, col, sd + k * 11, false);
      g.strokeStyle = col;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(cx, cy);
    }
  }
  g.stroke();
}
// the still picture of one spell's marks, drawn once into its own canvas
export function scarStatic(S) {
  let c = SCARC.get(S.id);
  if (c && c.lv === S.lv) return c;
  const b = scarBox(S),
    cw = b.x1 - b.x0 + 1,
    ch = b.y1 - b.y0 + 1,
    R = Math.max(10, Math.min(44, Math.floor(2400 / Math.max(cw, ch))));
  const k = document.createElement('canvas');
  k.width = cw * R;
  k.height = ch * R;
  const g = k.getContext('2d');
  g.setTransform(R, 0, 0, R, -b.x0 * R, -b.y0 * R); // 1 unit = 1 square
  const set = new Set(S.cells.map((q) => q[0] + ',' + q[1])),
    edge = ([x, y]) =>
      !set.has(x + 1 + ',' + y) ||
      !set.has(x - 1 + ',' + y) ||
      !set.has(x + ',' + (y + 1)) ||
      !set.has(x + ',' + (y - 1));
  const blob = (x, y, r, col0, col1) => {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, col0);
    gr.addColorStop(1, col1);
    g.fillStyle = gr;
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
  };
  const each = (f) => S.cells.forEach((q, i) => f(q[0] + 0.5, q[1] + 0.5, i, edge(q)));
  g.lineCap = 'round';
  g.lineJoin = 'round';
  switch (S.dmg) {
    case 'fire':
      each((x, y, i, e) => {
        const j = (sh42(i, S.sd) - 0.5) * 0.5,
          jj = (sh42(i, S.sd + 1) - 0.5) * 0.5;
        blob(x + j, y + jj, e ? 0.66 : 0.9, 'rgba(16,11,8,' + (e ? 0.55 : 0.78) + ')', 'rgba(16,11,8,0)');
      });
      each((x, y, i, e) => {
        if (!e && sh42(i, S.sd + 10) < 0.5)
          blob(
            x + (sh42(i, S.sd + 11) - 0.5) * 0.6,
            y + (sh42(i, S.sd + 12) - 0.5) * 0.6,
            0.3 + sh42(i, S.sd + 13) * 0.15,
            'rgba(135,128,120,.42)',
            'rgba(135,128,120,0)',
          );
      });
      each((x, y, i) => {
        for (let k = 0; k < 7; k++) {
          const a = sh42(i * 7 + k, S.sd + 2) * TAU,
            d = sh42(i * 7 + k, S.sd + 3) * 0.55;
          g.fillStyle = k % 3 ? 'rgba(150,144,136,.55)' : 'rgba(205,200,190,.5)';
          g.beginPath();
          g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 0.025 + sh42(i * 7 + k, S.sd + 4) * 0.05, 0, TAU);
          g.fill();
        }
        if (sh42(i, S.sd + 5) < 0.35) {
          g.strokeStyle = 'rgba(8,5,3,.55)';
          g.lineWidth = 0.05;
          const a = sh42(i, S.sd + 6) * TAU;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + Math.cos(a) * 0.35, y + Math.sin(a) * 0.35);
          g.stroke();
        }
        if (sh42(i, S.sd + 7) < 0.3)
          blob(
            x + (sh42(i, S.sd + 8) - 0.5) * 0.6,
            y + (sh42(i, S.sd + 9) - 0.5) * 0.6,
            0.18,
            'rgba(190,70,20,.45)',
            'rgba(190,70,20,0)',
          );
      });
      break;
    case 'cold':
      each((x, y, i, e) => {
        blob(
          x + (sh42(i, S.sd) - 0.5) * 0.4,
          y + (sh42(i, S.sd + 1) - 0.5) * 0.4,
          e ? 0.6 : 0.8,
          'rgba(225,242,255,' + (e ? 0.4 : 0.55) + ')',
          'rgba(225,242,255,0)',
        );
      });
      each((x, y, i) => {
        if (sh42(i, S.sd + 2) < 0.4) {
          const px = x + (sh42(i, S.sd + 3) - 0.5) * 0.6,
            py = y + (sh42(i, S.sd + 4) - 0.5) * 0.6,
            r = 0.18 + sh42(i, S.sd + 5) * 0.2;
          g.fillStyle = 'rgba(170,215,240,.55)';
          g.beginPath();
          g.ellipse(px, py, r, r * 0.65, sh42(i, S.sd + 6) * 3, 0, TAU);
          g.fill();
          g.strokeStyle = 'rgba(255,255,255,.75)';
          g.lineWidth = 0.025;
          g.beginPath();
          g.arc(px - 0.03, py - 0.03, r * 0.6, 3.6, 4.8);
          g.stroke();
        }
        for (let k = 0; k < 2; k++) {
          const cx = x + (sh42(i * 3 + k, S.sd + 7) - 0.5) * 0.8,
            cy = y + (sh42(i * 3 + k, S.sd + 8) - 0.5) * 0.8,
            r = 0.06 + sh42(i * 3 + k, S.sd + 9) * 0.07;
          g.strokeStyle = 'rgba(255,255,255,.8)';
          g.lineWidth = 0.018;
          g.beginPath();
          for (let a = 0; a < 3; a++) {
            const aa = (a * Math.PI) / 3;
            g.moveTo(cx - Math.cos(aa) * r, cy - Math.sin(aa) * r);
            g.lineTo(cx + Math.cos(aa) * r, cy + Math.sin(aa) * r);
          }
          g.stroke();
        }
      });
      break;
    case 'lightning':
      each((x, y, i, e) => {
        blob(x, y, e ? 0.45 : 0.6, 'rgba(25,22,30,.45)', 'rgba(25,22,30,0)');
      });
      each((x, y, i) => {
        if (sh42(i, S.sd) < 0.55)
          scarJag(
            g,
            x,
            y,
            0.7 + sh42(i, S.sd + 1) * 0.5,
            sh42(i, S.sd + 2) * TAU,
            0.05,
            'rgba(10,8,12,.6)',
            S.sd + i * 13,
            true,
          );
        if (sh42(i, S.sd + 3) < 0.25) blob(x, y, 0.25, 'rgba(150,190,255,.25)', 'rgba(150,190,255,0)');
      });
      break;
    case 'thunder':
      each((x, y, i, e) => {
        blob(x, y, 0.7, 'rgba(185,170,150,' + (e ? 0.18 : 0.28) + ')', 'rgba(185,170,150,0)');
      });
      each((x, y, i) => {
        if (sh42(i, S.sd) < 0.5)
          scarJag(
            g,
            x + (sh42(i, S.sd + 1) - 0.5) * 0.5,
            y + (sh42(i, S.sd + 2) - 0.5) * 0.5,
            0.5 + sh42(i, S.sd + 3) * 0.4,
            sh42(i, S.sd + 4) * TAU,
            0.035,
            'rgba(35,25,18,.6)',
            S.sd + i * 7,
            true,
          );
        for (let k = 0; k < 3; k++) {
          const px = x + (sh42(i * 3 + k, S.sd + 5) - 0.5) * 0.9,
            py = y + (sh42(i * 3 + k, S.sd + 6) - 0.5) * 0.9,
            r = 0.03 + sh42(i * 3 + k, S.sd + 7) * 0.05;
          g.fillStyle = '#8f877a';
          g.strokeStyle = 'rgba(30,22,14,.7)';
          g.lineWidth = 0.012;
          g.beginPath();
          g.arc(px, py, r, 0, TAU);
          g.fill();
          g.stroke();
        }
      });
      break;
    case 'acid':
      each((x, y, i, e) => {
        blob(x, y, e ? 0.5 : 0.7, 'rgba(70,90,20,' + (e ? 0.3 : 0.42) + ')', 'rgba(70,90,20,0)');
      });
      each((x, y, i) => {
        if (sh42(i, S.sd) < 0.45) {
          const px = x + (sh42(i, S.sd + 1) - 0.5) * 0.5,
            py = y + (sh42(i, S.sd + 2) - 0.5) * 0.5,
            r = 0.16 + sh42(i, S.sd + 3) * 0.2;
          g.fillStyle = 'rgba(150,220,60,.55)';
          g.strokeStyle = 'rgba(40,60,10,.6)';
          g.lineWidth = 0.025;
          g.beginPath();
          g.ellipse(px, py, r, r * 0.75, sh42(i, S.sd + 4) * 3, 0, TAU);
          g.fill();
          g.stroke();
          g.fillStyle = 'rgba(230,255,170,.6)';
          g.beginPath();
          g.arc(px - r * 0.35, py - r * 0.25, r * 0.18, 0, TAU);
          g.fill();
        }
        for (let k = 0; k < 4; k++) {
          g.fillStyle = 'rgba(30,40,8,.5)';
          g.beginPath();
          g.arc(
            x + (sh42(i * 4 + k, S.sd + 5) - 0.5) * 0.9,
            y + (sh42(i * 4 + k, S.sd + 6) - 0.5) * 0.9,
            0.025 + sh42(i * 4 + k, S.sd + 7) * 0.03,
            0,
            TAU,
          );
          g.fill();
        }
      });
      break;
    case 'poison':
      each((x, y, i, e) => {
        blob(
          x + (sh42(i, S.sd) - 0.5) * 0.4,
          y,
          e ? 0.55 : 0.75,
          'rgba(150,160,40,' + (e ? 0.25 : 0.36) + ')',
          'rgba(150,160,40,0)',
        );
      });
      each((x, y, i) => {
        for (let k = 0; k < 4; k++) {
          const px = x + (sh42(i * 4 + k, S.sd + 1) - 0.5) * 0.8,
            py = y + (sh42(i * 4 + k, S.sd + 2) - 0.5) * 0.8,
            a = sh42(i * 4 + k, S.sd + 3) * TAU;
          g.strokeStyle = 'rgba(110,100,40,.65)';
          g.lineWidth = 0.02;
          g.beginPath();
          g.moveTo(px, py);
          g.quadraticCurveTo(px + Math.cos(a) * 0.1, py - 0.1, px + Math.cos(a) * 0.16, py + 0.02);
          g.stroke();
        }
      });
      break;
    case 'necrotic':
      each((x, y, i, e) => {
        blob(x, y, e ? 0.55 : 0.75, 'rgba(45,35,55,' + (e ? 0.32 : 0.45) + ')', 'rgba(45,35,55,0)');
      });
      each((x, y, i) => {
        if (sh42(i, S.sd) < 0.4)
          scarJag(g, x, y, 0.45, sh42(i, S.sd + 1) * TAU, 0.03, 'rgba(20,12,26,.6)', S.sd + i * 5, true);
        for (let k = 0; k < 3; k++) {
          const px = x + (sh42(i * 3 + k, S.sd + 2) - 0.5) * 0.8,
            py = y + (sh42(i * 3 + k, S.sd + 3) - 0.5) * 0.8;
          g.strokeStyle = 'rgba(120,105,90,.6)';
          g.lineWidth = 0.018;
          g.beginPath();
          g.moveTo(px, py);
          g.lineTo(px + 0.06, py - 0.1);
          g.moveTo(px, py);
          g.lineTo(px - 0.07, py - 0.07);
          g.stroke();
        }
      });
      break;
    case 'radiant':
      each((x, y, i, e) => {
        blob(x, y, e ? 0.55 : 0.75, 'rgba(255,236,170,' + (e ? 0.18 : 0.28) + ')', 'rgba(255,236,170,0)');
      });
      each((x, y, i) => {
        if (sh42(i, S.sd) < 0.35)
          scarJag(g, x, y, 0.4, sh42(i, S.sd + 1) * TAU, 0.03, 'rgba(120,90,30,.45)', S.sd + i * 3, false);
      });
      break;
    case 'force':
      each((x, y, i, e) => {
        blob(x, y, e ? 0.5 : 0.7, 'rgba(90,60,120,' + (e ? 0.16 : 0.24) + ')', 'rgba(90,60,120,0)');
      });
      each((x, y, i) => {
        if (sh42(i, S.sd) < 0.5)
          scarJag(g, x, y, 0.6, sh42(i, S.sd + 1) * TAU, 0.035, 'rgba(30,18,40,.6)', S.sd + i * 9, true);
      });
      break;
    case 'psychic':
      each((x, y, i, e) => {
        blob(x, y, e ? 0.5 : 0.7, 'rgba(255,150,210,' + (e ? 0.1 : 0.16) + ')', 'rgba(255,150,210,0)');
      });
      break;
  }
  c = { c: k, b, lv: S.lv, set };
  SCARC.set(S.id, c);
  return c;
}
// little moving bits on top: flames and embers, sparks, bubbles, haze, motes
export function scarLive(g, S, t, set, shown) {
  let any = false;
  const each = (p, f) =>
    S.cells.forEach((q, i) => {
      if (sh42(i, S.sd + 40) < p && shown(q)) f(q[0] + 0.5, q[1] + 0.5, i);
    });
  switch (S.dmg) {
    case 'fire':
      each(0.3, (x, y, i) => {
        any = true;
        const px = x + (sh42(i, S.sd + 41) - 0.5) * 0.6,
          py = y + (sh42(i, S.sd + 42) - 0.5) * 0.6,
          f = Math.sin(t / (130 + sh42(i, S.sd + 43) * 90) + i) * 0.5 + 0.5,
          f2 = Math.sin(t / (70 + (i % 7) * 9) + i * 3) * 0.5 + 0.5,
          hgt = (0.24 + sh42(i, S.sd + 44) * 0.16) * (0.8 + 0.35 * f);
        g.globalCompositeOperation = 'lighter';
        sceneVars.additive = 1; // TM0.7.2: a glow (see drawFrame)
        fxPuff(g, px, py - 0.05, 0.55, 0.2 + 0.1 * f2, '255,120,30');
        g.globalCompositeOperation = 'source-over';
        for (const [k, col, w] of [
          [1, 'rgba(255,100,20,.92)', 0.1],
          [0.62, 'rgba(255,215,90,.95)', 0.055],
        ]) {
          const hh = hgt * k,
            ww = w * (0.9 + 0.2 * f2),
            sw = (f - 0.5) * 0.04;
          g.fillStyle = col;
          g.beginPath();
          g.moveTo(px - ww, py);
          g.quadraticCurveTo(px - ww, py - hh * 0.55, px + sw, py - hh);
          g.quadraticCurveTo(px + ww, py - hh * 0.55, px + ww, py);
          g.quadraticCurveTo(px, py + ww * 0.6, px - ww, py);
          g.fill();
        }
      });
      each(0.6, (x, y, i) => {
        any = true;
        for (let k = 0; k < 2; k++) {
          const px = x + (sh42(i * 2 + k, S.sd + 45) - 0.5) * 0.8,
            py = y + (sh42(i * 2 + k, S.sd + 46) - 0.5) * 0.8,
            p = Math.sin(t / (400 + k * 170) + i * 1.3 + k) * 0.5 + 0.5;
          g.fillStyle = `rgba(255,${(120 + p * 80) | 0},40,${(0.35 + 0.6 * p).toFixed(2)})`;
          g.beginPath();
          g.arc(px, py, 0.025 + 0.015 * p, 0, TAU);
          g.fill();
        }
      });
      // a thin wisp of smoke from some flames
      each(0.12, (x, y, i) => {
        const per = 2600 + sh42(i, S.sd + 47) * 1500;
        for (let k = 0; k < 3; k++) {
          const e = (t / per + k / 3 + sh42(i, S.sd + 48)) % 1,
            px = x + Math.sin(e * 4 + i) * 0.1 + e * 0.15,
            py = y - 0.15 - e * 0.9;
          fxPuff(g, px, py, 0.12 + e * 0.3, 0.16 * Math.sin(Math.PI * e), '70,64,60');
        }
      });
      break;
    case 'cold':
      each(0.25, (x, y, i) => {
        const p = Math.max(0, Math.sin(t / (700 + sh42(i, S.sd + 41) * 900) + i * 2.3));
        if (p < 0.85) return;
        any = true;
        const px = x + (sh42(i, S.sd + 42) - 0.5) * 0.7,
          py = y + (sh42(i, S.sd + 43) - 0.5) * 0.7,
          r = ((p - 0.85) / 0.15) * 0.1;
        g.strokeStyle = 'rgba(255,255,255,.95)';
        g.lineWidth = 0.02;
        g.beginPath();
        g.moveTo(px - r, py);
        g.lineTo(px + r, py);
        g.moveTo(px, py - r);
        g.lineTo(px, py + r);
        g.stroke();
      });
      any = true;
      break;
    case 'lightning':
      any = true;
      each(0.2, (x, y, i) => {
        const ph = (t / 90 + sh42(i, S.sd + 41) * 50) | 0;
        if (sh42(ph, i + S.sd) > 0.06) return;
        const a = sh42(ph, i + 3) * TAU;
        scarJag(g, x, y, 0.3, a, 0.025, 'rgba(200,225,255,.95)', ph + i, false);
        fxPuff(g, x, y, 0.25, 0.3, '170,200,255');
      });
      break;
    case 'acid':
      each(0.45, (x, y, i) => {
        any = true;
        for (let k = 0; k < 2; k++) {
          const per = 900 + sh42(i * 2 + k, S.sd + 41) * 900,
            e = (t / per + sh42(i * 2 + k, S.sd + 42)) % 1,
            px = x + (sh42(i, S.sd + 1) - 0.5) * 0.5 + (sh42(i * 2 + k, S.sd + 43) - 0.5) * 0.2,
            py = y + (sh42(i, S.sd + 2) - 0.5) * 0.5 + (sh42(i * 2 + k, S.sd + 44) - 0.5) * 0.15;
          if (e > 0.8) continue;
          g.strokeStyle = `rgba(220,255,160,${(0.8 * (1 - e / 0.8)).toFixed(2)})`;
          g.lineWidth = 0.014;
          g.beginPath();
          g.arc(px, py, 0.015 + e * 0.05, 0, TAU);
          g.stroke();
        }
      });
      break;
    case 'poison':
      each(0.35, (x, y, i) => {
        any = true;
        const per = 5000 + sh42(i, S.sd + 41) * 3000,
          e = (t / per + sh42(i, S.sd + 42)) % 1;
        fxPuff(
          g,
          x + Math.sin(e * TAU + i) * 0.25,
          y + Math.cos(e * TAU * 0.7 + i) * 0.18,
          0.45,
          0.12 + 0.05 * Math.sin(t / 900 + i),
          '140,190,60',
        );
      });
      break;
    case 'necrotic':
      each(0.2, (x, y, i) => {
        any = true;
        const per = 3200 + sh42(i, S.sd + 41) * 2000,
          e = (t / per + sh42(i, S.sd + 42)) % 1;
        fxPuff(
          g,
          x + Math.sin(e * 5 + i) * 0.12,
          y - e * 0.6,
          0.12 + e * 0.18,
          0.22 * Math.sin(Math.PI * e),
          '120,80,160',
        );
      });
      break;
    case 'radiant':
      each(0.3, (x, y, i) => {
        any = true;
        const per = 2600 + sh42(i, S.sd + 41) * 1800,
          e = (t / per + sh42(i, S.sd + 42)) % 1,
          px = x + (sh42(i, S.sd + 43) - 0.5) * 0.6 + Math.sin(e * 6 + i) * 0.05,
          py = y - e * 0.5;
        g.globalCompositeOperation = 'lighter';
        sceneVars.additive = 1; // TM0.7.2: a glow (see drawFrame)
        fxPuff(g, px, py, 0.09, 0.7 * Math.sin(Math.PI * e), '255,230,150');
        g.globalCompositeOperation = 'source-over';
      });
      break;
    case 'force':
    case 'psychic': {
      const col = S.dmg === 'force' ? '200,140,255' : '255,150,210';
      each(0.15, (x, y, i) => {
        any = true;
        fxPuff(g, x, y, 0.5, 0.1 * (Math.sin(t / 700 + i * 1.7) * 0.5 + 0.5), col);
      });
      break;
    }
  }
  return any;
}
export function drawScars(g, s) {
  const L = (V.scars || []).filter((S) => S.lv === mapScene.cur);
  if (!L.length) return;
  const t = performance.now();
  let anim = false;
  for (const S of L) {
    const st = scarStatic(S),
      b = st.b,
      shown = (q) => tplShade(q) && scarOwns(S, q[0], q[1]);
    g.save();
    g.beginPath();
    let n = 0;
    for (let y = b.y0; y <= b.y1; y++)
      for (let x = b.x0; x <= b.x1; x++) {
        if (x < 0 || y < 0 || x >= mapScene.cols || y >= mapScene.rows) continue;
        if (!shown([x, y])) continue;
        g.rect(x * CELL, y * CELL, CELL, CELL);
        n++;
      }
    if (!n) {
      g.restore();
      continue;
    }
    g.clip();
    g.drawImage(st.c, b.x0 * CELL, b.y0 * CELL, (b.x1 - b.x0 + 1) * CELL, (b.y1 - b.y0 + 1) * CELL);
    g.translate(0, 0);
    g.scale(CELL, CELL);
    if (scarLive(g, S, sceneVars.ANIM_ON && !dmStill() ? t : ANIM_STILL, st.set, shown)) anim = true;
    g.restore();
  }
  if (anim && sceneVars.ANIM_ON && !dmStill() && !vs.scarTO)
    vs.scarTO = setTimeout(() => {
      vs.scarTO = 0;
      draw();
    }, 45);
}
export function scarAt(p) {
  const x = Math.floor(p.x / CELL),
    y = Math.floor(p.y / CELL),
    L = V.scars || [];
  for (let i = L.length - 1; i >= 0; i--) {
    const S = L[i];
    if (S.lv === mapScene.cur && S.cells.some((q) => q[0] === x && q[1] === y) && scarOwns(S, x, y)) return S;
  }
  return null;
}
export function removeScar(id) {
  V.scars = (V.scars || []).filter((S) => S.id !== id);
  SCARC.delete(id);
}
export function clearScars() {
  V.scars = [];
  SCARC.clear();
  vs.HOVT = null;
}
/* ---------- v43: one spell effect per square, outlines on hover.
   Each square shows only the newest spell's marks: a later spell takes over every square it covers from older ones
   (worked out from cast order, so the TV gets the same picture with no extra data; removing the newer marks shows
   the older ones again). Once a spell has left marks its outline, fill and label are hidden; hovering its marks
   (or its row in the Spell areas panel) shows the outline again, on this screen only. ---------- */
vs.HOVT = null;
vs.SOWN = null;
vs.SOWNK = '';
export function ownMap() {
  const L = V.scars || [],
    k = L.map((S) => S.id).join(',');
  if (k !== vs.SOWNK || !vs.SOWN) {
    vs.SOWNK = k;
    vs.SOWN = new Map();
    for (const S of L) for (const q of S.cells) vs.SOWN.set(S.lv + ':' + q[0] + ',' + q[1], S.id);
  }
  return vs.SOWN;
}
export const scarOwns = (S, x, y) => {
  const o = ownMap().get(S.lv + ':' + x + ',' + y);
  return o === undefined || o === S.id;
};
export const tplQuiet = (T) => !!fxOf(T) || (V.scars || []).some((S) => S.id === T.id && S.lv === T.lv);
// the spell under the mouse: whoever owns the marks on that square, else an area shape
export function tplPick(p) {
  const S = scarAt(p);
  if (S) {
    const T = V.tpls.find((t) => t.id === S.id && t.lv === mapScene.cur);
    if (T) return T;
  }
  return tplAt(p);
}
export function scarHover(p) {
  if (vs.ROLE === 'tv') return;
  const T = p ? tplPick(p) : null,
    id = T && tplQuiet(T) ? T.id : null;
  if (id !== vs.HOVT) {
    vs.HOVT = id;
    draw();
  }
}
