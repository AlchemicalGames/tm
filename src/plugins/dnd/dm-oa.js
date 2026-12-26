// @ts-check
// Opportunity attacks and "came into your reach", on the DM table: who gets one when a creature moves on its own turn
// (its enemies, near enough, awake, their reaction free, able to see it, no wall between), and with which attacks. A
// player is asked on their screen; for a monster, or a party member with no screen, the DM gets a box naming the attacks.
import { game, board, net, library } from '../table-api.js';
import { oaTrigger } from '../../rules/actions.js';
import { sheetState } from '../../rules/character.js';
import { CLS } from '../../rules/blocks/cls.js';
import { canReact, reachOfMonster } from '../../rules/effects.js';
import { attacksReaching, isHostile, leftAlong, openBetween, reachOfCharacter } from '../../rules/combat/opportunity.js';
import { slipsAway, slipsFromStruck } from '../../rules/blocks/fx.js';
import { monsterHas } from '../../rules/combat/features.js';
import { unequippedWeapons } from '../../rules/gear.js';
import { CELL } from '../../stamps/art/index.js';
import { B, hasStruck, stateOf } from './bar-state.js';
import { charOf, hooks } from './dm.js';
import { monOf } from './creature-facts.js';
import { actAs, monTurn } from './action-bar.js';
import { reactAttack } from './reactions.js';
import { actorOf, askOf, take } from './dm-prompts.js';
import { creatures, isMarker } from './creatures.js';
import { offerSlots, sees } from './dm-offers.js';
import { oaShow, oaClear } from './drag-warn.js';
import { esc } from '../../ui/html.js';

let panel = /** @type {() => HTMLElement} */ (/** @type {unknown} */ (null));
export function oaStart(box) {
  panel = box;
  hooks.moved.push(moved);
  hooks.placed.push((t, was) => t.lv !== was.lv && moved(t, was, { each: [[was.x, was.y]], gone: true })); // up or down the stairs
  hooks.turn.unshift(() => monTurn()); // before its first move is counted
}
const openWay = (a, b) => openBetween(a, b, CELL, board.wallsFor({ ...a, sz: 1 }));

/** `way`: every square it walked through; `gone`: it left the level from the last of them. */
function moved(t, was, way) {
  const { CB } = game;
  // only a creature moving on its own turn: one that is pushed, dragged or teleported (or that the DM moves at another time) provokes nothing
  if (!(CB.on && CB.started) || !t || isMarker(t) || t.forced || (t.cond || []).includes('dead')) return;
  if (!CB.ord[CB.pos] || CB.ord[CB.pos].id !== t.id || !oaTrigger(B.aslots)) return;
  const from = { ...t, x: was.x, y: was.y, lv: was.lv };
  const slips = slipsAway(t) || (t.k !== 'p' && monsterHas(monOf(t), 'flyby'));
  const free = slipsFromStruck(t); // from those it made a melee attack against this turn
  if (isHostile(t)) return void (net.RS && net.RS.on && fromParty(t, from, way, slips, free));
  if (t.k !== 'p' || slips) return;
  for (const m of creatures()) {
    if (!isHostile(m) || m.hide || m.lv !== from.lv || (free && hasStruck(t.id, m.id))) continue;
    const ms = B.mon.get(m.id);
    if (!canReact(m, m.npc ? sheetState(m.sh).r : ms && ms.r)) continue;
    const left = leaves(m, from, way, reachOf(m));
    if (left && sees(m, left.at)) offerTo(m, t, left.ft);
  }
}
/** Where the way leaves this creature's reach, with no wall between them there: { ft, at }, or null. */
const leaves = (q, from, way, reach) => leftAlong(q, from, way.gone ? [...way.each, [1e6, 1e6]] : way.each, reach, CELL, { alt: board.V.diag === 'alt', clear: (at) => openWay(q, at) });
const reachOf = (m) => (charOf(m) ? reachOfCharacter(charOf(m), sheetState(m.sh)) : reachOfMonster(monOf(m)));

// an enemy moved: the characters whose reach it left, or came into
function fromParty(t, from, way, slips, free) {
  // never one the players can't see (hidden by the DM, out of their sight): its id isn't sent
  if (t.hide) return;
  for (const pt of board.V.tokens) {
    if (pt.k !== 'p' || !pt.ch || pt.lv !== from.lv || !canReact(pt, sheetState(pt.sh).r)) continue;
    const c = charOf(pt);
    if (!c) continue;
    const reach = reachOfCharacter(c, sheetState(pt.sh));
    const left = leaves(pt, from, way, reach);
    // a feature that stops a creature (Sentinel's slot) gets its opportunity attack even when it disengaged
    if (left && sees(pt, left.at) && game.partySees(from, left.at.x, left.at.y) && (!slips || (CLS.read && CLS.read.oaStops(c))) && !(free && hasStruck(t.id, pt.id))) offerTo(pt, t, left.ft);
    // one with an 'enters reach' trigger (Polearm Master, Brace, Halo of Spores) when it comes that near
    if (!way.gone && sees(pt, t) && game.partySees(t)) offerSlots(pt, 'enters reach', t, {}, 'm', { came: { each: way.each, clear: (at) => openWay(pt, at) }, reach });
  }
}
/** The attacks a creature could make at this distance: [{ id, n }]. */
function attacksOf(m, ft) {
  const A = actorOf(m);
  if (!A || !A.aslots) return [];
  return attacksReaching(A.aslots.a, ft, A.kind === 'pc' && A.c ? unequippedWeapons(A.c, A.st.sh) : null);
}
function offerTo(m, t, ft) {
  const L = attacksOf(m, ft).slice(0, 6);
  if (!L.length && monOf(m) && m.k !== 'p') return; // it has nothing that reaches
  askOf(m, { t: 'oa', id: t.id, nm: String(t.nm || 'A creature').slice(0, 64), ft }, { panel: (pid) => dmBox(m, t, ft, L, pid) });
}
/** The DM's box: Attack / Skip, with a button for each attack that reaches. Returns how to close it. */
function dmBox(m, t, ft, L, pid) {
  const b = panel();
  const el = document.createElement('div');
  el.className = 'round oa';
  const buttons = L.length ? L.map((x, i) => `<button class="${i ? '' : 'primary'}" data-o="${i + 1}">${L.length > 1 ? '' : 'Attack with '}${esc(x.n)}</button>`).join('') : '<button class="primary" data-o="1">Attack</button>';
  el.innerHTML = `<h4>Opportunity attack</h4><div class="sub">${esc(m.nm || 'A monster')}${m.k === 'p' ? ' (no screen: yours to play)' : ''} can make an opportunity attack on ${esc(t.nm || 'them')}.</div><div class="row">${buttons}<button data-o="0">Skip</button></div>`;
  oaShow(m.id); // its reach stays drawn while the offer waits
  const shut = () => {
    el.remove();
    oaClear(m.id);
  };
  el.onclick = (e) => {
    const x = e.target.closest('[data-o]');
    if (!x) return;
    shut();
    const k = +x.dataset.o;
    if (!take(m, pid, !!k)) return;
    if (m.k !== 'p' && !m.npc) {
      stateOf(m).r = 1;
    }
    actAs(m.id, true);
    setTimeout(() => reactAttack(t.id, { label: 'opportunity attack', w: L[k - 1] ? L[k - 1].id : '', ft }), 50);
  };
  b.append(el); // it stays (and nudges) until it is answered or no longer matters
  return shut;
}
