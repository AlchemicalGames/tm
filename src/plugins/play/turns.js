// Turn clarity (TM0.8), on every remote player's screen: a banner under the initiative bar on each turn change ("Riza's
// turn"), "Round 3" at the start of each round, a big "Your turn" with a sound for the player whose turn it is, the
// player's own icon ringed in their colour, "Bram is next" under the bar, and End turn flashing after 5 minutes.
import { TABLE } from '../table-api.js';
import { PL, colourOf, myToken, uiK } from './state.js';
import { yourTurnSound } from './sound.js';

export const LATE_MS = 5 * 60 * 1000;
const T = { cur: null, round: 0, on: false, since: 0, queue: [] };

function banner(text, round) {
  const el = document.createElement('div');
  el.className = 'plBanner' + (round ? ' round' : '');
  el.textContent = text;
  const bar = document.getElementById('cbBar');
  const top = bar && !bar.hidden ? bar.getBoundingClientRect().bottom + 8 : 70;
  el.style.top = top / uiK() + 'px'; // banners are zoomed (--ui)
  T.queue.push(el);
  if (T.queue.length === 1) showNext();
}
function showNext() {
  const el = T.queue[0];
  if (!el) return;
  document.body.append(el);
  requestAnimationFrameish(() => el.classList.add('show'));
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => {
      el.remove();
      T.queue.shift();
      showNext();
    }, 380);
  }, T.queue.length > 1 ? 1400 : 3000);
}
// a class change one tick later so the fade runs (the frame scheduler owns animation frames)
const requestAnimationFrameish = (fn) => setTimeout(fn, 20);

function yourTurn() {
  const t = myToken();
  let el = document.getElementById('plYour');
  if (!el) {
    el = document.createElement('div');
    el.id = 'plYour';
    el.textContent = 'Your turn';
    document.body.append(el);
  }
  el.style.setProperty('--me', colourOf(t));
  setTimeout(() => el.classList.add('show'), 20);
  setTimeout(() => el.classList.remove('show'), 2200);
  yourTurnSound();
}

/** Called after the table draws the initiative bar (hook cbRendered): P is what the bar shows. */
export function onCombatBar(P, bar) {
  if (PL.role === 'dm' && bar && P) {
    // TM1.0: the DM sees monsters' health under their round tokens; players never do (their state has no HP for them)
    for (const el of bar.querySelectorAll('.cbI')) {
      const t = TABLE.tokById(el.dataset.id);
      if (!t || t.k === 'p' || !(t.hpMax > 0)) continue;
      const hp = document.createElement('span');
      hp.className = 'cbHp';
      hp.innerHTML = `<i style="width:${Math.max(0, Math.min(100, (t.hp / t.hpMax) * 100))}%"></i>`;
      el.append(hp);
    }
  }
  // TM1.25.0 (S7): a small red dot on bloodied monsters and NPCs (players see it too; never HP)
  if (bar) for (const el of bar.querySelectorAll('.cbI')) {
    const t = TABLE.tokById(el.dataset.id);
    if (t && t.k !== 'p' && (t.bl || (t.hpMax > 0 && t.hp > 0 && t.hp * 2 <= t.hpMax)) && !el.querySelector('.cbBl')) el.insertAdjacentHTML('beforeend', '<i class="cbBl" title="Bloodied"></i>');
  }
  if (PL.role !== 'player' || !bar) return;
  const me = TABLE.RPS && TABLE.RPS.tok;
  const mine = myToken();
  bar.style.setProperty('--me', colourOf(mine));
  if (!P || !P.st) {
    T.on = false;
    T.cur = null;
    return;
  }
  if (me) for (const el of bar.querySelectorAll('.cbI')) el.classList.toggle('me', el.dataset.id === me);
  const q = P.q || [];
  if (q.length > 1) {
    const next = q[1];
    const deck = document.createElement('div');
    deck.className = 'cbDeck';
    deck.textContent = next.id === me ? 'You’re next' : `${next.nm || 'Someone'} is next`;
    bar.append(deck);
    // TM1.25.3 (Hugh): below the portraits' lowest edge (the current one hangs under the bar), at any interface size
    const row = bar.querySelector('.cbRow');
    const lo = Math.max(0, ...[...bar.querySelectorAll('.cbRow .cbI')].map((e) => e.getBoundingClientRect().bottom));
    if (row && lo) deck.style.marginTop = Math.max(0, (lo - row.getBoundingClientRect().bottom) / uiK() + 6) + 'px';
  }
  const cur = q[0] ? q[0].id : null;
  if (!T.on || P.r !== T.round) banner('Round ' + P.r, true);
  if (cur && cur !== T.cur) {
    if (cur === me) yourTurn();
    else banner(`${q[0].nm || 'Someone'}’s turn`);
    T.since = Date.now();
  }
  T.on = true;
  T.round = P.r;
  T.cur = cur;
  lateCheck();
}

/** End turn flashes once a player's turn has gone on for 5 minutes. */
export function lateCheck() {
  const btn = document.querySelector('#cbBar .cbBtn');
  if (!btn) return;
  const me = TABLE.RPS && TABLE.RPS.tok;
  btn.classList.toggle('late', !!(T.on && T.cur && T.cur === me && Date.now() - T.since >= LATE_MS));
}
/** For tests: when the current turn began on this screen (and moving it back to try the 5-minute flash). */
export const turnState = () => ({ ...T, queue: T.queue.length });
export function turnBegan(ms) {
  T.since = ms;
  lateCheck();
}
