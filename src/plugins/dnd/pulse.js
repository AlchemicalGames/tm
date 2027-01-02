// @ts-check
// a condition landing on a token: a ring in the condition's colour grows and fades over the token, with a short
// sound (when this screen's sound is on). The DM table and players' screens both show it for tokens they can see.
import { camera, sound } from '../table-api.js';
import { CELL } from '../../stamps/art/index.js';
import { mapScene } from '../../engine/scene/index.js';

let css = false;
export function pulse(t, colour) {
  if (!t || t.lv !== mapScene.cur || !camera.view) return;
  if (!css) {
    css = true;
    const st = document.createElement('style');
    st.textContent = '.dnPulse{position:fixed;border-radius:50%;pointer-events:none;z-index:5;border:3px solid var(--c);box-shadow:0 0 18px var(--c);animation:dnPulse .9s ease-out forwards}@keyframes dnPulse{from{transform:translate(-50%,-50%) scale(.6);opacity:1}to{transform:translate(-50%,-50%) scale(1.6);opacity:0}}';
    document.head.append(st);
  }
  const r = camera.view.getBoundingClientRect();
  const z = camera.zoom;
  const d = Math.max(24, (t.sz || 1) * CELL * z);
  const el = document.createElement('div');
  el.className = 'dnPulse';
  el.style.cssText = `left:${r.left + t.x * z + camera.panX}px;top:${r.top + t.y * z + camera.panY}px;width:${d}px;height:${d}px;--c:${colour}`;
  document.body.append(el);
  setTimeout(() => el.remove(), 1000);
  try {
    const ctx = sound.sfxCtx();
    if (!ctx) return;
    for (const [f, at] of [[440, 0], [660, 0.08]]) {
      const o = ctx.createOscillator();
      const v = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      v.gain.value = 0.07;
      v.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + 0.25);
      o.connect(v).connect(sound.sndBus('dice'));
      o.start(ctx.currentTime + at);
      o.stop(ctx.currentTime + at + 0.25);
    }
  } catch (e) {
    // no sound on this screen
  }
}
