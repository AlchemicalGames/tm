// @ts-check
// What falls: rain, snow, hail and steam; the weather's sounds; and the Weather controls.
//
// The code is v63's own. What the table lends it comes through ../table-api.js; what v63 ran as the page loaded runs in
// load(), when the plug-in starts (src/plugins/host.js).
import { sceneVars } from '../../engine/scene/index.js';
import { CELL, TAU, WIND } from '../../stamps/art/index.js';
import { animDelay } from '../animated/index.js';
import { board, camera, net, ui, sound } from '../table-api.js';
import { moodTint, windArea } from '../wind/index.js';
import { pv } from './vars.js';
import {
  WX,
  WXH,
  WXI,
  WXP,
  WXS,
  WXSt,
  WX_NAME,
  wxAt,
  wxFires,
  wxForce,
  wxK,
  wxLock,
  wxMapOff,
  wxMask,
  wxPush,
  wxRainy,
  wxSaveOpt,
  wxTarget,
  wxToggle,
  wxUnder,
} from './weather.js';

export function wxAir(vg, s, dpr, shx, shy, now) {
  if (camera.dmStill()) {
    WXP.length = WXI.length = WXS.length = WXH.length = WXSt.length = 0;
    return;
  }
  const dt = Math.min(0.1, Math.max(0, (now - (pv.WXPT || now)) / 1000));
  pv.WXPT = now;
  if (!board.V.loaded || !sceneVars.ANIM_ON || wxUnder()) {
    WXP.length = WXI.length = WXS.length = WXH.length = WXSt.length = 0;
    return;
  }
  const C = WX.c,
    K = wxK(),
    v = camera.viewRect(),
    A = windArea(),
    ux = Math.cos(WIND.a),
    uy = Math.sin(WIND.a),
    ws = WIND.s,
    t = now / 1000;
  const wantR = Math.round((100 * C.rain + 175 * C.storm) * A * K),
    wantH = Math.round(90 * C.hail * A * K),
    wantS = Math.round((55 * C.snow + 150 * C.blizzard) * A * K);
  if (wantR || wantH || wantS || WXP.length || WXI.length || WXS.length || WXH.length || WXSt.length) wxMask();
  else return;
  // rain and hail fall straight down the screen whatever the wind; the wind still moves the clouds,
  // snow, leaves, smoke and trees
  const fx = 0,
    fy = 1;
  const spawn = (arr, want, mk) => {
    let n = 0;
    while (arr.length < want && n < 12) {
      arr.push(mk(v.x + Math.random() * v.w, v.y + Math.random() * v.h));
      n++;
    }
  };
  spawn(WXP, wantR, (x, y) => ({
    x,
    y,
    age: 0,
    life: 0.28 + Math.random() * 0.22,
    len: CELL * (0.3 + Math.random() * 0.3),
    sp: CELL * (13 + Math.random() * 5),
    k: 'r',
  }));
  spawn(WXI, wantH, (x, y) => ({
    x,
    y,
    age: 0,
    life: 0.2 + Math.random() * 0.12,
    len: CELL * 0.12,
    sp: CELL * (15 + Math.random() * 4),
    k: 'h',
  }));
  spawn(WXH, wantS, (x, y) => ({
    x,
    y,
    age: 0,
    life: 3 + Math.random() * 4,
    r: CELL * (0.03 + Math.random() * 0.03),
    ph: Math.random() * TAU,
    sp: 0.6 + Math.random() * 0.8,
  }));
  for (const [arr, want] of /** @type {[any[], number][]} */ ([
    [WXP, wantR],
    [WXI, wantH],
  ]))
    for (let i = arr.length - 1; i >= 0; i--) {
      const p = arr[i];
      p.age += dt;
      p.x += fx * p.sp * dt;
      p.y += fy * p.sp * dt;
      if (p.age >= p.life) {
        const c = wxAt(p.x, p.y);
        if (c && WXS.length < 260)
          WXS.push({
            x: p.x,
            y: p.y,
            age: 0,
            life: c === 2 ? 0.7 : p.k === 'h' ? 0.35 : 0.3,
            w: c === 2,
            h: p.k === 'h',
            bx: (Math.random() - 0.5) * CELL * 0.25,
            by: (Math.random() - 0.5) * CELL * 0.25,
          });
        if (arr.length > want) {
          arr.splice(i, 1);
          continue;
        }
        p.x = v.x + Math.random() * v.w;
        p.y = v.y + Math.random() * v.h;
        p.age = 0;
      }
    }
  for (let i = WXS.length - 1; i >= 0; i--) {
    const q = WXS[i];
    q.age += dt;
    if (q.age >= q.life) WXS.splice(i, 1);
  }
  for (let i = WXH.length - 1; i >= 0; i--) {
    const f = WXH[i];
    f.age += dt;
    const dr = CELL * (0.2 + ws * 2.8) * f.sp;
    f.x += (ux * dr + Math.sin(t * 1.7 + f.ph) * CELL * 0.18) * dt;
    f.y += (uy * dr + CELL * 0.15 + Math.cos(t * 1.3 + f.ph) * CELL * 0.08) * dt;
    if (f.age >= f.life) {
      if (WXH.length > wantS) {
        WXH.splice(i, 1);
        continue;
      }
      f.x = v.x + Math.random() * v.w;
      f.y = v.y + Math.random() * v.h;
      f.age = 0;
      f.life = 3 + Math.random() * 4;
    }
  }
  // steam off campfires and braziers out in the rain
  const rain = wxRainy();
  if (rain > 0.3) {
    for (const o of wxFires()) {
      if (
        o.x < v.x - CELL ||
        o.y < v.y - CELL ||
        o.x > v.x + v.w + CELL ||
        o.y > v.y + v.h + CELL ||
        wxAt(o.x, o.y) !== 1
      )
        continue;
      if (WXSt.length < 40 && Math.random() < dt * 2.2 * rain)
        WXSt.push({
          x: o.x + (Math.random() - 0.5) * CELL * 0.4,
          y: o.y + (Math.random() - 0.5) * CELL * 0.4,
          age: 0,
          life: 1.6 + Math.random() * 1.2,
          r: CELL * (0.12 + Math.random() * 0.1),
        });
    }
  }
  for (let i = WXSt.length - 1; i >= 0; i--) {
    const q = WXSt[i];
    q.age += dt;
    q.x += ux * CELL * (0.15 + ws * 0.8) * dt;
    q.y += (uy * CELL * (0.15 + ws * 0.8) - CELL * 0.12) * dt;
    if (q.age >= q.life) WXSt.splice(i, 1);
  }
  if (!WXP.length && !WXI.length && !WXS.length && !WXH.length && !WXSt.length) return;
  const dim = moodTint() ? 0.65 : 1,
    lw = Math.max(0.9, 1.1 * dpr) / s;
  vg.setTransform(s, 0, 0, s, camera.panX * dpr + shx, camera.panY * dpr + shy);
  vg.globalAlpha = 1;
  vg.lineCap = 'round';
  // v55: everything batched into a handful of paths (one per colour/alpha band) instead of one draw call per drop
  const ra = (C.storm > C.rain ? 0.3 : 0.24) * Math.min(1.4, K) * dim;
  vg.strokeStyle = `rgba(208,222,236,${ra})`;
  vg.lineWidth = lw;
  vg.beginPath();
  for (const p of WXP)
    if (wxAt(p.x, p.y)) {
      vg.moveTo(p.x, p.y);
      vg.lineTo(p.x - fx * p.len, p.y - fy * p.len);
    }
  vg.stroke();
  if (WXI.length) {
    const hr = CELL * 0.026;
    vg.fillStyle = `rgba(240,246,250,${0.7 * dim})`;
    vg.beginPath();
    for (const p of WXI)
      if (wxAt(p.x, p.y)) {
        vg.moveTo(p.x + hr, p.y);
        vg.arc(p.x, p.y, hr, 0, TAU);
      }
    vg.fill();
    vg.strokeStyle = `rgba(240,246,250,${0.22 * dim})`;
    vg.beginPath();
    for (const p of WXI)
      if (wxAt(p.x, p.y)) {
        vg.moveTo(p.x, p.y);
        vg.lineTo(p.x - fx * p.len, p.y - fy * p.len);
      }
    vg.stroke();
  }
  if (WXS.length) {
    const NB = 4,
      B = [];
    for (let i = 0; i < NB; i++) B.push([]);
    for (const q of WXS) if (wxAt(q.x, q.y)) B[Math.min(NB - 1, ((q.age / q.life) * NB) | 0)].push(q);
    for (let b = 0; b < NB; b++) {
      const Q = B[b];
      if (!Q.length) continue;
      const eb = (b + 0.5) / NB;
      vg.fillStyle = `rgba(240,246,250,${0.6 * (1 - eb) * dim})`;
      vg.beginPath();
      let any = false;
      for (const q of Q)
        if (q.h && !q.w) {
          const e = q.age / q.life,
            hop = Math.abs(Math.sin(e * Math.PI * 2)) * (1 - e) * CELL * 0.08,
            x = q.x + q.bx * e,
            y = q.y + q.by * e - hop,
            r = CELL * 0.022;
          vg.moveTo(x + r, y);
          vg.arc(x, y, r, 0, TAU);
          any = true;
        }
      if (any) vg.fill();
      for (const wt of [false, true]) {
        vg.strokeStyle = `rgba(225,236,245,${(wt ? 0.34 : 0.26) * (1 - eb) * dim * Math.min(1.3, K)})`;
        vg.lineWidth = lw;
        vg.beginPath();
        any = false;
        for (const q of Q) {
          if ((q.h && !q.w) || !!q.w !== wt) continue;
          const e = q.age / q.life,
            r = q.w ? CELL * (0.04 + 0.17 * e) : CELL * (0.02 + 0.07 * e);
          vg.moveTo(q.x + r, q.y);
          vg.ellipse(q.x, q.y, r, r * 0.8, 0, 0, TAU);
          any = true;
        }
        if (any) vg.stroke();
      }
    }
  }
  if (WXH.length) {
    const NB = 5,
      B = [];
    for (let i = 0; i < NB; i++) B.push([]);
    const streak = ws > 0.6 && C.blizzard > 0.2;
    for (const f of WXH) {
      if (!wxAt(f.x, f.y)) continue;
      const e = f.age / f.life,
        a = Math.min(1, e * 4, (1 - e) * 3);
      if (a <= 0) continue;
      B[Math.min(NB - 1, (a * NB) | 0)].push(f);
    }
    for (let b = 0; b < NB; b++) {
      const Q = B[b];
      if (!Q.length) continue;
      const a = ((b + 0.5) / NB) * dim;
      if (streak) {
        vg.fillStyle = `rgba(255,255,255,${0.55 * a})`;
        vg.beginPath();
        for (const f of Q) {
          vg.moveTo(f.x + Math.cos(WIND.a) * f.r * 2.4, f.y + Math.sin(WIND.a) * f.r * 2.4);
          vg.ellipse(f.x, f.y, f.r * 2.4, f.r * 0.8, WIND.a, 0, TAU);
        }
        vg.fill();
        continue;
      }
      vg.fillStyle = `rgba(255,255,255,${0.18 * a})`;
      vg.beginPath();
      for (const f of Q) {
        vg.moveTo(f.x + f.r * 1.3, f.y);
        vg.arc(f.x, f.y, f.r * 1.3, 0, TAU);
      }
      vg.fill();
      vg.fillStyle = `rgba(255,255,255,${0.72 * a})`;
      vg.beginPath();
      for (const f of Q) {
        vg.moveTo(f.x + f.r * 0.6, f.y);
        vg.arc(f.x, f.y, f.r * 0.6, 0, TAU);
      }
      vg.fill();
    }
  }
  for (const q of WXSt) {
    const e = q.age / q.life,
      a = Math.sin(Math.PI * e) * 0.16 * dim,
      r = q.r * (1 + e * 1.6),
      gr = vg.createRadialGradient(q.x, q.y, 0, q.x, q.y, r);
    gr.addColorStop(0, `rgba(235,238,240,${a})`);
    gr.addColorStop(1, 'rgba(235,238,240,0)');
    vg.fillStyle = gr;
    vg.beginPath();
    vg.arc(q.x, q.y, r, 0, TAU);
    vg.fill();
  }
  vg.setTransform(1, 0, 0, 1, 0, 0);
  vg.globalAlpha = 1;
}
export function wxKeepGoing(moving) {
  if (!sceneVars.ANIM_ON || camera.dmStill()) return;
  if (
    moving ||
    WXP.length ||
    WXI.length ||
    WXS.length ||
    WXH.length ||
    WXSt.length ||
    WX.fl >= 0 ||
    (WX.c.fog > 0.003 && !wxUnder())
  )
    camera.wantFrame(
      WXP.length || WXI.length || WXS.length || WXH.length || WXSt.length || WX.fl >= 0
        ? animDelay()
        : Math.max(moving ? 66 : 200, animDelay()),
    );
}
export function wxSound() {
  if (net.role === 'tv' && !net.RP) return;
  const r = wxRainy() + WX.c.storm * 0.6,
    want = sound.on && sound.sndGain('weather') > 0 && board.V.loaded && !wxUnder() && r > 0.02;
  if (!want) {
    if (pv.WXA) {
      const X = pv.WXA;
      pv.WXA = null;
      try {
        X.g.gain.setTargetAtTime(0, X.A.currentTime, 0.6);
        setTimeout(() => {
          try {
            X.src.stop();
            X.g.disconnect();
          } catch (e) {}
        }, 3000);
      } catch (e) {}
    }
    return;
  }
  const A = sound.sfxCtx();
  if (!A || A.state !== 'running') return;
  if (!pv.WXA || pv.WXA.A !== A) {
    const src = A.createBufferSource();
    src.buffer = sound.noiseBuf(A, false);
    src.loop = true;
    const hp = A.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 900;
    const lp = A.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 6500;
    const g = A.createGain();
    g.gain.value = 0;
    src.connect(hp);
    hp.connect(lp);
    lp.connect(g);
    g.connect(sound.sndBus('weather'));
    src.start();
    pv.WXA = { src, g, A };
  }
  pv.WXA.g.gain.setTargetAtTime(Math.min(0.14, 0.05 * r), A.currentTime, 1.5);
}
export const thunderSfx = (near) => sound.playRecorded(near ? 'weather-thunder-near' : 'weather-thunder-far', 'weather', () => madeThunder(near));
function madeThunder(near) {
  const K = sound.sfxKit(0.8, 0.45, 'weather');
  if (!K) return;
  if (near) {
    K.noise(0, 0.3, 1800, 0.6, 'bandpass', 0.22, { att: 0.002 });
    K.noise(0.05, 0.6, 500, 0.7, 'lowpass', 0.5, { brown: 1, att: 0.01 });
  }
  K.noise(near ? 0.15 : 0, 3.6, 200, 0.7, 'lowpass', 0.55, { brown: 1, att: near ? 0.05 : 0.35, f2: 80 });
  K.tone(near ? 0.1 : 0, 2.4, 62, 0.22, { att: 0.2, f2: 36 });
}
/* ---------- controls ---------- */
export function syncWxUI(tickOnly) {
  if (net.role === 'tv') return;
  const t = wxTarget(),
    n = ui.$('wxNow'),
    c = ui.$('windChip');
  const txt = !WX.on
    ? 'Weather off'
    : !sceneVars.ANIM_ON
      ? 'Weather needs animations (Animated steam and smoke)'
      : wxUnder()
        ? 'No weather underground'
        : wxMapOff() && !WX.frc
          ? 'No weather on this map (editor Map settings); the buttons can still force it'
          : `${WX_NAME[t]}${t === 'clear' ? '' : ' (outdoors only)'}`;
  const tail =
    !WX.on || !sceneVars.ANIM_ON || wxUnder() || (wxMapOff() && !WX.frc)
      ? ''
      : WX.lock
        ? WX.frc
          ? ' · forced'
          : ' · locked'
        : (() => {
            const l = Math.max(0, Math.ceil((WX.next - Date.now()) / 1000));
            return ` · changes in ${Math.floor(l / 60)}m ${String(l % 60).padStart(2, '0')}s`;
          })();
  if (n) n.textContent = board.V.loaded ? txt + tail : '';
  if (c && !c.hidden) {
    const u = c.querySelector('u');
    if (u) u.textContent = WX.on && !wxUnder() && t !== 'clear' ? '· ' + WX_NAME[t].toLowerCase() : '';
  }
  if (tickOnly) return;
  const ck = ui.$('wxChk');
  if (ck) ck.checked = WX.on;
  const ss = ui.$('wxStrSel');
  if (ss) ss.value = WX.str;
  const bs = ui.$('wxBtns');
  if (bs)
    for (const b of bs.querySelectorAll('button')) {
      const w = b.dataset.x;
      if (w === 'k') b.textContent = WX.lock ? 'Unlock' : 'Lock';
      b.classList.toggle('on', (w === WX.tg && WX.frc) || (w === 'r' && !WX.lock));
    }
}

/** v63's load-time code for this part, in its order: run once when the plug-in starts. */
export function load() {
  /* ---------- sound: rain hiss loop and thunder, on the Weather row of the Sound panel (off by default) ---------- */
  pv.WXA = null;
  try {
    if (ui.$('wxChk'))
      ui.$('wxChk').onchange = (e) => {
        if (e.target.checked !== WX.on) wxToggle();
      };
    if (ui.$('wxStrSel'))
      ui.$('wxStrSel').onchange = (e) => {
        WX.str = e.target.value === 'normal' ? 'normal' : 'subtle';
        wxSaveOpt();
        wxPush();
        camera.draw();
        ui.toast(WX.str === 'normal' ? 'Weather: normal (easier to see).' : 'Weather: subtle.');
      };
    if (ui.$('wxBtns'))
      ui.$('wxBtns').onclick = (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        const w = b.dataset.x;
        if (w === 'r') wxLock(false);
        else if (w === 'k') wxLock(!WX.lock);
        else wxForce(w);
      };
  } catch (e) {}
}
