// Sound kits: a gain to the speakers plus helpers for noise bursts, tones, creaks and the like, all timed from the kit's
// start. sfxKit makes one for a one-off sound; sfxKitTo aims the helpers at a node of the ambience bus.
import { noiseBuf, sfxCtx, sndBus, sndGain, verbIR } from './mixer.js';

// The echo, one for each kind of sound: making one takes over 10 ms, too long to do for every door and bird call.
const echoes = new Map(); // the kind's channel -> its echo
function echoTo(A, bus) {
  let cv = echoes.get(bus);
  if (!cv) {
    cv = A.createConvolver();
    cv.buffer = verbIR(A);
    cv.connect(bus);
    echoes.set(bus, cv);
  }
  return cv;
}

/** Makes the echoes ahead (behind the loading bar): the first bird call of a game used to hold up its frame. */
export function echoesAhead() {
  const A = sfxCtx();
  if (A) for (const cat of ['doors', 'stairs', 'spells', 'weather', 'wildlife']) if (sndGain(cat)) echoTo(A, sndBus(cat));
}

/** One sound of kind cat at volume vol, with wet of echo; null when it would not be heard. */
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
    const wg = A.createGain();
    wg.gain.value = wet;
    out.connect(wg);
    wg.connect(echoTo(A, sndBus(cat)));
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

/** sfxKit's helpers, aimed at the node K.out (the ambience plug-in's layers). */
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
