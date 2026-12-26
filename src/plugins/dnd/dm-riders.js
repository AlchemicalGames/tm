// @ts-check
// What a monster's hit or failed save does besides its damage and first condition — the slot's other
// blocks (blocks/read.js monsterRules `on`, a rider's `fx`). The DM table only (dm-play.js hands it to the bar):
// - a condition, with an escape DC: grappled by the attacker (and restrained until the grapple ends), or a web's
//   restraint; Escape is a check against that DC (dm-acts.js contest)
// - damage each turn (a swallowed creature's acid, a stirge, a burning touch): a card at that turn, Roll or Ended
// - a push or pull (the balor's whip)
// - what a successful save does (a rider's `pass`): immune to it for a day, damage of its own, a push out of the way
// - healing by the damage dealt (a vampire's bite): once that damage has landed, of what really did
// - a lowered hit point maximum (dm-drain.js), swallowed whole (dm-swallow.js), what only a save failed by 5 or more does
// - anything else (curses, banishment…) is a note in the DM's log: rules help, the DM decides
// Escape DCs stay on the DM table, off the tokens (so off the players' screens).
import { game, board, ui, library } from '../table-api.js';
import { loadLive, whoOf, dock, PL } from '../play/index.js';
import { BLOCKS } from '../../rules/blocks/index.js';
import { diceList, diceText } from '../../rules/blocks/dice.js';
import { saveDamage, splitParts } from '../../rules/combat/outcome.js';
import { drained, immuneAfter, immuneNoMore, immuneNow, immuneTo } from '../../rules/mon-after.js';
import { factsOf, kindOf, monOf } from './creature-facts.js';
import { isKind } from '../../rules/mon-fx.js';
import { selectTab } from './action-bar.js';
import { slay } from './dm-cast.js';
import { heal, lower, whenDealt } from './dm-drain.js';
import { swallow } from './dm-swallow.js';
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
/** Those holds, kept through a refresh of the page (kept.js). */
export const keepHolds = () => [...ESC].map(([id, e]) => [id, { dc: e.dc, ends: [...e.ends] }]);
export function useHolds(list) {
  ESC.clear();
  for (const [id, e] of list || []) ESC.set(id, { dc: e.dc, ends: new Set(e.ends) });
}
/** api: { setCond, push, damage, log, compel, startSave }. */
export const ridersStart = (a) => (api = a);

/** A monster's hit landed (after its damage roll, or at once when it does no damage). */
export const onHit = (A, t, tgt) => apply(A.t, t, tgt, t.on || []);
/** What of a rider only a save failed by 5 or more does: { by, cs: conditions, instead, rest: its other blocks } or null. */
function worseOf(R) {
  const b = (R.fx || []).find((x) => x.b === 'worse');
  if (!b) return null;
  const cs = (b.with || []).filter((x) => x.b === 'condition').map((x) => ({ c: x.cond, dur: x.dur || 0, wakes: !!x.wakes }));
  return { by: b.by || 5, cs, instead: !!b.instead, rest: (b.with || []).filter((x) => x.b !== 'condition') };
}
/** A failed save from a monster's rider: what it holds, and its other blocks (the conditions are the save round's own). `bad`: by 5 or more. */
export function onFail(by, t, tok, rider, bad = false) {
  for (const c of (rider && rider.held) || []) heldBy(tok, by, rider.esc, c);
  const own = !!(rider && rider.dmg && rider.dmg.length); // damage of its own: what follows from it comes with it (riderSave)
  const fx = ((rider && rider.fx) || []).filter((b) => b.b !== 'worse' && !(own && b.b === 'maxHP' && b.dealt));
  apply(by, t, tok, bad ? [...fx, ...worseOf(rider).rest] : fx, (rider && rider.cond) || '', (rider && rider.at) || null);
  if (rider && rider.drain && !own) whenDealt(by, t, tok, rider.drain.type, (n) => heal(by.id, rider.drain.half ? Math.floor(n / 2) : n));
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
/** What the damage of a failed (or halved) save brings: healing by it, a hit point maximum lowered by it. */
function afterDamage(by, R) {
  const mx = (R.fx || []).find((b) => b.b === 'maxHP' && b.dealt);
  if (!R.dmg || !R.dmg.length || !(R.drain || mx)) return null;
  return (n, tok) => {
    if (R.drain) heal(by.id, drained(n, n, n, R.drain.half));
    if (mx) lower(tok, n, mx.until);
  };
}
/**
 * What a monster's rider asks of a save round (dm-play.js startSave), for one target or everyone in its area. `at`: the
 * middle of an area that isn't round the monster, for what pushes out of it.
 */
export const riderSave = (by, t, R, at = null) => ({
  alone: !t.area && t.aim === 'foe',
  a: R.a, dc: R.dc, cond: R.cond, dur: !R.cond || R.cond === 'prone' ? 0 : R.cdur || R.dur || 0, till: R.ctill || '', dmg: R.dmg && R.dmg.length ? R.dmg : null, half: R.half,
  from: by.id, at0: R.at0 || '', repeat: R.rep || false, also: R.also || null, onFail: (R.fx && R.fx.length) || R.held || R.pass || R.drain ? (tok, bad) => onFail(by, t, tok, R, bad) : null,
  worse: worseOf(R), wakes: !!R.wakes, marks: R.marks || null, markDur: R.dur || 0,
  onSave: R.pass ? onPass(by, t, R.pass, at) : null, immune: R.pass || R.not ? (tok) => (R.not && isKind(R.not, kindOf(tok)) ? 'kind' : immune(tok, by, t)) : null,
  onDamage: afterDamage(by, R),
  src: { k: 'rider', by: by.id, t: { n: t.n, aim: t.aim, area: t.area }, R, at }, // to make these again after a refresh (kept.js)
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
  const txt = `${t.n}: ${t.parry ? `+${t.parry.n} AC ` : ''}${(t.notes || [t.says]).join(' ')}`;
  api.log(A.t, [[A.t.nm || 'Monster', 1], [' — ' + txt]], true);
  ui.toast(txt.slice(0, 300), true);
}

const ogName = (t) => String(t.n).slice(0, 40);
/** It struck a creature it had already wounded this way: the wound gets worse with no new save (an infernal wound). True when it did. */
export function woundGrows(by, t, tgt, rider) {
  const b = rider && (rider.fx || []).find((x) => x.b === 'ongoing' && x.grow);
  if (!b || !(tgt.og || []).some((x) => x.by === by.id && x.n === ogName(t))) return false;
  apply(by, t, tgt, [b]);
  api.log(by, [[tgt.nm || 'It', 1], [`: its wound from ${t.n} gets worse`]], true);
  return true;
}
/** It got hit points back: the wounds healing closes are over. */
export function woundsClose(t) {
  if (!(t.og || []).some((o) => o.hl)) return;
  t.og = t.og.filter((o) => !o.hl);
  if (!t.og.length) delete t.og;
  api.log(t, [[t.nm || 'Someone', 1], [': the healing closes the wound']]);
  game.tokChanged();
}
function apply(by, t, tgt, list, cond = '', at = null) {
  if (!tgt || !list.length) return;
  const notes = [];
  // swallowed first: the grapple that held it ends, then what being inside does. Only what it holds, when the slot says so.
  const sw = list.find((b) => b.b === 'remove' && ['swallowed', 'engulfed'].includes(b.how));
  if (sw && sw.held && !(tgt.gb === by.id && (tgt.cond || []).includes('grappled'))) list = list.filter((b) => b !== sw && !(b.b === 'ongoing' && b.while === 'swallowed') && !(b.b === 'condition' && ['blinded', 'restrained'].includes(b.cond)));
  else if (sw && swallow(by, tgt, sw) && sw.escape) {
    api.setCond(tgt, 'restrained', 1, by);
    for (const c of ['restrained', 'engulfed']) heldBy(tgt, by, escapeDc(tgt) || sw.escape, c); // getting out ends both
  }
  for (const b of list) {
    if (b === sw) continue;
    if (b.b === 'condition' && !b.self) {
      const landed = api.setCond(tgt, b.cond, 1, by, b.cond === 'prone' ? 0 : b.dur || 0, b.till || '');
      if (b.escape && landed) heldBy(tgt, by, b.escape, b.cond);
    } else if (b.b === 'exhaustion') {
      for (let i = 0; i < Math.abs(b.n || 1); i++) api.setCond(tgt, 'exhaustion', (b.n || 1) > 0 ? 1 : 0, by); // a level at a time
    } else if (b.b === 'noHeal') {
      if (b.until) notes.push(BLOCKS.noHeal.say(b)); // some healing still works
      else if (api.setCond(tgt, 'noheal', 1, by, b.dur || 0, b.till || '') && cond) tgt.nh = cond; // as long as the poison
    } else if (b.b === 'kill' && b.below) {
      if ((tgt.hp || 0) <= b.below) slay(tgt, by, t.n);
    } else if (b.b === 'kill' && b.zero) {
      if (tgt.hp > 0) api.damage(tgt, tgt.hp + (tgt.thp || 0), { who: whoOf(by.id), label: `${t.n}: drops to 0 hit points`, types: [] });
    } else if (b.b === 'maxHP' && b.dealt) whenDealt(by, t, tgt, b.type, (n) => lower(tgt, n, b.until));
    else if (b.b === 'maxHP' && b.dice) {
      rollParts(by, t, [{ dice: diceList(b.dice) || [], bonus: b.bonus || 0, type: '' }], 'off the maximum').then((r) => lower(tgt, r.total, b.until));
    } else if (b.b === 'ongoing') {
      const was = (tgt.og || []).find((x) => x.by === by.id && x.n === ogName(t)); // hit again: the wound gets worse, or starts over
      const og = (tgt.og || []).filter((x) => x !== was);
      const dice = b.grow && was ? [was.dice, b.dice].filter(Boolean).join('+') : b.dice || '';
      // cc, u: whose concentration (an id) holds it, and when a spell's time is up
      og.push({ n: ogName(t), by: by.id, dice, ...(t.cc ? { cc: t.cc } : {}), ...(t.until ? { u: t.until } : {}), ...(b.healed ? { hl: 1 } : {}), ...(b.max ? { mx: b.max } : {}), ...(b.dc ? { a: b.a || 'con', dc: b.dc } : {}), bonus: b.bonus || 0, type: b.type || '', w: b.when || 'start of its turn', ...(b.while ? { c: b.while } : {}), ...(b.once ? { once: 1 } : {}), ...(b.over ? { ov: 1 } : {}), ...(b.less ? { less: b.less } : {}), ...(b.forced ? { fm: 1 } : {}), ...(b.ends ? { ends: String(b.ends).slice(0, 60) } : {}) });
      tgt.og = og;
    } else if (b.b === 'buff' && b.look) api.setCond(tgt, b.look, 1, by, b.dur || 0, b.till || ''); // oil on whoever the flask hit
    else if (b.b === 'compel' && api.compel) api.compel(by, t.n, tgt, b, cond);
    else if (b.b === 'forcedMove' && b.ft > 0 && api.push) {
      const from = at && (at.x !== tgt.x || at.y !== tgt.y) ? { ...by, x: at.x, y: at.y } : by;
      if (!api.push(from, tgt, Math.round(b.ft / 5), b.dir === 'toward') && b.stuck) api.setCond(tgt, b.stuck, 1, by);
    }
    else if (b.b === 'end' && /concentration/i.test(b.what || '')) api.setCond(tgt, 'concentrating', 0, by);
    else if (BLOCKS[b.b]) notes.push(BLOCKS[b.b].say(b));
  }
  if (notes.length) {
    const txt = `${t.n} on ${tgt.nm || 'it'}: ${notes.join('; ')}`;
    api.log(by, [[by.nm || 'Monster', 1], [' — ' + txt]], true);
    ui.toast(`${txt} (yours to apply)`.slice(0, 200), true);
  }
  game.tokChanged();
}


/** A grapple or web ends: what it held ends with it. */
export function released(t) {
  if (!t) return;
  const ends = new Set([...(t.gres ? ['restrained'] : []), ...((ESC.get(t.id) || {}).ends || [])]);
  delete t.gres;
  if (!(t.cond || []).includes('grappled')) delete t.gb;
  ESC.delete(t.id); // first: ending one of them comes back here
  for (const c of ends) if ((t.cond || []).includes(c)) api.setCond(t, c, 0, null);
}

// ---- damage each turn, or when it moves: a card for the DM when its turn comes (prev: whose turn just ended)
export function onTurn(t, prev) {
  for (const tok of board.V.tokens) {
    if (!tok.og || !tok.og.length) continue;
    tok.og = tok.og.filter((o) => !(o.u && o.u <= now()) && !(o.c && !(tok.cond || []).includes(o.c)) && !(tok.cond || []).includes('dead'));
    if (!tok.og.length) delete tok.og;
    for (const o of tok.og || []) {
      const due = (o.w === 'start of its turn' && t && t.id === tok.id) || (o.w === 'end of its turn' && prev && prev.id === tok.id) || (o.w === "start of the attacker's turn" && t && t.id === o.by);
      if (due) card(tok, o);
    }
  }
}
/** A save ended damage each turn for good, and with it the spell it came from (Searing Smite). */
function putOut(tok, o, by) {
  tok.og = (tok.og || []).filter((x) => x.n !== o.n || x.by !== o.by);
  if (!tok.og.length) delete tok.og;
  if (by && o.cc && by.ccId === o.cc) api.setCond(by, 'concentrating', 0, null);
  game.tokChanged();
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
    // a save each time it comes keeps it off (a shambling mound's grip)
    if (o.dc) return void api.startSave({ targets: [tok.id], a: o.a, dc: o.dc, why: `${by ? by.nm || 'Monster' : 'It'}: ${o.n}`, from: o.by, dmg: [{ dice, bonus: o.bonus || 0, type: o.type }], onSave: o.ov ? () => putOut(tok, o, by) : null });
    if (!dice.length) return void (o.bonus > 0 && api.damage(tok, o.bonus, { who: whoOf(o.by), label: o.n, types: [o.type] }));
    const live = await loadLive();
    const r = live.dm.dmRoll({ dice, bonus: o.bonus ? [{ v: o.bonus, k: o.type || 'damage' }] : [], label: `${o.n}: ${tok.nm || 'it'}`.slice(0, 80), who: o.by, secret: true });
    if (!r || !(r.total > 0)) return;
    api.damage(tok, r.total, { who: whoOf(o.by), label: o.n, types: [o.type] });
    if (!o.mx) return;
    o.got = (o.got || 0) + r.total; // a stirge has had its fill
    if (o.got < o.mx) return;
    tok.og = (tok.og || []).filter((x) => x !== o);
    api.log(tok, [[by ? by.nm || 'It' : 'It', 1], [` lets go of ${tok.nm || 'it'}: ${o.got} hit points drained`]], true);
    game.tokChanged();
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
        actAs(t.id, true);
        selectTab('l');
      }
    });
    dock(el);
    lgCards.push(el);
  }
}
