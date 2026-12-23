// @ts-check
// what a monster's hit or failed save does besides its damage and first condition — the slot's other
// blocks (blocks/read.js monsterRules `on`, a rider's `fx`). The DM table only (dm-play.js hands it to the bar):
// - a condition, with an escape DC: grappled by the attacker (and restrained until the grapple ends), or a web's
//   restraint; Escape is a check against that DC (dm-acts.js contest)
// - damage each turn (a swallowed creature's acid, a stirge, a burning touch): a card at that turn, Roll or Ended
// - a push or pull (the balor's whip)
// - anything else (max HP, no healing, curses, swallowed…) is a note in the DM's log: rules help, the DM decides
// Escape DCs stay on the DM table, off the tokens (so off the players' screens).
import { game, board, ui, library } from '../table-api.js';
import { loadLive, whoOf, dock } from '../play/index.js';
import { BLOCKS } from '../../rules/blocks/index.js';
import { diceList } from '../../rules/blocks/dice.js';
import { esc } from '../../ui/html.js';

let api = null;
const ESC = new Map(); // token id → the escape DC of what holds it
/** The escape DC holding a creature (dm-acts.js contest), or 0. */
export const escapeDc = (t) => (t && ESC.get(t.id)) || 0;
/** Something with an escape DC took hold of it (Rope of Entanglement, a tattoo's tendrils). */
export function heldBy(t, by, dc, cond) {
  if (!(t.cond || []).includes(cond)) return;
  ESC.set(t.id, dc);
  if (cond === 'grappled') t.gb = by.id;
  else t.gres = 1;
  game.tokChanged();
}
/** api: { setCond, push, damage, log }. */
export const ridersStart = (a) => (api = a);

/** A monster's hit landed (after its damage roll, or at once when it does no damage). */
export const onHit = (A, t, tgt) => apply(A.t, t, tgt, t.on || []);
/** A failed save from a monster's rider: its other blocks (the conditions are the save round's own). */
export const onFail = (by, t, tok, rider) => apply(by, t, tok, (rider && rider.fx) || []);

function apply(by, t, tgt, list) {
  if (!tgt || !list.length) return;
  const notes = [];
  for (const b of list) {
    if (b.b === 'condition' && !b.self) {
      const landed = api.setCond(tgt, b.cond, 1, by, b.cond === 'prone' ? 0 : b.dur || 0, b.till || '');
      if (b.escape && landed) {
        ESC.set(tgt.id, b.escape);
        if (b.cond === 'grappled') tgt.gb = by.id;
        else tgt.gres = 1; // restrained until the grapple ends (or, with no grapple, until it escapes the web)
      }
    } else if (b.b === 'ongoing') {
      const og = (tgt.og || []).filter((x) => !(x.by === by.id && x.n === t.n));
      og.push({ n: String(t.n).slice(0, 40), by: by.id, dice: b.dice || '', bonus: b.bonus || 0, type: b.type || '', w: b.when || 'start of its turn', ...(b.while ? { c: b.while } : {}), ...(b.once ? { once: 1 } : {}), ...(b.forced ? { fm: 1 } : {}), ...(b.ends ? { ends: String(b.ends).slice(0, 60) } : {}) });
      tgt.og = og;
    } else if (b.b === 'forcedMove' && b.ft > 0 && api.push) api.push(by, tgt, Math.round(b.ft / 5), b.dir === 'toward');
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
  api.damage(tgt, n, { who: whoOf(A.t.id), label: t.n });
}

/** A grapple or web ends: what it held ends with it. */
export function released(t) {
  if (!t) return;
  if (t.gres && (t.cond || []).includes('restrained')) api.setCond(t, 'restrained', 0, null);
  delete t.gres;
  ESC.delete(t.id);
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
  const say = `${o.dice}${o.bonus ? (o.dice ? ' + ' : '') + o.bonus : ''} ${o.type}`.trim();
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
    const dice = diceList(o.dice) || [];
    if (!dice.length) return void (o.bonus > 0 && api.damage(tok, o.bonus, { who: whoOf(o.by), label: o.n }));
    const live = await loadLive();
    const r = live.dm.dmRoll({ dice, bonus: o.bonus ? [{ v: o.bonus, k: o.type || 'damage' }] : [], label: `${o.n}: ${tok.nm || 'it'}`.slice(0, 80), who: o.by, secret: true });
    if (r && r.total > 0) api.damage(tok, r.total, { who: whoOf(o.by), label: o.n });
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
