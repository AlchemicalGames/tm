// Trap animations and sounds for the "Preview trap" button (these move behind the effects plug-in API in TM0.6).
//
// Moved from the frozen v63 editor (the code is v63's own, reformatted; see tm1/tm0.3-notes.md "How the editor was moved").
// The map it works on is the level on the drawing board (mapScene); finished changes go through commit() in ../session.js.
import './basics.js'; // load order: this file's code runs after the one before it, as in v63
import { ed } from './vars.js';

/* ---------- Trap sounds (synthesised, no files) ---------- */
ed.SFX_CTX = null;
export const SFX_ON = true;
export function trapSfx(k) {
  if (!SFX_ON) return;
  try {
    ed.SFX_CTX = ed.SFX_CTX || new (window.AudioContext || window.webkitAudioContext)();
    if (ed.SFX_CTX.state === 'suspended') ed.SFX_CTX.resume();
  } catch (e) {
    return;
  }
  const A = ed.SFX_CTX,
    T = A.currentTime + 0.02,
    out = A.createGain();
  out.gain.value = 0.8;
  out.connect(A.destination);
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
  } catch (e) {}
}
export const V41_TAGS = {
  dungeon: 'gallows stocks shackles rack bigweb cocoon nest mimic portalarch carcass animalbones animalskull',
  prison: 'shackles rack stocks gallows ironbars cage',
  torture: 'rack shackles stocks',
  execution: 'gallows stocks',
  town: 'gallows stocks lamppost mausoleum opengrave windmill waterwheel forge grindstone',
  spider: 'bigweb cocoon nest cobweb',
  web: 'bigweb cocoon cobweb',
  egg: 'nest',
  dragon: 'nest animalskull',
  owlbear: 'nest carcass',
  lair: 'nest carcass animalbones animalskull bigweb cocoon',
  chest: 'mimic',
  treasure: 'mimic',
  monster: 'mimic',
  portal: 'portalarch portalfx',
  magic: 'portalarch portalfx magicfx glowmush fairyring',
  rune: 'portalfx portalarch',
  bone: 'animalbones animalskull carcass',
  skull: 'animalskull candlefx',
  desert: 'cactus animalskull',
  trap: 'beartrap caltrops nettrap pendulum',
  puzzle: 'pendulum',
  net: 'nettrap',
  cage: 'nettrap',
  spike: 'caltrops',
  blade: 'pendulum',
  tavern: 'barcounter kegrack chandelier mug',
  inn: 'barcounter kegrack bathtub hottub chandelier',
  bar: 'barcounter kegrack',
  keg: 'kegrack barcounter',
  wine: 'kegrack',
  light: 'chandelier lamppost torchfx candlefx campfirefx brazierfx magicfx glowmush glowworms',
  temple: 'pews shrine tapestry chandelier candlefx',
  church: 'pews shrine',
  chapel: 'pews shrine',
  idol: 'shrine',
  bath: 'bathtub hottub',
  wizard: 'globe telescope portalarch',
  observatory: 'telescope globe',
  wall: 'tapestry shackles kegrack icicles',
  banner: 'tapestry',
  carpet: 'tornrug',
  rug: 'tornrug',
  smithy: 'forge grindstone anvil',
  blacksmith: 'forge grindstone anvil',
  mill: 'waterwheel waterwheelanim windmill windmillsails',
  farm: 'windmill windmillsails',
  river: 'river rivermist waterwheel waterwheelanim wfspray',
  street: 'lamppost',
  lamp: 'lamppost torchfx',
  grave: 'mausoleum opengrave chesttomb gravecross gravemound crypthouse',
  graveyard: 'mausoleum opengrave groundfog chesttomb gravecross gravemound crypthouse',
  cemetery: 'mausoleum opengrave chesttomb gravecross gravemound crypthouse gravestone',
  crypt: 'mausoleum crypthouse chesttomb ossuary bonepile',
  tomb: 'chesttomb crypthouse mausoleum sarcophagus',
  bones: 'ossuary bonepile',
  ossuary: 'ossuary bonepile',
  catacomb: 'ossuary bonepile',
  cross: 'gravecross',
  angel: 'gravecross',
  obelisk: 'gravecross',
  mound: 'gravemound',
  barrow: 'gravemound',
  ruin: 'vines',
  cave: 'vines orevein minesupport glowworms glowmush bubbles',
  winter: 'snowdrift icicles frozenpuddle',
  snow: 'snowdrift icicles',
  ice: 'icicles frozenpuddle',
  mine: 'minesupport orevein',
  ore: 'orevein',
  gold: 'orevein',
  animated:
    'windmillsails waterwheelanim anthill river rivermist wfspray bubbles portalfx groundfog glowmush glowworms torchfx candlefx campfirefx brazierfx magicfx flicker',
  fire: 'torchfx candlefx campfirefx brazierfx flicker forge',
  flame: 'torchfx candlefx campfirefx brazierfx magicfx flicker',
  water: 'river rivermist wfspray',
  waterfall: 'wfspray',
  swamp: 'bubbles groundfog',
  lava: 'bubbles',
  potion: 'bubbles',
  fog: 'groundfog rivermist',
  mist: 'groundfog rivermist',
  ant: 'anthill',
  insect: 'anthill',
  mushroom: 'glowmush fairyring',
  fungus: 'glowmush',
  worm: 'glowworms',
  fairy: 'fairyring',
};
