// Wind: swaying trees, blowing leaves and snow, wind lines.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import './wind.js'; // load order: this file's code runs after the one before it, as in v63
import { vs } from './vars.js';
import { $, OPENABLE } from './basics.js';
import { V } from './rooms.js';
import { draw } from './screen-2.js';
import { VC, viewRect } from './screen.js';
import { secretHid, showGridPanel, toast } from './session.js';
import { terrKey } from './sound.js';
import { dmStill, wantFrame } from './speed.js';
import { cellVisible, dmOn } from './tokens.js';
import { wxAt, wxMask, wxWild } from './weather.js';
import { wlFleeFrom, wlSteer } from './wildlife-2.js';
import { WL, WL_WATER, wlAng, wlIdx, wlOk, wlRr } from './wildlife.js';
import {
  WD,
  WNAME,
  WP,
  WR,
  WS,
  W_LEAF,
  animDelay,
  moodTint,
  swayN,
  windArea,
  windChanged,
  windEdgePt,
  windEff,
  windForce,
  windLock,
  windMapMax,
  windPick,
  windSaveOpt,
  windToggle,
  windUnder,
} from './wind.js';
import { mapScene, sceneVars } from '../../../engine/scene/index.js';
import { CELL, TAU, WIND } from '../../../stamps/art/index.js';

export function windAir(vg, s, dpr, shx, shy, now) {
  if (dmStill()) {
    WP.length = WS.length = 0;
    return;
  }
  const dt = Math.min(0.1, Math.max(0, (now - (vs.WPT || now)) / 1000));
  vs.WPT = now;
  const ws = WIND.s,
    v = viewRect(),
    m = CELL * 2,
    ux = Math.cos(WIND.a),
    uy = Math.sin(WIND.a),
    A = windArea(),
    t = now / 1000;
  const k4 = Math.max(0, Math.min(1, (ws - 0.6) / 0.4)),
    want = ws > 0.62 ? Math.round((45 + 95 * k4) * A) : 0,
    wantS = ws > 0.88 ? Math.round(14 * A * Math.min(1, (ws - 0.88) / 0.1)) : 0,
    se = mapScene.season || 'summer',
    pal = W_LEAF[se];
  if (WP.length < want) {
    const init = !WP.length;
    for (let i = WP.length; i < want && i < WP.length + 8; i++) {
      const p = init ? { x: v.x + Math.random() * v.w, y: v.y + Math.random() * v.h } : windEdgePt(v, ux, uy, m);
      WP.push({
        x: p.x,
        y: p.y,
        sp: 0.7 + Math.random() * 0.6,
        ph: Math.random() * TAU,
        rot: Math.random() * TAU,
        spin: (Math.random() - 0.5) * 8,
        sz: 0.6 + Math.random() * 0.6,
        c: pal ? pal[(Math.random() * pal.length) | 0] : null,
        snow: !pal,
      });
    }
  }
  if (WS.length < wantS && Math.random() < dt * 6) {
    const p = { x: v.x + Math.random() * v.w, y: v.y + Math.random() * v.h };
    WS.push({
      x: p.x,
      y: p.y,
      age: 0,
      life: 0.8 + Math.random() * 0.9,
      len: CELL * (1.4 + Math.random() * 1.8),
      bend: (Math.random() - 0.5) * 0.5,
    });
  }
  for (let i = WP.length - 1; i >= 0; i--) {
    const p = WP[i],
      sp = CELL * (2.6 + ws * 4.5) * p.sp * (p.snow ? 0.85 : 1),
      fl = Math.sin(t * 3 + p.ph) * CELL * 0.8;
    p.x += (ux * sp - uy * fl) * dt;
    p.y += (uy * sp + ux * fl) * dt;
    p.rot += p.spin * dt;
    if (
      p.x < v.x - m * 2 ||
      p.y < v.y - m * 2 ||
      p.x > v.x + v.w + m * 2 ||
      p.y > v.y + v.h + m * 2 ||
      (WP.length > want && Math.random() < dt * 0.6)
    )
      WP.splice(i, 1);
  }
  for (let i = WS.length - 1; i >= 0; i--) {
    const q = WS[i];
    q.age += dt;
    q.x += ux * CELL * 9 * dt;
    q.y += uy * CELL * 9 * dt;
    if (q.age >= q.life) WS.splice(i, 1);
  }
  if (!WP.length && !WS.length) return;
  const tint = moodTint(),
    dim = tint ? 0.65 : 1;
  wxMask();
  const windSeen = (x, y) => wxAt(x, y) > 0;
  vg.setTransform(s, 0, 0, s, vs.panX * dpr + shx, vs.panY * dpr + shy);
  // v55: leaves batched by colour (one fill + one outline per colour), snowflakes in two paths
  {
    const by = new Map(),
      sn = [];
    for (const p of WP) {
      if (!windSeen(p.x, p.y)) continue;
      if (p.snow) sn.push(p);
      else {
        let a = by.get(p.c);
        if (!a) by.set(p.c, (a = []));
        a.push(p);
      }
    }
    if (sn.length) {
      for (const [al, f] of [
        [0.25, 1.25],
        [0.85, 0.6],
      ]) {
        vg.fillStyle = `rgba(255,255,255,${al * dim})`;
        vg.beginPath();
        for (const p of sn) {
          const r = Math.max(CELL * 0.085 * p.sz, 1.8 / s) * f;
          vg.moveTo(p.x + r, p.y);
          vg.arc(p.x, p.y, r, 0, TAU);
        }
        vg.fill();
      }
    }
    if (by.size) {
      vg.globalAlpha = dim;
      vg.strokeStyle = 'rgba(40,25,10,.55)';
      vg.lineWidth = Math.max(0.6 / s, CELL * 0.085 * 0.9 * 0.12);
      for (const [c, P] of by) {
        vg.fillStyle = c;
        vg.beginPath();
        for (const p of P) {
          const r = Math.max(CELL * 0.085 * p.sz, 2.4 / s),
            q = 0.35 + 0.65 * Math.abs(Math.cos(t * 4 + p.ph)),
            rx = r * 1.15,
            ca = Math.cos(p.rot),
            sa = Math.sin(p.rot);
          vg.moveTo(p.x + ca * rx, p.y + sa * rx);
          vg.ellipse(p.x, p.y, rx, r * 0.6 * q, p.rot, 0, TAU);
        }
        vg.fill();
        vg.stroke();
      }
      vg.globalAlpha = 1;
    }
  }
  vg.lineCap = 'round';
  for (const q of WS) {
    const mx = q.x,
      my = q.y;
    if (!windSeen(mx, my)) continue;
    const a = Math.sin((Math.PI * q.age) / q.life) * 0.32 * dim,
      L = q.len / 2,
      nx = -uy,
      ny = ux;
    vg.strokeStyle = `rgba(255,255,255,${a})`;
    vg.lineWidth = 1.6 / s;
    vg.beginPath();
    vg.moveTo(mx - ux * L, my - uy * L);
    vg.quadraticCurveTo(mx + nx * q.bend * CELL, my + ny * q.bend * CELL, mx + ux * L, my + uy * L);
    vg.stroke();
    vg.beginPath();
    vg.moveTo(mx - ux * L * 0.6 + nx * CELL * 0.18, my - uy * L * 0.6 + ny * CELL * 0.18);
    vg.quadraticCurveTo(
      mx + nx * (q.bend * CELL + CELL * 0.18),
      my + ny * (q.bend * CELL + CELL * 0.18),
      mx + ux * L * 0.5 + nx * CELL * 0.18,
      my + uy * L * 0.5 + ny * CELL * 0.18,
    );
    vg.stroke();
  }
  vg.setTransform(1, 0, 0, 1, 0, 0);
  vg.globalAlpha = 1;
}
vs.WWC = { k: null };
export function windBigWater() {
  const k = mapScene.objects;
  if (vs.WWC.k === k && vs.WWC.c === mapScene.cur) return vs.WWC.set;
  const C = mapScene.cols,
    R = mapScene.rows,
    set = new Set(),
    wv = (x, y) => (x < 0 || y < 0 || x >= C || y >= R ? 1 : WL_WATER[terrKey(x, y)] || 0);
  for (let y = 0; y < R; y++)
    for (let x = 0; x < C; x++) {
      if (wv(x, y) < 2) continue;
      let ok = true;
      for (let dy = -1; dy <= 1 && ok; dy++)
        for (let dx = -1; dx <= 1; dx++)
          if (wv(x + dx, y + dy) < 1) {
            ok = false;
            break;
          }
      if (ok) set.add(y * C + x);
    }
  vs.WWC = { k, c: mapScene.cur, set };
  return set;
}
export function windCovered(x, y) {
  const M = WL.masks;
  if (!M || M.sig !== WL.sig) return false;
  const X = Math.floor(x * M.k),
    Y = Math.floor(y * M.k);
  if (X < 0 || Y < 0 || X >= M.W || Y >= M.Hh) return false;
  const j = Y * M.W + X;
  return !!((M.cover && M.cover.bit[j]) || (M.canopy && M.canopy.bit[j]));
}
export function windWater(vg, s, dpr, shx, shy, now) {
  if (dmStill()) {
    WR.length = 0;
    return;
  }
  const ws = WIND.s;
  if (ws <= 0.62 && !WR.length) return;
  const B = windBigWater();
  if (!B.size) {
    WR.length = 0;
    return;
  }
  const v = viewRect(),
    C = mapScene.cols,
    ux = Math.cos(WIND.a),
    uy = Math.sin(WIND.a),
    dt = Math.min(0.1, Math.max(0, (now - (WD.wrT || now)) / 1000));
  WD.wrT = now;
  const x0 = Math.max(0, Math.floor(v.x / CELL)),
    y0 = Math.max(0, Math.floor(v.y / CELL)),
    x1 = Math.min(C, Math.ceil((v.x + v.w) / CELL)),
    y1 = Math.min(mapScene.rows, Math.ceil((v.y + v.h) / CELL)),
    cells = Math.max(0, (x1 - x0) * (y1 - y0));
  const k = Math.max(0, Math.min(1, (ws - 0.6) / 0.4)),
    want = ws > 0.62 ? Math.min(120, Math.round(cells * (0.06 + 0.16 * k))) : 0;
  for (let n = 0; n < 10 && WR.length < want; n++) {
    const X = x0 + ((Math.random() * (x1 - x0)) | 0),
      Y = y0 + ((Math.random() * (y1 - y0)) | 0);
    if (!B.has(Y * C + X)) continue;
    WR.push({
      x: (X + Math.random()) * CELL,
      y: (Y + Math.random()) * CELL,
      age: 0,
      life: 1.4 + Math.random() * 1.8,
      len: CELL * (0.22 + Math.random() * 0.3),
      cap: ws > 0.88 && Math.random() < 0.55,
    });
  }
  for (let i = WR.length - 1; i >= 0; i--) {
    const r = WR[i];
    r.age += dt;
    r.x += ux * CELL * 0.5 * dt;
    r.y += uy * CELL * 0.5 * dt;
    if (r.age >= r.life || (WR.length > want && Math.random() < dt)) WR.splice(i, 1);
  }
  if (!WR.length) return;
  vg.setTransform(s, 0, 0, s, vs.panX * dpr + shx, vs.panY * dpr + shy);
  vg.lineCap = 'round';
  const nx = -uy,
    ny = ux,
    t = now / 1000;
  // short wave crests across the wind (bowed downwind), a darker trough behind each, foam on the crests in a gale
  for (const r of WR) {
    if (!cellVisible(r.x, r.y) || windCovered(r.x, r.y)) continue;
    const a = Math.sin((Math.PI * r.age) / r.life),
      L = r.len / 2,
      bw = CELL * 0.06 + Math.sin(t * 2.2 + r.x * 0.05) * CELL * 0.02;
    vg.strokeStyle = `rgba(18,46,60,${0.32 * a})`;
    vg.lineWidth = 1.6 / s;
    vg.beginPath();
    vg.moveTo(r.x - nx * L - ux * CELL * 0.05, r.y - ny * L - uy * CELL * 0.05);
    vg.quadraticCurveTo(
      r.x + ux * (bw - CELL * 0.05),
      r.y + uy * (bw - CELL * 0.05),
      r.x + nx * L - ux * CELL * 0.05,
      r.y + ny * L - uy * CELL * 0.05,
    );
    vg.stroke();
    vg.strokeStyle = `rgba(232,244,248,${0.6 * a})`;
    vg.lineWidth = 1.4 / s;
    vg.beginPath();
    vg.moveTo(r.x - nx * L, r.y - ny * L);
    vg.quadraticCurveTo(r.x + ux * bw, r.y + uy * bw, r.x + nx * L, r.y + ny * L);
    vg.stroke();
    if (r.cap) {
      vg.fillStyle = `rgba(255,255,255,${0.75 * a})`;
      for (const q of [-0.35, 0.1, 0.45]) {
        vg.beginPath();
        vg.arc(r.x + nx * L * q + ux * bw * 0.6, r.y + ny * L * q + uy * bw * 0.6, CELL * 0.028, 0, TAU);
        vg.fill();
      }
    }
  }
  vg.setTransform(1, 0, 0, 1, 0, 0);
}
// keep animating while anything moves
export function windKeepGoing(wAnim) {
  if (!sceneVars.ANIM_ON || dmStill()) return;
  if (wAnim || WP.length || WS.length || WR.length || (VC.sway && WIND.s > 0.001 && WD.swN))
    wantFrame(WP.length || WS.length || WR.length ? animDelay() : Math.max(66, animDelay()));
}
/* ---------- wildlife in the wind (DM window: the TV just draws what it's sent) ---------- */
export const WL_GALE = {
  rabbit: 'cover',
  fox: 'cover',
  snake: 'cover',
  squirrel: 'tree',
  crab: 'water',
  frog: 'water',
  deer: 'tree',
  chicken: 'coop',
  cat: 'door',
  dog: 'door',
};
export const WL_GALE_GONE = new Set([
  'rabbit',
  'fox',
  'snake',
  'squirrel',
  'crab',
  'frog',
  'deer',
  'butterfly',
  'dragonfly',
]);
export const WL_ROCKK = new Set([
  'rock',
  'boulder',
  'boulders',
  'rockcluster',
  'mossyboulder',
  'flatrock',
  'jaggedrock',
  'smallrocks',
  'standingstone',
  'riverrock',
]);
export function wlRocks(H) {
  if (!H.rk) H.rk = mapScene.objects.filter((o) => WL_ROCKK.has(o.type)).map((o) => ({ x: o.x, y: o.y }));
  return H.rk;
}
export function wlNearest(c, list, max) {
  let b = null,
    bd = max * CELL;
  for (const p of list) {
    const d = Math.hypot(p.x - c.x, p.y - c.y);
    if (d < bd) {
      bd = d;
      b = p;
    }
  }
  return b;
}
export function wlDoorstep(c) {
  let best = null,
    bd = CELL * 16;
  mapScene.objects.forEach((o, i) => {
    if (!OPENABLE.has(o.type) || secretHid(i)) return;
    const a = ((o.rot + 90) * Math.PI) / 180;
    for (const sd of [-1, 1]) {
      const x = o.x + Math.cos(a) * CELL * 0.55 * sd,
        y = o.y + Math.sin(a) * CELL * 0.55 * sd;
      const d = Math.hypot(x - c.x, y - c.y);
      if (d < bd && wlOk(c, x, y)) {
        bd = d;
        best = { x, y, a: a + (sd > 0 ? Math.PI : 0) };
      }
    }
  });
  return best;
}
export function wlShelterStart(c, m, H) {
  const ux = Math.cos(WIND.a),
    uy = Math.sin(WIND.a);
  c.galeHide = 1;
  c.rest = 0;
  c.restT = 0;
  if (m === 'water') {
    c.st = 'idle';
    wlFleeFrom(c, { x: c.x - ux * CELL * 0.6, y: c.y - uy * CELL * 0.6 }, H);
    return;
  }
  if (m === 'cover' || (m === 'tree' && c.k === 'squirrel')) {
    const pool = m === 'tree' ? H.trees : H.bush.concat(H.trees, wlRocks(H)),
      T = wlNearest(c, pool, 14);
    c.st = 'flee';
    c.tt = 10;
    c.a0 = WIND.a;
    if (T) {
      c.tx = T.x + (Math.random() - 0.5) * CELL * 0.3;
      c.ty = T.y + (Math.random() - 0.5) * CELL * 0.3;
      c.hide = 1;
    } else {
      c.exit = 1;
      c.tx = c.x + ux * CELL * 30;
      c.ty = c.y + uy * CELL * 30;
    }
    return;
  }
  let T = null;
  if (m === 'tree') {
    const big = H.trees.filter((t) => t.r > CELL * 0.6);
    T = wlNearest(c, big.length ? big : H.trees, 16);
    if (T) T = { x: T.x + (Math.random() - 0.5) * T.r * 0.5, y: T.y + (Math.random() - 0.5) * T.r * 0.5 };
  } else if (m === 'coop') {
    const G = c.G;
    if (G && G.k === 'yard')
      T = { x: G.x + (Math.random() - 0.5) * CELL * 0.9, y: G.y + (Math.random() - 0.5) * CELL * 0.9 };
  } else if (m === 'door') T = wlDoorstep(c);
  c.st = 'shelter';
  c.tx = T ? T.x : c.x;
  c.ty = T ? T.y : c.y;
  c.sa = T && T.a;
  c.tt = 0;
}
export function wlShelterStep(c, dt, H) {
  if (Math.max(windEff(), wxWild()) < 5) {
    c.st = 'idle';
    c.tt = wlRr(2, 6);
    c.act = 0;
    c.hx = c.x;
    c.hy = c.y;
    c.rest = 0;
    c.restT = 0;
    return;
  }
  if (c.rest) return;
  const d = Math.hypot(c.tx - c.x, c.ty - c.y);
  if (d > CELL * 0.12) {
    c.restT = 0;
    c.act = 1;
    c.ph += dt * 2;
    if (!wlSteer(c, c.tx, c.ty, CELL * Math.max(c.walk * 2.5, c.run * 0.55), dt, 6)) {
      c.tx = c.x;
      c.ty = c.y;
    }
  } else {
    c.act = c.k === 'chicken' ? (Math.random() < dt * 0.5 ? 2 : c.act === 1 ? 0 : c.act) : 0;
    c.ph += dt * 0.4;
    if (c.sa != null) c.a += wlAng(c.a, c.sa) * Math.min(1, dt * 3);
    c.restT = (c.restT || 0) + dt;
    if (c.restT > 2.5) {
      c.rest = 1;
      c.act = 0;
    }
  }
}
export function wlWindC(c, WE, H, dt) {
  if (c.k === 'butterfly' || c.k === 'dragonfly') {
    const ux = Math.cos(WIND.a),
      uy = Math.sin(WIND.a);
    c.x += ux * CELL * 3.2 * dt;
    c.y += uy * CELL * 3.2 * dt;
    c.z = Math.min(1.4, (c.z || 0) + dt);
    c.a = WIND.a;
    c.ph += dt * 8;
    if (c.hx != null) {
      c.hx = c.x;
      c.hy = c.y;
    }
    if (wlIdx(H, c.x, c.y) < 0) c.gone = 1;
    return true;
  }
  if (WE < 5) return false;
  const m = WL_GALE[c.k];
  if (!m || c.gone) return false;
  if (c.gale !== WD.gid) {
    c.gale = WD.gid;
    wlShelterStart(c, m, H);
  }
  if (c.st === 'shelter') {
    wlShelterStep(c, dt, H);
    return true;
  }
  return false;
}
/* ---------- controls ---------- */
export const W_DIRS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
export const windFrom = (a) => W_DIRS[((Math.round((a + Math.PI) / (Math.PI / 4)) % 8) + 8) % 8];
export function syncWindUI(tickOnly) {
  if (vs.ROLE === 'tv') return;
  const e = windEff(),
    c = $('windChip'),
    n = $('windNow');
  const txt = !WD.on
    ? 'Wind off'
    : windUnder()
      ? 'No wind underground'
      : `Wind ${e} · ${WNAME[e]}${e ? ' from the ' + windFrom(WD.ta) : ''}`;
  const tail =
    !WD.on || windUnder()
      ? ''
      : WD.lock
        ? WD.frc
          ? ' · forced'
          : ' · locked'
        : ` · changes in ${Math.max(0, Math.ceil((WD.next - Date.now()) / 1000))}s`;
  if (n) n.textContent = V.loaded ? txt + tail : '';
  if (c) {
    c.hidden = !(V.loaded && dmOn());
    if (!c.hidden) {
      c.querySelector('b').textContent = !WD.on ? 'off' : windUnder() ? '—' : String(e);
      c.querySelector('i').style.transform = `rotate(${WD.ta}rad)`;
      c.querySelector('i').style.opacity = e && WD.on ? 1 : 0.35;
      c.querySelector('em').textContent = WD.lock ? (WD.frc ? 'forced' : 'locked') : '';
      c.title = txt + tail + ' — click for wind settings';
    }
  }
  if (tickOnly) return;
  const ck = $('windChk');
  if (ck) ck.checked = WD.on;
  const ms = $('windMaxSel');
  if (ms) {
    const mm = Number.isInteger(mapScene.windMax) ? mapScene.windMax : 5;
    ms.options[0].textContent = `As the map says (${mm})`;
    ms.value = WD.max == null ? 'm' : String(WD.max);
  }
  const tsel = $('windTreesSel');
  if (tsel) tsel.value = String(swayN());
  const bs = $('windBtns');
  if (bs)
    for (const b of bs.querySelectorAll('button')) {
      const w = b.dataset.w;
      if (w === 'k') b.textContent = WD.lock ? 'Unlock' : 'Lock';
      b.classList.toggle('on', (/^\d$/.test(w) && WD.frc && +w === WD.lvl) || (w === 'r' && !WD.lock));
    }
}
try {
  if ($('windChk'))
    $('windChk').onchange = (e) => {
      if (e.target.checked !== WD.on) windToggle();
    };
  if ($('windMaxSel'))
    $('windMaxSel').onchange = (e) => {
      const v = e.target.value;
      WD.max = v === 'm' ? null : +v;
      if (!WD.frc && WD.lvl > windMapMax()) WD.lvl = windPick();
      windChanged();
      toast(
        windMapMax() === 0
          ? 'No wind on this map.'
          : `This map's wind never goes above ${windMapMax()} (${WNAME[windMapMax()]}) here.`,
      );
    };
  if ($('windTreesSel'))
    $('windTreesSel').onchange = (e) => {
      WD.trees = +e.target.value || 30;
      windSaveOpt();
      vs.SWC.k = '';
      draw();
      toast(
        WD.trees >= 9999
          ? 'Every tree on screen sways (can be slow zoomed out on big maps).'
          : `Up to ${WD.trees} trees on screen sway at once; the rest stand still.`,
      );
    };
  if ($('windBtns'))
    $('windBtns').onclick = (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const w = b.dataset.w;
      if (w === 'r') windLock(false);
      else if (w === 'k') windLock(!WD.lock);
      else windForce(+w);
    };
  if ($('windChip')) $('windChip').onclick = () => showGridPanel(true);
} catch (e) {}
