// Traps, reveal sparkles, sounds and ambience, the Sound panel, hidden objects.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import { ask, emit } from '../../../plugins/host.js';
import './sound.js'; // load order: this file's code runs after the one before it, as in v63
import { vs } from './vars.js';
import { $, trapSfx } from './basics.js';
import { V } from '../../../viewer/board.js';
import { saveOpts, showGridPanel, wake } from './session.js';
import { setSound } from './sound-3.js';
import { AMB_KINDS, SND_DEF, SND_KINDS, doorSfx, noiseBuf, pingSfx, sndApply, sndBus, sndGain, spellSfx, travelSfx } from './sound.js';
import './tokens.js'; // load order, as v63 ran
import { hidOK, mapScene } from '../../../engine/scene/index.js';
import { CELL, STAMPS } from '../../../stamps/art/index.js';
import { toast } from '../screen/toast.js';
import { levelSound } from '../screen/level-sound.js';
import { dmOn } from '../screen/state.js';

export function ambRefresh() {
  try {
    vs.LVL_WET = V.loaded && levelSound().under ? 0.35 : 0.08;
  } catch (e) {}
  emit('soundRefresh'); // TM0.6: the ambience plug-in starts again for this level
}

// sfxKit's helpers, aimed at a node of the ambience bus
export function sfxKitTo(K) {
  const A = K.A,
    T = K.T,
    out = K.out;
  out.gain.value = 1;
  K.env = (gn, at, att, dur, pk) => {
    gn.gain.setValueAtTime(0.0001, T + at);
    gn.gain.exponentialRampToValueAtTime(pk, T + at + att);
    gn.gain.exponentialRampToValueAtTime(0.0001, T + at + dur);
  };
  K.noise = (at, dur, f, q, type, pk, o = {}) => {
    const s = A.createBufferSource();
    s.buffer = noiseBuf(A, o.brown);
    s.loop = true;
    const fl = A.createBiquadFilter();
    fl.type = type;
    fl.frequency.value = f;
    fl.Q.value = q;
    const gn = A.createGain();
    K.env(gn, at, Math.min(o.att || 0.004, dur * 0.5), dur, pk);
    s.connect(fl);
    fl.connect(gn);
    gn.connect(out);
    s.start(T + at, Math.random() * 3);
    s.stop(T + at + dur + 0.05);
  };
  K.tone = (at, dur, f, pk, o = {}) => {
    const os = A.createOscillator(),
      gn = A.createGain();
    os.type = o.type || 'sine';
    os.frequency.setValueAtTime(f, T + at);
    if (o.f2) os.frequency.exponentialRampToValueAtTime(o.f2, T + at + dur);
    K.env(gn, at, Math.min(o.att || 0.004, dur * 0.5), dur, pk);
    os.connect(gn);
    gn.connect(out);
    os.start(T + at);
    os.stop(T + at + dur + 0.05);
  };
  K.creak = (at, dur, f, pk, o = {}) => {
    const os = A.createOscillator(),
      fl = A.createBiquadFilter(),
      gn = A.createGain();
    os.type = 'sawtooth';
    os.frequency.setValueAtTime(f, T + at);
    for (let t = 0.02; t < dur; t += 0.03 + Math.random() * 0.05)
      os.frequency.linearRampToValueAtTime(f * (1 + (0.4 * t) / dur) * (1 + (Math.random() - 0.5) * 0.22), T + at + t);
    fl.type = 'bandpass';
    fl.frequency.value = o.band || f * 7;
    fl.Q.value = o.q || 6;
    K.env(gn, at, 0.05, dur, pk);
    os.connect(fl);
    fl.connect(gn);
    gn.connect(out);
    os.start(T + at);
    os.stop(T + at + dur + 0.05);
  };
  K.vib = (at, dur, f, pk, rate, depth, o = {}) => {
    const os = A.createOscillator(),
      lf = A.createOscillator(),
      lg = A.createGain(),
      gn = A.createGain();
    os.type = o.type || 'sine';
    os.frequency.setValueAtTime(f, T + at);
    if (o.f2) os.frequency.linearRampToValueAtTime(o.f2, T + at + dur);
    lf.frequency.value = rate;
    lg.gain.value = depth;
    lf.connect(lg);
    lg.connect(os.frequency);
    K.env(gn, at, Math.min(o.att || 0.02, dur * 0.4), dur, pk);
    os.connect(gn);
    gn.connect(out);
    os.start(T + at);
    lf.start(T + at);
    os.stop(T + at + dur + 0.05);
    lf.stop(T + at + dur + 0.05);
  };
  K.caw = (at, dur, f, pk) => {
    const os = A.createOscillator(),
      fl = A.createBiquadFilter(),
      f2 = A.createBiquadFilter(),
      gn = A.createGain();
    os.type = 'sawtooth';
    os.frequency.setValueAtTime(f, T + at);
    os.frequency.linearRampToValueAtTime(f * 0.82, T + at + dur);
    fl.type = 'bandpass';
    fl.frequency.value = 1250;
    fl.Q.value = 2.5;
    f2.type = 'bandpass';
    f2.frequency.value = 2300;
    f2.Q.value = 3;
    K.env(gn, at, 0.02, dur, pk);
    os.connect(fl);
    os.connect(f2);
    fl.connect(gn);
    f2.connect(gn);
    gn.connect(out);
    os.start(T + at);
    os.stop(T + at + dur + 0.05);
  };
  return K;
}
/* v40 bird songs. k = ambience kit, p = this singer's pitch, r = Math.random */

/* v39: the Sound panel (speaker button). Rows: tick = on/off, slider = volume, ▶ = play a sample at that setting. */
export const SND_TEST = {
  doors: () => doorSfx({ type: 'door' }, 1),
  stairs: () => travelSfx({ type: 'stairs', x: 0, y: 0, to: -1 }, 0),
  traps: () => trapSfx('spikes'),
  reveal: () => sparkleSfx(),
  spells: () => spellSfx('fire'),
  pings: () => pingSfx(),
  weather: () => ask('soundTest', 'weather'), // TM0.6: plug-ins
  wildlife: () => ask('soundTest', 'wildlife'),
};
export function sndRow(k, label, tip, sub, max) {
  return (
    `<div class="srow${sub ? ' sub' : ''}" title="${tip || ''}"><input type="checkbox" data-k="${k}" aria-label="${label} on or off"><label>${label}</label>` +
    `<input type="range" data-k="${k}" min="0" max="${max || 1.5}" step="0.05" aria-label="${label} volume"><span class="v" data-k="${k}"></span>` +
    (SND_TEST[k]
      ? `<button class="stest" data-k="${k}" title="Play a sample" aria-label="Play a ${label.toLowerCase()} sample">▶</button>`
      : '<span></span>') +
    `</div>`
  );
}
export function sndBuild() {
  const p = $('sndBody');
  p.innerHTML =
    '<h2>Sound</h2>' +
    sndRow('master', 'All sounds (S)', 'Master volume. The tick is the same as pressing S.', 0, 1) +
    '<h2 style="margin-top:12px">Effects</h2>' +
    SND_KINDS.map(([k, l, t]) => sndRow(k, l, t)).join('') +
    '<h2 style="margin-top:12px">Background ambience</h2>' +
    sndRow('amb', 'Ambience (B)', 'All background sound. The tick is the same as pressing B.') +
    AMB_KINDS.map(([k, l, t]) => sndRow(k, l, t, 1)).join('') +
    // TM1.0.5 (item 13): one tick for every sound
    `<label class="check sWave" title="Every sound slowly swells and fades, each on its own timing, between half and all of its volume above (never louder)."><input type="checkbox" data-k="wave" id="sndWave"> Rise and fall</label>`;
  p.querySelectorAll('input[type=checkbox]').forEach(
    (el) =>
      (el.onchange = () => {
        const k = el.dataset.k;
        if (k === 'master') {
          setSound(el.checked);
          return;
        }
        vs.SND[k].on = el.checked;
        sndSync();
        sndApply();
        saveOpts();
        if (k === 'amb' || AMB_KINDS.some((a) => a[0] === k)) ambRefresh();
      }),
  );
  p.querySelectorAll('input[type=range]').forEach((el) => {
    el.oninput = () => {
      const k = el.dataset.k;
      vs.SND[k].v = +el.value;
      sndSync();
      sndApply();
    };
    el.onchange = () => saveOpts();
  });
  p.querySelectorAll('.stest').forEach(
    (el) =>
      (el.onclick = () => {
        if (!vs.SFX_ON) {
          toast('All sounds are off. Tick “All sounds” first.');
          return;
        }
        if (!vs.SND[el.dataset.k].on) {
          toast('That sound is switched off.');
          return;
        }
        SND_TEST[el.dataset.k]();
      }),
  );
  sndSync();
}
export function sndSync() {
  vs.SND.master.on = vs.SFX_ON;
  const p = $('sndBody');
  if (!p || !p.firstChild) return;
  p.querySelectorAll('input[type=checkbox]').forEach((el) => {
    el.checked = vs.SND[el.dataset.k].on;
  });
  p.querySelectorAll('input[type=range]').forEach((el) => {
    const s = vs.SND[el.dataset.k];
    el.value = s.v;
    el.disabled =
      !s.on ||
      (el.dataset.k !== 'master' && !vs.SFX_ON) ||
      (AMB_KINDS.some((a) => a[0] === el.dataset.k) && !vs.SND.amb.on);
  });
  p.querySelectorAll('.v').forEach((el) => {
    el.textContent = Math.round(vs.SND[el.dataset.k].v * 100) + '%';
  });
}
export function sndLoad(o) {
  const d = SND_DEF();
  if (o && typeof o.snd === 'object' && o.snd)
    for (const k in d) {
      const x = o.snd[k];
      if (x && typeof x === 'object') {
        if (typeof x.on === 'boolean') d[k].on = x.on;
        if (+x.v >= 0 && +x.v <= 1.5) d[k].v = +x.v;
      }
    }
  else if (o) {
    if (typeof o.amb === 'boolean') d.amb.on = o.amb;
    if (+o.ambVol >= 0 && +o.ambVol <= 1) d.amb.v = Math.min(1.5, +o.ambVol / 0.5);
  } // v38 options
  d.master.v = Math.min(1, d.master.v);
  vs.SND = d;
}
export function showSndPanel(on) {
  $('sndPanel').hidden = !on;
  $('sndBtn').classList.toggle('on', on);
  $('sndBtn').setAttribute('aria-expanded', on);
  if (on) {
    if (!$('gridPanel').hidden) showGridPanel(false);
    sndSync();
    wake();
  }
}
export function sparkleSfx() {
  if (!vs.SFX_ON || !sndGain('reveal')) return;
  try {
    vs.SFX_CTX = vs.SFX_CTX || new (window.AudioContext || window.webkitAudioContext)();
    if (vs.SFX_CTX.state === 'suspended') vs.SFX_CTX.resume();
  } catch (e) {
    return;
  }
  const A = vs.SFX_CTX,
    T = A.currentTime + 0.02,
    out = A.createGain();
  out.gain.value = 0.55;
  out.connect(sndBus('reveal'));
  const ping = (at, f, dur, pk) => {
    for (const [m, v] of [
      [1, 1],
      [2.01, 0.35],
      [3.02, 0.12],
    ]) {
      const o = A.createOscillator(),
        gn = A.createGain();
      o.type = 'sine';
      o.frequency.value = f * m;
      gn.gain.setValueAtTime(0.0001, T + at);
      gn.gain.exponentialRampToValueAtTime(pk * v, T + at + 0.012);
      gn.gain.exponentialRampToValueAtTime(0.0001, T + at + dur);
      o.connect(gn);
      gn.connect(out);
      o.start(T + at);
      o.stop(T + at + dur + 0.05);
    }
  };
  const notes = [1568, 1760, 2093, 2349, 2637, 3136, 3520];
  for (let i = 0; i < 7; i++)
    ping(i * 0.075 + Math.random() * 0.02, notes[i] * (1 + (Math.random() - 0.5) * 0.01), 0.9 - i * 0.06, 0.16);
  ping(0.62, 4186, 1.1, 0.08);
  // airy shimmer underneath
  const n = Math.ceil(A.sampleRate * 1.3),
    b = A.createBuffer(1, n, A.sampleRate),
    d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const src = A.createBufferSource();
  src.buffer = b;
  const fl = A.createBiquadFilter();
  fl.type = 'highpass';
  fl.frequency.value = 7000;
  const gn = A.createGain();
  gn.gain.setValueAtTime(0.0001, T);
  gn.gain.exponentialRampToValueAtTime(0.05, T + 0.15);
  gn.gain.exponentialRampToValueAtTime(0.0001, T + 1.25);
  src.connect(fl);
  fl.connect(gn);
  gn.connect(out);
  src.start(T);
  src.stop(T + 1.3);
}
/* v35: hidden objects. DM screen (or T): unfound ones show as a faint ghost in a green box with a magnifier; click after a
   Perception/Investigation check = found (the players see it), click again = hidden again. Reset hides them all. */
export function hidAt(p, blind) {
  if (!dmOn() && !blind) return -1;
  let best = -1,
    bd = 1e9;
  mapScene.objects.forEach((o, i) => {
    if (!o.hid || !hidOK(o)) return;
    const d = STAMPS[o.type],
      a = (-o.rot * Math.PI) / 180,
      dx = p.x - o.x,
      dy = p.y - o.y,
      lx = dx * Math.cos(a) - dy * Math.sin(a),
      ly = dx * Math.sin(a) + dy * Math.cos(a),
      hw = Math.max(d.w * (o.len || 1) * o.scale * CELL, CELL * 0.55) / 2 + 6 / vs.zoom,
      hh = Math.max(d.h * o.scale * CELL, CELL * 0.55) / 2 + 6 / vs.zoom;
    if (Math.abs(lx) <= hw && Math.abs(ly) <= hh) {
      const dd = Math.hypot(lx, ly) - (V.found.has(i) ? 0 : CELL);
      if (dd < bd) {
        bd = dd;
        best = i;
      }
    }
  });
  return best;
}
