// TM1.0.1: the Action bar's reactions offered at their moment (the DM table sends `prompt`: Riposte, Sentinel, Parry,
// Commander's Strike; an enemy leaving your reach sends `oa`) and a player's saving-throw pop-up. Attacks go through the
// bar (action-bar.js), so the DM decides the hit and Roll damage follows his verdict.
import { loadLive } from '../play/index.js';
import { TABLE } from '../table-api.js';
import { attackMods, KINDS } from '../../rules/actions.js';
import { ABILITY_NAMES } from '../../rules/character.js';
import { startAim } from './aim.js';
import { BAR } from './action-bar.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const toDm = (m) => TABLE.rpSend(m);

// ---- a player's save prompt (the DM table asked: a spell or a monster's attack hit them)
const prompts = new Map();
export function savePrompt(m, sheet) {
  if (prompts.has(m.sid)) return;
  const el = document.createElement('div');
  el.className = 'dnSaveP';
  const A = ABILITY_NAMES[m.a];
  el.innerHTML = `<h3>${esc(m.why)}</h3><p>Roll a <b>${A}</b> saving throw.</p><div class="row"><button type="button" class="primary" data-s="1">Roll</button><button type="button" data-s="0" title="An effect the game doesn’t know about means you don’t roll">Cancel</button></div>`;
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-s]');
    if (!b) return;
    el.remove();
    prompts.delete(m.sid);
    if (b.dataset.s !== '1') {
      toDm({ t: 'act', k: 'nosave', sid: m.sid });
      return;
    }
    const c = sheet() && sheet().c;
    const v = c ? c.sv[m.a] || 0 : 0;
    const live = await loadLive();
    live.playerRoll({ dice: [20], bonus: v ? [{ v, k: 'Save' }] : [], label: `${A} save (${m.why})`.slice(0, 80), sid: m.sid });
  });
  document.body.append(el);
  prompts.set(m.sid, el);
  const k = [...prompts.values()].indexOf(el);
  el.style.top = `calc((var(--hudTop,12px) + 120px + ${k * 120}px) * var(--ui,1))`;
}
export function saveEnd(m) {
  const el = prompts.get(m.sid);
  if (el) el.remove();
  prompts.delete(m.sid);
}

// ---- reactions offered at their moment (the DM table sends `prompt`; an opportunity attack sends `oa`)
const melee = (A) => A.tiles.a.find((x) => x.atk && !x.ranged && x.hit !== null && x.hit !== undefined) || A.tiles.a.find((x) => x.atk);
/** An attack with the reaction against a creature (opportunity attack, Riposte, Sentinel, Commander's Strike). */
export function reactAttack(targetId, { label = '', die = 0, cost = null, manName = '', nm = '' } = {}) {
  const A = BAR.actor();
  // the creature may be out of this player's sight (a dark room): the DM table still knows it by its id
  const tgt = TABLE.tokById(targetId) || (targetId ? { id: targetId, nm: nm || 'A creature' } : null);
  if (!A || !A.c || !tgt) return false;
  const w = melee(A);
  if (!w) return false;
  if (cost) BAR.spend(A, { cost, free: 1 }, 'r');
  BAR.act(A, { ...w, atk: 0 }, 'r', { t: tgt, adv: 0 }, { label: `${w.n}: ${label || 'reaction attack'} vs ${BAR.nm(tgt)}`, die, manName });
  return true;
}
export function prompt(m) {
  const A = BAR.actor();
  if (!A || !A.c) return;
  let el = document.getElementById('dnPrompt');
  if (!el) {
    el = document.createElement('div');
    el.id = 'dnPrompt';
    el.className = 'dnSaveP';
    document.body.append(el);
  }
  const who = esc(m.nm || 'A creature');
  const die = m.d ? `d${m.d}` : 'the die';
  const T = {
    riposte: [`${who} missed you`, `Riposte? Attack it with your reaction and add ${die} to the damage (1 superiority die).`, 'Riposte'],
    sentinel: [`${who} attacked someone else`, `Sentinel: attack ${who} with your reaction?`, 'Attack'],
    commander: [`${who}: Commander’s Strike`, `Make an attack with your reaction (+${die} damage).`, 'Attack'],
    parry: [`${who} hit you in melee`, `Parry? Reduce the damage by ${die} + your Dexterity (1 superiority die).`, 'Parry'],
  }[m.kind];
  el.innerHTML = `<h3>${T[0]}</h3><p>${T[1]}</p><div class="row"><button type="button" class="primary" data-p="1">${T[2]}</button><button type="button" data-p="0">No</button></div>`;
  el.style.top = 'calc((var(--hudTop,12px) + 120px) * var(--ui,1))';
  el.hidden = false;
  clearTimeout(el.t);
  el.t = setTimeout(() => (el.hidden = true), 15000);
  el.onclick = (e) => {
    const b = e.target.closest('[data-p]');
    if (!b) return;
    el.hidden = true;
    if (b.dataset.p !== '1') return;
    if (m.kind === 'parry') {
      const t = A.tiles.r.find((x) => x.man === 'parry');
      if (t) BAR.act(A, t, 'r', null);
      return;
    }
    if (m.kind === 'commander') {
      // pick the target: Commander's Strike lets you attack anything in reach
      const w = melee(A);
      if (!w) return;
      startAim({ from: A.t, tile: w, colour: KINDS.atk.c, title: 'Commander’s Strike', isFoe: BAR.isFoe(A), mods: (target, ft) => attackMods(BAR.withNear(A.t), target, w, ft), label: () => '',
        pick: (p) => {
          BAR.act(A, { ...w, atk: 0 }, 'r', p, { label: `${w.n}: Commander’s Strike vs ${BAR.nm(p.t)}`, die: m.d || 8 });
        }, cancel: () => {} });
      return;
    }
    reactAttack(m.id, { label: m.kind === 'riposte' ? 'Riposte' : 'Sentinel', die: m.kind === 'riposte' ? m.d || 8 : 0, cost: m.kind === 'riposte' ? { sup: 1 } : null, nm: m.nm });
  };
}
/** An enemy is leaving this player's reach: an opportunity attack (the DM decides the hit, as for any attack). */
export function opportunity(m) {
  return reactAttack(m.id, { label: 'opportunity attack', nm: m.nm });
}

