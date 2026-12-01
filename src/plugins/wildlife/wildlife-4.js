// Wildlife: birds, animals and fish worked out from the map, scared by the mouse and by tokens.
//
// Moved from the frozen v63 viewer (TM0.4: src/apps/table/v63/; TM0.6: into this plug-in by a script, see
// tm1/port/tm0.6-port-tool.txt). The code is v63's own; what the table lends it comes through ../table-api.js, and the
// code v63 ran as the page loaded runs in load(), when the plug-in starts (src/plugins/host.js).
import { CELL, TAU } from '../../stamps/art/index.js';
import { RP, V, cellVisible, rsWls, sfxKit, vs } from '../table-api.js';
import { pv } from './vars.js';
import { wlTarget } from './wildlife-2.js';
import { wlBats } from './wildlife-3.js';
import { WL, WL_CAVE, wlCellPt, wlNew, wlPick, wlR } from './wildlife.js';

export function wlRevealed(old, H) {
  const fresh = [];
  for (let r = 0; r < V.vis.length; r++) if (V.vis[r] && !old[r]) fresh.push(r);
  if (!fresh.length) return;
  for (const r of fresh) {
    let n = 0,
      sx = 0,
      sy = 0,
      cave = 0;
    for (let i = 0; i < vs.RG.reg.length && i < H.N; i++)
      if (vs.RG.reg[i] === r) {
        n++;
        sx += i % H.C;
        sy += (i / H.C) | 0;
        if (WL_CAVE.has(H.t[i])) cave++;
      }
    if (n < 4) continue;
    const p = { x: (sx / n + 0.5) * CELL, y: (sy / n + 0.5) * CELL };
    if (cave >= 6 && wlR() < 0.4) wlBats(H, p);
    else if (wlR() < 0.35 * WL.amt && (H.under || H.store.length)) {
      const near = H.L.wallF.filter((i) => vs.RG.reg[i] === r);
      if (near.length) {
        const q = wlCellPt(H, wlPick(near));
        const c = wlNew('rat', q.x, q.y, { vr: (wlR() * 2) | 0 });
        c.st = 'walk';
        const T = wlTarget(c, H, 3);
        if (T) {
          c.tx = T.x;
          c.ty = T.y;
          c.tt = 3;
        }
      }
    }
  }
}
/* ---------- sounds (DM computer only, Wildlife slider) ---------- */
export function wlSnd(kind, c, n) {
  rsWls(kind, c, n); // TM0.5: v63 wrapped wlSnd to pass animal calls on to remote screens (the remote code's own limits apply)
  if (!kind || (vs.ROLE === 'tv' && !RP)) return;
  const now = performance.now();
  if (now - (WL.sndAt[kind] || 0) < 900) return;
  WL.sndAt[kind] = now;
  if (c && !cellVisible(c.x, c.y)) return;
  const K = sfxKit(0.5, 0.15, 'wildlife');
  if (!K) return;
  const r = Math.random;
  if (kind === 'flutter') {
    const m = Math.min(14, 4 + (n || 4) * 1.2);
    for (let i = 0; i < m; i++) {
      const t = i * 0.035 + r() * 0.05;
      K.noise(t, 0.05, 1400 + r() * 1600, 1.1, 'bandpass', 0.18 * (1 - (i / m) * 0.6));
    }
    for (let i = 0; i < 2 + ((r() * 3) | 0); i++) {
      const t = r() * 0.4,
        f = 3200 + r() * 1800;
      K.tone(t, 0.07, f, 0.05, { f2: f * 1.25 });
    }
  } else if (kind === 'caw') {
    for (let i = 0; i < 2 + ((r() * 2) | 0); i++) {
      const t = i * 0.38 + r() * 0.08,
        f = 480 + r() * 80;
      K.tone(t, 0.24, f, 0.09, { type: 'sawtooth', f2: f * 0.82 });
      K.noise(t, 0.22, 1300, 2.2, 'bandpass', 0.08);
    }
    for (let i = 0; i < 8; i++) K.noise(i * 0.04, 0.05, 1200 + r() * 1000, 1, 'bandpass', 0.12);
  } else if (kind === 'quack') {
    for (let i = 0; i < 2 + ((r() * 2) | 0); i++) {
      const t = i * 0.22 + r() * 0.05;
      K.tone(t, 0.13, 330 + r() * 40, 0.08, { type: 'sawtooth', f2: 260 });
      K.noise(t, 0.12, 1100, 3, 'bandpass', 0.07);
    }
    for (let i = 0; i < 5; i++) K.noise(0.5 + i * 0.05, 0.04, 900, 1, 'bandpass', 0.08);
  } else if (kind === 'plop' || kind === 'plip') {
    const f = kind === 'plop' ? 700 : 1400;
    K.tone(0, 0.09, f, 0.14, { f2: f * 0.35 });
    K.noise(0, 0.06, 2000, 1, 'bandpass', 0.07);
  } else if (kind === 'hooves') {
    for (let i = 0; i < 10; i++) {
      const t = i * 0.11 + r() * 0.03;
      K.noise(t, 0.05, 260 + r() * 120, 1.4, 'lowpass', 0.22 * (1 - i / 12));
      K.tone(t, 0.05, 110, 0.06);
    }
  } else if (kind === 'cluck') {
    for (let i = 0; i < 4 + ((r() * 3) | 0); i++) {
      const t = i * 0.12 + r() * 0.05,
        f = 520 + r() * 260;
      K.tone(t, 0.06, f, 0.06, { type: 'square', f2: f * 1.6 });
    }
    K.tone(0.6, 0.25, 700, 0.05, { type: 'sawtooth', f2: 1100 });
    for (let i = 0; i < 6; i++) K.noise(i * 0.05, 0.05, 1500, 1, 'bandpass', 0.09);
  } else if (kind === 'gull') {
    K.tone(0, 0.32, 1300, 0.06, { f2: 900, type: 'triangle' });
    K.tone(0.4, 0.25, 1250, 0.05, { f2: 950, type: 'triangle' });
  } else if (kind === 'woof') {
    K.tone(0, 0.12, 240, 0.12, { type: 'sawtooth', f2: 160 });
    K.noise(0, 0.1, 700, 1.4, 'bandpass', 0.12);
  } else if (kind === 'chitter') {
    for (let i = 0; i < 7; i++) K.tone(i * 0.05, 0.035, 2600 + r() * 900, 0.05);
  } else if (kind === 'squeak') {
    for (let i = 0; i < 2; i++) K.tone(i * 0.09, 0.05, 3800 + r() * 800, 0.04, { f2: 4600 });
  } else if (kind === 'hiss') K.noise(0, 0.6, 5200, 1.2, 'highpass', 0.06, { att: 0.05 });
  else if (kind === 'owlflap') {
    for (let i = 0; i < 5; i++) K.noise(i * 0.12, 0.09, 500, 1, 'lowpass', 0.1);
  } else if (kind === 'bats') {
    for (let i = 0; i < 10; i++) {
      K.noise(i * 0.05 + r() * 0.03, 0.05, 1600, 1, 'bandpass', 0.1);
      if (i % 3 === 0) K.tone(i * 0.05, 0.03, 6500 + r() * 1500, 0.025);
    }
  }
}
/* ---------- drawing (DM and TV) ---------- */
export const WL_INK = '#2a2017';
export function wlE(g, x, y, rx, ry, r) {
  g.beginPath();
  g.ellipse(x, y, Math.max(1e-4, rx), Math.max(1e-4, ry), r || 0, 0, TAU);
}
export function wlF(g, f, ink) {
  g.fillStyle = f;
  g.fill();
  if (ink !== false) {
    g.lineWidth = pv.WLW;
    g.strokeStyle = WL_INK;
    g.stroke();
  }
}
export function wlBirdArt(g, c, P) {
  const k = P.k * (c.sc || 1) * (1 + Math.min(2.4, c.z || 0) * (c.L === 'h' ? 0.28 : 0.12));
  g.scale(k, k);
  pv.WLW = 0.012 / k;
  const fly = c.act === 3;
  if (fly) {
    const f = P.glide ? Math.sin(c.ph * TAU) * 0.15 + 0.85 : Math.sin(c.ph * TAU),
      span = P.bat ? 0.45 + 0.4 * Math.abs(f) : 0.55 + 0.45 * Math.abs(f),
      sw = P.owl || P.glide ? 1.25 : 1;
    for (const sd of [-1, 1]) {
      g.beginPath();
      g.moveTo(0.18, 0);
      if (P.bat) {
        g.quadraticCurveTo(0.12, sd * span * 0.7, 0, sd * span * 1.1);
        g.lineTo(-0.06, sd * span * 0.75);
        g.lineTo(-0.14, sd * span * 0.85);
        g.lineTo(-0.16, sd * span * 0.45);
        g.lineTo(-0.28, sd * span * 0.5);
        g.lineTo(-0.2, 0);
      } else {
        const L = span * sw,
          b = P.glide || P.owl ? 0.26 : 0.16;
        g.moveTo(0.16, sd * 0.08);
        g.quadraticCurveTo(0.14, sd * L * 0.6, 0.04, sd * L);
        g.lineTo(-0.04 - b, sd * L * 0.92);
        g.quadraticCurveTo(-0.06 - b, sd * L * 0.45, -0.2, sd * 0.1);
      }
      g.closePath();
      wlF(g, P.w);
      if (!P.bat) {
        g.strokeStyle = 'rgba(0,0,0,.18)';
        g.lineWidth = pv.WLW * 0.8;
        g.beginPath();
        g.moveTo(0.08, sd * span * sw * 0.45);
        g.lineTo(-0.1, sd * span * sw * 0.42);
        g.stroke();
      }
      if (P.tip) {
        g.beginPath();
        g.moveTo(-0.04, sd * span * 0.88);
        g.lineTo(-0.08, sd * span);
        g.lineTo(-0.14, sd * span * 0.8);
        g.closePath();
        g.fillStyle = P.tip;
        g.fill();
      }
    }
  }
  if (!P.bat) {
    g.beginPath();
    g.moveTo(-0.25, 0);
    g.lineTo(-0.62, -0.17 * (P.owl ? 1.3 : 1));
    g.lineTo(-0.62, 0.17 * (P.owl ? 1.3 : 1));
    g.closePath();
    wlF(g, P.w);
  }
  wlE(g, 0, 0, P.bat ? 0.24 : 0.38, P.owl ? 0.3 : P.bat ? 0.14 : 0.24);
  wlF(g, P.b);
  if (!fly && !P.bat) {
    wlE(g, -0.06, -0.12, 0.26, 0.1, 0.14);
    wlF(g, P.w);
    wlE(g, -0.06, 0.12, 0.26, 0.1, -0.14);
    wlF(g, P.w);
  }
  if (P.neck) {
    g.lineCap = 'round';
    g.strokeStyle = WL_INK;
    g.lineWidth = 0.13;
    g.beginPath();
    g.moveTo(0.2, 0);
    g.lineTo(0.6, 0);
    g.stroke();
    g.strokeStyle = P.h;
    g.lineWidth = 0.09;
    g.stroke();
    g.translate(0.38, 0);
    g.scale(0.75, 0.75);
  }
  const pk = c.act === 2 ? Math.max(0, Math.sin(c.ph * TAU * 1.5)) * 0.14 : 0,
    hx = (P.bat ? 0.24 : 0.36) + pk;
  g.save();
  g.translate(hx, 0);
  if (c.look) g.rotate(c.look);
  wlE(g, 0, 0, P.owl ? 0.22 : 0.17, P.owl ? 0.22 : 0.16);
  wlF(g, P.h);
  if (P.owl) {
    for (const sd of [-1, 1]) {
      g.beginPath();
      g.moveTo(-0.02, sd * 0.16);
      g.lineTo(0.1, sd * 0.26);
      g.lineTo(0.08, sd * 0.12);
      g.closePath();
      wlF(g, P.w);
    }
    g.fillStyle = '#e8c860';
    for (const sd of [-1, 1]) {
      wlE(g, 0.12, sd * 0.08, 0.045, 0.045);
      g.fill();
    }
  } else if (P.bat) {
    for (const sd of [-1, 1]) {
      g.beginPath();
      g.moveTo(0.02, sd * 0.06);
      g.lineTo(0.12, sd * 0.14);
      g.lineTo(0.08, sd * 0.03);
      g.fill();
    }
  } else {
    g.beginPath();
    g.moveTo(0.14, -0.05);
    g.lineTo(0.14 + 0.18 * (P.neck ? 1.6 : 1), 0);
    g.lineTo(0.14, 0.05);
    g.closePath();
    g.fillStyle = P.bk || '#d8a040';
    g.fill();
  }
  g.restore();
}
export function wlDeer(g, c, t) {
  const k = c.sc || 1;
  g.scale(k, k);
  pv.WLW = 0.012 / k;
  const mv = c.act === 1,
    run = c.st === 'flee',
    gp = c.ph * TAU,
    B = c.vr === 1 ? '#7c4f2c' : '#93613a';
  g.fillStyle = '#4a3020';
  for (const [lx, ly, p] of [
    [0.2, -0.075, 0],
    [0.2, 0.075, Math.PI],
    [-0.2, -0.075, Math.PI],
    [-0.2, 0.075, 0],
  ]) {
    const o = mv ? Math.sin(gp + p) * (run ? 0.13 : 0.06) : 0;
    wlE(g, lx + o, ly * 1.3, 0.055, 0.022);
    g.fill();
  }
  wlE(g, -0.29, 0, 0.06, 0.05);
  wlF(g, '#f0e6d0');
  wlE(g, -0.33, 0, 0.03, 0.022);
  g.fillStyle = '#3a2a1a';
  g.fill();
  wlE(g, 0, 0, 0.3, 0.115);
  wlF(g, B);
  wlE(g, -0.03, 0, 0.24, 0.04);
  g.fillStyle = 'rgba(60,35,15,.3)';
  g.fill();
  if (c.vr !== 1) {
    g.fillStyle = 'rgba(250,240,220,.35)';
    for (let i = 0; i < 5; i++) {
      wlE(g, -0.15 + i * 0.07, i % 2 ? 0.05 : -0.05, 0.016, 0.012);
      g.fill();
    }
  }
  const gz = c.act === 2 ? Math.max(0, Math.sin(c.ph * TAU * 0.7)) : 0,
    look = c.act !== 1 ? Math.sin(t / 1100 + c.id) * 0.3 : 0;
  g.save();
  g.translate(0.25, 0);
  g.rotate(look);
  wlE(g, 0.07, 0, 0.1, 0.05);
  wlF(g, B);
  g.translate(gz * 0.04, 0);
  wlE(g, 0.19, 0, 0.085, 0.055);
  wlF(g, B);
  wlE(g, 0.27, 0, 0.03, 0.03);
  g.fillStyle = '#2a1a10';
  g.fill();
  for (const sd of [-1, 1]) {
    wlE(g, 0.14, sd * 0.075, 0.05, 0.022, sd * 0.7);
    wlF(g, B);
  }
  if (c.vr === 1) {
    g.lineCap = 'round';
    for (const w of [0.034, 0.02]) {
      g.strokeStyle = w > 0.03 ? WL_INK : '#d8c8a0';
      g.lineWidth = w;
      for (const sd of [-1, 1]) {
        g.beginPath();
        g.moveTo(0.17, sd * 0.03);
        g.quadraticCurveTo(0.09, sd * 0.14, -0.04, sd * 0.2);
        g.moveTo(0.11, sd * 0.11);
        g.lineTo(0.16, sd * 0.2);
        g.moveTo(0.03, sd * 0.17);
        g.lineTo(0.04, sd * 0.26);
        g.moveTo(-0.02, sd * 0.19);
        g.lineTo(-0.1, sd * 0.25);
        g.stroke();
      }
    }
  }
  g.restore();
}
export function wlFox(g, c, t) {
  const mv = c.act === 1,
    gp = c.ph * TAU,
    B = '#c4642a';
  g.fillStyle = '#2e1e14';
  for (const [lx, ly, p] of [
    [0.11, -0.045, 0],
    [0.11, 0.045, Math.PI],
    [-0.11, -0.045, Math.PI],
    [-0.11, 0.045, 0],
  ]) {
    wlE(g, lx + (mv ? Math.sin(gp + p) * 0.06 : 0), ly * 1.3, 0.03, 0.014);
    g.fill();
  }
  const sw = Math.sin(t / 400 + c.id) * (mv ? 0.15 : 0.35);
  g.save();
  g.translate(-0.16, 0);
  g.rotate(Math.PI + sw);
  wlE(g, 0.16, 0, 0.17, 0.065);
  wlF(g, '#cf7436');
  wlE(g, 0.29, 0, 0.05, 0.04);
  wlF(g, '#f4ece0');
  g.restore();
  wlE(g, 0, 0, 0.18, 0.065);
  wlF(g, B);
  g.save();
  g.translate(0.17, 0);
  g.rotate(c.act !== 1 ? Math.sin(t / 1300 + c.id) * 0.4 : 0);
  wlE(g, 0.04, 0, 0.065, 0.055);
  wlF(g, B);
  g.beginPath();
  g.moveTo(0.08, -0.03);
  g.lineTo(0.17, 0);
  g.lineTo(0.08, 0.03);
  g.closePath();
  wlF(g, '#f0e4d4');
  wlE(g, 0.17, 0, 0.012, 0.012);
  g.fillStyle = '#1a1a1a';
  g.fill();
  for (const sd of [-1, 1]) {
    g.beginPath();
    g.moveTo(0.0, sd * 0.02);
    g.lineTo(-0.03, sd * 0.08);
    g.lineTo(0.04, sd * 0.05);
    g.closePath();
    wlF(g, '#3a2418');
  }
  g.restore();
}
export function wlRabbit(g, c, t) {
  const k = c.st === 'flee' || c.act === 1 ? 1 + Math.max(0, Math.sin(c.ph * TAU * 1.2)) * 0.25 : 1,
    B = c.vr ? '#d8d4cc' : '#8f7d68';
  g.scale(k, 1 / Math.sqrt(k));
  wlE(g, -0.085, 0, 0.03, 0.03);
  wlF(g, '#f6f2ea');
  wlE(g, 0, 0, 0.085, 0.06);
  wlF(g, B);
  g.save();
  g.translate(0.07, 0);
  if (c.act !== 1) g.rotate(Math.sin(t / 700 + c.id) * 0.3);
  wlE(g, 0.03, 0, 0.045, 0.038);
  wlF(g, B);
  for (const sd of [-1, 1]) {
    wlE(g, -0.03, sd * 0.025, 0.055, 0.016, sd * 0.25);
    wlF(g, B);
    wlE(g, -0.03, sd * 0.025, 0.035, 0.007, sd * 0.25);
    g.fillStyle = 'rgba(220,150,140,.6)';
    g.fill();
  }
  g.restore();
}
export function wlSquirrel(g, c, t) {
  const B = c.vr ? '#8a8a88' : '#a2582c';
  const up = c.act === 0;
  g.save();
  g.translate(-0.045, 0);
  g.rotate(Math.PI + Math.sin(t / 300 + c.id) * 0.3);
  wlE(g, 0.06, 0, 0.075, 0.04, up ? 0.6 : 0);
  wlF(g, c.vr ? '#a8a8a4' : '#b8683a');
  g.restore();
  wlE(g, 0, 0, 0.06, 0.032);
  wlF(g, B);
  wlE(g, 0.06, 0, 0.03, 0.026);
  wlF(g, B);
  for (const sd of [-1, 1]) {
    wlE(g, 0.05, sd * 0.022, 0.012, 0.007);
    wlF(g, B);
  }
}
export function wlCat(g, c, t) {
  const B = ['#9a8470', '#d08a40', '#2c2c30'][c.vr % 3],
    sit = c.act !== 1;
  const sw = Math.sin(t / (sit ? 900 : 400) + c.id) * 0.5;
  g.lineCap = 'round';
  g.strokeStyle = WL_INK;
  g.lineWidth = 0.034;
  g.beginPath();
  g.moveTo(-0.1, 0);
  g.quadraticCurveTo(-0.2, sw * 0.1, -0.25 + (sit ? 0.08 : 0), sw * 0.12 + (sit ? 0.08 : 0));
  g.stroke();
  g.strokeStyle = B;
  g.lineWidth = 0.022;
  g.stroke();
  wlE(g, sit ? -0.01 : 0, 0, sit ? 0.085 : 0.12, sit ? 0.06 : 0.045);
  wlF(g, B);
  if (c.vr === 0) {
    g.strokeStyle = 'rgba(60,45,30,.5)';
    g.lineWidth = 0.008;
    for (let i = -2; i <= 2; i++) {
      g.beginPath();
      g.moveTo(i * 0.03, -0.04);
      g.lineTo(i * 0.03, 0.04);
      g.stroke();
    }
  }
  g.save();
  g.translate(sit ? 0.07 : 0.11, 0);
  g.rotate(sit ? Math.sin(t / 1500 + c.id) * 0.6 : 0);
  wlE(g, 0, 0, 0.045, 0.045);
  wlF(g, B);
  for (const sd of [-1, 1]) {
    g.beginPath();
    g.moveTo(-0.01, sd * 0.025);
    g.lineTo(0.0, sd * 0.06);
    g.lineTo(0.03, sd * 0.035);
    g.closePath();
    wlF(g, B);
  }
  g.restore();
}
export function wlDog(g, c, t) {
  const B = ['#8a6a44', '#3a3230', '#c8a878'][c.vr % 3],
    mv = c.act === 1,
    gp = c.ph * TAU;
  g.fillStyle = WL_INK;
  for (const [lx, ly, p] of [
    [0.11, -0.05, 0],
    [0.11, 0.05, Math.PI],
    [-0.11, -0.05, Math.PI],
    [-0.11, 0.05, 0],
  ]) {
    wlE(g, lx + (mv ? Math.sin(gp + p) * 0.06 : 0), ly * 1.25, 0.032, 0.016);
    g.fill();
  }
  const wag = Math.sin(t / 120) * 0.5;
  g.lineCap = 'round';
  g.strokeStyle = WL_INK;
  g.lineWidth = 0.04;
  g.beginPath();
  g.moveTo(-0.15, 0);
  g.lineTo(-0.24, wag * 0.08);
  g.stroke();
  g.strokeStyle = B;
  g.lineWidth = 0.026;
  g.stroke();
  wlE(g, 0, 0, 0.16, 0.065);
  wlF(g, B);
  if (c.vr === 1) {
    wlE(g, 0.02, 0, 0.08, 0.04);
    g.fillStyle = '#f0ece4';
    g.fill();
  }
  g.save();
  g.translate(0.16, 0);
  g.rotate(c.act === 2 ? Math.sin(t / 300) * 0.4 : 0);
  wlE(g, 0.03, 0, 0.06, 0.05);
  wlF(g, B);
  wlE(g, 0.1, 0, 0.04, 0.028);
  wlF(g, c.vr === 2 ? '#b89868' : B);
  wlE(g, 0.14, 0, 0.012, 0.012);
  g.fillStyle = '#1a1a1a';
  g.fill();
  for (const sd of [-1, 1]) {
    wlE(g, 0.0, sd * 0.055, 0.04, 0.02, sd * 0.4);
    wlF(g, c.vr === 2 ? '#a88858' : '#5a4030');
  }
  g.restore();
}
export function wlChicken(g, c, t) {
  const B = ['#f2eee2', '#a8683a', '#3a3434'][c.vr % 3],
    fl = c.st === 'flee';
  if (fl) {
    const f = Math.sin(c.ph * TAU * 4);
    for (const sd of [-1, 1]) {
      wlE(g, -0.01, sd * (0.06 + Math.abs(f) * 0.03), 0.05, 0.03);
      wlF(g, B);
    }
  }
  g.beginPath();
  g.moveTo(-0.04, 0);
  g.lineTo(-0.1, -0.04);
  g.lineTo(-0.11, 0.04);
  g.closePath();
  wlF(g, c.vr === 0 ? '#e0dccc' : c.vr === 1 ? '#3a5a3a' : '#2a2a2a');
  wlE(g, 0, 0, 0.065, 0.048);
  wlF(g, B);
  const pk = c.act === 2 ? Math.max(0, Math.sin(c.ph * TAU * 2)) * 0.03 : 0;
  g.save();
  g.translate(0.06 + pk, 0);
  wlE(g, 0, 0, 0.028, 0.026);
  wlF(g, B);
  wlE(g, -0.005, 0, 0.022, 0.008);
  g.fillStyle = '#d23a2a';
  g.fill();
  g.beginPath();
  g.moveTo(0.022, -0.008);
  g.lineTo(0.045, 0);
  g.lineTo(0.022, 0.008);
  g.fillStyle = '#e0a030';
  g.fill();
  g.restore();
}
export function wlCrab(g, c, t) {
  g.rotate(Math.PI / 2);
  const mv = c.act === 1,
    w = mv ? Math.sin(c.ph * TAU * 4) * 0.01 : 0;
  g.strokeStyle = WL_INK;
  g.lineWidth = 0.009;
  g.lineCap = 'round';
  for (const sd of [-1, 1])
    for (let i = -1; i <= 1; i++) {
      g.beginPath();
      g.moveTo(sd * 0.03, i * 0.02);
      g.lineTo(sd * 0.06, i * 0.03 + w * sd);
      g.lineTo(sd * 0.075, i * 0.04 + 0.01);
      g.stroke();
    }
  for (const sd of [-1, 1]) {
    wlE(g, sd * 0.035, -0.05, 0.016, 0.022, sd * 0.4);
    wlF(g, '#d8603a');
  }
  wlE(g, 0, 0, 0.045, 0.035);
  wlF(g, '#c8502a');
  g.fillStyle = '#1a1a1a';
  for (const sd of [-1, 1]) {
    wlE(g, sd * 0.012, -0.03, 0.006, 0.006);
    g.fill();
  }
}
export function wlFrogArt(g, c, t) {
  const B = c.vr ? '#7a8a3a' : '#5e9640';
  g.strokeStyle = WL_INK;
  g.lineWidth = 0.008;
  for (const sd of [-1, 1]) {
    wlE(g, -0.025, sd * 0.03, 0.03, 0.014, sd * 0.6);
    wlF(g, B);
    wlE(g, 0.02, sd * 0.028, 0.016, 0.008, -sd * 0.6);
    wlF(g, B);
  }
  wlE(g, 0, 0, 0.045, 0.034);
  wlF(g, B);
  g.fillStyle = 'rgba(40,60,20,.6)';
  wlE(g, -0.01, 0.01, 0.008, 0.008);
  g.fill();
  wlE(g, 0.005, -0.012, 0.006, 0.006);
  g.fill();
  for (const sd of [-1, 1]) {
    wlE(g, 0.03, sd * 0.018, 0.009, 0.009);
    wlF(g, '#c8c050');
  }
  if (c.z > 0) {
  }
}
export function wlSnake(g, c, t) {
  const T = c.trail;
  if (!T || T.length < 3) return;
  g.restore();
  g.save();
  const pts = T;
  const sw = (i) => Math.sin(i * 0.9 - performance.now() / (c.st === 'flee' ? 90 : 240)) * CELL * 0.025;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i],
      q = pts[Math.min(pts.length - 1, i + 1)],
      a = Math.atan2(q.y - p.y, q.x - p.x) + Math.PI / 2,
      o = sw(i) * (i / pts.length);
    const x = p.x + Math.cos(a) * o,
      y = p.y + Math.sin(a) * o;
    i ? g.lineTo(x, y) : g.moveTo(x, y);
  }
  g.strokeStyle = WL_INK;
  g.lineWidth = CELL * 0.045;
  g.stroke();
  g.strokeStyle = c.vr ? '#6a5a32' : '#4e6a30';
  g.lineWidth = CELL * 0.03;
  g.stroke();
  g.setLineDash([CELL * 0.02, CELL * 0.03]);
  g.strokeStyle = c.vr ? '#3a2a18' : '#2e4020';
  g.lineWidth = CELL * 0.012;
  g.stroke();
  g.setLineDash([]);
  g.translate(c.x, c.y);
  g.rotate(c.a);
  g.scale(CELL, CELL);
  pv.WLW = 0.012;
  wlE(g, 0.01, 0, 0.03, 0.022);
  wlF(g, c.vr ? '#6a5a32' : '#4e6a30');
}
export function wlRat(g, c, t) {
  g.lineCap = 'round';
  g.strokeStyle = '#b89088';
  g.lineWidth = 0.008;
  g.beginPath();
  g.moveTo(-0.05, 0);
  g.quadraticCurveTo(-0.1, Math.sin(t / 200 + c.id) * 0.03, -0.15, Math.sin(t / 300 + c.id) * 0.02);
  g.stroke();
  wlE(g, 0, 0, 0.055, 0.026);
  wlF(g, c.vr ? '#5a524c' : '#7a6e62');
  wlE(g, 0.05, 0, 0.025, 0.017);
  wlF(g, c.vr ? '#5a524c' : '#7a6e62');
  for (const sd of [-1, 1]) {
    wlE(g, 0.04, sd * 0.017, 0.009, 0.009);
    wlF(g, '#d8a0a0');
  }
}
export function wlDuck(g, c, t) {
  const S = c.k === 'swan',
    B = S ? '#f6f4ee' : c.vr === 1 ? '#b4aa98' : c.vr === 2 ? '#9a8264' : '#8a7258',
    H = S ? '#f6f4ee' : c.vr === 1 ? '#2f6a3a' : B;
  const k = c.sc || 1;
  g.scale(k, k);
  pv.WLW = 0.012 / k;
  if (c.v > CELL * 0.04) {
    g.strokeStyle = 'rgba(255,255,255,.35)';
    g.lineWidth = 0.012;
    for (const sd of [-1, 1]) {
      g.beginPath();
      g.moveTo(-0.06, sd * 0.05);
      g.lineTo(-0.28, sd * 0.15);
      g.stroke();
    }
  }
  wlE(g, 0, 0, S ? 0.17 : 0.11, S ? 0.085 : 0.06);
  wlF(g, B);
  g.beginPath();
  g.moveTo(S ? -0.15 : -0.1, 0);
  g.lineTo(S ? -0.21 : -0.14, -0.025);
  g.lineTo(S ? -0.21 : -0.14, 0.025);
  g.closePath();
  wlF(g, c.vr === 1 ? '#2a2a2a' : B);
  wlE(g, -0.01, -0.035, S ? 0.11 : 0.07, 0.02);
  g.fillStyle = 'rgba(0,0,0,.12)';
  g.fill();
  wlE(g, -0.01, 0.035, S ? 0.11 : 0.07, 0.02);
  g.fill();
  if (c.vr === 1 && !S) {
    wlE(g, -0.04, 0, 0.04, 0.03);
    g.fillStyle = 'rgba(80,90,140,.5)';
    g.fill();
  }
  if (c.act === 2 && !S) return;
  if (S) {
    g.lineCap = 'round';
    g.strokeStyle = WL_INK;
    g.lineWidth = 0.05;
    g.beginPath();
    g.moveTo(0.12, 0);
    g.quadraticCurveTo(0.2, Math.sin(t / 1200 + c.id) * 0.05, 0.25, 0);
    g.stroke();
    g.strokeStyle = B;
    g.lineWidth = 0.034;
    g.stroke();
    g.translate(0.25, 0);
  } else g.translate(0.09, 0);
  wlE(g, 0, 0, S ? 0.04 : 0.038, S ? 0.03 : 0.034);
  wlF(g, H);
  if (c.vr === 1 && !S) {
    wlE(g, -0.035, 0, 0.008, 0.03);
    g.fillStyle = '#f4f4f0';
    g.fill();
  }
  g.beginPath();
  g.moveTo(0.025, -0.014);
  g.lineTo(0.075, -0.01);
  g.lineTo(0.075, 0.01);
  g.lineTo(0.025, 0.014);
  g.closePath();
  wlF(g, S ? '#e08a30' : c.vr === 1 ? '#d8c040' : '#c89040');
}

/** v63's load-time code for this part, in its order: run once when the plug-in starts. */
export function load() {
  pv.WLW = 0.012;
}
