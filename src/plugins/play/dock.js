// TM1.0.5 (item 22): every pop-up that asks the DM (or a player) to decide sits in one dock.
// TM1.0.6 (section 1): the dock is a column on the left, the width of the dice panel, just above it; the newest at the
// bottom, scrolling before it reaches the clock, so it never covers the Action bar, "Acting as" or the next-step line.
// A pop-up that arrives pulses once (silently); while it still waits for this screen's answer it pulses again every 10 s
// with a soft chime (the Pings sound), except while the pointer is over the dock (or a finger touched it in the last
// 10 s). A pop-up waits while it shows a main button (.primary / .sug) or is marked data-await="1"; data-await="0" never.
// Phones keep the dock at the top of the screen (the DM, 2026-12-05).
import { TABLE } from '../table-api.js';

let D = null;
let hover = false;
let touchAt = 0;
const NUDGE = 5000; // TM1.17.0 (I): every 5 s (was 10), and the pill above the bar too
const CSS = `#plDock{position:fixed;left:12px;bottom:200px;width:320px;zoom:var(--ui,1);z-index:33;display:flex;flex-direction:column;gap:8px;
max-height:60vh;overflow-y:auto;overflow-x:hidden;pointer-events:none;scrollbar-width:thin}
#plDock>*{position:static!important;left:auto!important;right:auto!important;top:auto!important;bottom:auto!important;transform:none!important;zoom:1!important;margin:0!important;pointer-events:auto;width:auto!important;max-width:100%!important;box-sizing:border-box;flex:none}
#plDock>[hidden],#plDock>:empty{display:none!important}
#plDock .plConfirm{width:auto;max-width:100%}#plDock .plConfirm .tc .top{flex-wrap:wrap;row-gap:0}
/* TM1.17.0: a roll card is 330 px on its own; in the dock (300–320 px) it takes the dock's width, so its right side isn't cut off */
#plDock .round,#plDock .dnSaveP,#plDock>#dnApply,#plDock>#dnOa,#plDock>#dnConfirm>*,#plDock>#plReveal>*{border:2px solid #e0b25c!important;box-shadow:0 0 0 3px var(--accent)33,0 10px 28px rgba(0,0,0,.6)!important}
/* TM1.17.0 (I): an inside ring that the dock's edges can't clip, and a brief glow */
.plPulse,#plDock>.plPulse>*{animation:plDockPulse 1.6s ease-out 1!important}
@keyframes plDockPulse{0%{outline:3px solid #ffd84a;outline-offset:-3px;filter:brightness(1.35)}45%{outline:3px solid #ffd84acc;outline-offset:-3px;filter:brightness(1.12)}100%{outline:3px solid #ffd84a00;outline-offset:-3px;filter:none}}
body.hudPhone #plDock{left:50%;bottom:auto!important;top:60px;transform:translateX(-50%);zoom:1;width:min(360px,calc(100vw - 16px))!important;max-height:calc(100vh - 220px)!important}`;

const shown = (e) => !!e && !e.hidden && e.isConnected && e.getClientRects().length > 0 && !!e.firstElementChild;
/** Does this pop-up still wait for an answer from this screen? */
export function awaits(el) {
  if (!shown(el)) return false;
  if (el.dataset.await) return el.dataset.await === '1';
  for (const b of el.querySelectorAll('button.primary,button.sug,button.plMain,button.go')) if (!b.disabled && b.getClientRects().length) return true;
  return false;
}
function pulse(el) {
  const t = el.matches('#dnSaves,#plReveal,#dnConfirm') ? el.querySelector(':scope>*:last-child') || el : el;
  t.classList.remove('plPulse');
  void t.offsetWidth;
  t.classList.add('plPulse');
  setTimeout(() => t.classList.remove('plPulse'), 1700);
}
function chime() {
  try {
    const K = TABLE.sfxKit && TABLE.sfxKit(0.28, 0, 'pings'); // the Pings sound channel; null when it's off
    if (!K) return;
    K.tone(0, 0.45, 988, 0.08);
    K.tone(0.16, 0.6, 1319, 0.07);
  } catch (e) {
    // no sound on this screen
  }
}
// where the column goes: from the dice panel (and its Roll pill) up to the clock, as wide as the dice panel
function place() {
  if (!D || document.body.classList.contains('hudPhone')) return;
  const k = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui')) || 1;
  const st = document.getElementById('plStack');
  const ck = document.getElementById('hudClock');
  const sr = st && st.getClientRects().length ? st.getBoundingClientRect() : null;
  const top = ck && ck.getClientRects().length ? ck.getBoundingClientRect().bottom + 10 : 12;
  const bottom = sr ? innerHeight - sr.top + 60 * k : 200 * k; // room for the Roll pill above the dice
  const w = sr ? Math.max(300 * k, sr.width) : 320 * k;
  D.style.bottom = bottom / k + 'px';
  D.style.width = w / k + 'px';
  D.style.maxHeight = Math.max(120, innerHeight - bottom - top) / k + 'px';
}
function loop() {
  place();
  const now = Date.now();
  const touched = now - touchAt < NUDGE;
  const next = document.getElementById('dnNext'); // the Roll damage pill above the bar
  for (const el of [...D.children, ...(next ? [next] : [])]) {
    const calm = touched || el.matches(':hover') || (hover && el.parentNode === D);
    if (!awaits(el)) {
      el.nudgeAt = 0;
      continue;
    }
    if (!el.nudgeAt || calm) {
      el.nudgeAt = now + NUDGE; // the count restarts when the pointer leaves
      continue;
    }
    if (now >= el.nudgeAt) {
      el.nudgeAt = now + NUDGE;
      pulse(el);
      chime();
    }
  }
}
/** TM1.17.0 (I): start the nudges (and the dock) before the first docked pop-up: the Roll pill above the bar needs them. */
export function nudges() {
  if (D) return;
  const st = document.createElement('style');
  st.textContent = CSS;
  document.head.append(st);
  D = document.createElement('div');
  D.id = 'plDock';
  D.addEventListener('pointerenter', (e) => {
    if (e.pointerType === 'touch') touchAt = Date.now();
    else hover = true;
  });
  D.addEventListener('pointerleave', () => (hover = false));
  D.addEventListener('touchstart', () => (touchAt = Date.now()), { passive: true });
  document.body.append(D);
  setInterval(loop, 500);
  addEventListener('resize', place);
}
/** Put a pop-up's box into the dock, at the bottom (the newest last). A box that arrives (or comes back) pulses. */
export function dock(el) {
  if (!el) return el;
  nudges();
  const fresh = el.parentNode !== D || el !== D.lastElementChild || !el.dockSeen;
  if (el.parentNode !== D || el !== D.lastElementChild) D.append(el);
  place();
  setTimeout(() => {
    if (!shown(el)) return (el.dockSeen = false);
    el.dockN = Math.min(el.dockN || 0, el.querySelectorAll('.round,.plConfirm,.dnSaveP').length);
    const n = el.querySelectorAll('.round,.plConfirm,.dnSaveP').length; // a new round or verdict inside a box
    if (fresh || !el.dockSeen || n > (el.dockN || 0)) {
      el.dockSeen = true;
      el.dockN = n;
      el.nudgeAt = Date.now() + NUDGE;
      pulse(el);
      D.scrollTop = D.scrollHeight;
    }
  }, 0); // after the caller has filled the box (it often calls dock() first)
  return el;
}
