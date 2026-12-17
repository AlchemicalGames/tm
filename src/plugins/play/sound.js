// @ts-check
// Small synthesised sounds for the dice and turns (as in the mockup). Quiet, and off when the screen's sound is off.
import { sound } from '../table-api.js';

/** One short tone: frequency, length (s), wave type, gain. */
export function blip(f = 660, d = 0.12, type = 'triangle', g = 0.12) {
  try {
    const ctx = sound.sfxCtx(); // null when this screen's sound is off
    if (!ctx || ctx.state === 'closed') return;
    const o = ctx.createOscillator();
    const v = ctx.createGain();
    o.type = type;
    o.frequency.value = f;
    v.gain.value = g * (sound.sndWave ? sound.sndWave('dice') : 1); // Rise and fall
    v.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + d);
    o.connect(v).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + d);
  } catch (e) {
    // no sound on this screen
  }
}
/** "Your turn": a rising three-note call. */
export function yourTurnSound() {
  blip(523, 0.18, 'triangle', 0.12);
  setTimeout(() => blip(659, 0.18, 'triangle', 0.12), 140);
  setTimeout(() => blip(784, 0.32, 'triangle', 0.14), 280);
}
