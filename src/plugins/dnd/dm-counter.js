// @ts-check
// Counterspell, on the DM table: a creature against the party starts a spell where a character who can counter it sees it.
// Their screen asks (never which spell it is); the spell waits for the answer, at most 20 seconds, or until the DM goes on.
// A slot as high as the spell stops it; a lower one takes a check, DC 10 + the spell's level.
import { game, board } from '../table-api.js';
import { dock, PL } from '../play/index.js';
import { sheetState, slotsLeft } from '../../rules/character.js';
import { canReact, gapFt } from '../../rules/effects.js';
import { CELL } from '../../stamps/art/index.js';
import { B } from './bar-state.js';
import { charOf, log } from './dm.js';
import { offer } from './dm-verdict.js';
import { undoCheck } from './dm-ends.js';
import { esc } from '../../ui/html.js';

const WAIT = 20000;
/** @type {Map<string, any>} the spells waiting: id → { me, level, name, open: the tokens still to answer, done(goes on?), el } */
const W = new Map();
let n = 0;
/** The spells that answer a spell being cast: [{ n: name, ft, lvl }]. */
const counters = () => [...(B.aslots ? B.aslots.values() : [])].flatMap((s) => (s.kind === 'spell' ? (s.always || []).filter((b) => b && b.b === 'trigger' && b.on === 'spell cast').map((b) => ({ n: String(s.name), ft: b.ft || 60, lvl: s.level || 3 })) : []));
const nameOf = (s) => String(s.n).replace(/^zzz_\s*/i, '').trim().toLowerCase();

function able(me) {
  if (!game.tokPlayers(me) || me.hide || (me.cond || []).includes('invisible')) return []; // they must see it cast
  const C = counters();
  return board.V.tokens.flatMap((t) => {
    const c = t.k === 'p' && t.lv === me.lv && t.hp > 0 ? charOf(t) : null;
    if (!c || c.enemy || !canReact(t, sheetState(t.sh).r)) return [];
    const x = C.find((q) => (c.spells || []).some((s) => nameOf(s) === q.n.toLowerCase()) && gapFt(t, me, CELL) <= q.ft);
    return x && slotsLeft(c, t.sh).some((s) => s.lvl >= x.lvl && s.used < s.n) ? [{ t, x }] : [];
  });
}
/**
 * `me` starts casting `t` (a bar slot) at this slot level. Null when nobody can counter it; else a promise: true, the spell goes on;
 * false, it was countered.
 * @returns {Promise<boolean> | null}
 */
export function counter(me, t, slot = 0) {
  if (PL.lab || !t || t.k !== 'spell' || t.again || me.k === 'p' || (me.k === 'n' && !me.foe)) return null;
  const who = able(me);
  if (!who.length) return null;
  const rid = 'cs' + Date.now().toString(36) + (n++).toString(36);
  return new Promise((go) => {
    const w = { me, name: t.n, level: slot || t.lv || 0, open: new Set(), done: (on) => {
      if (!W.delete(rid)) return;
      clearTimeout(w.timer);
      w.el.remove();
      go(on);
    }, timer: setTimeout(() => w.done(true), WAIT), el: document.createElement('div') };
    W.set(rid, w);
    for (const { t: p, x } of who) if (offer(p, 'counter', me, { rid, sn: x.n.slice(0, 64), n: x.lvl }, true)) w.open.add(p.id);
    if (!w.open.size) return w.done(true);
    w.el.className = 'round dnBk dnCounter';
    w.el.innerHTML = `<h4>${esc(me.nm || 'It')} casts ${esc(t.n)}</h4><div class="sub">Waiting for ${esc(who.map((q) => q.t.nm || 'someone').join(', '))}: ${esc(who[0].x.n)}…</div><div class="row"><button class="primary" title="The spell goes on now">Go on</button></div>`;
    w.el.querySelector('button').onclick = () => w.done(true);
    dock(w.el);
  });
}
/** Somebody answered (d: { rid, on, n: the slot they use }). */
export async function answered(p, d) {
  const w = W.get(d.rid);
  if (!w || !w.open.delete(p.id)) return;
  if (!d.on) return void (w.open.size || w.done(true));
  clearTimeout(w.timer);
  const sp = (counters()[0] || { n: 'Counterspell' }).n;
  const ok = d.n >= w.level || (await undoCheck(p, sp, w.level));
  log(p, [[p.nm || 'Someone', 1], [ok ? ` counters ${w.me.nm || 'it'}’s spell: nothing happens` : `’s ${sp} isn’t strong enough: the spell goes on`]]);
  if (ok || !w.open.size) w.done(!ok);
  else w.timer = setTimeout(() => w.done(true), WAIT);
}
/** For tests: the spells waiting. */
export const waiting = () => [...W.entries()].map(([rid, w]) => ({ rid, name: w.name, level: w.level, open: [...w.open] }));
