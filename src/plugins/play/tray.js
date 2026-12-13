// The dice tray (locked design: tm1/mockups/dice-tray-mockup.html): bottom-left, the clock and wind chips just above it.
// Click a die to add it to the roll (gold count), again for more, right-click to take one off, then Roll. After a roll
// the dice stay on the numbers they rolled; dice not in it are dimmed; several of one die show the highest and "×8".
import { PL, myToken } from './state.js';
import { dieSVG } from './dice-art.js';
import { SIDES, breakdown, diceText, dropped } from '../../rules/dice.js';

const pick = {};
const lastVal = {};
const lastCnt = {};
let els = null;
let colour = '#c99a4b';
let pattern = 'plain';
let handlers = null;

/**
 * The dice bar in the bottom-left corner (TM1.0, locked design tm1/mockups/hud-1.0-mockup.html): the seven dice in two
 * rows with Inspiration (the DM: Secret/Shown and Group roll) in the eighth cell, a narrow Last roll box beside them, and
 * a Roll pill that floats above the bar once a die is picked. The game log moved to the Log button (hud.js).
 */
export function buildStack(h) {
  if (els) return els;
  handlers = h;
  const stack = document.createElement('div');
  stack.id = 'plStack';
  stack.hidden = true;
  stack.innerHTML = `<div id="plRollPop" hidden><span id="plRollTxt"></span><button id="plClear" title="Put the dice back">Clear</button><button class="primary" id="plRoll" disabled title="Pick dice first">Roll</button></div>
<div id="plTray" class="hudBar" role="group" aria-label="Dice">
  <button id="plDiceB" type="button" title="The dice">${dieSVG(20, null, 22, '#e8e1cf', 'plain')}<span>Dice</span></button>
  <div id="plDice"></div>
  <div class="side">
    <button id="plInsp" hidden title="Spend inspiration: your next d20 rolls with advantage"><svg viewBox="0 0 16 16"><path d="M8 1.5l2 4.3 4.6.5-3.4 3.1.9 4.6L8 11.7 3.9 14l.9-4.6L1.4 6.3 6 5.8z" fill="currentColor"/></svg><span>Inspire</span></button>
    <button id="plSecret" hidden title="Secret rolls play only on your screen. Shown rolls play on every player's screen.">Secret</button>
    <button id="plGroupB" hidden title="Ask players for a group roll">Group</button>
  </div>
  <div id="plLast"><div id="plAdv" role="group" aria-label="Next roll"><button type="button" data-adv="1" aria-pressed="false" title="Advantage on your next roll (a d20 twice, or any other dice as two sets; the higher counts). Press again to turn it off."><svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="1.5" width="13" height="13" rx="3" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="5" cy="4.8" r="1.3" fill="currentColor"/><circle cx="5" cy="8" r="1.3" fill="currentColor"/><circle cx="5" cy="11.2" r="1.3" fill="currentColor"/><circle cx="11" cy="4.8" r="1.3" fill="currentColor"/><circle cx="11" cy="8" r="1.3" fill="currentColor"/><circle cx="11" cy="11.2" r="1.3" fill="currentColor"/></svg>Adv.</button><button type="button" data-adv="-1" aria-pressed="false" title="Disadvantage on your next roll (a d20 twice, or any other dice as two sets; the lower counts). Press again to turn it off."><svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="1.5" width="13" height="13" rx="3" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="8" cy="8" r="1.3" fill="currentColor"/></svg>Dis.</button></div><span class="k">Last Roll</span><span class="v none" id="plLastV">–</span><span class="w" id="plLastW"></span></div>
</div>`;
  document.body.append(stack);
  els = { stack, tray: stack.querySelector('#plTray'), dice: stack.querySelector('#plDice') };
  els.dice.addEventListener('click', (e) => {
    const d = e.target.closest('.plDie');
    if (!d) return;
    const n = +d.dataset.n;
    if (Object.values(pick).reduce((a, b) => a + b, 0) >= 40) return;
    pick[n] = (pick[n] || 0) + 1;
    drawTray();
  });
  els.dice.addEventListener('contextmenu', (e) => {
    const d = e.target.closest('.plDie');
    if (!d) return;
    e.preventDefault();
    const n = +d.dataset.n;
    if (pick[n]) pick[n]--;
    drawTray();
  });
  stack.querySelector('#plRoll').onclick = () => {
    const dice = [];
    for (const n of SIDES) for (let i = 0; i < (pick[n] || 0); i++) dice.push(n);
    for (const k in pick) delete pick[k];
    drawTray();
    if (dice.length) handlers.roll({ dice, label: diceText(dice) });
  };
  // TM1.0, on a phone: the dice fold away behind a Dice button in the bottom row
  stack.querySelector('#plDiceB').onclick = () => stack.classList.toggle('open');
  stack.querySelector('#plClear').onclick = () => {
    for (const k in pick) delete pick[k];
    drawTray();
  };
  stack.querySelector('#plSecret').onclick = () => {
    PL.secret = !PL.secret;
    syncSide();
  };
  stack.querySelector('#plGroupB').onclick = () => handlers.group();
  // TM1.25.1 (Hugh): Adv. / Dis. for the next d20 (it was Next d20 in Tools); the lit one again turns it off.
  // TM1.25.2 (E17): side by side above Last Roll, on the DM's dice bar too (the DM's Next d20 left Tools)
  stack.querySelector('#plAdv').onclick = (e) => {
    const b = e.target.closest('[data-adv]');
    if (!b) return;
    if (document.body.dataset.nextAdv === b.dataset.adv) delete document.body.dataset.nextAdv;
    else document.body.dataset.nextAdv = b.dataset.adv;
    advSync();
  };
  addEventListener('tm1:nextd20', advSync);
  stack.querySelector('#plInsp').onclick = () => {
    PL.useInsp = !PL.useInsp;
    syncSide();
  };
  drawTray();
  return els;
}

/** The dice in the tray in this screen's colour. */
export function setTrayColour(c, pat = 'plain') {
  if (c === colour && pat === pattern) return;
  colour = c;
  pattern = pat;
  drawTray();
}
export const trayColour = () => colour;

export function drawTray() {
  if (!els) return;
  const any = Object.keys(lastVal).length > 0;
  els.dice.innerHTML = SIDES.map((n) => {
    const c = pick[n] || 0;
    const has = lastVal[n] != null;
    return `<div class="plDie${c ? ' picked' : ''}${has ? ' last' : ''}${any && !has ? ' dim' : ''}" data-n="${n}" title="d${n}"><span class="cnt">${c}</span>${dieSVG(n, has ? lastVal[n] : null, 34, colour, pattern)}${has && lastCnt[n] > 1 ? `<span class="many">×${lastCnt[n]}</span>` : ''}<span class="lbl">d${n}</span></div>`;
  }).join('');
  const total = Object.values(pick).reduce((a, b) => a + b, 0);
  const btn = els.stack.querySelector('#plRoll');
  btn.disabled = !total;
  const list = [];
  for (const n of SIDES) for (let i = 0; i < (pick[n] || 0); i++) list.push(n);
  btn.title = total ? diceText(list) : 'Pick dice first';
  // TM1.0: the Roll pill shows above the dice bar only while dice are picked
  els.stack.querySelector('#plRollPop').hidden = !total;
  els.stack.querySelector('#plRollTxt').textContent = total ? 'Roll ' + diceText(list) : '';
  syncSide();
}

/** The buttons beside Roll: the DM's Secret/Shown and Group roll, a player's Inspiration. */
export function syncSide() {
  if (!els) return;
  const dm = PL.role === 'dm';
  const sec = els.stack.querySelector('#plSecret');
  sec.hidden = true; // TM1.0.1: every DM roll is private first, then Show / Modify and show / Hide (reveal.js)
  sec.textContent = PL.secret ? 'Secret' : 'Shown';
  sec.classList.toggle('on', !PL.secret);
  sec.setAttribute('aria-pressed', String(!PL.secret));
  els.stack.querySelector('#plGroupB').hidden = !dm;
  advSync();
  els.stack.querySelector('.side').classList.toggle('dm', dm);
  const t = myToken();
  const insp = els.stack.querySelector('#plInsp');
  insp.hidden = dm || !(t && t.insp);
  if (insp.hidden) PL.useInsp = false;
  insp.classList.toggle('on', !!PL.useInsp);
  els.tray.classList.toggle('insp', !!PL.useInsp);
}

/** Where a die of `n` sides sits in the tray (for the flight out and back). */
export function slotRect(n) {
  const d = els && els.dice.querySelector(`[data-n="${n}"]`);
  if (!d) return null;
  const r = d.getBoundingClientRect();
  const k = r.width / 48; // TM1.0: the slot is 48 px wide (times the interface size), the die 34
  return { x: r.left + 7 * k, y: r.top + 2 * k, s: 34 * k };
}

/** This screen's own roll has landed: the dice stay on their numbers, the Last roll box shows the total. */
export function setLast(roll) {
  for (const k in lastVal) delete lastVal[k];
  for (const k in lastCnt) delete lastCnt[k];
  roll.dice.forEach((n, i) => {
    if (dropped(roll, i)) return;
    lastVal[n] = Math.max(lastVal[n] || 0, roll.res[i]);
    lastCnt[n] = (lastCnt[n] || 0) + 1;
  });
  els.stack.querySelector('#plLastV').textContent = String(roll.total);
  els.stack.querySelector('#plLastV').classList.remove('none');
  els.stack.querySelector('#plLastW').textContent = roll.label;
  els.stack.querySelector('#plLast').title = breakdown(roll);
  drawTray();
}
/** Adv. / Dis. lit as the next d20 stands. */
function advSync() {
  if (!els) return;
  const v = document.body.dataset.nextAdv || '';
  for (const b of els.stack.querySelectorAll('#plAdv [data-adv]')) {
    b.classList.toggle('on', b.dataset.adv === v);
    b.setAttribute('aria-pressed', String(b.dataset.adv === v));
  }
}
