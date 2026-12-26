// @ts-check
// Ending an effect, on the DM table (Dispel Magic, the Restorations, Remove Curse, Calm Emotions): what is on the target that
// these words can end (rules/endable.js). One thing: it ends. More than the spell ends: a card to pick from. A spell of a higher
// level than the slot takes a check (DC 10 + its level), rolled from the card.
import { game, board, ui } from '../table-api.js';
import { loadLive, dock, seenByPlayers } from '../play/index.js';
import { endable } from '../../rules/endable.js';
import { mod } from '../../rules/character.js';
import { CELL } from '../../stamps/art/index.js';
import { B } from './bar-state.js';
import { charOf, log } from './dm.js';
import { endOwn } from './dm-spells.js';
import { esc } from '../../ui/html.js';

/** @type {any} dm-play.js: setCond, woreOff */
let api = {};
export const endsStart = (a) => (api = a);
const unseen = (t) => !seenByPlayers(t);

/** A spell's slot, by its name. */
export function spellNamed(name) {
  const n = String(name).toLowerCase();
  for (const s of B.aslots ? B.aslots.values() : []) if (s.kind === 'spell' && String(s.name).toLowerCase() === n) return s;
  return null;
}
const levelOf = (name) => (spellNamed(name) || {}).level;
/** Nothing is left of what this concentration (an id) holds: its caster can stop. */
export function concIdle(cc) {
  if (!cc || board.V.tpls.some((T) => T.cc === cc) || board.V.tokens.some((x) => Object.values(x.cc || {}).includes(cc) || (x.cmp && x.cmp.cc === cc) || (x.tf && x.tf.cc === cc) || x.sumCc === cc || (x.og || []).some((o) => o.cc === cc))) return;
  const by = board.V.tokens.find((x) => x.ccId === cc);
  if (by) api.setCond(by, 'concentrating', 0, null);
}
function endOne(x, e) {
  if (e.own) return void endOwn(x, e.own); // (its caster stops when it held nothing else)
  for (const c of e.cs) {
    if (x.rsv && x.rsv.c === c) delete x.rsv;
    api.setCond(x, c, 0, null);
    api.woreOff(x, c);
  }
  concIdle(e.cc);
}
/** The lasting spell areas over a spot, as things to end. */
function areasAt(p, me) {
  const k = [Math.floor(p.x / CELL), Math.floor(p.y / CELL)].join();
  return board.V.tpls.filter((T) => T.lv === me.lv && (T.cc || T.zn || T.dif || T.pe || T.mk) && board.tplCells(T).some(([x, y]) => x + ',' + y === k)).map((T) => {
    const by = T.cc && board.V.tokens.find((o) => o.ccId === T.cc);
    return { n: T.nm || 'A spell', lvl: T.sl || (by && by.ccL) || levelOf(T.nm), spell: true, end: () => {
      if (by) return api.setCond(by, 'concentrating', 0, null); // the whole spell goes with it
      board.V.tpls = board.V.tpls.filter((q) => q !== T);
      if (board.removeScar) board.removeScar(T.id);
      log(me, [[T.nm || 'A spell', 1], [' ends']]);
      game.tokChanged();
    } };
  });
}
const hard = (e, slot) => !!(e.spell && slot && e.lvl > slot);

/** End what `E.what` says on these creatures (`spot`: or on the areas there), cast by `me` with this slot. */
export function endOn(targets, E, { me, sp, slot = 0, spot = null }) {
  const rows = targets.flatMap((x) => endable(x, E.what, { tokens: board.V.tokens, nameOf: (c) => (game.CONDMAP[c] || [c, c])[1], levelOf }).map((e) => ({ ...e, x, end: () => endOne(x, e) })));
  if (spot && E.what.includes('spell')) rows.push(...areasAt(spot, me).map((e) => ({ ...e, x: null })));
  const on = targets.length === 1 ? targets[0].nm || 'it' : 'them';
  if (!rows.length) return void ui.toast(`${sp}: nothing on ${targets.length ? on : 'that spot'} it can end.`, true);
  const each = E.n || 0; // how many it ends on each creature (0: all)
  const pick = [];
  for (const x of new Set(rows.map((r) => r.x))) {
    const mine = rows.filter((r) => r.x === x);
    const free = mine.filter((r) => !E.check || !hard(r, slot));
    const choose = each && mine.length > each;
    if (!choose) for (const r of free) r.end();
    pick.push(...(choose ? mine : mine.filter((r) => !free.includes(r))));
  }
  if (pick.length) card(pick, { me, sp, slot, each, check: !!E.check });
}
/** The spellcasting modifier of whoever casts. */
export const castMod = (t) => {
  const c = charOf(t);
  return c && c.sc && c.ab ? mod(c.ab[String(c.sc.ab || 'int').toLowerCase()] || 10) : 0;
};
/** A check to undo a spell: DC 10 + its level. Rolled here, for the DM's eyes; true when it succeeds. */
export async function undoCheck(me, sp, level) {
  const live = await loadLive();
  const m = castMod(me);
  const r = live.dm.dmRoll({ dice: [20], bonus: m ? [{ v: m, k: 'Spellcasting' }] : [], label: `${sp}: check (DC ${10 + level})`, who: me.id, secret: true });
  return !!r && r.total >= 10 + level;
}
function card(rows, { me, sp, slot, each, check }) {
  const el = document.createElement('div');
  el.className = 'round dnBk dnEnds';
  const left = new Map(); // creature → how many it may still lose
  const draw = () => {
    el.innerHTML = `<h4>${esc(me.nm || 'Someone')}: ${esc(sp)}</h4><div class="sub">${each ? `Pick what ends${each > 1 ? ` (${each})` : ''}.` : 'A spell of a higher level takes a check.'}</div>` +
      rows.map((r, i) => `<div class="row"><span>${r.x ? esc(r.x.nm || 'It') + ': ' : ''}<b>${esc(r.n)}</b>${r.lvl ? ` (level ${r.lvl})` : ''}</span>${check && hard(r, slot) ? `<button data-k="c${i}" title="d20 + the spellcasting modifier against ${10 + r.lvl}">Roll (DC ${10 + r.lvl})</button>` : `<button class="primary" data-k="e${i}" title="It ends now">End it</button>`}</div>`).join('') +
      '<div class="row"><button data-k="x" title="Close this card">Done</button></div>';
  };
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-k]');
    if (!b) return;
    const k = b.dataset.k;
    if (k === 'x') return void el.remove();
    const r = rows[+k.slice(1)];
    rows = rows.filter((q) => q !== r);
    if (k[0] === 'e' || (await undoCheck(me, sp, r.lvl))) {
      r.end();
      left.set(r.x, (left.get(r.x) ?? (each || 99)) - 1);
      if (left.get(r.x) <= 0) rows = rows.filter((q) => q.x !== r.x);
    } else log(me, [[me.nm || 'Someone', 1], [`: ${sp} doesn’t end `], [r.n, 1]], unseen(me));
    if (rows.length) draw();
    else el.remove();
  });
  draw();
  dock(el);
}
