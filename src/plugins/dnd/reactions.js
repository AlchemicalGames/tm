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
import { chosen } from '../../rules/blocks/choice.js';
import { act, withMods, isFoe, withNear, spend, cond, heal, roll, patch, showNext } from './bar-flow.js';
import { unequippedWeapons } from '../../rules/gear.js';
import { attacksReaching, reachOfCharacter } from '../../rules/combat/opportunity.js';
import { CLS } from '../../rules/blocks/cls.js';
import { oaShow, oaClear } from './drag-warn.js';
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
/** The DM table: this one is over (or, with `ok`, whether a "yes" to it still counted). '*': every open box goes. */
export function saveEnd(m) {
  const all = m.sid === '*';
  for (const [sid, el] of all ? [...prompts] : [[m.sid, prompts.get(m.sid)]]) {
    if (el) el.remove();
    prompts.delete(sid);
  }
  for (const el of document.querySelectorAll('.dnSaveP,.oaB')) if (all || el.dataset.pid === m.sid || el.dataset.sid === m.sid) gone(el);
  for (const [sid, w] of all ? [...EARLY] : [[m.sid, EARLY.get(m.sid)]]) clearTimeout(w), EARLY.delete(sid);
  if (all) CLAIMS.clear();
  const then = ASKED.get(m.sid);
  ASKED.delete(m.sid);
  if (then) return then(m);
  const c = CLAIMS.get(m.sid);
  if (!c) return;
  CLAIMS.delete(m.sid);
  clearTimeout(c.timer);
  if (m.ok) c.go();
  else late();
}
// an offer sent again to a page that has just been reloaded can arrive before its sheet: it waits for it
/** @type {Map<string, any>} */
const EARLY = new Map();
function soon(m, show, tries) {
  if (tries < 40 && B.role === 'player') EARLY.set(m.pid || m.id, setTimeout(() => (EARLY.delete(m.pid || m.id), show(m, tries + 1)), 400));
}
function gone(el) {
  if (el.classList.contains('oaB')) oaClose(el);
  else el.remove();
}
// ---- a "yes" to an offer: the DM table says first whether it still counts, and only then is anything spent
/** Questions of this page the DM answers by hand (what is in that square?): id → what to do with the answer. @type {Map<string, (m: any) => void>} */
const ASKED = new Map();
export const answerTo = (/** @type {string} */ sid, /** @type {(m: any) => void} */ then) => void ASKED.set(sid, then);
/** @type {Map<string, { go: () => void, timer: any }>} */
const CLAIMS = new Map();
const late = () => ui.toast('Too late for that: nothing was spent.', true);
/** `go` once the table says yes to this offer (at once for one it doesn't keep). `who`: the DM answers for them. */
function claim(m, who, go) {
  if (!m.pid) return go();
  if (B.role === 'dm') return DM.take && DM.take(who, m.pid) ? go() : late();
  const timer = setTimeout(() => {
    if (CLAIMS.delete(m.pid)) ui.toast('The DM’s table didn’t answer: nothing was spent.', true);
  }, 6000);
  CLAIMS.set(m.pid, { go, timer });
  net.rpSend({ t: 'act', k: 'react', c: 'take', rid: m.pid, on: 1 });
}
function decline(m, who) {
  if (!m.pid) return;
  if (B.role === 'dm') DM.take && DM.take(who, m.pid, false);
  else net.rpSend({ t: 'act', k: 'react', c: 'take', rid: m.pid });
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
/** The melee attacks an actor could make now against something this far away (ft), its first choice first. */
export const reaching = (A, ft = 5) => attacksReaching(A.aslots.a, ft, A.kind === 'pc' && A.c ? unequippedWeapons(A.c, A.st.sh) : null);
const far = (A) => (A.kind === 'pc' && A.c ? reachOfCharacter(A.c, A.st.sh) : 5);
const melee = (A) => reaching(A)[0] || A.aslots.a.find((x) => x.atk);
/** An attack with the reaction against a creature (opportunity attack, Riposte, Sentinel, Commander's Strike). */
export function reactAttack(targetId, { label = '', die = 0, cost = null, manName = '', nm: name = '', w: with_ = '', ft = 5, adv = 0 } = {}) {
  const A = BAR.actor();
  // the creature may be out of this player's sight (a dark room): the DM table still knows it by its id
  const tgt = game.tokById(targetId) || (targetId ? { id: targetId, nm: name || 'A creature' } : null);
  if (!A || !tgt) return false;
  const w = (with_ && A.aslots.a.find((x) => x.id === with_)) || reaching(A)[0] || reaching(A, far(A))[0] || A.aslots.r.find((x) => A.kind === 'mon' && x.id === 'opportunity') || melee(A);
  if (!w) return false;
  if (cost) spend(A, { cost, free: 1 }, 'r');
  act(A, { ...w, atk: 0, ...(/^opportunity/.test(label) ? { oa: 1 } : {}) }, 'r', { t: tgt, adv, ...(adv ? { forced: 1 } : {}), ft }, { label: `${w.n}: ${label || 'reaction attack'} vs ${nm(tgt)}`, die, manName });
  return true;
}
const T = (m, who, die) => ({
  // a reaction slot offered at its moment (its trigger block): an attack, a damage reduction or anything else
  strike: [moment(m, who), `${esc(m.sn || 'Reaction')}? Attack ${who} with your reaction${m.d ? ` (+d${m.d} damage, 1 superiority die)` : ''}.`, 'Attack'],
  reduce: [moment(m, who), `${esc(m.sn || 'Reaction')}? Reduce the damage${m.tn ? ` to ${esc(m.tn)}` : ''} by ${m.d ? 'd' + m.d : 'the roll'} (your reaction).`, esc(m.sn || 'Use it')],
  slot: [moment(m, who), `Use ${esc(m.sn || 'your reaction')}?${m.ty ? ` (${esc(m.ty.replace(/,/g, ', '))} damage)` : ''}${m.free ? '' : ' It takes your reaction.'}`, 'Use it'],
  commander: [`${who}: Commander’s Strike`, `Make an attack with your reaction (+${die} damage).`, 'Attack'],
  shield: m.on === 'missiles' ? [`${who}: magic missiles`, `Shield? No damage from them, and +5 AC until your next turn (${m.pays} and your reaction).`, 'Cast Shield'] : [`${who} hit you`, `Shield? +5 AC until your next turn (${m.pays} and your reaction)${m.stops ? ' — it would then miss' : ''}.`, 'Cast Shield'],
  uncanny: [`${who} hit you`, `Uncanny Dodge? Halve the damage (${m.n}) with your reaction.`, 'Halve it'],
  deflect: [`${who}’s ranged attack hit you`, 'Deflect Missiles? Reduce the damage by 1d10 + your Dexterity + monk level (your reaction).', 'Deflect'],
  shove: [`You won the shove against ${who}`, 'Knock it prone, or push it 5 ft away?', 'Knock prone'],
  drag: [`You’re holding ${who}`, `You moved: drag it along${m.n ? ' (it is small enough: full speed)' : ' (half speed)'}, or let go?`, `Drag ${who}`],
  counter: [`${who} is casting a spell`, `${esc(m.sn || 'Counterspell')}? A slot lower than the spell takes a check (your reaction).`, 'Counter it'],
  death: ['You’re down: your turn', 'Roll a death save: 10 or more is a success, a natural 20 brings you back with 1 HP, a 1 counts as two failures.', 'Roll death save'],
}[m.kind]);
/** What happened, for the box's heading: to you, or to a friend (`tn`). */
function moment(m, who) {
  if (m.on === 'drops') return 'You dropped to 0 hit points';
  const words = m.tn ? { attacked: ' is attacking ', hit: ' hit ', 'ally attacked': ' attacked ' }[m.on] || ' hurt ' : '';
  return `${who}${words ? words + esc(m.tn) : MOMENT[m.on] || ''}`;
}
const MOMENT = { dies: ' died', 'spell cast': ' is casting a spell', missed: ' missed you', hit: ' hit you', attacked: ' is attacking you', 'ally attacked': ' attacked someone else', damaged: ' hurt you', 'enters reach': ' came into your reach' };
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
export function prompt(m, tries = 0) {
  if (m.kind === 'toll') return void (B.toll = { sid: m.id, d: m.d === 12 ? 12 : 8 }); // Toll the Dead's die
  const A = BAR.actor();
  const toDmAs = (x) => toDm(x, A && A.t); // on the DM table (a party member with no screen) it's carried out here
  if (!A || !A.c) return soon(m, prompt, tries);
  if (B.role === 'player' && m.sid && tries < 20 && !slotOf(A, m.sid)) return soon(m, prompt, tries); // a page just opened: its class's reactions are still loading
  // one box per reaction, so Parry and Uncanny Dodge for the same hit can both show; none times out
  const key = [m.kind, m.id, m.sid, m.to, m.rid].map((x) => x || '').join(':');
  let el = [...document.querySelectorAll('.dnPrompt')].find((x) => x.dataset.k === key);
  if (!el) {
    el = document.createElement('div');
    el.className = 'dnSaveP dnPrompt';
    el.dataset.k = key;
  }
  if (m.pid) el.dataset.pid = m.pid;
  dock(el);
  const who = esc(m.nm || 'A creature');
  const die = m.d ? `d${m.d}` : 'the die';
  const shield = m.kind === 'shield' ? shieldOf(A) : null;
  const W = T({ ...m, pays: shield && shield.say }, who, die);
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
      const tell = (n) => toDmAs({ t: 'act', k: 'react', c: 'counter', rid: m.rid, ...(n ? { on: 1, n } : {}) });
      if (!L) return decline(m, A.t), tell(0);
      claim(m, A.t, () => {
        spend(A, { cost: { slot: m.n || 3 } }, 'r', L);
        tell(L);
      });
    };
    return;
  }
  el.innerHTML = `<h3>${m.for ? esc(m.for) + ' · ' : ''}${W[0]}</h3><p>${W[1]}</p><div class="row"><button type="button" class="primary" data-p="1">${W[2]}</button>${m.kind === 'shove' ? '<button type="button" data-p="2">Push 5 ft</button>' : m.kind === 'drag' ? '<button type="button" data-p="2">Let go</button>' : m.kind === 'death' ? '' : '<button type="button" data-p="0">No</button>'}</div>`;
  // a spell more than one of whose slot levels is free: picked here, before anything is answered
  const mine = m.sid ? slotOf(A, m.sid) : null;
  const levels = mine && mine.k === 'spell' && mine.cost && mine.info && mine.info.up ? [...new Set(slotsLeft(A.c, A.st.sh).filter((s) => s.lvl >= (mine.cost.slot || 1) && s.used < s.n).map((s) => s.lvl))] : [];
  if (levels.length > 1) el.querySelector('[data-p="1"]').outerHTML = levels.map((L, i) => `<button type="button" class="${i ? '' : 'primary'}" data-p="1" data-lv="${L}">${ORD[L]}-level slot</button>`).join('');
  let slot = 0;
  el.hidden = false;
  el.onclick = (e) => {
    const b = e.target.closest('[data-p]');
    if (!b) return;
    slot = +b.dataset.lv || levels[0] || 0;
    el.remove();
    if (m.kind === 'drag' || m.kind === 'shove') decline(m, A.t); // answered, whichever it is
    if (m.kind === 'drag') return toDmAs({ t: 'act', k: 'letgo', to: m.id, n: b.dataset.p === '2' ? 1 : 0 });
    if (m.kind === 'shove') return toDmAs({ t: 'act', k: 'push', to: m.id, n: b.dataset.p === '2' ? 1 : 0, c: b.dataset.p === '2' ? 'push' : 'prone' });

    // an offer made while the DM decides tells him the answer (his suggestion waits for it)
    const answer = (on, n = 0) => m.rid && toDmAs({ t: 'act', k: 'react', c: m.kind, rid: m.rid, ...(on ? { on: 1 } : {}), ...(n ? { n } : {}) });
    if (b.dataset.p !== '1') return decline(m, A.t), void answer(false);
    claim(m, A.t, () => yes(answer));
  };
  const yes = (answer) => {
    // the DM answering for a party member with no screen acts as them until the turn passes
    if (B.role === 'dm' && A.t.id !== B.actAs && BAR.actAs) BAR.actAs(A.t.id, true);
    // the reaction is gone: other offers for the same moment go away
    for (const o of document.querySelectorAll('.dnPrompt')) if (m.rid && o.dataset.k.endsWith(':' + m.rid)) o.remove();
    if (m.kind === 'death') return void deathRoll(A);
    // the slot itself (by id): Parry rolls its reduction and gives the damage back; anything else is used as
    // from the bar (its cost, its note to the DM)
    if (m.kind === 'reduce' || m.kind === 'slot') {
      let t = slotOf(A, m.sid);
      if (!t) return void ui.toast(`${m.sn || 'That'} isn’t on the bar any more.`, true);
      // the damage's type is known: that is the choice (Absorb Elements)
      const pick = t.info && t.info.pick;
      const i = pick && m.ty ? pick.findIndex((o) => o.n.toLowerCase() === m.ty) : -1;
      if (i >= 0) t = { ...t, info: chosen(t.info, i) };
      // on whoever it helps: the friend that was hurt; else on whoever did it, whom this screen may not see
      const helps = m.kind === 'reduce' || t.aim === 'ally';
      const [id, name] = helps ? [m.to, m.tn] : t.aim === '' ? ['', ''] : [m.id, m.nm];
      const at = id && id !== A.t.id ? game.tokById(id) || { id, nm: name || 'A creature' } : helps && t.aim ? A.t : null;
      act(A, t, 'r', at ? { t: at } : null, { of: m.rid || '', most: m.n || 0, ...(slot || t.k !== 'spell' || !t.cost ? { slot } : { slot: canPay(t, BAR.payInfo(A)).lvl || t.lv }) });
      return;
    }
    if (m.kind === 'shield') {
      spend(A, shield.t || { cost: { slot: 1 } }, 'r'); // a free use first, then the lowest slot left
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
    const t = m.kind === 'strike' && slotOf(A, m.sid);
    reactAttack(m.id, { label: (t && t.n) || m.sn || 'Reaction', die: m.d || 0, cost: (t && t.cost) || null, nm: m.nm });
  };
}
/** The slot an offer names, on whichever tab it is (Relentless Endurance is no reaction). */
const slotOf = (A, id) => [].concat(...Object.values(A.aslots).filter(Array.isArray)).find((x) => String(x.id).slice(0, 40) === id) || null;
/** What Shield would take now: { t: its slot on the bar, say: "a 2nd-level slot" }. */
function shieldOf(A) {
  const t = A.aslots.r.find((x) => x.k === 'spell' && /^shield$/i.test(x.n)) || null;
  const max = (k) => (BAR.resRows ? BAR.resRows(A).find((r) => r.key === k) || {} : {}).max || 0;
  if (t && t.alt && Object.entries(t.alt).every(([k, n]) => (A.st.sh.rs[k] || 0) + n <= max(k))) return { t, say: 'its free use' };
  const s = slotsLeft(A.c, A.st.sh).find((x) => x.lvl > 0 && x.used < x.n);
  return { t, say: s ? `a ${ORD[s.lvl]}-level slot` : 'no spell slot left' };
}
// ---- an enemy is leaving this player's reach: one box for each, with the weapons that reach it
let oaEl = null;
function oaClose(b) {
  b.remove();
  oaClear(b.dataset.who);
  if (oaEl && !oaEl.firstElementChild) oaEl.hidden = true;
}
export function oaPrompt(m, tries = 0) {
  const A = BAR.actor();
  if (!A || !A.c) return soon(m, oaPrompt, tries);
  if (!oaEl) {
    oaEl = document.createElement('div');
    oaEl.id = 'dnOa';
    document.body.append(oaEl);
  }
  dock(oaEl);
  for (const b of oaEl.querySelectorAll('.oaB')) if (b.dataset.of === String(m.id)) b.remove();
  const L = reaching(A, m.ft || 5).slice(0, 6);
  const spell = CLS.read && CLS.read.oaSpell && CLS.read.oaSpell(A.c);
  const el = document.createElement('div');
  el.className = 'oaB';
  Object.assign(el.dataset, { of: String(m.id), pid: m.pid || '', who: A.t.id });
  el.innerHTML = `<h3>${esc(m.nm)} is leaving your reach</h3><div>Make an <span class="dnRule" data-rule="opportunity attack">opportunity attack</span>? It uses your reaction.</div>
<div class="row">${L.map((t, i) => `<button class="${i ? '' : 'primary'}" data-oa="1" data-w="${esc(t.id)}">${i ? '' : 'Attack with '}${esc(t.n)}</button>`).join('')}${spell ? `<button data-oa="2" title="${esc(spell)}: a spell that takes an action and targets only it">Cast a spell</button>` : ''}<button data-oa="0">Let it go</button></div>`;
  oaEl.append(el);
  oaEl.hidden = false; // no time limit; the dock nudges until answered
  oaShow(A.t.id);
  el.onclick = (e) => {
    const b = e.target.closest('[data-oa]');
    if (!b) return;
    oaClose(el);
    if (b.dataset.oa === '0') return decline(m, A.t);
    claim(m, A.t, () => {
      oaShow(A.t.id, true); // this player's reach while they pick or aim
      if (b.dataset.oa === '2') return void (opportunitySpell(m) || ui.toast('No spell ready that takes an action and targets one creature.', true));
      // through the Action bar, so the DM decides the hit and Roll damage follows his verdict
      if (!reactAttack(m.id, { label: 'opportunity attack', nm: m.nm, w: b.dataset.w, ft: m.ft || 5 })) ui.toast('No melee attack on your sheet to make it with.', true);
    });
  };
}
/** The same moment with a spell in the attack's place (War Caster): which one? Any that takes an action and targets one creature. */
function opportunitySpell(m) {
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
