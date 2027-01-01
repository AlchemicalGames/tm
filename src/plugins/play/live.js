// @ts-check
// The play plug-in's live part: everything that runs once remote play starts (Remote screens ticked on the DM
// table; a player joined), fetched then, so in-person play downloads none of it. Index.js holds the always-loaded hooks.
import { game, board, camera, clock, net } from '../table-api.js';
import { PL, DM_WHO, active, colourOf, myId, myToken, patternOf, stage, diePat } from './state.js';
import { PLAY_CSS } from './style.js';
import { buildClock, showClock } from './clock-ui.js';
import { buildHud, hudTick } from './hud.js';
import { buildStack, setTrayColour, syncSide } from './tray.js';
import { lateCheck } from './turns.js';
import { applyLight } from './light.js';
import { playerRoll } from './screen.js';
import { takeNextAdv } from './next-adv.js';
import { looksOf } from '../../rules/effects.js';
import { setTheme } from '../../ui/play-look.js';

export { playerApply, playerMessage, playerRoll } from './screen.js';
export { onCombatBar, turnBegan, turnState } from './turns.js';
export { showClock } from './clock-ui.js';
export { drawTray } from './tray.js';
export { setPanel, setExtra, openPanel, closeAll, hudState } from './hud.js';

let ui = null;

/** Called once when the live part arrives. */
export function liveStart() {
  const st = document.createElement('style');
  st.id = 'cssPlay';
  st.textContent = PLAY_CSS;
  document.head.append(st);
  const parts = buildStack({
    roll: (req) => (PL.role === 'dm' ? PL.dm.dmRoll(takeNextAdv(req)) : playerRoll(req)), // Adv. / Dis. on the DM's dice too
    log: () => stage().then((s) => s.toggleLog()),
    group: () => stage().then((s) => s.groupDialog()),
  });
  buildHud(); // the screen layout (hud.js); the clock goes in its top-left bar
  buildClock(document.getElementById('hudClockIn'), (a) => PL.dm && PL.dm.dmClock(a));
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
    if (!on) {
      applyLight(null);
      if (PL.stage) PL.stage.hideAll();
    }
  }
  hudTick(on);
  auras(on);
  clockForPrints(on);
  turnRing(on);
  if (!on) return;
  if (PL.role === 'dm') {
    // the DM's own dice (Settings → Look), loaded once
    if (!PL.dmDice) PL.dmDice = import('./dm-dice.js').then((m) => m.dmDiceLoad());
    setTrayColour(DM_WHO.col, diePat(DM_WHO));
  } else setTrayColour(colourOf(myToken()), diePat({ id: myId(), pat: patternOf(myToken()) }));
  // their theme colour: the one picked on this screen first (the table's copy on the token catches up a moment later)
  if (PL.role === 'player' && myToken()) setTheme((net.RPS && net.RPS.th) || ((myToken() || {}).lk || {}).th || 'gold');
  syncSide();
  showClock();
  if (PL.role === 'dm' && PL.clock) applyLight(PL.clock.s); // not PL.ck: that waits for the first state to go out (the camera moving)
  lateCheck();
  layout();
}

// ongoing effects on the creatures — their own download, fetched when the first one shows
let aurasM = null;
function auras(on) {
  if (aurasM) return aurasM.then((m) => m.aurasTick(on));
  if (on && board.V.loaded && (board.V.tokens.some((t) => looksOf(t).length) || (board.V.tpls || []).some((T) => T.fx)))
    aurasM = import('./auras.js').then((m) => {
      m.aurasStart();
      m.aurasTick(on);
      return m;
    });
}

// footprints fade with the game clock (the table reads what clock.set last got; unset in person, where prints behave
// as in v63); every 6 s of game time the prints that are over go and the map redraws
let printTurn = -1;
function clockForPrints(on) {
  const s = PL.role === 'dm' ? PL.clock && PL.clock.s : PL.ck && PL.ck.s;
  clock.set(on && Number.isFinite(s) ? s : undefined);
  if (!on || !Number.isFinite(s)) return;
  const k = Math.floor(s / 6);
  if (k === printTurn) return;
  printTurn = k;
  if (PL.role === 'dm' && board.goreFade && board.goreFade()) game.tokChanged();
  camera.draw();
}

// the gold ring the current combatant has in the initiative bar goes round their token on the map too (DM's
// screen and players'; never the in-person TV, which doesn't run this plug-in). Hidden monsters: the players' map
// doesn't have them, so only the DM sees their ring.
let ringWas = '';
function turnRing(on) {
  const { CB } = game;
  let id = '';
  if (on && CB) {
    if (PL.role === 'dm') id = CB.on && CB.started && CB.ord[CB.pos] ? CB.ord[CB.pos].id : '';
    else id = CB.rx && CB.rx.st && CB.rx.q && CB.rx.q[0] ? CB.rx.q[0].id : '';
  }
  game.ringTurn(id || undefined);
  if (id !== ringWas) {
    ringWas = id;
    camera.draw();
  }
}

/**
 * the bars have fixed places (hud.js and the styles); on a phone the dice bar folds into the bottom row's Dice
 * button. Nothing to measure any more; kept for the old callers.
 */
export function layout() {}
