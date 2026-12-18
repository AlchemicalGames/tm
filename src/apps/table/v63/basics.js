// Page lookups, sounds for traps, what a click opens, and the open and shut door art.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import { vs } from './vars.js';
import { pageRole, playerPage } from '../../../viewer/frame.js';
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
export const hover = null;
export const spaceDown = false;
export const drag = null;
export const downloads = null;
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
