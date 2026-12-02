// Page lookups, sounds for traps, what a click opens, and the open and shut door art.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import { vs } from './vars.js';
import { pageRole, playerPage } from '../frame.js';
import { sndBus, sndGain } from './sound.js';
import { mapScene, sceneVars } from '../../../engine/scene/index.js';
import { L, RR, STAMPS, WOOD, artVars, ddDraw, doorFrame, doorLeaf, fixed } from '../../../stamps/art/index.js';

export const $ = (id) => document.getElementById(id);
/* ---------- Trap sounds (synthesised, no files) ---------- */
vs.SFX_CTX = null;
vs.SFX_ON = true;
export function trapSfx(k) {
  if (!vs.SFX_ON || !sndGain('traps')) return;
  try {
    vs.SFX_CTX = vs.SFX_CTX || new (window.AudioContext || window.webkitAudioContext)();
    if (vs.SFX_CTX.state === 'suspended') vs.SFX_CTX.resume();
  } catch (e) {
    return;
  }
  const A = vs.SFX_CTX,
    T = A.currentTime + 0.02,
    out = A.createGain();
  out.gain.value = 0.8;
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
  } catch (e) {}
}
vs.zoom = 1;
vs.panX = 0;
vs.panY = 0;
export const hover = null;
export const spaceDown = false;
export const drag = null;
export const downloads = null;
// run a step generator ~12 ms at a time, letting the page breathe in between; resolves with its result (null if cancelled)
export function runSliced(it, alive) {
  return new Promise((res) => {
    const go = () => {
      if (alive && !alive()) return res(null);
      const t0 = performance.now();
      vs.TILE_DL = sceneVars.TILE_DL = t0 + 12; // TM0.7.2: the ground steps read sceneVars (engine/tile-base.js)
      let r;
      do {
        r = it.next();
      } while (!r.done && performance.now() - t0 < 12);
      if (r.done) res(r.value === undefined ? true : r.value);
      else setTimeout(go, 0);
    };
    go();
  });
}
export const view = $('view');
export const vg = view.getContext('2d');
// TM0.7.2: the screen in three stacked canvases: the still picture (ground, stamps, still crowns, darkness) under the
// swaying crowns and animated stamps, under the view (effects, tokens and the DM's marks; it takes the mouse). Each is
// drawn only when what it shows changes (screen-2.js drawFrame).
export const layGround = $('layGround');
export const layG = layGround.getContext('2d');
export const laySlow = $('laySlow');
export const layS = laySlow.getContext('2d');
export function viewOpacity(v) {
  for (const c of [layGround, laySlow, view]) c.style.opacity = v;
}
/* ======================================================================
   Tabletop Map Viewer — read-only players' screen.
   Everything above this line is the editor's own stamp, terrain, wall and
   lighting code (copied verbatim by build.py), so maps look identical.
   The viewer adds: a cached render (scenery is painted once, not every
   frame), openable doors and windows, dark rooms until their door opens,
   and roofs on buildings until the party goes in (drawn automatically when
   the map has no roof stamps for that building).
   v20: one joined roof per building (wings meet in valleys, not stacked
   roofs), and hovering a roof hides it while the mouse is over it.
   ====================================================================== */
export const VKEY = playerPage() ? 'remote-player' : 'viewer-session'; // TM0.5: a remote player's own settings (as v63)
// v61: a remote player's own settings
vs.ROLE = pageRole();
// v32: 'tv' = the players' screen, driven by the DM window
// v60: a remote player's screen (#join=<code>): the TV view, fed over the network
export const PICS = new Map();
export const PRUL = new Map();
// v61 PRUL: players' live rulers   // v60: remote screens host / player state; token pictures (token id → data URL)
//   // v32: 'tv' = the players' screen, driven by the DM window
import { CHESTS, OPENABLE } from '../../../engine/tile-base.js'; // TM0.7.2: moved there (tile worker)
export { CHESTS, OPENABLE };
export const WINDOWS = new Set(['windowwall']);
export const CLICK = new Set([...OPENABLE, ...WINDOWS, 'caveentry']);
// v51: cave entrances open like doors   // things a click opens or closes
// v47: click to open / close (state in V.open with the doors)
export const keepOpen = (i) => {
  const t = (mapScene.objects[i] || {}).type;
  return CLICK.has(t) || CHESTS.has(t);
};
// walls you can see over or through: they don't make a room
export const SEE_THROUGH = new Set([
  'fence',
  'hedge',
  'ironbars',
  'picketfence',
  'railfence',
  'wattlefence',
  'drystone',
  'ropefence',
]);
export const blocksSight = (t) => {
  const d = STAMPS[t];
  return !!(d && d.wall && !SEE_THROUGH.has(t));
};
/* ---------- Door states: closed (leaf across the gap) and open (swung ~85° toward local +y) ---------- */
export const OPEN_A = 1.48;
export function doorDraws(type, ang, closed) {
  const hy = closed ? 0 : 0.04;
  if (type === 'door')
    return (g) => {
      doorFrame(g, 0.5, '#5a3a1e', '#24150a');
      doorLeaf(g, -0.4, hy, 0.8, ang, WOOD, '#2f1c0c', 0);
    };
  if (type === 'irondoor')
    return (g) => {
      doorFrame(g, 0.5, '#4a4640', '#1c1b19');
      doorLeaf(g, -0.4, hy, 0.8, ang, '#4a4e55', '#141518', 1);
    };
  return (g) => ddDraw(g, artVars.VAR, ang, closed);
}
for (const t of OPENABLE) {
  const b = STAMPS[t];
  STAMPS[t + '~shut'] = Object.assign({}, b, { draw: doorDraws(t, 0, true) });
  STAMPS[t + '~open'] = Object.assign({}, b, { h: 2.1, sh: 'none', draw: doorDraws(t, OPEN_A, false) });
}
// open window: glass gone, two shutters swung out toward local +y (flipped to face outdoors on buildings)
STAMPS['windowwall~open'] = {
  name: 'Open window',
  w: 1,
  h: 1.3,
  sh: 'none',
  nv: 3,
  draw(g) {
    fixed(() => {
      RR(g, -0.32, -0.055, 0.64, 0.11, 0.01, '#15100c');
      for (const k of [-1, 1]) {
        g.save();
        g.translate(k * 0.33, 0.12);
        g.rotate(k < 0 ? 2.55 : 0.59);
        RR(g, 0, -0.035, 0.3, 0.07, 0.01, '#7a5a36', '#2f1c0c', 0.02);
        L(g, 0.06, 0, 0.25, 0, 'rgba(40,22,8,.45)', 0.012);
        g.restore();
      }
    });
  },
};
// mask clones: same art with no soft ground halo, used to cut walls/doors/roofs out of the darkness cleanly
export const maskType = (t) => {
  const k = t + '~m';
  if (!STAMPS[k]) STAMPS[k] = Object.assign({}, STAMPS[t], { sh: 'none' });
  return k;
};
