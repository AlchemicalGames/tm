// @ts-check
// the Action bar's reactions offered at their moment (the DM table sends `prompt`: Riposte, Sentinel, Parry,
// Commander's Strike; an enemy leaving your reach sends `oa`) and a player's saving-throw pop-up. Attacks go through the
// bar (bar-flow.js), so the DM decides the hit and Roll damage follows his verdict.
// saves add Bless / Bane dice and take advantage from Dodge, Haste or Rage (item 13); a contest asks which
// skill to use (item 18); Shield, Uncanny Dodge and Deflect Missiles are offered when they apply, and a shove's winner
// picks prone or a 5-ft push.
import { loadLive, dock } from '../play/index.js';
import { game, net, ui } from '../table-api.js';
import { attackMods, canPay, KINDS, actionSlot } from '../../rules/actions.js';
import { ABILITY_NAMES, slotsLeft, deathSave } from '../../rules/character.js';
import { d20Of } from '../../rules/dice.js';
import { startAim } from './aim.js';
import { B, BAR, DM, ORD, nm } from './bar-state.js';
import { act, withMods, isFoe, withNear, spend, cond, heal, roll, patch, showNext } from './bar-flow.js';
import { oaShow } from './drag-warn.js';
import { esc } from '../../ui/html.js';

// the DM table answering for a party member with no screen carries the message out itself
const toDm = (m, who = null) => (B.role === 'dm' ? DM.fromPlayer && DM.fromPlayer({ tok: (who || (BAR.actor() || {}).t || {}).id }, m) : net.rpSend(m));

// ---- a player's save prompt (the DM table asked: a spell or a monster's attack hit them)
const prompts = new Map();
export function savePrompt(m, sheet) {
  if (prompts.has(m.sid)) return;
  const el = document.createElement('div');
  el.className = 'dnSaveP';
  const A = ABILITY_NAMES[m.a];
  const me = BAR.actor ? BAR.actor() : null;
  const edge = m.dis ? { edge: { plus: [], minus: ['Heightened Spell'] } } : {};
  const extra = me ? withMods(me, { dice: [20], bonus: [], label: '', ...edge, about: m.ab || '' }, 'save', m.a) : null;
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
    const c = me && me.c; // with what their items do to their scores
    const v = c ? c.sv[m.a] || 0 : 0;
    let req = { dice: [20], bonus: v ? [{ v, k: 'Save' }] : [], label: `${A} save (${m.why})`.slice(0, 80), sid: m.sid };
    if (me) req = withMods(me, { ...req, ...edge, about: m.ab || '' }, 'save', m.a);
    if (b.dataset.s === '2' && me) {
      req.dice = [...req.dice, me.t.bi || 6];
      cond(me, me.t, 'inspired', 0);
    }
    const live = await loadLive();
    live.playerRoll(req);
  });
  dock(el);
  prompts.set(m.sid, el);
  const k = [...prompts.values()].indexOf(el);
  el.style.top = `calc((var(--hudTop,12px) + 120px + ${k * 120}px) * var(--ui,1))`;
}
export function saveEnd(m) {
  const el = prompts.get(m.sid);
  if (el) el.remove();
  prompts.delete(m.sid);
}
/** your side of a contest — Athletics or Acrobatics (the better one is picked first). */
export function contestPrompt(m) {
  const me = BAR.actor ? BAR.actor() : null;
  if (!me || !me.c) return;
  const sk = me.c.sk || {};
  const opts = (m.opts || ['athletics', 'acrobatics']).filter((x) => x === 'athletics' || x === 'acrobatics');
  const best = opts.slice().sort((a, b) => (sk[b] || 0) - (sk[a] || 0))[0];
  if ([...document.querySelectorAll('.dnSaveP')].some((x) => x.dataset.sid === String(m.sid))) return; // sent again on a reconnect
  const el = document.createElement('div');
  el.className = 'dnSaveP';
  el.dataset.sid = String(m.sid);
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
  dock(el); // it stays until answered (the dock nudges)
}

// ---- reactions offered at their moment (the DM table sends `prompt`; an opportunity attack sends `oa`)
const melee = (A) => A.aslots.a.find((x) => x.atk && !x.ranged && x.hit !== null && x.hit !== undefined) || A.aslots.a.find((x) => x.atk);
/** An attack with the reaction against a creature (opportunity attack, Riposte, Sentinel, Commander's Strike). */
export function reactAttack(targetId, { label = '', die = 0, cost = null, manName = '', nm: name = '' } = {}) {
  const A = BAR.actor();
  // the creature may be out of this player's sight (a dark room): the DM table still knows it by its id
  const tgt = game.tokById(targetId) || (targetId ? { id: targetId, nm: name || 'A creature' } : null);
  if (!A || !tgt) return false;
  const w = A.kind === 'mon' ? A.aslots.r.find((x) => x.id === 'opportunity' && x.hit !== null) || melee(A) : melee(A);
  if (!w) return false;
  if (cost) spend(A, { cost, free: 1 }, 'r');
  act(A, { ...w, atk: 0, ...(/^opportunity/.test(label) ? { oa: 1 } : {}) }, 'r', { t: tgt, adv: 0 }, { label: `${w.n}: ${label || 'reaction attack'} vs ${nm(tgt)}`, die, manName });
  return true;
}
const T = (m, who, die) => ({
  // a reaction slot offered at its moment (its trigger block): an attack, a damage reduction or anything else
  strike: [`${who}${MOMENT[m.on] || ''}`, `${esc(m.sn || 'Reaction')}? Attack ${who} with your reaction${m.d ? ` (+d${m.d} damage, 1 superiority die)` : ''}.`, 'Attack'],
  reduce: [`${who} hit you`, `${esc(m.sn || 'Reaction')}? Reduce the damage by ${m.d ? 'd' + m.d : 'the roll'} (your reaction).`, esc(m.sn || 'Use it')],
  slot: [`${who}${MOMENT[m.on] || ''}`, `Use ${esc(m.sn || 'your reaction')}?`, 'Use it'],
  commander: [`${who}: Commander’s Strike`, `Make an attack with your reaction (+${die} damage).`, 'Attack'],
  shield: m.on === 'missiles' ? [`${who}: magic missiles`, 'Shield? No damage from them, and +5 AC until your next turn (a 1st-level slot and your reaction).', 'Cast Shield'] : [`${who} hit you`, `Shield? +5 AC until your next turn (a 1st-level slot and your reaction)${m.n ? ` — the ${m.n} would then miss` : ''}.`, 'Cast Shield'],
  uncanny: [`${who} hit you`, `Uncanny Dodge? Halve the damage (${m.n}) with your reaction.`, 'Halve it'],
  deflect: [`${who}’s ranged attack hit you`, 'Deflect Missiles? Reduce the damage by 1d10 + your Dexterity + monk level (your reaction).', 'Deflect'],
  shove: [`You won the shove against ${who}`, 'Knock it prone, or push it 5 ft away?', 'Knock prone'],
  drag: [`You’re holding ${who}`, `You moved: drag it along${m.n ? ' (it is small enough: full speed)' : ' (half speed)'}, or let go?`, `Drag ${who}`],
  counter: [`${who} is casting a spell`, `${esc(m.sn || 'Counterspell')}? A slot lower than the spell takes a check (your reaction).`, 'Counter it'],
  death: ['You’re down: your turn', 'Roll a death save: 10 or more is a success, a natural 20 brings you back with 1 HP, a 1 counts as two failures.', 'Roll death save'],
}[m.kind]);
const MOMENT = { missed: ' missed you', hit: ' hit you', attacked: ' is attacking you', 'ally attacked': ' attacked someone else', damaged: ' hurt you', 'enters reach': ' came into your reach' };
/** a death save — rolled like any roll; the marks go on the sheet; a natural 20 is back up with 1 HP. */
export async function deathRoll(A) {
  if (!A || A.kind !== 'pc') return;
  const r = await roll(A, withMods(A, { dice: [20], bonus: [], label: (actionSlot('death') || { n: 'Death save' }).n }, 'save', 'death')); // its slot
  if (!r) return;
  if (r.mask) return void ui.toast('Death save rolled. The DM sees how it went.'); // secret; the DM table marks it
  const out = deathSave(A.st.sh.ds, d20Of(r), r.total);
  patch(A, (sh) => {
    sh.ds = out.ds;
  });
  if (out.outcome === 'up') heal(A, A.t, 1, { spell: 'a natural 20' });
  const words = { up: 'A natural 20: back up with 1 HP!', stable: 'Three successes: stable.', dead: 'Three failures. The DM decides what happens now.' }[out.outcome];
  if (words) ui.toast(`${A.t.nm || 'They'}: ${words}`, true);
}
export function prompt(m) {
  if (m.kind === 'toll') return void (B.toll = { sid: m.id, d: m.d === 12 ? 12 : 8 }); // Toll the Dead's die
  const A = BAR.actor();
  const toDmAs = (x) => toDm(x, A && A.t); // on the DM table (a party member with no screen) it's carried out here
  if (!A || !A.c) return;
  // one box per reaction, so Parry and Uncanny Dodge for the same hit can both show; none times out
  const key = (m.kind || '') + ':' + (m.id || '') + ':' + (m.rid || '');
  let el = [...document.querySelectorAll('.dnPrompt')].find((x) => x.dataset.k === key);
  if (!el) {
    el = document.createElement('div');
    el.className = 'dnSaveP dnPrompt';
    el.dataset.k = key;
  }
  dock(el);
  const who = esc(m.nm || 'A creature');
  const die = m.d ? `d${m.d}` : 'the die';
  const W = T(m, who, die);
  if (!W) return;
  if (m.kind === 'counter') { // with which slot
    const lv = [...new Set(slotsLeft(A.c, A.st.sh).filter((s) => s.lvl >= (m.n || 3) && s.used < s.n).map((s) => s.lvl))];
    if (!lv.length) return void el.remove();
    el.innerHTML = `<h3>${m.for ? esc(m.for) + ' · ' : ''}${W[0]}</h3><p>${W[1]}</p><div class="row">${lv.map((L, i) => `<button type="button" class="${i ? '' : 'primary'}" data-lv="${L}" title="Use a slot of level ${L}">${ORD[L]}-level slot</button>`).join('')}<button type="button" data-lv="0">No</button></div>`;
    el.onclick = (e) => {
      const b = e.target.closest('[data-lv]');
      if (!b) return;
      el.remove();
      const L = +b.dataset.lv;
      if (L) spend(A, { cost: { slot: m.n || 3 } }, 'r', L);
      toDmAs({ t: 'act', k: 'react', c: 'counter', rid: m.rid, ...(L ? { on: 1, n: L } : {}) });
    };
    return;
  }
  el.innerHTML = `<h3>${m.for ? esc(m.for) + ' · ' : ''}${W[0]}</h3><p>${W[1]}</p><div class="row"><button type="button" class="primary" data-p="1">${W[2]}</button>${m.kind === 'shove' ? '<button type="button" data-p="2">Push 5 ft</button>' : m.kind === 'drag' ? '<button type="button" data-p="2">Let go</button>' : m.kind === 'death' ? '' : '<button type="button" data-p="0">No</button>'}</div>`;
  el.hidden = false;
  el.onclick = (e) => {
    const b = e.target.closest('[data-p]');
    if (!b) return;
    el.remove();
    if (m.kind === 'drag') return toDmAs({ t: 'act', k: 'letgo', to: m.id, n: b.dataset.p === '2' ? 1 : 0 });
    if (m.kind === 'shove') return toDmAs({ t: 'act', k: 'push', to: m.id, n: b.dataset.p === '2' ? 1 : 0, c: b.dataset.p === '2' ? 'push' : 'prone' });
    // the DM answering for a party member with no screen acts as them from here
    if (B.role === 'dm' && A.t.id !== B.actAs && BAR.actAs) BAR.actAs(A.t.id);
    // an offer made while the DM decides tells him the answer (his suggestion waits for it)
    const answer = (on, n = 0) => m.rid && toDmAs({ t: 'act', k: 'react', c: m.kind, rid: m.rid, ...(on ? { on: 1 } : {}), ...(n ? { n } : {}) });
    if (b.dataset.p !== '1') return void answer(false);
    // the reaction is gone: other offers for the same moment go away
    for (const o of document.querySelectorAll('.dnPrompt')) if (m.rid && o.dataset.k.endsWith(':' + m.rid)) o.remove();
    if (m.kind === 'death') return void deathRoll(A);
    // the slot itself (by id): Parry rolls its reduction and gives the damage back; anything else is used as
    // from the bar (its cost, its note to the DM)
    if (m.kind === 'reduce' || m.kind === 'slot') {
      const t = A.aslots.r.find((x) => x.id === m.sid);
      if (t) act(A, t, 'r', m.kind === 'slot' && m.id && game.tokById(m.id) ? { t: game.tokById(m.id) } : null);
      return;
    }
    if (m.kind === 'shield') {
      const free = A.c && slotsLeft(A.c, A.st.sh).find((s) => s.used < s.n);
      spend(A, { cost: free ? { slot: 1 } : null }, 'r');
      cond(A, A.t, 'shielded', 1);
      toDmAs({ t: 'act', k: 'use', txt: 'Shield (+5 AC)', tab: 'r', c: 'dodge' });
      answer(true);
      return;
    }
    if (m.kind === 'uncanny') {
      spend(A, {}, 'r');
      // before the damage lands, the DM's pop-up halves it (no "regained" heal; temporary HP as normal)
      if (!m.rid) heal(A, A.t, Math.ceil((m.n || 0) / 2), { spell: 'Uncanny Dodge' });
      toDmAs({ t: 'act', k: 'use', txt: 'Uncanny Dodge (half damage)', tab: 'r', c: 'dodge' });
      answer(true);
      return;
    }
    if (m.kind === 'deflect') {
      const t = A.aslots.r.find((x) => x.id === 'deflect');
      const red = t && t.reduce ? t.reduce : { dice: [10], bonus: 0 };
      spend(A, {}, 'r');
      roll(A, { dice: red.dice, bonus: red.bonus ? [{ v: red.bonus, k: 'Dex + level' }] : [], label: 'Deflect Missiles' }).then((r) => {
        if (!r) return;
        if (m.rid) answer(true, Math.min(999, r.total)); // taken off before the damage lands
        else heal(A, A.t, Math.min(m.n || r.total, r.total), { spell: 'Deflect Missiles', rid: r.id });
      });
      return;
    }
    if (m.kind === 'commander') {
      // pick the target: Commander's Strike lets you attack anything in reach
      const w = melee(A);
      if (!w) return;
      startAim({ from: A.t, aslot: w, colour: KINDS.atk.c, title: 'Commander’s Strike', isFoe: isFoe(A), mods: (target, ft) => attackMods(withNear(A.t), target, w, ft), label: () => '',
        pick: (p) => {
          act(A, { ...w, atk: 0 }, 'r', p, { label: `${w.n}: Commander’s Strike vs ${nm(p.t)}`, die: m.d || 8 });
        }, cancel: () => {} });
      return;
    }
    const t = m.kind === 'strike' && A.aslots.r.find((x) => x.id === m.sid);
    reactAttack(m.id, { label: (t && t.n) || m.sn || 'Reaction', die: m.d || 0, cost: (t && t.cost) || null, nm: m.nm });
  };
}
/** An enemy is leaving this player's reach: an opportunity attack (the DM decides the hit, as for any attack). */
export function opportunity(m) {
  const me = BAR.actor();
  if (me && me.t) oaShow(me.t.id, true); // this player's reach while they aim the attack
  return reactAttack(m.id, { label: 'opportunity attack', nm: m.nm });
}
/** The same moment with a spell in the attack's place (War Caster): which one? Any that takes an action and targets one creature. */
export function opportunitySpell(m) {
  const A = BAR.actor();
  if (!A || !A.aslots) return false;
  const tgt = game.tokById(m.id) || { id: m.id, nm: m.nm || 'A creature' };
  const L = A.aslots.a.filter((t) => t.k === 'spell' && t.aim === 'foe' && !t.area && !t.again && canPay(t, BAR.payInfo(A)).ok).slice(0, 12);
  if (!L.length) return false;
  oaShow(A.t.id, true);
  const el = showNext(A, `A spell at ${esc(nm(tgt))}:`, [...L.map((t, i) => [esc(t.n), i === 0, () => act(A, t, 'r', { t: tgt, adv: 0 }, { slot: t.cost ? canPay(t, BAR.payInfo(A)).lvl || t.lv : 0 })]), ['Cancel', false, () => {}]]);
  el.dataset.stay = '1'; // the DM may go on to the next turn meanwhile
  return true;
}
void B;
