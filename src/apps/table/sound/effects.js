// The one-off sound effects: doors, windows and curtains; stairs and ladders between levels; pings; spell areas; the
// reveal chime; traps.
import { CELL, STAMPS } from '../../../stamps/art/index.js';
import { WINDOWS } from '../../../viewer/board.js';
import { lvPartner } from '../session.js';
import { terrKey } from '../screen/level-sound.js';
import { fxOf } from '../screen/spell-areas.js';
import { sfxKit } from './kit.js';
import { lvlWet, sfxCtxFor, sndBus } from './mixer.js';
import { playRecorded } from './recorded.js';

// doors much louder than the rest, turned down to match (kind, or kind-close for closing only)
const DOOR_VOL = { stone: 0.6, 'stone-close': 0.6, secret: 0.65, 'secret-close': 0.65, 'wood-close': 0.55, 'gate-close': 0.5, 'iron-close': 0.45 };
/* doors, windows, curtains */
export function doorSfx(o, open) {
  if (!o) return;
  if (o.type === 'caveentry') {
    const K = sfxKit(1.7, 0.6, 'doors');
    if (K && open) K.noise(0, 1.8, 320, 0.7, 'lowpass', 0.1, { att: 0.6, brown: 1, f2: 120 });
    else if (K) {
      K.noise(0, 1.2, 240, 0.7, 'lowpass', 0.1, { att: 0.2, brown: 1, f2: 90 });
      K.thud(0.9, 0.08, 55);
    }
    return;
  }
  const d = STAMPS[o.type] || {};
  let kind = 'wood';
  if (d.shelter) kind = 'cloth';
  else if (WINDOWS.has(o.type)) kind = 'window';
  else if (o.type === 'irondoor') kind = 'iron';
  else if (o.type === 'doubledoor') kind = ['wood', 'gate', 'stone', 'iron'][(o.v || 0) % 4];
  if (o.hid && kind !== 'cloth' && kind !== 'window') kind = 'secret';
  playRecorded(`door-${kind === 'cloth' ? 'tent' : kind}-${open ? 'open' : 'close'}`, 'doors', () => madeDoor(kind, open), lvlWet());
}
/* a door with no recording (stone), or whose recording would not load */
function madeDoor(kind, open) {
  const K = sfxKit(0.75 * (DOOR_VOL[kind + (open ? '' : '-close')] || 1), lvlWet(), 'doors');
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
    K = sfxKit(t === 'trapdoor' ? 0.5 : 1, lvlWet(), 'stairs');
  if (!K) return;
  const r = Math.random;
  let wood = false;
  try {
    const cx = Math.floor(o.x / CELL),
      cy = Math.floor(o.y / CELL);
    wood = /wood|floor|deck|jetty|porch/.test(terrKey(cx, cy));
  } catch {
    // off the map: not wood
  }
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
    } catch {
      // no partner level: no trapdoor at the top
    }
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
  const K = sfxKit(0.5, 0, 'pings');
  if (!K) return;
  K.noise(0, 0.03, 1800, 2, 'bandpass', 0.25);
  K.tone(0, 0.5, 1320, 0.12);
  K.tone(0.01, 0.35, 1985, 0.04);
}
/* spell areas, by damage type: the file if there is one, else made here */
export const spellSfx = (dmg) => playRecorded('spell-' + dmg, 'spells', () => madeSpell(dmg));
function madeSpell(dmg) {
  const K = sfxKit(dmg === 'thunder' ? 0.3 : dmg === 'lightning' ? 0.45 : 0.7, 0.12, 'spells');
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
/** The reveal chime: something hidden is found. */
export const sparkleSfx = () => playRecorded('reveal', 'reveal', madeSparkle);
function madeSparkle() {
  const A = sfxCtxFor('reveal');
  if (!A) return;
  const T = A.currentTime + 0.02,
    out = A.createGain();
  out.gain.value = 0.25;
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
const TRAP_VOL = { gas: 0.4, blade: 2.5, net: 1.4 }; // evens out the loudest and quietest
/** A trap going off; k is its kind (trapKind(o).k). */
export const trapSfx = (k) => playRecorded('trap-' + k, 'traps', () => madeTrap(k));
function madeTrap(k) {
  const A = sfxCtxFor('traps');
  if (!A) return;
  const T = A.currentTime + 0.02,
    out = A.createGain();
  out.gain.value = 0.8 * (TRAP_VOL[k] || 1);
  out.connect(sndBus('traps'));
  const env = (gn, at, dur, peak) => {
    gn.gain.setValueAtTime(0.0001, T + at);
    gn.gain.exponentialRampToValueAtTime(peak, T + at + Math.min(0.03, dur * 0.25));
    gn.gain.exponentialRampToValueAtTime(0.0001, T + at + dur);
  };
  const noise = (at, dur, f, q, type, peak, f2) => {
    const n = Math.ceil(A.sampleRate * (dur + 0.05)),
      b = A.createBuffer(1, n, A.sampleRate),
      d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const s = A.createBufferSource();
    s.buffer = b;
    const fl = A.createBiquadFilter();
    fl.type = type;
    fl.frequency.setValueAtTime(f, T + at);
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, T + at + dur);
    fl.Q.value = q;
    const gn = A.createGain();
    env(gn, at, dur, peak);
    s.connect(fl);
    fl.connect(gn);
    gn.connect(out);
    s.start(T + at);
    s.stop(T + at + dur + 0.05);
  };
  const tone = (at, dur, f1, f2, type, peak) => {
    const o = A.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f1, T + at);
    o.frequency.exponentialRampToValueAtTime(f2, T + at + dur);
    const gn = A.createGain();
    env(gn, at, dur, peak);
    o.connect(gn);
    gn.connect(out);
    o.start(T + at);
    o.stop(T + at + dur + 0.05);
  };
  const S = {
    spikes() {
      noise(0, 0.12, 300, 1, 'lowpass', 0.5);
      noise(0.12, 0.14, 3200, 2, 'bandpass', 0.45);
      tone(0.13, 0.3, 2500, 1900, 'triangle', 0.07);
    },
    darts() {
      for (let i = 0; i < 3; i++) {
        noise(i * 0.09, 0.1, 4200, 1, 'highpass', 0.3);
        noise(i * 0.09 + 0.33, 0.05, 1800, 4, 'bandpass', 0.35);
      }
    },
    blade() {
      for (let i = 0; i < 4; i++) noise(0.08 + i * 0.42, 0.32, 500, 2, 'bandpass', 0.45, 2600);
      noise(0, 0.2, 1400, 6, 'bandpass', 0.15);
    },
    pit() {
      noise(0, 0.4, 3500, 1, 'highpass', 0.12);
      noise(0.35, 1.1, 170, 1, 'lowpass', 0.8);
      noise(0.5, 0.45, 900, 1, 'bandpass', 0.25);
    },
    fire() {
      noise(0, 1.9, 750, 0.7, 'bandpass', 0.6, 350);
      noise(0, 0.3, 200, 1, 'lowpass', 0.6);
    },
    gas() {
      noise(0, 2.7, 5200, 0.6, 'highpass', 0.22, 3000);
    },
    rocks() {
      noise(0, 1.3, 150, 1, 'lowpass', 0.6);
      for (let i = 0; i < 7; i++) noise(0.15 + i * 0.1, 0.16, 450 + i * 40, 1, 'lowpass', 0.55);
    },
    net() {
      noise(0, 0.5, 1300, 1, 'bandpass', 0.3, 450);
      noise(0.5, 0.18, 300, 1, 'lowpass', 0.45);
    },
    boulder() {
      noise(0, 2.4, 130, 1, 'lowpass', 0.9, 70);
      noise(0, 2.3, 420, 1, 'bandpass', 0.15);
    },
    rune() {
      tone(0, 0.7, 180, 1100, 'sine', 0.2);
      tone(0.05, 0.65, 270, 1650, 'triangle', 0.06);
      noise(0.68, 0.55, 2600, 1, 'bandpass', 0.5, 500);
    },
  };
  try {
    S[k] && S[k]();
  } catch {
    // an unknown kind of trap makes no sound
  }
}
// effects that share another one's file
const FX_FILE = { spikes: 'entangle', wallthorns: 'entangle', stinking: 'fog', cloudkill: 'fog' };
/* a lingering spell effect's own sound as it is cast; a plain area sounds its damage type */
export function fxSound(T) {
  const F = fxOf(T);
  if (!F) {
    spellSfx(T.dmg);
    return;
  }
  playRecorded('spell-' + (FX_FILE[T.fx] || T.fx), 'spells', () => madeFx(T));
}
function madeFx(T) {
  const K = sfxKit(0.7, 0.12, 'spells');
  if (!K) return;
  const r = Math.random;
  switch (T.fx) {
    case 'entangle':
    case 'spikes':
    case 'wallthorns':
      K.noise(0, 1, 1400, 0.7, 'bandpass', 0.22, { att: 0.15 });
      for (let i = 0; i < 16; i++) K.noise(r() * 1.1, 0.03, 2600 + r() * 1500, 1.4, 'bandpass', 0.14);
      K.tone(0.05, 0.8, 110, 0.12, { type: 'triangle', f2: 75, att: 0.2 });
      break;
    case 'grease':
    case 'tentacles':
      K.noise(0, 0.6, 500, 0.8, 'lowpass', 0.28, { brown: 1, att: 0.05 });
      for (let i = 0; i < 7; i++) {
        const f = 170 + r() * 160;
        K.tone(r() * 0.8, 0.14, f, 0.16, { f2: f * 0.45 });
      }
      if (T.fx === 'tentacles') K.tone(0, 1.5, 52, 0.2, { att: 0.4, f2: 42 });
      break;
    case 'web':
      for (let i = 0; i < 4; i++) K.noise(i * 0.09, 0.2, 2600, 0.9, 'bandpass', 0.22, { f2: 700 });
      break;
    case 'sleet':
      spellSfx('cold');
      K.noise(0, 2.2, 700, 0.5, 'bandpass', 0.3, { att: 0.5, f2: 1300 });
      break;
    case 'fog':
    case 'stinking':
    case 'cloudkill':
      K.noise(0, 1.8, 1500, 0.6, 'bandpass', 0.24, { att: 0.35, f2: 500 });
      K.noise(0.2, 1.6, 300, 0.7, 'lowpass', 0.3, { brown: 1, att: 0.4 });
      break;
    case 'darkness':
    case 'hunger':
      spellSfx('necrotic');
      if (T.fx === 'hunger')
        for (let i = 0; i < 6; i++) {
          const f = 150 + r() * 120;
          K.tone(0.3 + r() * 1.2, 0.1, f, 0.1, { f2: f * 0.5 });
        }
      break;
    case 'silence':
      K.tone(0, 1.6, 1760, 0.05, { att: 0.02 });
      K.tone(0, 1.2, 2640, 0.025, { att: 0.02 });
      break;
    case 'wallfire':
    case 'flamesphere':
      spellSfx('fire');
      break;
    case 'wallice':
      spellSfx('cold');
      K.noise(0.1, 0.5, 2400, 1, 'bandpass', 0.2);
      break;
    case 'wallstone':
      K.noise(0, 1.3, 170, 0.7, 'lowpass', 0.65, { brown: 1, att: 0.12 });
      K.tone(0, 1, 60, 0.3, { f2: 44 });
      K.noise(0.9, 0.25, 600, 0.7, 'lowpass', 0.35);
      break;
    case 'moonbeam':
      spellSfx('radiant');
      break;
    case 'spiritweapon':
      spellSfx('force');
      K.tone(0.1, 1.2, 1568, 0.05, { att: 0.05 });
      K.tone(0.1, 1.2, 2093, 0.03, { att: 0.05 });
      break;
    case 'daggers':
      for (let i = 0; i < 7; i++) K.noise(i * 0.07, 0.14, 4200, 2, 'bandpass', 0.18, { f2: 1400 });
      K.tone(0.05, 0.5, 3100, 0.04);
      K.tone(0.2, 0.5, 3700, 0.03);
      break;
    default:
      spellSfx(T.dmg);
  }
}
