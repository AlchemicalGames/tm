// Traps, reveal sparkles, sounds and ambience, the Sound panel, hidden objects.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import { emit } from '../../../plugins/host.js';
import './screen-2.js'; // load order: this file's code runs after the one before it, as in v63
import { vs } from './vars.js';
import { RP } from '../net-link.js';
import { prefs } from '../prefs.js';
import { lvPartner } from '../session.js';
import { CHESTS, WINDOWS } from '../../../viewer/board.js';
import { regionAt, V } from '../../../viewer/board.js';
import { draw } from '../../../viewer/frame.js';
import './session-2.js'; // load order, as v63 ran
import { sparkleSfx } from './sound-2.js';
import './tokens.js'; // load order, as v63 ran
import './tv.js'; // load order, as v63 ran
import { mapScene, sceneVars } from '../../../engine/scene/index.js';
import { CELL, STAMPS, TAU } from '../../../stamps/art/index.js';
import { tvSend } from '../screen/tv-link.js';
import { SPARKS } from '../screen/marks.js';
import { terrKey } from '../screen/level-sound.js';

/* ---------- Traps (DM): click an invisible trap trigger to play its animation; click again to re-arm it ---------- */
vs.hoverTrap = -1;
vs.hoverHid = -1;
vs.DTAG = (() => {
  try {
    return prefs.getItem('dtag') !== '0';
  } catch (e) {
    return true;
  }
})();
/* v57: one small glint (no sound) over each chest that opening a door brings out of the dark: a subtle cue for the players.
   Starts as the room fades in. Counts plain chests, trunks and the mimic disguised as a chest; not ones still hidden. */
export function glintAt(o, dl) {
  const d = STAMPS[o.type],
    r = Math.max(CELL * 0.55, Math.max(d.w, d.h) * o.scale * CELL * 0.6),
    sp = { x: o.x, y: o.y, r, seed: (Math.random() * 1e6) | 0, t0: performance.now() + dl, small: 1 };
  SPARKS.push(sp);
  tvSend({ t: 'spark', x: sp.x, y: sp.y, r: sp.r, seed: sp.seed, small: 1, dl });
  draw();
}
export function chestGlints(pv) {
  if (!V.dark || !V.vis || !pv) return;
  let n = 0;
  mapScene.objects.forEach((o, j) => {
    if (!(CHESTS.has(o.type) || (o.type === 'mimic' && (o.v || 0) === 1)) || (o.hid && !V.found.has(j))) return;
    const r = regionAt(o.x, o.y);
    if (r < 0 || pv[r] || !V.vis[r]) return;
    glintAt(o, 420 + Math.min(n++, 10) * 150 + Math.random() * 90);
  });
}
export function sparkleAt(o) {
  if (!o) return;
  const d = STAMPS[o.type],
    r = Math.max(CELL * 0.55, Math.max(d.w * (o.len || 1), d.h) * o.scale * CELL * 0.6),
    // TM0.4.1: the sparkle's clock starts with the first frame that draws it (t0 null until then), so it is seen in full
    // even when revealing something keeps the computer busy for a moment (v63 started it at the click)
    sp = { x: o.x, y: o.y, r, seed: (Math.random() * 1e6) | 0, t0: null };
  SPARKS.push(sp);
  tvSend({ t: 'spark', x: sp.x, y: sp.y, r: sp.r, seed: sp.seed });
  sparkleSfx();
  draw();
}
/* ---------- v38: sound effects + ambience (synthesised with Web Audio, no files) ----------
   Effects: doors (wood / iron / castle gate / stone / secret), windows (shutters), tent & hut curtains,
   stairs / spiral stairs / ladders / trapdoors when the party changes level, pings, spell areas.
   Ambience: a background soundscape picked from the level on screen (wind + birds or crickets & owl outdoors,
   low drone + drips + falling pebbles underground, chains in dungeons, water lapping / sea swell / waterfall,
   fire crackle, lava). Plays on the DM computer only (the TV never plays sound). */
/* v39: sound settings. Every kind of sound has its own on/off + volume (a gain "bus"), all through one master gain.
   Ambience layers have their own buses under the ambience bus. Saved per screen in the viewer options (opts.snd). */
export const SND_KINDS = [
  ['doors', 'Doors & windows', 'Doors, gates, windows, shutters, tent curtains, secret doors'],
  ['stairs', 'Stairs & ladders', 'Footsteps, ladder rungs, trapdoors when the party changes level'],
  ['traps', 'Traps', 'Trap animations'],
  ['reveal', 'Reveal chime', 'Hidden objects, secret doors and stairs being found'],
  ['spells', 'Spell areas', 'Placing a spell area'],
  ['pings', 'Pings', 'Pinging a spot'],
  [
    'weather',
    'Weather',
    'Thunder after lightning, and rain or hail pattering while it falls outdoors. Off until you tick it.',
  ],
  [
    'wildlife',
    'Wildlife',
    'Birds flapping away, ducks quacking, frogs plopping into the water, deer bolting, chickens, crows, gulls',
  ],
];
export const AMB_KINDS = [
  ['wind', 'Wind & cave air', 'Outdoor wind, the low drone underground'],
  [
    'creatures',
    'Birds & night creatures',
    'Birds by day (more and more kinds in woodland: thrushes, blackbirds, wrens, doves, cuckoos, woodpeckers, hawks…), crickets, owls and nightjars at night',
  ],
  ['water', 'Water', 'Lapping water, sea swell, waterfalls'],
  ['fire', 'Fire & lava', 'Crackling fires, lava rumble'],
  ['cave', 'Cave sounds', 'Drips, falling pebbles, distant chains'],
];
export const SND_DEF = () => {
  const d = { master: { on: true, v: 1 }, amb: { on: true, v: 1 } };
  for (const [k] of [...SND_KINDS, ...AMB_KINDS]) d[k] = { on: true, v: 1 };
  // TM1.0.5 (item 12): quieter background (the constant river was too loud), from the owner's own settings
  d.doors.v = 1.1;
  d.weather.on = false;
  d.weather.v = 0.1;
  d.wildlife.v = 0.8;
  d.wind.v = 0.25;
  d.water.v = 0.2;
  d.fire.v = 0.1;
  d.cave.v = 0.9;
  d.wave = { on: true, v: 1 }; // TM1.0.5 (item 13): Rise and fall, on by default
  return d;
};
// v40: chosen defaults
vs.SND = SND_DEF();
/* TM1.0.5 (item 13): Rise and fall. Each channel swells and fades on its own slow wave (two curves, 20–60 s each, picked
   per channel for this page), between 50% and 100% of its slider: the slider is the most it ever plays. One-shot sounds
   play at their channel's level of the moment; the dice and turn calls have a wave of their own ('dice'). */
const WAVE = {};
const WAVE_SEED = Date.now() % 100000; // not Math.random: the tests pin it on the DM page
const wHash = (str, n) => {
  let h = (WAVE_SEED * 2654435761 + n * 40503) | 0;
  for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 2246822519);
  h ^= h >>> 13;
  return ((Math.imul(h, 3266489917) ^ (h >>> 16)) >>> 0) / 4294967296;
};
export function sndWaveAt(k, t) {
  if (!vs.SND.wave || !vs.SND.wave.on) return 1;
  let w = WAVE[k];
  if (!w)
    w = WAVE[k] = {
      p1: 20 + 40 * wHash(k, 1),
      p2: 20 + 40 * wHash(k, 2),
      f1: 6.2832 * wHash(k, 3),
      f2: 6.2832 * wHash(k, 4),
    };
  const u = 0.7 * ((1 - Math.cos((6.2832 * t) / w.p1 + w.f1)) / 2) + 0.3 * ((1 - Math.cos((6.2832 * t) / w.p2 + w.f2)) / 2);
  return 1 - 0.5 * u;
}
/** This channel's wave now (1 with Rise and fall off). */
export const sndWave = (k) => sndWaveAt(k, performance.now() / 1000);
const WAVED = new Set([...SND_KINDS, ...AMB_KINDS].map((a) => a[0]));
export const sndGain = (k) => {
  const s = vs.SND[k];
  return s && s.on ? s.v * (WAVED.has(k) ? sndWave(k) : 1) : 0;
};
// the wave moves the buses a little every quarter second (sndApply glides each change)
setInterval(() => {
  if (vs.SND.wave && vs.SND.wave.on && vs.SFX_ON && vs.SFX_CTX && vs.SND_MASTER && vs.SFX_CTX.state === 'running') sndApply();
}, 250);
vs.SND_BUS = {};
vs.SND_MASTER = null;
export function sndBus(k) {
  const A = vs.SFX_CTX;
  if (!vs.SND_MASTER || vs.SND_MASTER.context !== A) {
    vs.SND_MASTER = A.createGain();
    vs.SND_MASTER.connect(A.destination);
    vs.SND_BUS = {};
  }
  vs.SND_MASTER.gain.value = vs.SND.master.v;
  if (!vs.SND_BUS[k]) {
    const g = A.createGain();
    g.gain.value = sndGain(k);
    g.connect(vs.SND_MASTER);
    vs.SND_BUS[k] = g;
  }
  return vs.SND_BUS[k];
}
export function sndApply() {
  const A = vs.SFX_CTX;
  if (!A || !vs.SND_MASTER) return;
  const t = A.currentTime,
    set = (g, v) => {
      g.gain.cancelScheduledValues(t);
      g.gain.setTargetAtTime(v, t, 0.08);
    };
  set(vs.SND_MASTER, vs.SND.master.v);
  for (const k in vs.SND_BUS) set(vs.SND_BUS[k], sndGain(k));
  emit('soundApply', set); // TM0.6: the ambience plug-in's layers
}
export function sfxCtx() {
  if (!vs.SFX_ON || (vs.ROLE === 'tv' && !RP)) return null;
  try {
    vs.SFX_CTX = vs.SFX_CTX || new (window.AudioContext || window.webkitAudioContext)();
    if (vs.SFX_CTX.state === 'suspended') vs.SFX_CTX.resume();
  } catch (e) {
    return null;
  }
  return vs.SFX_CTX;
}
vs.NOISE_BUF = null;
vs.BROWN_BUF = null;
vs.VERB_IR = null;
// loopable noise: generated a little long, then the start is cross-faded with the overhang so the loop has no click
export function noiseBuf(A, brown) {
  if (brown ? vs.BROWN_BUF : vs.NOISE_BUF) return brown ? vs.BROWN_BUF : vs.NOISE_BUF;
  const sr = A.sampleRate,
    n = sr * 4,
    x = Math.floor(sr * 0.25),
    raw = new Float32Array(n + x);
  let l = 0;
  for (let i = 0; i < n + x; i++) {
    const w = Math.random() * 2 - 1;
    if (brown) {
      l = (l + 0.02 * w) / 1.02;
      raw[i] = l * 3.5;
    } else raw[i] = w;
  }
  const b = A.createBuffer(1, n, sr),
    d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = raw[i];
  for (let i = 0; i < x; i++) {
    const k = i / x;
    d[i] = raw[i] * k + raw[n + i] * (1 - k);
  }
  if (brown) vs.BROWN_BUF = b;
  else vs.NOISE_BUF = b;
  return b;
}
export function verbIR(A) {
  if (vs.VERB_IR) return vs.VERB_IR;
  const sr = A.sampleRate,
    n = Math.floor(sr * 2.2),
    b = A.createBuffer(2, n, sr);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2);
  }
  return (vs.VERB_IR = b);
}
// one sound: a gain to the speakers plus helpers for noise bursts, tones and creaks, all timed from T
export function sfxKit(vol, wet, cat) {
  if (!sndGain(cat)) return null;
  const A = sfxCtx();
  if (!A) return null;
  const T = A.currentTime + 0.02,
    out = A.createGain();
  out.gain.value = vol;
  out.connect(sndBus(cat));
  const K = { A, T, out };
  if (wet) {
    const cv = A.createConvolver(),
      wg = A.createGain();
    cv.buffer = verbIR(A);
    wg.gain.value = wet;
    out.connect(cv);
    cv.connect(wg);
    wg.connect(sndBus(cat));
  }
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
    fl.frequency.setValueAtTime(f, T + at);
    if (o.f2) fl.frequency.exponentialRampToValueAtTime(o.f2, T + at + dur);
    fl.Q.value = q;
    const gn = A.createGain();
    K.env(gn, at, Math.min(o.att || 0.004, dur * 0.5), dur, pk);
    s.connect(fl);
    fl.connect(gn);
    gn.connect(o.dest || out);
    s.start(T + at, Math.random() * 3);
    s.stop(T + at + dur + 0.05);
    return gn;
  };
  K.tone = (at, dur, f, pk, o = {}) => {
    const os = A.createOscillator(),
      gn = A.createGain();
    os.type = o.type || 'sine';
    os.frequency.setValueAtTime(f, T + at);
    if (o.f2) os.frequency.exponentialRampToValueAtTime(o.f2, T + at + dur);
    K.env(gn, at, Math.min(o.att || 0.004, dur * 0.5), dur, pk);
    os.connect(gn);
    gn.connect(o.dest || out);
    os.start(T + at);
    os.stop(T + at + dur + 0.05);
    return gn;
  };
  // hinge creak: a buzzy tone that sticks and slips in pitch, through a resonant band, with a juddering volume
  K.creak = (at, dur, f, pk, o = {}) => {
    pk *= 3.2;
    const os = A.createOscillator(),
      fl = A.createBiquadFilter(),
      gn = A.createGain();
    os.type = 'sawtooth';
    os.frequency.setValueAtTime(f, T + at);
    for (let t = 0.02; t < dur; t += 0.025 + Math.random() * 0.045) {
      const k = t / dur;
      os.frequency.linearRampToValueAtTime(
        f * (1 + (o.down ? -0.35 : 0.45) * k) * (1 + (Math.random() - 0.5) * 0.22),
        T + at + t,
      );
    }
    fl.type = 'bandpass';
    fl.frequency.value = o.band || f * 7;
    fl.Q.value = o.q || 6;
    gn.gain.setValueAtTime(0.0001, T + at);
    gn.gain.exponentialRampToValueAtTime(pk, T + at + Math.min(0.05, dur * 0.2));
    for (let t = 0.06; t < dur - 0.05; t += 0.03 + Math.random() * 0.05)
      gn.gain.linearRampToValueAtTime(pk * (0.35 + Math.random() * 0.65), T + at + t);
    gn.gain.exponentialRampToValueAtTime(0.0001, T + at + dur);
    os.connect(fl);
    fl.connect(gn);
    gn.connect(o.dest || out);
    os.start(T + at);
    os.stop(T + at + dur + 0.05);
  };
  K.click = (at, pk = 0.35, f = 3200) => {
    K.noise(at, 0.035, f, 1.2, 'bandpass', pk);
    K.tone(at, 0.03, f * 0.55, pk * 0.25);
  };
  K.thud = (at, pk = 0.6, f = 90) => {
    K.tone(at, 0.28, f, pk, { f2: f * 0.6 });
    K.noise(at, 0.2, 520, 0.7, 'lowpass', pk * 0.8);
  };
  K.metal = (at, pk, base, dur = 1) => {
    for (const [m, v] of [
      [1, 1],
      [2.76, 0.6],
      [5.4, 0.35],
      [8.9, 0.18],
    ])
      K.tone(at, dur * (1.1 - v * 0.1), base * m * (1 + (Math.random() - 0.5) * 0.01), pk * v * 0.3);
  };
  K.grind = (at, dur, pk) => {
    const g = K.noise(at, dur, 320, 0.8, 'lowpass', pk, { brown: 1, att: 0.12 });
    for (let t = 0.1; t < dur - 0.1; t += 0.05 + Math.random() * 0.07)
      g.gain.linearRampToValueAtTime(pk * (0.4 + Math.random() * 0.6), K.T + at + t);
    g.gain.exponentialRampToValueAtTime(0.0001, K.T + at + dur);
    K.noise(at, dur, 1100, 2.5, 'bandpass', pk * 0.18, { att: 0.15 });
  };
  return K;
}
vs.LVL_WET = 0.1;
export const lvlWet = () => vs.LVL_WET;
/* doors, windows, curtains */
export function doorSfx(o, open) {
  if (!o) return;
  if (o.type === 'caveentry') {
    const K = open && sfxKit(0.6, 0.6, 'doors');
    if (K) K.noise(0, 1.8, 320, 0.7, 'lowpass', 0.1, { att: 0.6, brown: 1, f2: 120 });
    return;
  }
  const d = STAMPS[o.type] || {};
  let kind = 'wood';
  if (d.shelter) kind = 'cloth';
  else if (WINDOWS.has(o.type)) kind = 'window';
  else if (o.type === 'irondoor') kind = 'iron';
  else if (o.type === 'doubledoor') kind = ['wood', 'gate', 'stone', 'iron'][(o.v || 0) % 4];
  if (o.hid && kind !== 'cloth' && kind !== 'window') kind = 'secret';
  const K = sfxKit(0.75, lvlWet(), 'doors');
  if (!K) return;
  const r = Math.random;
  if (kind === 'wood') {
    if (open) {
      K.click(0, 0.4);
      K.creak(0.07, 0.5 + r() * 0.25, 95 + r() * 30, 0.11);
      K.noise(0.1, 0.45, 700, 0.6, 'lowpass', 0.08, { att: 0.15 });
    } else {
      K.creak(0, 0.28, 120 + r() * 20, 0.08, { down: 1 });
      K.thud(0.3, 0.6, 85);
      K.click(0.33, 0.3, 2600);
    }
  } else if (kind === 'iron') {
    if (open) {
      K.metal(0, 0.25, 640, 0.35);
      K.creak(0.06, 0.8, 62, 0.12, { q: 12, band: 900 });
    } else {
      K.creak(0, 0.32, 70, 0.09, { down: 1, q: 12, band: 900 });
      K.thud(0.34, 0.7, 62);
      K.metal(0.34, 0.5, 180, 1.3);
      K.click(0.4, 0.35, 2200);
    }
  } else if (kind === 'gate') {
    if (open) {
      K.metal(0, 0.2, 420, 0.3);
      K.creak(0.05, 1.2, 52, 0.13, { q: 9, band: 520 });
      K.creak(0.35, 0.9, 74, 0.06, { band: 800 });
      K.noise(0.1, 1.2, 380, 0.6, 'lowpass', 0.12, { brown: 1, att: 0.3 });
    } else {
      K.creak(0, 0.6, 60, 0.11, { down: 1, q: 9, band: 520 });
      K.thud(0.62, 0.9, 55);
      K.noise(0.62, 0.6, 300, 0.7, 'lowpass', 0.5, { brown: 1 });
      K.metal(0.66, 0.25, 260, 0.9);
    }
  } else if (kind === 'stone') {
    if (open) K.grind(0, 1.3, 0.5);
    else {
      K.grind(0, 0.9, 0.45);
      K.thud(0.88, 0.9, 50);
      K.noise(0.9, 0.5, 250, 0.7, 'lowpass', 0.45, { brown: 1 });
    }
  } else if (kind === 'secret') {
    K.click(0, 0.35, 2400);
    K.click(0.12, 0.3, 1700);
    K.metal(0.12, 0.08, 900, 0.25);
    K.grind(0.2, open ? 1.1 : 0.8, 0.42);
    if (!open) K.thud(0.98, 0.6, 58);
  } else if (kind === 'window') {
    if (open) {
      K.click(0, 0.3, 3800);
      K.creak(0.04, 0.2, 260, 0.05, { band: 2200 });
      K.noise(0.2, 0.05, 1600, 3, 'bandpass', 0.6);
    } else {
      K.noise(0, 0.05, 1500, 3, 'bandpass', 0.7);
      K.noise(0.09, 0.04, 1900, 3, 'bandpass', 0.45);
      K.click(0.13, 0.35, 4200);
    }
  } else {
    for (let i = 0; i < 7; i++)
      K.noise(i * 0.065 + r() * 0.04, 0.1 + r() * 0.08, 2200 + r() * 1800, 0.9, 'bandpass', 0.13 + r() * 0.12, {
        att: 0.02,
      });
    K.noise(0, 0.35, 420, 0.7, 'lowpass', 0.3, { att: 0.05 });
    if (!open) K.noise(0.32, 0.06, 800, 1, 'lowpass', 0.25);
  }
}
/* level changes: footsteps on stairs, rungs on ladders, a trapdoor's hinge and thump */
export function travelSfx(o, up) {
  if (!o) return;
  const t = ['ropeladder', 'ironrungs', 'loftladder'].includes(o.type) ? 'ladder' : o.type,
    K = sfxKit(1, lvlWet(), 'stairs');
  if (!K) return;
  const r = Math.random;
  let wood = false;
  try {
    const cx = Math.floor(o.x / CELL),
      cy = Math.floor(o.y / CELL);
    wood = /wood|floor|deck|jetty|porch/.test(terrKey(cx, cy));
  } catch (e) {}
  const rungs = (at0, n, gap) => {
    for (let i = 0; i < n; i++) {
      const at = at0 + i * gap + r() * 0.03,
        k = 1 - (i / n) * 0.55;
      K.noise(at, 0.06, 650 + r() * 250, 4, 'bandpass', 0.32 * k);
      K.tone(at, 0.07, 170 + r() * 30, 0.18 * k);
      if (i % 2) K.creak(at + 0.02, 0.14, 150 + r() * 40, 0.035 * k, { band: 1300 });
    }
  };
  if (t === 'trapdoor') {
    K.creak(0, 0.45, 90, 0.1);
    K.thud(0.47, 0.55, 80);
    rungs(0.75, 5, 0.28);
    return;
  }
  if (t === 'ladder') {
    rungs(0, 6, up ? 0.33 : 0.28);
    let p = null;
    try {
      p = lvPartner(o, o.to);
    } catch (e) {}
    if (up && p && p.type === 'trapdoor') {
      K.creak(1.95, 0.4, 95, 0.09);
      K.thud(2.35, 0.45, 85);
    }
    return;
  }
  if (t === 'mausoleum') K.noise(0, 0.8, 260, 1.5, 'lowpass', 0.3);
  const spiral = t === 'spiralstairs',
    n = spiral ? 9 : 6,
    gap = (up ? 0.36 : 0.3) * (spiral ? 0.85 : 1);
  for (let i = 0; i < n; i++) {
    const at = i * gap + r() * 0.03,
      k = 1 - (i / n) * 0.6,
      p = 1 + (up ? 1 : -1) * i * 0.012;
    if (wood) {
      K.noise(at, 0.1, 420 * p, 2.5, 'bandpass', 0.38 * k);
      K.tone(at, 0.09, 140 * p, 0.22 * k, { f2: 110 * p });
      if (r() < 0.35) K.creak(at + 0.02, 0.16, 180, 0.03 * k, { band: 1500 });
    } else {
      K.noise(at, 0.08, 900 * p, 0.8, 'lowpass', 0.42 * k);
      K.tone(at, 0.07, 115 * p, 0.2 * k, { f2: 75 });
      K.noise(at + 0.01, 0.05, 3000, 1, 'bandpass', 0.05 * k);
    }
  }
}
/* ping: a soft knock and a little bell */
export function pingSfx() {
  const K = sfxKit(0.35, 0, 'pings');
  if (!K) return;
  K.noise(0, 0.03, 1800, 2, 'bandpass', 0.25);
  K.tone(0, 0.5, 1320, 0.12);
  K.tone(0.01, 0.35, 1985, 0.04);
}
/* spell areas, by damage type */
export function spellSfx(dmg) {
  const K = sfxKit(0.7, 0.12, 'spells');
  if (!K) return;
  const r = Math.random;
  switch (dmg) {
    case 'fire':
      K.noise(0, 0.55, 300, 0.7, 'bandpass', 0.45, { f2: 2200, att: 0.06 });
      K.noise(0.25, 1.1, 700, 0.6, 'lowpass', 0.6, { brown: 1, att: 0.08 });
      K.tone(0.2, 0.9, 70, 0.35, { f2: 38 });
      for (let i = 0; i < 10; i++) K.noise(0.35 + r() * 0.9, 0.02, 2500, 1, 'highpass', 0.12);
      break;
    case 'cold':
      K.noise(0, 1.3, 5200, 0.7, 'highpass', 0.16, { att: 0.15 });
      for (let i = 0; i < 10; i++) K.tone(r() * 1.1, 0.35, 2600 + r() * 2600, 0.05);
      K.noise(0, 0.4, 900, 0.7, 'bandpass', 0.15, { f2: 3000, att: 0.05 });
      break;
    case 'lightning':
      K.noise(0, 0.08, 2500, 0.7, 'highpass', 0.9, { att: 0.001 });
      K.noise(0.01, 0.35, 1400, 0.6, 'bandpass', 0.45);
      K.noise(0.12, 1.8, 180, 0.7, 'lowpass', 0.7, { brown: 1, att: 0.15 });
      break;
    case 'thunder':
      K.tone(0, 1.1, 95, 0.6, { f2: 34 });
      K.noise(0, 1.4, 260, 0.7, 'lowpass', 0.75, { brown: 1, att: 0.01 });
      K.noise(0, 0.12, 900, 0.7, 'lowpass', 0.5);
      break;
    case 'acid':
    case 'poison':
      K.noise(0, 1.1, 3200, 0.8, 'bandpass', 0.25, { att: 0.2 });
      for (let i = 0; i < 12; i++) {
        const f = 280 + r() * 600;
        K.tone(r() * 1, 0.07, f, 0.13, { f2: f * 1.7 });
      }
      break;
    case 'necrotic':
      K.tone(0, 1.7, 55, 0.22, { att: 0.5, f2: 44 });
      K.tone(0, 1.7, 58.5, 0.18, { att: 0.5, f2: 46 });
      K.noise(0, 1.6, 240, 0.7, 'lowpass', 0.45, { brown: 1, att: 0.6 });
      break;
    case 'radiant':
      for (const [f, a] of [
        [523, 0],
        [659, 0.08],
        [784, 0.16],
        [1047, 0.24],
      ])
        K.tone(a, 1.6, f, 0.07, { att: 0.3 });
      K.noise(0, 1.4, 6500, 0.7, 'highpass', 0.06, { att: 0.4 });
      break;
    case 'force':
      K.tone(0, 0.55, 230, 0.32, { type: 'triangle', f2: 95 });
      K.noise(0, 0.45, 900, 0.7, 'lowpass', 0.4, { att: 0.02 });
      break;
    case 'psychic':
      K.tone(0, 1.1, 440, 0.08, { att: 0.2 });
      K.tone(0, 1.1, 447, 0.08, { att: 0.2 });
      K.tone(0.1, 0.9, 880, 0.05, { f2: 1500, att: 0.2 });
      break;
    default:
      K.noise(0, 0.9, 350, 1.2, 'bandpass', 0.6, { f2: 1400, att: 0.25 });
      K.tone(0, 0.9, 660, 0.03, { att: 0.3 });
  }
}
/* ambience */
