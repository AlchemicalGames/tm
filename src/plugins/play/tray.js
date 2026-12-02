// The dice tray (locked design: tm1/mockups/dice-tray-mockup.html): bottom-left, the clock and wind chips just above it.
// Click a die to add it to the roll (gold count), again for more, right-click to take one off, then Roll. After a roll
// the dice stay on the numbers they rolled; dice not in it are dimmed; several of one die show the highest and "×8".
import { PL, myToken } from './state.js';
import { dieSVG } from './dice-art.js';
import { SIDES, breakdown, diceText } from '../../rules/dice.js';

const pick = {};
const lastVal = {};
const lastCnt = {};
let els = null;
let colour = '#c99a4b';
let pattern = 'plain';
let handlers = null;

/** The stack in the bottom-left corner: a row of chips (clock, wind) and the tray. Returns its parts. */
export function buildStack(h) {
  if (els) return els;
  handlers = h;
  const stack = document.createElement('div');
  stack.id = 'plStack';
  stack.hidden = true;
  stack.innerHTML = `<div class="chips" id="plChips"></div>
<div id="plTray" role="group" aria-label="Dice tray">
  <div id="plDice"></div><div class="sep"></div>
  <div id="plLast"><span class="k">Last roll</span><span class="v" id="plLastV">—</span><span class="w" id="plLastW">&nbsp;</span></div>
  <div class="sep"></div>
  <button class="primary" id="plRoll" disabled title="Pick dice first">Roll</button>
  <div class="side">
    <button class="iconBtn" id="plLogB" title="Game log"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 3h10M3 6.5h10M3 10h7M3 13.5h5"/></svg>Log</button>
    <button id="plSecret" hidden title="Secret rolls play only on your screen. Shown rolls play on every player's screen.">Secret</button>
    <button id="plGroupB" hidden title="Ask players for a group roll">Group roll</button>
    <button id="plInsp" hidden title="Spend inspiration: your next d20 rolls with advantage">Inspiration</button>
  </div>
</div>`;
  document.body.append(stack);
  els = { stack, chips: stack.querySelector('#plChips'), tray: stack.querySelector('#plTray'), dice: stack.querySelector('#plDice') };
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
  stack.querySelector('#plLogB').onclick = () => handlers.log();
  stack.querySelector('#plSecret').onclick = () => {
    PL.secret = !PL.secret;
    syncSide();
  };
  stack.querySelector('#plGroupB').onclick = () => handlers.group();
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
    return `<div class="plDie${c ? ' picked' : ''}${has ? ' last' : ''}${any && !has ? ' dim' : ''}" data-n="${n}" title="d${n}"><span class="cnt">${c}</span>${dieSVG(n, has ? lastVal[n] : null, 50, colour, pattern)}${has && lastCnt[n] > 1 ? `<span class="many">×${lastCnt[n]}</span>` : ''}<span class="lbl">d${n}</span></div>`;
  }).join('');
  const total = Object.values(pick).reduce((a, b) => a + b, 0);
  const btn = els.stack.querySelector('#plRoll');
  btn.disabled = !total;
  const list = [];
  for (const n of SIDES) for (let i = 0; i < (pick[n] || 0); i++) list.push(n);
  btn.title = total ? diceText(list) : 'Pick dice first';
  syncSide();
}

/** The buttons beside Roll: the DM's Secret/Shown and Group roll, a player's Inspiration. */
export function syncSide() {
  if (!els) return;
  const dm = PL.role === 'dm';
  const sec = els.stack.querySelector('#plSecret');
  sec.hidden = !dm;
  sec.textContent = PL.secret ? 'Secret' : 'Shown';
  sec.classList.toggle('on', !PL.secret);
  sec.setAttribute('aria-pressed', String(!PL.secret));
  els.stack.querySelector('#plGroupB').hidden = !dm;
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
  const k = r.width / 62; // the slot is 62 px wide (times the interface size)
  return { x: r.left + 6 * k, y: r.top + 3 * k, s: 50 * k };
}

/** This screen's own roll has landed: the dice stay on their numbers, the Last roll box shows the total. */
export function setLast(roll) {
  for (const k in lastVal) delete lastVal[k];
  for (const k in lastCnt) delete lastCnt[k];
  roll.dice.forEach((n, i) => {
    if (i === roll.drop) return;
    lastVal[n] = Math.max(lastVal[n] || 0, roll.res[i]);
    lastCnt[n] = (lastCnt[n] || 0) + 1;
  });
  els.stack.querySelector('#plLastV').textContent = String(roll.total);
  els.stack.querySelector('#plLastW').textContent = roll.label;
  els.stack.querySelector('#plLast').title = breakdown(roll);
  drawTray();
}
