// The play plug-in's live part (TM0.8): everything that runs once remote play starts (Remote screens ticked on the DM
// table; a player joined), fetched then, so in-person play downloads none of it. Index.js holds the always-loaded hooks.
import { TABLE } from '../table-api.js';
import { PL, active, colourOf, myToken, patternOf, stage, uiK } from './state.js';
import { PLAY_CSS } from './style.js';
import { buildClock, showClock, windText } from './clock-ui.js';
import { buildStack, setTrayColour, syncSide } from './tray.js';
import { lateCheck } from './turns.js';
import { applyLight } from './light.js';
import { playerRoll } from './screen.js';

export { playerApply, playerMessage, playerRoll } from './screen.js';
export { onCombatBar, turnBegan, turnState } from './turns.js';
export { showClock } from './clock-ui.js';
export { drawTray } from './tray.js';

let ui = null;
let windHome = null;

/** Called once when the live part arrives. */
export function liveStart() {
  const st = document.createElement('style');
  st.id = 'cssPlay';
  st.textContent = PLAY_CSS;
  document.head.append(st);
  const parts = buildStack({
    roll: (req) => (PL.role === 'dm' ? PL.dm.dmRoll(req) : playerRoll(req)),
    log: () => stage().then((s) => s.toggleLog()),
    group: () => stage().then((s) => s.groupDialog()),
  });
  buildClock(parts.chips, (a) => PL.dm && PL.dm.dmClock(a));
  if (PL.role === 'player') {
    const w = document.createElement('div');
    w.className = 'plChip';
    w.id = 'plWind';
    parts.chips.append(w);
  }
  ui = parts;
  setInterval(tick, 1000);
  addEventListener('resize', layout);
  tick();
}

/** Once a second: show or hide the stack, keep the clock, wind and tray up to date, flash a late End turn. */
function tick() {
  const on = active();
  if (on !== PL.shown) {
    PL.shown = on;
    ui.stack.hidden = !on;
    if (PL.role === 'dm') moveWindChip(on);
    if (!on) {
      applyLight(null);
      if (PL.stage) PL.stage.hideAll();
    }
  }
  if (!on) return;
  setTrayColour(colourOf(myToken()), patternOf(myToken()));
  syncSide();
  showClock();
  if (PL.role === 'player') {
    const w = document.getElementById('plWind');
    const txt = windText();
    if (w.dataset.t !== txt) {
      w.dataset.t = txt;
      w.innerHTML = '<span>' + txt + '</span>';
    }
  } else if (PL.ck) applyLight(PL.ck.s);
  lateCheck();
  layout();
}

/** The DM's wind chip joins the clock in the corner during remote play, and goes back after. */
function moveWindChip(on) {
  const w = document.getElementById('windChip');
  if (!w) return;
  if (on) {
    windHome = windHome || { parent: w.parentNode, next: w.nextSibling };
    ui.chips.append(w);
  } else if (windHome) {
    windHome.parent.insertBefore(w, windHome.next);
  }
}

/**
 * Where the stack goes: bottom-left. On a player's screen the toolbar sits bottom-middle: it moves right to make room
 * when it fits beside the tray, otherwise the tray goes above it; on a phone the stack is scaled down to fit.
 */
export function layout() {
  if (!ui || ui.stack.hidden) return;
  const s = ui.stack;
  s.style.transform = '';
  s.style.bottom = '';
  const W = innerWidth;
  const r = s.getBoundingClientRect();
  const k = Math.min(1, (W - 20) / r.width);
  if (k < 1) s.style.transform = `scale(${k})`;
  const bar = PL.role === 'player' ? document.getElementById('rpBar') : null;
  if (!bar || bar.hidden) return;
  bar.style.left = '';
  const b = bar.getBoundingClientRect();
  const right = 14 + r.width * k + 24;
  if (b.left >= right) return;
  const centre = right + b.width / 2;
  if (centre + b.width / 2 <= W - 8) bar.style.left = centre + 'px';
  else s.style.bottom = Math.ceil(b.height + 24) / uiK() + 'px'; // the stack is zoomed (--ui)
}

