// The table's sound mixer (DM table and player pages; the TV never plays sound): the audio context, one gain "bus" per
// kind of sound under a master gain, the settings for each kind, and the slow rise and fall of every channel.
// Most sounds are synthesised with Web Audio; the recorded ones are in recorded.js.
import { emit } from '../../../plugins/host.js';
import { RP } from '../net-link.js';
import { scr } from '../screen/state.js';

/** Effects: each has its own on/off and volume (saved per screen in the viewer options, `opts.snd`). */
export const SND_KINDS = [
  ['doors', 'Doors & windows', 'Doors, gates, windows, shutters, tent curtains, secret doors'],
  ['stairs', 'Stairs & ladders', 'Footsteps, ladder rungs, trapdoors when the party changes level'],
  ['traps', 'Traps', 'Trap animations'],
  ['reveal', 'Reveal chime', 'Hidden objects, secret doors and stairs being found'],
  ['spells', 'Spell areas', 'Placing a spell area'],
  ['combat', 'Combat & spells', 'Swings, shots, hits, misses, healing and the sounds of spell and action animations'],
  ['dice', 'Dice & turns', 'Dice landing and their total, your turn, conditions, reminders, someone asking to join'],
  ['pings', 'Pings', 'Pinging a spot'],
  ['weather', 'Weather', 'Thunder after lightning, and rain or hail pattering while it falls outdoors. Off until you tick it.'],
  ['wildlife', 'Wildlife', 'Birds flapping away, ducks quacking, frogs plopping into the water, deer bolting, chickens, crows, gulls'],
];
/** Ambience layers: each has its own bus under the ambience bus. */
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
/** The default settings: a quieter background (a constant river was too loud), weather off, Rise and fall on. */
export const SND_DEF = () => {
  const d = { master: { on: true, v: 1 }, amb: { on: true, v: 1 } };
  for (const [k] of [...SND_KINDS, ...AMB_KINDS]) d[k] = { on: true, v: 1 };
  d.doors.v = 1.1;
  d.weather.on = false;
  d.weather.v = 0.1;
  d.wildlife.v = 0.8;
  d.wind.v = 0.25;
  d.water.v = 0.2;
  d.fire.v = 0.1;
  d.cave.v = 0.9;
  d.wave = { on: true, v: 1 };
  return d;
};

/**
 * This screen's sound state. SFX_ON: all sounds (S); SFX_CTX: the audio context, made on first use; SND: the settings;
 * SND_BUS / SND_MASTER: the gains; NOISE_BUF, BROWN_BUF, VERB_IR: buffers made once; LVL_WET: the echo of the level on
 * screen (more underground).
 */
export const snd = {
  SFX_ON: true,
  SFX_CTX: null,
  SND: SND_DEF(),
  SND_BUS: {},
  SND_MASTER: null,
  NOISE_BUF: null,
  BROWN_BUF: null,
  VERB_IR: null,
  LVL_WET: 0.1,
};

/* Rise and fall: each channel swells and fades on its own slow wave (two curves, 20–60 s each, picked per channel for
   this page), between 50% and 100% of its slider: the slider is the most it ever plays. One-shot sounds play at their
   channel's level of the moment. */
const WAVE = {};
const WAVE_SEED = Date.now() % 100000; // not Math.random: the tests pin it on the DM page
const wHash = (str, n) => {
  let h = (WAVE_SEED * 2654435761 + n * 40503) | 0;
  for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 2246822519);
  h ^= h >>> 13;
  return ((Math.imul(h, 3266489917) ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** Channel k's wave at t seconds (1 with Rise and fall off). */
export function sndWaveAt(k, t) {
  if (!snd.SND.wave || !snd.SND.wave.on) return 1;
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
const TRIM = { fire: 3 }; // at its default slider a campfire could not be heard; the slider keeps its number
/** Channel k's volume now (0 when it is off). */
export const sndGain = (k) => {
  const s = snd.SND[k];
  return s && s.on ? s.v * (TRIM[k] || 1) * (WAVED.has(k) ? sndWave(k) : 1) : 0;
};
// the wave moves the buses a little every quarter second (sndApply glides each change)
setInterval(() => {
  if (snd.SND.wave && snd.SND.wave.on && snd.SFX_ON && snd.SFX_CTX && snd.SND_MASTER && snd.SFX_CTX.state === 'running') sndApply();
}, 250);

/** The gain for one kind of sound, made on first use (and again for a new audio context). */
export function sndBus(k) {
  const A = snd.SFX_CTX;
  if (!snd.SND_MASTER || snd.SND_MASTER.context !== A) {
    snd.SND_MASTER = A.createGain();
    snd.SND_MASTER.connect(A.destination);
    snd.SND_BUS = {};
  }
  snd.SND_MASTER.gain.value = snd.SND.master.v;
  if (!snd.SND_BUS[k]) {
    const g = A.createGain();
    g.gain.value = sndGain(k);
    g.connect(snd.SND_MASTER);
    snd.SND_BUS[k] = g;
  }
  return snd.SND_BUS[k];
}
/** Glide every bus to its setting (and the ambience plug-in's layers to theirs). */
export function sndApply() {
  const A = snd.SFX_CTX;
  if (!A || !snd.SND_MASTER) return;
  const t = A.currentTime,
    set = (g, v) => {
      g.gain.cancelScheduledValues(t);
      g.gain.setTargetAtTime(v, t, 0.08);
    };
  set(snd.SND_MASTER, snd.SND.master.v);
  for (const k in snd.SND_BUS) set(snd.SND_BUS[k], sndGain(k));
  emit('soundApply', set);
}
/** The audio context, made and resumed on first use; null with sound off (and on the TV). */
export function sfxCtx() {
  if (!snd.SFX_ON || (scr.ROLE === 'tv' && !RP)) return null;
  try {
    snd.SFX_CTX = snd.SFX_CTX || new (window.AudioContext || window.webkitAudioContext)();
    if (snd.SFX_CTX.state === 'suspended') snd.SFX_CTX.resume();
  } catch {
    return null;
  }
  return snd.SFX_CTX;
}
/** The context for a one-off sound of kind k, or null when it would not be heard. */
export function sfxCtxFor(k) {
  if (!snd.SFX_ON || !sndGain(k)) return null;
  try {
    snd.SFX_CTX = snd.SFX_CTX || new (window.AudioContext || window.webkitAudioContext)();
    if (snd.SFX_CTX.state === 'suspended') snd.SFX_CTX.resume();
  } catch {
    return null;
  }
  return snd.SFX_CTX;
}
/** Loopable noise (white, or brown): made a little long, then the start is cross-faded with the overhang so the loop has no click. */
export function noiseBuf(A, brown) {
  if (brown ? snd.BROWN_BUF : snd.NOISE_BUF) return brown ? snd.BROWN_BUF : snd.NOISE_BUF;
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
  if (brown) snd.BROWN_BUF = b;
  else snd.NOISE_BUF = b;
  return b;
}
/** A room's echo (a reverb impulse), made once. */
export function verbIR(A) {
  if (snd.VERB_IR) return snd.VERB_IR;
  const sr = A.sampleRate,
    n = Math.floor(sr * 2.2),
    b = A.createBuffer(2, n, sr);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2);
  }
  return (snd.VERB_IR = b);
}
/** The echo of the level on screen. */
export const lvlWet = () => snd.LVL_WET;
