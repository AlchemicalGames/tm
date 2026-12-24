// @ts-check
// What a monster's hit or failed save does besides its damage and first condition — the slot's other
// blocks (blocks/read.js monsterRules `on`, a rider's `fx`). The DM table only (dm-play.js hands it to the bar):
// - a condition, with an escape DC: grappled by the attacker (and restrained until the grapple ends), or a web's
//   restraint; Escape is a check against that DC (dm-acts.js contest)
// - damage each turn (a swallowed creature's acid, a stirge, a burning touch): a card at that turn, Roll or Ended
// - a push or pull (the balor's whip)
// - what a successful save does (a rider's `pass`): immune to it for a day, damage of its own, a push out of the way
// - healing by the damage dealt (a vampire's bite): once that damage has landed, of what really did
// - anything else (max HP, no healing, curses, swallowed…) is a note in the DM's log: rules help, the DM decides
// Escape DCs stay on the DM table, off the tokens (so off the players' screens).
import { game, board, ui, library } from '../table-api.js';
import { loadLive, whoOf, dock, PL } from '../play/index.js';
import { BLOCKS } from '../../rules/blocks/index.js';
import { diceList, diceText } from '../../rules/blocks/dice.js';
import { saveDamage, splitParts } from '../../rules/combat/outcome.js';
import { drainable, drained, immuneAfter, immuneNoMore, immuneNow, immuneTo } from '../../rules/mon-after.js';
import { factsOf, monOf } from './creature-facts.js';
import { slay } from './dm-cast.js';
import { esc } from '../../ui/html.js';

let api = null;
/** @type {Map<string, { dc: number, ends: Set<string> }>} token id → the escape DC of what holds it, and the conditions that end with it */
const ESC = new Map();
/** The escape DC holding a creature (dm-acts.js contest), or 0. */
export const escapeDc = (t) => (t && (ESC.get(t.id) || {}).dc) || 0;
/** Something with an escape DC took hold of it (a monster's grapple, Rope of Entanglement, a tattoo's tendrils): `cond` ends when it breaks free. */
export function heldBy(t, by, dc, cond) {
  if (!(t.cond || []).includes(cond)) return;
  const e = ESC.get(t.id);
  ESC.set(t.id, { dc, ends: new Set([...(e ? e.ends : []), cond]) });
  if (cond === 'grappled') t.gb = by.id;
  else if (cond === 'restrained') t.gres = 1; // until the grapple ends (or, with no grapple, until it escapes the web)
  game.tokChanged();
}
/** api: { setCond, push, damage, log, compel, healTok }. */
export const ridersStart = (a) => (api = a);

/** A monster's hit landed (after its damage roll, or at once when it does no damage). */
export const onHit = (A, t, tgt) => apply(A.t, t, tgt, t.on || []);
/** A failed save from a monster's rider: what it holds, and its other blocks (the conditions are the save round's own). */
export function onFail(by, t, tok, rider) {
  for (const c of (rider && rider.held) || []) heldBy(tok, by, rider.esc, c);
  apply(by, t, tok, (rider && rider.fx) || [], (rider && rider.cond) || '');
  // "a creature whose effect ends is immune": from when the condition goes
  const over = ((rider && rider.pass) || []).find((b) => b.b === 'immune' && b.over);
  if (over && rider.cond && (tok.cond || []).includes(rider.cond)) tok.imu = immuneAfter(tok.imu || [], foe(by), t.n, over, now(), rider.cond);
}
// ---- immune to it afterwards: kept on the target (`imu`, never sent to a screen)
const now = () => (PL.clock ? PL.clock.s : 0);
const foe = (by) => ({ id: by.id, mon: (monOf(by) || {}).n });
function immune(tok, by, t) {
  if (!tok.imu) return false;
  tok.imu = immuneNow(tok.imu, tok.cond || [], now());
  return immuneTo(tok.imu, foe(by), t.n, now());
}
/** Its failed save is rolled again or turned into a success: what waited for the effect to end is off. */
export function saveUndone(tok, from) {
  if (tok && tok.imu) tok.imu = immuneNoMore(tok.imu, from);
}
// ---- healing by the damage dealt
const DRAIN = new Map(); // a damage roll → { by, d, part, total }
/** A damage roll of an action that heals its monster (bar-flow.js damage). `again`: how far on a critical hit rolled its dice again. */
export function drains(roll, by, t, again) {
  DRAIN.set(roll.id, { by: by.id, d: t.drain, total: roll.total, part: drainable(t.parts || [], roll.res || [], t.drain.type, again) });
  if (DRAIN.size > 40) DRAIN.delete(DRAIN.keys().next().value);
}
/** Damage landed (hooks.landed): what its roll heals. */
export function onLanded(t, dmg, roll) {
  const x = roll && roll.id && DRAIN.get(roll.id);
  if (!x) return;
  DRAIN.delete(roll.id);
  heal(x.by, drained(x.part, x.total, dmg, x.d.half));
}
function heal(id, n) {
  const by = game.tokById(id);
  if (by && n > 0) api.healTok(by, n, by);
}
/**
 * What a monster's rider asks of a save round (dm-play.js startSave), for one target or everyone in its area. `at`: the
 * middle of an area that isn't round the monster, for what pushes out of it.
 */
export const riderSave = (by, t, R, at = null) => ({
  alone: !t.area && t.aim === 'foe',
  a: R.a, dc: R.dc, cond: R.cond, dur: !R.cond || R.cond === 'prone' ? 0 : R.cdur || R.dur || 0, till: R.ctill || '', dmg: R.dmg && R.dmg.length ? R.dmg : null, half: R.half,
  from: by.id, at0: R.at0 || '', repeat: R.rep || false, also: R.also || null, onFail: (R.fx && R.fx.length) || R.held || R.pass ? (tok) => onFail(by, t, tok, R) : null,
  onSave: R.pass ? onPass(by, t, R.pass, at) : null, immune: R.pass ? (tok) => immune(tok, by, t) : null,
  onDamage: R.drain ? (n) => heal(by.id, drained(n, n, n, R.drain.half)) : null,
});
/** What a successful save does; damage of its own is rolled once for everyone who saved. */
function onPass(by, t, pass, at) {
  let rolled = null;
  const parts = pass.filter((b) => b.b === 'damage').map((b) => ({ dice: diceList(b.dice) || [], bonus: b.bonus || 0, type: b.type || '' }));
  return async (tok) => {
    for (const b of pass) if (b.b === 'immune') tok.imu = immuneAfter(tok.imu || [], foe(by), t.n, b, now());
    apply(by, t, tok, pass.filter((b) => b.b !== 'damage' && b.b !== 'immune'), '', at);
    if (!parts.length) return;
    rolled ||= rollParts(by, t, parts, 'on a save');
    hurt(by, t, parts, await rolled, tok);
  };
}
async function rollParts(by, t, parts, say = '') {
  const dice = parts.flatMap((p) => p.dice);
  const bonus = parts.reduce((s, p) => s + p.bonus, 0);
  if (!dice.length) return { total: bonus, roll: null };
  const live = await loadLive();
  const roll = live.dm.dmRoll({ dice, bonus: bonus ? [{ v: bonus, k: parts[0].type || 'damage' }] : [], label: `${t.n}: damage${say ? ` ${say}` : ''}`.slice(0, 80), who: by.id, secret: true });
  return { total: roll ? roll.total : bonus, roll };
}
function hurt(by, t, parts, { total, roll }, tok) {
  const n = total > 0 ? saveDamage({ dmgTotal: total, parts: splitParts(parts, roll), type: parts[0].type }, factsOf(tok), false).n : 0;
  if (n > 0) api.damage(tok, n, { who: whoOf(by.id), label: t.n, types: parts.map((p) => p.type) });
}
/** An area action with no save (a psychic pulse): one damage roll for everyone in it, and what else it does to them. */
export async function areaHit(by, t, targets) {
  const parts = t.parts || [];
  const rolled = await rollParts(by, t, parts);
  for (const tok of targets) {
    hurt(by, t, parts, rolled, tok);
    apply(by, t, tok, t.on || []);
  }
}
const said = new Map(); // creature and action → when its notes were last shown
/** An action was used: what its slot tells the DM about it (once, not for each attack of a Multiattack). */
export function noteUse(A, t) {
  const k = A.t.id + t.id;
  if (Date.now() - (said.get(k) || 0) < 20000) return;
  said.set(k, Date.now());
  const txt = `${t.n}: ${t.notes.join(' ')}`;
  api.log(A.t, [[A.t.nm || 'Monster', 1], [' — ' + txt]], true);
  ui.toast(txt.slice(0, 300), true);
}

function apply(by, t, tgt, list, cond = '', at = null) {
  if (!tgt || !list.length) return;
  const notes = [];
  for (const b of list) {
    if (b.b === 'condition' && !b.self) {
      const landed = api.setCond(tgt, b.cond, 1, by, b.cond === 'prone' ? 0 : b.dur || 0, b.till || '');
      if (b.escape && landed) heldBy(tgt, by, b.escape, b.cond);
    } else if (b.b === 'noHeal') {
      if (b.until) notes.push(BLOCKS.noHeal.say(b)); // some healing still works
      else if (api.setCond(tgt, 'noheal', 1, by, b.dur || 0, b.till || '') && cond) tgt.nh = cond; // as long as the poison
    } else if (b.b === 'kill' && b.below) {
      if ((tgt.hp || 0) <= b.below) slay(tgt, by, t.n);
    } else if (b.b === 'ongoing') {
      const og = (tgt.og || []).filter((x) => !(x.by === by.id && x.n === t.n));
      og.push({ n: String(t.n).slice(0, 40), by: by.id, dice: b.dice || '', bonus: b.bonus || 0, type: b.type || '', w: b.when || 'start of its turn', ...(b.while ? { c: b.while } : {}), ...(b.once ? { once: 1 } : {}), ...(b.less ? { less: b.less } : {}), ...(b.forced ? { fm: 1 } : {}), ...(b.ends ? { ends: String(b.ends).slice(0, 60) } : {}) });
      tgt.og = og;
    } else if (b.b === 'buff' && b.look) api.setCond(tgt, b.look, 1, by, b.dur || 0, b.till || ''); // oil on whoever the flask hit
    else if (b.b === 'compel' && api.compel) api.compel(by, t.n, tgt, b, cond);
    else if (b.b === 'forcedMove' && b.ft > 0 && api.push) {
      const from = at && (at.x !== tgt.x || at.y !== tgt.y) ? { ...by, x: at.x, y: at.y } : by;
      if (!api.push(from, tgt, Math.round(b.ft / 5), b.dir === 'toward') && b.stuck) api.setCond(tgt, b.stuck, 1, by);
    }
    else if (BLOCKS[b.b]) notes.push(BLOCKS[b.b].say(b));
  }
  if (notes.length) {
    const txt = `${t.n} on ${tgt.nm || 'it'}: ${notes.join('; ')}`;
    api.log(by, [[by.nm || 'Monster', 1], [' — ' + txt]], true);
    ui.toast(`${txt} (yours to apply)`.slice(0, 200), true);
  }
  game.tokChanged();
}

/** Hit for flat damage ("1 piercing"): nothing to roll, it lands as the DM's verdict on the hit. */
export function flatHit(A, t, tgt, n) {
  if (!tgt || !(n > 0)) return;
  api.damage(tgt, n, { who: whoOf(A.t.id), label: t.n, types: (t.parts || []).map((p) => p.type) });
}

/** A grapple or web ends: what it held ends with it. */
export function released(t) {
  if (!t) return;
  const ends = new Set([...(t.gres ? ['restrained'] : []), ...((ESC.get(t.id) || {}).ends || [])]);
  delete t.gres;
  ESC.delete(t.id); // first: ending one of them comes back here
  for (const c of ends) if ((t.cond || []).includes(c)) api.setCond(t, c, 0, null);
}

// ---- damage each turn, or when it moves: a card for the DM when its turn comes (prev: whose turn just ended)
export function onTurn(t, prev) {
  for (const tok of board.V.tokens) {
    if (!tok.og || !tok.og.length) continue;
    tok.og = tok.og.filter((o) => !(o.c && !(tok.cond || []).includes(o.c)) && !(tok.cond || []).includes('dead'));
    if (!tok.og.length) delete tok.og;
    for (const o of tok.og || []) {
      const due = (o.w === 'start of its turn' && t && t.id === tok.id) || (o.w === 'end of its turn' && prev && prev.id === tok.id) || (o.w === "start of the attacker's turn" && t && t.id === o.by);
      if (due) card(tok, o);
    }
  }
}
const CARDS = new WeakMap(); // what waits for a move → its card, so a second step doesn't ask twice
/** A token moved: damage that waits for that (Booming Blade; Mental Prison also when it is pushed). */
export function onMoved(t, was) {
  if (!t || !was || !t.og || (t.cond || []).includes('dead')) return;
  for (const o of t.og) if (o.w === 'when it moves' && (!o.c || (t.cond || []).includes(o.c)) && (o.fm || !t.forced) && !(CARDS.get(o) || {}).isConnected) CARDS.set(o, card(t, o));
}
function card(tok, o) {
  const by = game.tokById(o.by);
  const left = diceList(o.dice) || [];
  if (o.less && tok.rsv) left.splice(0, o.less * (tok.rsv.ok || 0)); // weaker with each save it has made
  const say = `${diceText(left)}${o.bonus ? (o.dice ? ' + ' : '') + o.bonus : ''} ${o.type}`.trim();
  const el = document.createElement('div');
  el.className = 'round dnRd';
  el.innerHTML = `<h4>${esc(o.n)}</h4><div class="sub">${esc(tok.nm || 'It')} takes ${esc(say)}${by ? ' (' + esc(by.nm || '') + ')' : ''}${o.ends ? '. Ends: ' + esc(o.ends) : ''}</div><div class="row"><button class="primary" data-k="roll" title="Roll the damage">Roll</button><button data-k="end" title="It has ended (stops asking)">Ended</button><button data-k="skip" title="Not this turn">Skip</button></div>`;
  el.addEventListener('click', async (e) => {
    const k = e.target.closest('[data-k]');
    if (!k) return;
    el.remove();
    if (k.dataset.k === 'end') {
      tok.og = (tok.og || []).filter((x) => x !== o);
      return void game.tokChanged();
    }
    if (k.dataset.k !== 'roll') return;
    if (o.once) tok.og = (tok.og || []).filter((x) => x !== o);
    if (o.once && o.c && o.w === 'when it moves') api.setCond(tok, o.c, 0, null); // it moved: that was what held it
    const dice = left;
    if (!dice.length) return void (o.bonus > 0 && api.damage(tok, o.bonus, { who: whoOf(o.by), label: o.n, types: [o.type] }));
    const live = await loadLive();
    const r = live.dm.dmRoll({ dice, bonus: o.bonus ? [{ v: o.bonus, k: o.type || 'damage' }] : [], label: `${o.n}: ${tok.nm || 'it'}`.slice(0, 80), who: o.by, secret: true });
    if (r && r.total > 0) api.damage(tok, r.total, { who: whoOf(o.by), label: o.n, types: [o.type] });
  });
  dock(el);
  return el;
}
{
  const st = document.createElement('style');
  st.textContent = '.dnRd{padding:10px 12px}.dnRd h4{margin:0 0 4px}.dnRd .sub{color:#b9b2a3;font-size:12.5px}.dnRd .row{display:flex;gap:6px;margin-top:6px}';
  document.head.append(st);
}

// ---- legendary actions come at the end of another creature's turn: a card for each legendary monster
// in the fight that has some left (Act as it opens its Legendary tab; Skip). The cards go when the next turn ends.
let lgCards = [];
const OUT = ['paralyzed', 'stunned', 'unconscious', 'incapacitated', 'petrified', 'dead'];
export function legendaryOffer(prev, B, actAs) {
  for (const el of lgCards) el.remove();
  lgCards = [];
  if (!prev) return;
  const ord = (game.CB && game.CB.ord) || [];
  for (const t of board.V.tokens) {
    if (t.k === 'p' || t.id === prev.id || t.lv !== prev.lv || (t.cond || []).some((c) => OUT.includes(c)) || !ord.some((o) => o.id === t.id)) continue;
    const m = t.mon && library.srd && library.srd.m[t.mon];
    if (!m || !m.lg || !m.lg.length) continue;
    const ms = B.mon.get(t.id);
    const left = 3 - ((ms && ms.rs && ms.rs.lg) || 0);
    if (left <= 0) continue;
    const el = document.createElement('div');
    el.className = 'round dnRd';
    el.innerHTML = `<h4>Legendary action?</h4><div class="sub">${esc(t.nm || m.n)}: ${left} left, at the end of ${esc(prev.nm || 'this')} turn</div><div class="row"><button class="primary" data-k="go" title="Act as it (Legendary tab)">Act as ${esc(t.nm || m.n)}</button><button data-k="skip" title="Not this time">Skip</button></div>`;
    el.addEventListener('click', (e) => {
      const k = e.target.closest('[data-k]');
      if (!k) return;
      el.remove();
      if (k.dataset.k === 'go') {
        actAs(t.id);
        B.tab = 't';
      }
    });
    dock(el);
    lgCards.push(el);
  }
}
