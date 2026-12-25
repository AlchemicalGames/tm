// @ts-check
// Counterspell, on the DM table: a creature against the party starts a spell where a character who can counter it sees it.
// Their screen asks (never which spell it is); the spell waits for the answer, at most 20 seconds, or until the DM goes on.
// A slot as high as the spell stops it; a lower one takes a check, DC 10 + the spell's level.
import { game, board } from '../table-api.js';
import { dock, PL } from '../play/index.js';
import { sheetState, slotsLeft } from '../../rules/character.js';
import { canReact, gapFt } from '../../rules/effects.js';
import { CELL } from '../../stamps/art/index.js';
import { B, BAR } from './bar-state.js';
import { charOf, log } from './dm.js';
import { offer, offerCast, sees } from './dm-offers.js';
import { actorOf, withdraw } from './dm-prompts.js';
import { spend } from './bar-flow.js';
import { isHostile } from '../../rules/combat/opportunity.js';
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
    return x && sees(t, me) && slotsLeft(c, t.sh).some((s) => s.lvl >= x.lvl && s.used < s.n) ? [{ t, x }] : [];
  });
}
/**
 * `me` starts casting `t` (a bar slot) at this slot level. Null when nobody can counter it; else a promise: true, the spell goes on;
 * false, it was countered.
 * @returns {Promise<boolean> | null}
 */
export function counter(me, t, slot = 0) {
  if (PL.lab || !t || t.k !== 'spell' || t.again) return null;
  if (me.k === 'p') return counteredBy(me, t.n, slot || t.lv || 0);
  if (me.k === 'n' && !me.foe) return null;
  offerCast(me);
  const who = able(me);
  if (!who.length) return null;
  const rid = 'cs' + Date.now().toString(36) + (n++).toString(36);
  return new Promise((go) => {
    const w = { me, name: t.n, level: slot || t.lv || 0, open: new Set(), pids: /** @type {string[]} */ ([]), done: (on) => {
      if (!W.delete(rid)) return;
      clearTimeout(w.timer);
      w.el.remove();
      for (const pid of w.pids) withdraw(pid); // nobody else pays for a spell that is over
      go(on);
    }, timer: setTimeout(() => w.done(true), WAIT), el: document.createElement('div') };
    W.set(rid, w);
    for (const { t: p, x } of who) {
      const pid = offer(p, 'counter', me, { rid, sn: x.n.slice(0, 64), n: x.lvl }, true, () => W.has(rid));
      if (!pid) continue;
      w.open.add(p.id);
      w.pids.push(pid);
    }
    if (!w.open.size) return w.done(true);
    w.el.className = 'round dnBk dnCounter';
    w.el.innerHTML = `<h4>${esc(me.nm || 'It')} casts ${esc(t.n)}</h4><div class="sub">Waiting for ${esc(who.map((q) => q.t.nm || 'someone').join(', '))}: ${esc(who[0].x.n)}…</div><div class="row"><button class="primary" title="The spell goes on now">Go on</button></div>`;
    w.el.querySelector('button').onclick = () => w.done(true);
    dock(w.el);
  });
}
/** The enemies that could stop a party member's spell: [{ m, A: its bar, x: the slot, levels }]. */
function enemiesAble(me) {
  const C = counters();
  return board.V.tokens.flatMap((m) => {
    if (!isHostile(m) || m.lv !== me.lv || !(m.hp > 0 || !m.hpMax) || !sees(m, me)) return [];
    const A = actorOf(m);
    if (!A || !A.aslots || !canReact(m, A.st.sh.r)) return [];
    for (const q of gapFt(m, me, CELL) > 60 ? [] : C) {
      const x = A.aslots.r.find((y) => y.k === 'spell' && y.n.toLowerCase() === q.n.toLowerCase());
      const P = x && BAR.payInfo(A);
      const levels = !x ? [] : A.kind === 'mon' ? [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((L) => L >= q.lvl && (P.max['ms' + L] || 0) > (P.res['ms' + L] || 0)) : [...new Set(P.slots.filter((s) => s.lvl >= q.lvl && s.used < s.n).map((s) => s.lvl))];
      if (levels.length) return [{ m, A, x, levels }];
    }
    return [];
  });
}
/**
 * A party member casts a spell of this level: the DM is asked whether an enemy who sees it counters it. Null when none can;
 * else a promise: true, it goes on (nobody does, the check failed, or 20 seconds passed); false, it was stopped.
 * @returns {Promise<boolean> | null}
 */
export function counteredBy(me, name, level) {
  // (not one that is a reaction itself: what it answers wouldn't wait)
  const quick = [...(B.aslots ? B.aslots.values() : [])].some((s) => s.kind === 'spell' && s.when === 'reaction' && String(s.name).toLowerCase() === String(name).toLowerCase());
  const who = PL.lab || !level || quick ? [] : enemiesAble(me);
  if (!who.length) return null;
  return new Promise((go) => {
    const el = document.createElement('div');
    el.className = 'round dnBk dnCounter mine';
    const done = (on) => {
      clearTimeout(timer);
      el.remove();
      go(on);
    };
    const timer = setTimeout(() => done(true), WAIT);
    el.innerHTML = `<h4>${esc(me.nm || 'Someone')} casts ${esc(name)} (level ${level})</h4><div class="sub">It waits for you, 20 seconds at most. A slot lower than the spell takes a check.</div>` +
      who.map((w, i) => `<div class="row"><span>${esc(w.m.nm || 'An enemy')}: ${esc(w.x.n)}</span>${w.levels.map((L) => `<button data-w="${i}" data-l="${L}" title="Its reaction and a slot of level ${L}">Level ${L}</button>`).join('')}</div>`).join('') + '<div class="row"><button class="primary" data-w="">Let it through</button></div>';
    el.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-w]');
      if (!b) return;
      if (b.dataset.w === '') return done(true);
      clearTimeout(timer);
      el.remove();
      const { m, A, x } = who[+b.dataset.w];
      const L = +b.dataset.l;
      spend(A, { ...x, alt: null, cost: A.kind === 'mon' ? { ['ms' + L]: 1 } : { slot: L } }, 'r', L);
      const ok = L >= level || (await undoCheck(m, x.n, level));
      log(m, [[m.nm || 'Something', 1], [ok ? ` counters ${me.nm || 'the'}’s spell: nothing happens` : ` tries to counter ${me.nm || 'the'}’s spell, and fails`]]);
      go(!ok);
    });
    dock(el);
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
