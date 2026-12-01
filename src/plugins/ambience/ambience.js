// Background ambience: wind, cave air, water, sea, fire, lava, birdsong and night creatures, by level.
//
// Moved from the frozen v63 viewer (TM0.4: src/apps/table/v63/; TM0.6: into this plug-in by a script, see
// tm1/port/tm0.6-port-tool.txt). The code is v63's own; what the table lends it comes through ../table-api.js, and the
// code v63 ran as the page loaded runs in load(), when the plug-in starts (src/plugins/host.js).
import {
  AMB_KINDS,
  RP,
  V,
  ambRefresh,
  levelSound,
  noiseBuf,
  saveOpts,
  sfxCtx,
  sfxKitTo,
  sndBus,
  sndGain,
  sndSync,
  verbIR,
  vs,
} from '../table-api.js';
import { pv } from './vars.js';

/* ambience */
export const AMB = { gen: 0, bus: null, verb: null, srcs: [], sub: null };
export function ambStop() {
  AMB.gen++;
  const A = vs.SFX_CTX,
    b = AMB.bus,
    s = AMB.srcs;
  AMB.bus = null;
  AMB.verb = null;
  AMB.srcs = [];
  AMB.sub = null;
  if (!A || !b) return;
  const t = A.currentTime;
  try {
    b.gain.cancelScheduledValues(t);
    b.gain.setValueAtTime(b.gain.value, t);
    b.gain.linearRampToValueAtTime(0, t + 0.8);
  } catch (e) {}
  setTimeout(() => {
    for (const x of s)
      try {
        x.stop();
      } catch (e) {}
    try {
      b.disconnect();
    } catch (e) {}
  }, 900);
}
export function ambLevel() {
  return 0.35;
}
export function ambienceRefresh() {
  ambStop();
  if (!vs.SND.amb.on || !vs.SFX_ON || (vs.ROLE === 'tv' && !RP) || !V.loaded) return;
  const A = sfxCtx();
  if (!A) return;
  if (A.state !== 'running') {
    if (!pv.ambWait) {
      pv.ambWait = true;
      const go = () => {
        pv.ambWait = false;
        removeEventListener('pointerdown', go, true);
        removeEventListener('keydown', go, true);
        try {
          A.resume().then(() => {
            if (!AMB.bus) ambienceRefresh();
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

/** v63's load-time code for this part, in its order: run once when the plug-in starts. */
export function load() {
  pv.ambWait = false;
}
