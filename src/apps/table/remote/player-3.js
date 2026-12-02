// A remote player's initiative pop-up (moved out of player-2.js in TM0.9.1, which added its Roll button).
import './player-2.js'; // load order: this file's code runs after the one before it
import { linkRemote } from '../net-link.js';
import { RPS, rpSend } from './player.js';
import { $, mkEl, toast } from '../v63/index.js';
import { ask } from '../../../plugins/host.js';

// initiative: the DM started combat and wants this player's roll
export function rpInitPrompt(P) {
  const need = !!(P && P.need && RPS.tok && P.need.includes(RPS.tok));
  let D = $('rpInit');
  if (!need) {
    RPS.initSent = false;
    if (D) D.hidden = true;
    return;
  }
  if (RPS.initSent) {
    if (D) D.hidden = true;
    return;
  }
  if (!D) {
    D = mkEl('div', 'rpPop');
    D.id = 'rpInit';
    document.body.appendChild(D);
  }
  if (!D.hidden && D.firstChild) return;
  D.hidden = false;
  D.textContent = '';
  const inp = mkEl('input');
  inp.type = 'number';
  inp.min = -10;
  inp.max = 60;
  inp.setAttribute('aria-label', 'Your initiative');
  const ok = mkEl('button', 'primary', 'Done');
  const go = () => {
    if (inp.value === '') return;
    rpSend({ t: 'init', v: +inp.value });
    RPS.initSent = true;
    D.hidden = true;
    toast('Initiative sent.', true);
  };
  ok.onclick = go;
  inp.onkeydown = (e) => {
    if (e.key === 'Enter') go();
  };
  // TM0.9.1: a Roll button (the shared dice, with their character's initiative bonus); typing a roll stays as a fallback
  const roll = mkEl('button', 'primary', 'Roll initiative'), bonus = ask('initBonus'); // { v } from the player's character (dnd plug-in)
  if (bonus) roll.textContent = `Roll initiative (${bonus.v >= 0 ? '+' : '\u2212'}${Math.abs(bonus.v)})`;
  roll.id = 'rpInitRoll';
  roll.onclick = async () => {
    roll.disabled = true;
    const r = await ask('rollInit');
    if (!r || !Number.isFinite(r.total)) return void (roll.disabled = false);
    rpSend({ t: 'init', v: Math.max(-10, Math.min(60, r.total)) });
    RPS.initSent = true;
    D.hidden = true;
    toast('Initiative ' + r.total + ' sent.', true);
  };
  const r1 = mkEl('div', 'row'), r = mkEl('div', 'row');
  r1.style.justifyContent = r.style.justifyContent = 'center';
  r1.append(roll);
  ok.className = '';
  inp.placeholder = 'Total';
  inp.style.cssText = 'font-size:16px;width:84px';
  r.append(inp, ok);
  D.append(mkEl('h3', null, 'Roll initiative'), r1, mkEl('p', 'hint', 'Rolled your own dice? Type the total instead:'), r);
  setTimeout(() => roll.focus(), 50);
}
linkRemote({ rpInitPrompt });
