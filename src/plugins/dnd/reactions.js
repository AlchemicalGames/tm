// TM1.0.1: the Action bar's reactions offered at their moment (the DM table sends `prompt`: Riposte, Sentinel, Parry,
// Commander's Strike; an enemy leaving your reach sends `oa`) and a player's saving-throw pop-up. Attacks go through the
// bar (bar-flow.js), so the DM decides the hit and Roll damage follows his verdict.
// TM1.0.2: saves add Bless / Bane dice and take advantage from Dodge, Haste or Rage (item 13); a contest asks which
// skill to use (item 18); Shield, Uncanny Dodge and Deflect Missiles are offered when they apply, and a shove's winner
// picks prone or a 5-ft push.
import { loadLive, dock } from '../play/index.js';
import { TABLE } from '../table-api.js';
import { attackMods, KINDS } from '../../rules/actions.js';
import { ABILITY_NAMES, slotsLeft } from '../../rules/character.js';
import { startAim } from './aim.js';
import { B, BAR, esc, nm } from './bar-state.js';
import { act, withMods, isFoe, withNear, spend, cond, heal, roll } from './bar-flow.js';
import { oaShow } from './drag-warn.js';

const toDm = (m) => TABLE.rpSend(m);

// ---- a player's save prompt (the DM table asked: a spell or a monster's attack hit them)
const prompts = new Map();
export function savePrompt(m, sheet) {
  if (prompts.has(m.sid)) return;
  const el = document.createElement('div');
  el.className = 'dnSaveP';
  const A = ABILITY_NAMES[m.a];
  const me = BAR.actor ? BAR.actor() : null;
  const extra = me ? withMods(me, { dice: [20], bonus: [], label: '' }, 'save', m.a) : null;
  const notes = extra ? [extra.dice.length > 1 ? extra.label.replace(/^ \+ /, '') : '', extra.adv === 1 ? 'advantage' : extra.adv === -1 ? 'disadvantage' : ''].filter(Boolean) : [];
  el.innerHTML = `<h3>${esc(m.why)}</h3><p>Roll a <b>${A}</b> saving throw${notes.length ? ` <small>(${esc(notes.join(', '))})</small>` : ''}.</p><div class="row"><button type="button" class="primary" data-s="1">Roll</button>${me && (me.t.cond || []).includes('inspired') ? `<button type="button" data-s="2" title="Add your inspiration die">Roll + inspiration (d${me.t.bi || 6})</button>` : ''}<button type="button" data-s="0" title="An effect the game doesn’t know about means you don’t roll">Cancel</button></div>`;
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-s]');
    if (!b) return;
    el.remove();
    prompts.delete(m.sid);
    if (b.dataset.s === '0') {
      toDm({ t: 'act', k: 'nosave', sid: m.sid });
      return;
    }
    const c = sheet() && sheet().c;
    const v = c ? c.sv[m.a] || 0 : 0;
    let req = { dice: [20], bonus: v ? [{ v, k: 'Save' }] : [], label: `${A} save (${m.why})`.slice(0, 80), sid: m.sid };
    if (me) req = withMods(me, req, 'save', m.a);
    if (b.dataset.s === '2' && me) {
      req.dice = [...req.dice, me.t.bi || 6];
      cond(me, me.t, 'inspired', 0);
    }
    const live = await loadLive();
    live.playerRoll(req);
  });
  dock(el); // TM1.0.5 (item 22)
  prompts.set(m.sid, el);
  const k = [...prompts.values()].indexOf(el);
  el.style.top = `calc((var(--hudTop,12px) + 120px + ${k * 120}px) * var(--ui,1))`;
}
export function saveEnd(m) {
  const el = prompts.get(m.sid);
  if (el) el.remove();
  prompts.delete(m.sid);
}
/** TM1.0.2 (item 18): your side of a contest — Athletics or Acrobatics (the better one is picked first). */
export function contestPrompt(m) {
  const me = BAR.actor ? BAR.actor() : null;
  if (!me || !me.c) return;
  const sk = me.c.sk || {};
  const opts = (m.opts || ['athletics', 'acrobatics']).filter((x) => x === 'athletics' || x === 'acrobatics');
  const best = opts.slice().sort((a, b) => (sk[b] || 0) - (sk[a] || 0))[0];
  const el = document.createElement('div');
  el.className = 'dnSaveP';
  el.innerHTML = `<h3>${esc(m.why || 'A contest')}</h3><p>Resist with a check: the higher total wins (a tie goes to you).</p><div class="row">${opts.map((x) => `<button type="button" data-k="${x}" class="${x === best ? 'primary' : ''}">${x === 'athletics' ? 'Athletics' : 'Acrobatics'} ${(sk[x] || 0) >= 0 ? '+' : ''}${sk[x] || 0}</button>`).join('')}</div>`;
  el.style.top = 'calc((var(--hudTop,12px) + 120px) * var(--ui,1))';
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-k]');
    if (!b) return;
    el.remove();
    const k = b.dataset.k;
    const req = withMods(me, { dice: [20], bonus: sk[k] ? [{ v: sk[k], k: k === 'athletics' ? 'Athletics' : 'Acrobatics' }] : [], label: `${m.why || 'Contest'}: ${k === 'athletics' ? 'Athletics' : 'Acrobatics'}`.slice(0, 80), sid: m.sid }, 'check', k === 'athletics' ? 'str' : 'dex');
    const live = await loadLive();
    live.playerRoll(req);
  });
  dock(el);
  setTimeout(() => el.isConnected && el.remove(), 60000);
}

// ---- reactions offered at their moment (the DM table sends `prompt`; an opportunity attack sends `oa`)
const melee = (A) => A.tiles.a.find((x) => x.atk && !x.ranged && x.hit !== null && x.hit !== undefined) || A.tiles.a.find((x) => x.atk);
/** An attack with the reaction against a creature (opportunity attack, Riposte, Sentinel, Commander's Strike). */
export function reactAttack(targetId, { label = '', die = 0, cost = null, manName = '', nm: name = '' } = {}) {
  const A = BAR.actor();
  // the creature may be out of this player's sight (a dark room): the DM table still knows it by its id
  const tgt = TABLE.tokById(targetId) || (targetId ? { id: targetId, nm: name || 'A creature' } : null);
  if (!A || !tgt) return false;
  const w = A.kind === 'mon' ? A.tiles.r.find((x) => x.id === 'opportunity' && x.hit !== null) || melee(A) : melee(A);
  if (!w) return false;
  if (cost) spend(A, { cost, free: 1 }, 'r');
  act(A, { ...w, atk: 0 }, 'r', { t: tgt, adv: 0 }, { label: `${w.n}: ${label || 'reaction attack'} vs ${nm(tgt)}`, die, manName });
  return true;
}
const T = (m, who, die) => ({
  riposte: [`${who} missed you`, `Riposte? Attack it with your reaction and add ${die} to the damage (1 superiority die).`, 'Riposte'],
  sentinel: [`${who} attacked someone else`, `Sentinel: attack ${who} with your reaction?`, 'Attack'],
  commander: [`${who}: Commander’s Strike`, `Make an attack with your reaction (+${die} damage).`, 'Attack'],
  parry: [`${who} hit you in melee`, `Parry? Reduce the damage by ${die} + your Dexterity (1 superiority die).`, 'Parry'],
  shield: [`${who} hit you`, `Shield? +5 AC until your next turn (a 1st-level slot and your reaction)${m.n ? ` — the ${m.n} would then miss` : ''}.`, 'Cast Shield'],
  uncanny: [`${who} hit you`, `Uncanny Dodge? Halve the damage (${m.n}) with your reaction.`, 'Halve it'],
  deflect: [`${who}’s ranged attack hit you`, 'Deflect Missiles? Reduce the damage by 1d10 + your Dexterity + monk level (your reaction).', 'Deflect'],
  shove: [`You won the shove against ${who}`, 'Knock it prone, or push it 5 ft away?', 'Knock prone'],
}[m.kind]);
export function prompt(m) {
  if (m.kind === 'toll') return void (B.toll = { sid: m.id, d: m.d === 12 ? 12 : 8 }); // TM1.0.5: Toll the Dead's die
  const A = BAR.actor();
  if (!A || !A.c) return;
  let el = document.getElementById('dnPrompt');
  if (!el) {
    el = document.createElement('div');
    el.id = 'dnPrompt';
    el.className = 'dnSaveP';
    dock(el);
  }
  dock(el);
  const who = esc(m.nm || 'A creature');
  const die = m.d ? `d${m.d}` : 'the die';
  const W = T(m, who, die);
  if (!W) return;
  el.innerHTML = `<h3>${W[0]}</h3><p>${W[1]}</p><div class="row"><button type="button" class="primary" data-p="1">${W[2]}</button>${m.kind === 'shove' ? '<button type="button" data-p="2">Push 5 ft</button>' : '<button type="button" data-p="0">No</button>'}</div>`;
  el.style.top = 'calc((var(--hudTop,12px) + 120px) * var(--ui,1))';
  el.hidden = false;
  clearTimeout(el.t);
  el.t = setTimeout(() => (el.hidden = true), 15000);
  el.onclick = (e) => {
    const b = e.target.closest('[data-p]');
    if (!b) return;
    el.hidden = true;
    if (m.kind === 'shove') return toDm({ t: 'act', k: 'push', to: m.id, n: b.dataset.p === '2' ? 1 : 0, c: b.dataset.p === '2' ? 'push' : 'prone' });
    if (b.dataset.p !== '1') return;
    if (m.kind === 'parry') {
      const t = A.tiles.r.find((x) => x.man === 'parry');
      if (t) act(A, t, 'r', null);
      return;
    }
    if (m.kind === 'shield') {
      const free = A.c && slotsLeft(A.c, A.st.sh).find((s) => s.used < s.n);
      spend(A, { cost: free ? { slot: 1 } : null }, 'r');
      cond(A, A.t, 'shielded', 1);
      toDm({ t: 'act', k: 'use', txt: 'cast Shield (+5 AC)', tab: 'r', c: 'dodge' });
      return;
    }
    if (m.kind === 'uncanny') {
      spend(A, {}, 'r');
      heal(A, A.t, Math.ceil((m.n || 0) / 2), { spell: 'Uncanny Dodge' }); // half the damage comes back off
      toDm({ t: 'act', k: 'use', txt: 'used Uncanny Dodge (half damage)', tab: 'r', c: 'dodge' });
      return;
    }
    if (m.kind === 'deflect') {
      const t = A.tiles.r.find((x) => x.id === 'deflect');
      const red = t && t.reduce ? t.reduce : { dice: [10], bonus: 0 };
      spend(A, {}, 'r');
      roll(A, { dice: red.dice, bonus: red.bonus ? [{ v: red.bonus, k: 'Dex + level' }] : [], label: 'Deflect Missiles' }).then((r) => r && heal(A, A.t, Math.min(m.n || r.total, r.total), { spell: 'Deflect Missiles', rid: r.id }));
      return;
    }
    if (m.kind === 'commander') {
      // pick the target: Commander's Strike lets you attack anything in reach
      const w = melee(A);
      if (!w) return;
      startAim({ from: A.t, tile: w, colour: KINDS.atk.c, title: 'Commander’s Strike', isFoe: isFoe(A), mods: (target, ft) => attackMods(withNear(A.t), target, w, ft), label: () => '',
        pick: (p) => {
          act(A, { ...w, atk: 0 }, 'r', p, { label: `${w.n}: Commander’s Strike vs ${nm(p.t)}`, die: m.d || 8 });
        }, cancel: () => {} });
      return;
    }
    reactAttack(m.id, { label: m.kind === 'riposte' ? 'Riposte' : 'Sentinel', die: m.kind === 'riposte' ? m.d || 8 : 0, cost: m.kind === 'riposte' ? { sup: 1 } : null, nm: m.nm });
  };
}
/** An enemy is leaving this player's reach: an opportunity attack (the DM decides the hit, as for any attack). */
export function opportunity(m) {
  const me = BAR.actor();
  if (me && me.t) oaShow(me.t.id, true); // TM1.0.5 (item 21): this player's reach while they aim the attack
  return reactAttack(m.id, { label: 'opportunity attack', nm: m.nm });
}
void B;
