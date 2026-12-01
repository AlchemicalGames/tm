// Traps, reveal sparkles, sounds and ambience, the Sound panel, hidden objects.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import './sound.js'; // load order: this file's code runs after the one before it, as in v63
import { vs } from './vars.js';
import { RP } from '../net-link.js';
import { $, trapSfx } from './basics.js';
import { V } from './rooms.js';
import { saveOpts, showGridPanel, toast, wake } from './session.js';
import { setSound } from './sound-3.js';
import {
  AMB,
  AMB_KINDS,
  SND_DEF,
  SND_KINDS,
  ambLevel,
  ambStop,
  doorSfx,
  levelSound,
  noiseBuf,
  pingSfx,
  sfxCtx,
  sndApply,
  sndBus,
  sndGain,
  spellSfx,
  travelSfx,
  verbIR,
} from './sound.js';
import { dmOn } from './tokens.js';
import { thunderSfx } from './weather-2.js';
import { wlSnd } from './wildlife-4.js';
import { WL, wlPick } from './wildlife.js';
import { hidOK, mapScene } from '../../../engine/scene/index.js';
import { CELL, STAMPS } from '../../../stamps/art/index.js';

export function ambRefresh() {
  ambStop();
  try {
    vs.LVL_WET = V.loaded && levelSound().under ? 0.35 : 0.08;
  } catch (e) {}
  if (!vs.SND.amb.on || !vs.SFX_ON || (vs.ROLE === 'tv' && !RP) || !V.loaded) return;
  const A = sfxCtx();
  if (!A) return;
  if (A.state !== 'running') {
    if (!vs.ambWait) {
      vs.ambWait = true;
      const go = () => {
        vs.ambWait = false;
        removeEventListener('pointerdown', go, true);
        removeEventListener('keydown', go, true);
        try {
          A.resume().then(() => {
            if (!AMB.bus) ambRefresh();
          });
        } catch (e) {}
      };
      addEventListener('pointerdown', go, true);
      addEventListener('keydown', go, true);
    }
    return;
  }
  const gen = AMB.gen,
    P = levelSound(),
    r = Math.random,
    bus = A.createGain();
  bus.gain.value = 0;
  bus.connect(sndBus('amb'));
  bus.gain.linearRampToValueAtTime(ambLevel(), A.currentTime + 2.5);
  AMB.bus = bus;
  const cv = A.createConvolver(),
    wg = A.createGain();
  cv.buffer = verbIR(A);
  wg.gain.value = P.under ? 0.9 : 0.25;
  cv.connect(wg);
  wg.connect(bus);
  AMB.verb = cv;
  // per layer kind: a dry gain to the bus and a wet gain to the echo, both following that kind's slider
  AMB.sub = {};
  for (const [k] of AMB_KINDS) {
    const d = A.createGain(),
      w = A.createGain();
    d.gain.value = w.gain.value = sndGain(k);
    d.connect(bus);
    w.connect(cv);
    AMB.sub[k] = [d, w];
  }
  const on = (k) => vs.SND[k].on;
  // a looping noise bed through a filter, its level (and filter) drifting slowly
  const bed = (cat, brown, type, f, q, lvl, drift, fd) => {
    if (!on(cat)) return;
    const s = A.createBufferSource();
    s.buffer = noiseBuf(A, brown);
    s.loop = true;
    const fl = A.createBiquadFilter();
    fl.type = type;
    fl.frequency.value = f;
    fl.Q.value = q;
    const g = A.createGain();
    g.gain.value = lvl;
    s.connect(fl);
    fl.connect(g);
    g.connect(AMB.sub[cat][0]);
    s.start(0, r() * 3);
    AMB.srcs.push(s);
    if (drift) {
      const step = () => {
        if (AMB.gen !== gen) return;
        const d = 1.5 + r() * 3.5,
          t = A.currentTime;
        g.gain.linearRampToValueAtTime(lvl * (1 - drift + r() * drift * 1.6), t + d);
        if (fd) fl.frequency.linearRampToValueAtTime(f * (1 - fd + r() * fd * 2), t + d);
        setTimeout(step, d * 1000);
      };
      step();
    }
    return g;
  };
  // random one-off events
  const every = (cat, a, b, fn) => {
    if (!on(cat)) return;
    const tick = () => {
      if (AMB.gen !== gen) return;
      try {
        fn();
      } catch (e) {}
      setTimeout(tick, (a + r() * (b - a)) * 1000);
    };
    setTimeout(tick, (a * 0.3 + r() * (b - a)) * 1000);
  };
  const ev = (wet, cat, sp) => {
    const K = { A, T: A.currentTime + 0.02, out: A.createGain() },
      sb = AMB.sub[cat];
    let end = K.out;
    if (sp) {
      const d = sp.dist || 0;
      if (A.createStereoPanner) {
        const pn = A.createStereoPanner();
        pn.pan.value = sp.pan || 0;
        end.connect(pn);
        end = pn;
      }
      if (d > 0) {
        const lp = A.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 9000 - d * 6500;
        end.connect(lp);
        end = lp;
      }
    }
    end.connect(sb[0]);
    if (wet) end.connect(sb[1]);
    const k = sfxKitTo(K);
    if (sp) K.out.gain.value = 1 - (sp.dist || 0) * 0.7;
    return k;
  };
  if (P.under) {
    bed('wind', true, 'lowpass', 140, 0.7, 0.42, 0.3, 0.2);
    bed('wind', false, 'bandpass', 420, 0.6, 0.03, 0.6, 0.3);
    every('cave', 1.2, 5, () => {
      const k = ev(true, 'cave'),
        f = 700 + r() * 1100;
      k.tone(0, 0.06, f, 0.09 + r() * 0.06, { f2: f * 2.3 });
      if (r() < 0.3) k.tone(0.18 + r() * 0.2, 0.05, f * 1.2, 0.04, { f2: f * 2.6 });
    });
    every('cave', 25, 60, () => {
      const k = ev(true, 'cave'),
        n = 3 + ((r() * 5) | 0);
      for (let i = 0; i < n; i++)
        k.noise(i * 0.09 + r() * 0.12, 0.03, 1800 + r() * 1500, 1.5, 'bandpass', 0.12 * (1 - i / n));
    });
    if (P.dungeon)
      every('cave', 35, 80, () => {
        const k = ev(true, 'cave');
        if (r() < 0.6) {
          const n = 6 + ((r() * 6) | 0);
          for (let i = 0; i < n; i++)
            k.tone(i * 0.07 + r() * 0.05, 0.18, 1400 + r() * 2200, 0.025 * (1 - (i / n) * 0.6));
        } else k.creak(0, 0.9, 70 + r() * 30, 0.03, { q: 10, band: 700 });
      });
  } else {
    const w = P.winter;
    bed('wind', true, 'bandpass', w ? 650 : 420, 0.5, w ? 0.5 : 0.32, 0.65, 0.35);
    bed('wind', false, 'highpass', w ? 3500 : 5000, 0.5, 0.012, 0.8, 0);
    if (P.night && !w) {
      every('creatures', 0.8, 2.2, () => {
        const k = ev(false, 'creatures'),
          f = 4300 + r() * 500,
          n = 3 + ((r() * 2) | 0);
        for (let i = 0; i < n; i++) k.tone(i * 0.055, 0.03, f, 0.022);
      });
      every('creatures', 0.9, 2.6, () => {
        const k = ev(false, 'creatures'),
          f = 3800 + r() * 400;
        for (let i = 0; i < 4; i++) k.tone(i * 0.06, 0.035, f, 0.012);
      });
      every('creatures', 22, 50, () => {
        const k = ev(true, 'creatures', { pan: (r() * 2 - 1) * 0.7, dist: 0.2 + r() * 0.6 });
        k.tone(0, 0.32, 390, 0.06, { f2: 350, att: 0.06 });
        k.tone(0.55, 0.22, 370, 0.045, { f2: 340, att: 0.05 });
        k.tone(0.85, 0.5, 380, 0.055, { f2: 330, att: 0.06 });
      });
      if (P.forest >= 0.02) {
        every('creatures', 15, 40, () => {
          const k = ev(true, 'creatures', { pan: (r() * 2 - 1) * 0.8, dist: 0.2 + r() * 0.6 });
          BIRD.kewick(k, 1, r);
        });
        if (P.forest >= 0.08)
          every('creatures', 30, 70, () => {
            const k = ev(true, 'creatures', { pan: (r() * 2 - 1) * 0.8, dist: 0.4 + r() * 0.5 });
            BIRD.churr(k, 1, r);
          });
      }
    } else if (!P.night) birds(P.forest, w);
  }
  // v40 birds: more singers, more often and more kinds the more wooded the map; each singer keeps its song for a few calls
  function birds(F, winter) {
    const heavy = F >= 0.08,
      light = F >= 0.02;
    const pool = winter
      ? [
          ['crow', 3],
          ['tweet', 2],
          ['feebee', 1],
        ]
      : [
          ['chirp', 3],
          ['whistle', 2],
          ['tweet', 3],
          ['finch', 2],
          ['feebee', 2],
          ['dove', 1],
          ['crow', 0.7],
          ...(light
            ? [
                ['warble', 2],
                ['trill', 2],
                ['blackbird', 2],
                ['thrush', 2],
                ['cuckoo', 0.8],
                ['robin', 2],
              ]
            : []),
          ...(heavy
            ? [
                ['blackbird', 2],
                ['wren', 2],
                ['warble', 1],
                ['dove', 1],
              ]
            : []),
        ];
    const tot = pool.reduce((a, b) => a + b[1], 0),
      pick = () => {
        let x = r() * tot;
        for (const [n, w] of pool) {
          if ((x -= w) < 0) return n;
        }
        return pool[0][0];
      };
    const singers = winter ? 1 : heavy ? 3 : light ? 2 : 1,
      lo = winter ? 6 : heavy ? 1.2 : light ? 2.2 : 3,
      hi = winter ? 16 : heavy ? 4.5 : light ? 6.5 : 9;
    for (let i = 0; i < singers; i++) {
      let sp = null,
        left = 0;
      every('creatures', lo, hi, () => {
        if (left-- <= 0) {
          sp = { kind: pick(), pan: (r() * 2 - 1) * 0.85, dist: r() * 0.85, p: 0.85 + r() * 0.35 };
          left = 2 + ((r() * 5) | 0);
        }
        const k = ev(sp.dist > 0.5, 'creatures', sp);
        BIRD[sp.kind](k, sp.p, r);
      });
    }
    if (heavy && !winter) {
      every('creatures', 18, 45, () => {
        const k = ev(true, 'creatures', { pan: (r() * 2 - 1) * 0.8, dist: 0.3 + r() * 0.6 });
        BIRD.woodpecker(k, 1, r);
      });
      every('creatures', 60, 140, () => {
        const k = ev(true, 'creatures', { pan: (r() * 2 - 1) * 0.6, dist: 0.5 + r() * 0.4 });
        BIRD.hawk(k, 1, r);
      });
    }
  }
  if (P.sea > 0.12) bed('water', true, 'lowpass', 900, 0.6, 0.35, 0.85, 0.4);
  else if (P.water > 0.02) {
    bed('water', false, 'bandpass', P.under ? 500 : 650, 0.5, Math.min(0.12, 0.03 + P.water * 0.4), 0.7, 0.25);
    every('water', 1.5, 4, () => {
      const k = ev(P.under, 'water');
      k.noise(0, 0.18, 700 + r() * 600, 1.2, 'bandpass', 0.04, { att: 0.05 });
    });
  }
  if (P.falls) bed('water', false, 'lowpass', 2400, 0.5, Math.min(0.22, 0.1 * P.falls), 0.15, 0);
  if (P.lava > 0.01) {
    bed('fire', true, 'lowpass', 95, 0.8, 0.4, 0.3, 0);
    every('fire', 0.8, 3, () => {
      const k = ev(true, 'fire'),
        f = 70 + r() * 90;
      k.tone(0, 0.16, f, 0.12, { f2: f * 1.8 });
    });
  }
  if (P.fires) {
    const dn = Math.min(1, P.fires / 6);
    bed('fire', true, 'lowpass', 320, 0.7, 0.05 + dn * 0.06, 0.5, 0);
    every('fire', 0.05 / (0.3 + dn), 0.45 / (0.3 + dn), () => {
      const k = ev(false, 'fire');
      k.noise(0, 0.008 + r() * 0.02, 1800 + r() * 3000, 1, 'highpass', 0.04 + r() * 0.1 * (0.4 + dn));
    });
  }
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
export const BIRD = {
  chirp(k, p, r) {
    const n = 2 + ((r() * 5) | 0),
      f0 = (2300 + r() * 2000) * p;
    for (let i = 0; i < n; i++) {
      const f = f0 * (1 + (r() - 0.5) * 0.12);
      k.tone(i * 0.11, 0.07, f, 0.035, { f2: f * 1.35 });
    }
  },
  whistle(k, p, r) {
    const n = 2 + ((r() * 3) | 0),
      f0 = 2200 * p;
    for (let i = 0; i < n; i++)
      k.tone(i * 0.18, 0.13, f0 * (1 + (r() - 0.5) * 0.1), 0.03, { f2: f0 * 0.6, type: 'triangle' });
  },
  tweet(k, p, r) {
    const n = 3 + ((r() * 4) | 0),
      f0 = 3400 * p;
    for (let i = 0; i < n; i++) k.tone(i * 0.075, 0.045, f0 * (1 + (r() - 0.5) * 0.15), 0.025, { f2: f0 * 0.85 });
  },
  trill(k, p, r) {
    const n = 12 + ((r() * 14) | 0),
      f0 = (3000 + r() * 1500) * p,
      g = 1 / (16 + r() * 8),
      sl = r() < 0.5 ? -0.2 : 0.15;
    for (let i = 0; i < n; i++) {
      const f = f0 * (1 + (sl * i) / n);
      k.tone(i * g, g * 0.7, f, 0.022, { f2: f * 1.15 });
    }
  },
  warble(k, p, r) {
    const d = 0.6 + r() * 0.7;
    k.vib(0, d, (2600 + r() * 900) * p, 0.03, 18 + r() * 14, 250 + r() * 350, { f2: (2900 + r() * 900) * p });
    if (r() < 0.5) k.vib(d + 0.08, 0.3, 3300 * p, 0.02, 25, 400);
  },
  feebee(k, p, r) {
    const f = 3900 * p * (1 + (r() - 0.5) * 0.05);
    k.tone(0, 0.32, f, 0.035, { att: 0.04 });
    k.tone(0.4, 0.38, f * 0.84, 0.03, { f2: f * 0.8, att: 0.04 });
    if (r() < 0.4) {
      k.tone(1.3, 0.32, f, 0.03, { att: 0.04 });
      k.tone(1.7, 0.38, f * 0.84, 0.026, { f2: f * 0.8, att: 0.04 });
    }
  },
  blackbird(k, p, r) {
    const sc = [1, 1.12, 1.26, 1.5, 1.68, 2],
      b = 1500 * p;
    let t = 0;
    const n = 4 + ((r() * 4) | 0);
    for (let i = 0; i < n; i++) {
      const f = b * sc[(r() * sc.length) | 0],
        d = 0.1 + r() * 0.16;
      k.tone(t, d, f, 0.035, { f2: f * (1 + (r() - 0.5) * 0.25), att: 0.02 });
      k.tone(t, d, f * 2, 0.006, { att: 0.02 });
      t += d + 0.03 + r() * 0.05;
    }
    for (let i = 0; i < 4; i++) k.tone(t + i * 0.045, 0.03, (4200 + r() * 1200) * p, 0.012);
  },
  thrush(k, p, r) {
    const ph = [];
    for (let i = 0; i < 3; i++) ph.push([(1800 + r() * 1800) * p, 0.07 + r() * 0.08]);
    const rep = 2 + ((r() * 2) | 0);
    let t = 0;
    for (let j = 0; j < rep; j++) {
      for (const [f, d] of ph) {
        k.tone(t, d, f, 0.032, { f2: f * (r() < 0.5 ? 1.2 : 0.85) });
        t += d + 0.025;
      }
      t += 0.18;
    }
  },
  robin(k, p, r) {
    let t = 0;
    const n = 6 + ((r() * 6) | 0);
    for (let i = 0; i < n; i++) {
      const f = (2400 + r() * 3200) * p,
        d = 0.04 + r() * 0.12;
      k.tone(t, d, f, 0.022, { f2: f * (0.8 + r() * 0.5), att: 0.01 });
      t += d + 0.015 + r() * 0.04;
    }
  },
  wren(k, p, r) {
    let t = 0;
    for (let s = 0; s < 4; s++) {
      const f0 = (3500 + r() * 2000) * p,
        n = 6 + ((r() * 8) | 0),
        g = 1 / (25 + r() * 10);
      for (let i = 0; i < n; i++) k.tone(t + i * g, g * 0.7, f0 * (1 + (r() - 0.5) * 0.06), 0.02, { f2: f0 * 1.1 });
      t += n * g + 0.04;
    }
  },
  finch(k, p, r) {
    let t = 0,
      g = 0.13;
    const n = 8 + ((r() * 5) | 0),
      f0 = 4600 * p;
    for (let i = 0; i < n; i++) {
      const f = f0 * (1 - (0.32 * i) / n);
      k.tone(t, 0.05, f, 0.026, { f2: f * 0.9 });
      t += g;
      g *= 0.9;
    }
    k.tone(t + 0.02, 0.18, f0 * 0.8, 0.024, { f2: f0 * 1.05 });
  },
  dove(k, p, r) {
    const f = 560 * p * (1 + (r() - 0.5) * 0.06),
      pat = [
        [0.25, 0.9],
        [0.45, 1],
        [0.25, 0.95],
        [0.3, 0.9],
        [0.3, 0.85],
      ];
    let t = 0;
    for (const [d, m] of pat) {
      k.tone(t, d, f * m, 0.05, { f2: f * m * 0.94, att: 0.06 });
      t += d + 0.1;
    }
  },
  cuckoo(k, p, r) {
    const f = 720 * p;
    k.tone(0, 0.28, f, 0.05, { att: 0.04, f2: f * 0.97 });
    k.tone(0.4, 0.38, f * 0.8, 0.05, { att: 0.04, f2: f * 0.78 });
    if (r() < 0.5) {
      k.tone(1.3, 0.28, f, 0.045, { att: 0.04 });
      k.tone(1.7, 0.38, f * 0.8, 0.045, { att: 0.04 });
    }
  },
  crow(k, p, r) {
    const n = 2 + ((r() * 3) | 0);
    for (let i = 0; i < n; i++) k.caw(i * 0.42 + r() * 0.08, 0.24 + r() * 0.08, (470 + r() * 80) * p, 0.05);
  },
  woodpecker(k, p, r) {
    const n = 14 + ((r() * 10) | 0),
      g = 1 / (15 + r() * 6);
    for (let i = 0; i < n; i++) {
      const v = 0.08 * (1 - (i / n) * 0.5);
      k.noise(i * g, 0.018, 1150 + r() * 300, 4, 'bandpass', v);
      k.tone(i * g, 0.02, 780, v * 0.4);
    }
  },
  hawk(k, p, r) {
    k.vib(0, 1, 2900, 0.035, 9, 90, { f2: 1900, att: 0.08 });
    if (r() < 0.5) k.vib(1.4, 0.9, 2800, 0.03, 9, 90, { f2: 1900, att: 0.08 });
  },
  kewick(k, p, r) {
    k.tone(0, 0.22, 1500, 0.05, { f2: 1950, att: 0.02 });
    k.tone(0.25, 0.12, 1950, 0.03, { f2: 1700 });
  },
  churr(k, p, r) {
    const d = 1.5 + r() * 2;
    k.vib(0, d, 1250, 0.025, 38, 60, { att: 0.2 });
  },
};
export function setAmb(on) {
  vs.SND.amb.on = on;
  sndSync();
  saveOpts();
  ambRefresh();
}
/* v39: the Sound panel (speaker button). Rows: tick = on/off, slider = volume, ▶ = play a sample at that setting. */
export const SND_TEST = {
  doors: () => doorSfx({ type: 'door' }, 1),
  stairs: () => travelSfx({ type: 'stairs', x: 0, y: 0, to: -1 }, 0),
  traps: () => trapSfx('spikes'),
  reveal: () => sparkleSfx(),
  spells: () => spellSfx('fire'),
  pings: () => pingSfx(),
  weather: () => thunderSfx(true),
  wildlife: () => {
    WL.sndAt = {};
    wlSnd(wlPick(['flutter', 'quack', 'plop', 'caw', 'hooves', 'cluck', 'gull']), null, 6);
  },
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
    AMB_KINDS.map(([k, l, t]) => sndRow(k, l, t, 1)).join('');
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
