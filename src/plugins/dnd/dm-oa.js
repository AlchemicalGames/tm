// @ts-check
// Opportunity attacks and "came into your reach", on the DM table: who gets one when a creature moves on its own turn
// (its enemies, near enough, awake, their reaction free, able to see it, no wall between), and with which attacks. A
// player is asked on their screen; for a monster, or a party member with no screen, the DM gets a box naming the attacks.
import { game, board, net, library } from '../table-api.js';
import { oaTrigger } from '../../rules/actions.js';
import { sheetState } from '../../rules/character.js';
import { CLS } from '../../rules/blocks/cls.js';
import { canReact, reachOfMonster } from '../../rules/effects.js';
import { attacksReaching, isHostile, leftReach, openBetween, reachOfCharacter } from '../../rules/combat/opportunity.js';
import { slipsAway, slipsFromStruck } from '../../rules/blocks/fx.js';
import { monsterHas } from '../../rules/combat/features.js';
import { unequippedWeapons } from '../../rules/gear.js';
import { CELL } from '../../stamps/art/index.js';
import { B, hasStruck } from './bar-state.js';
import { charOf, hooks } from './dm.js';
import { monOf } from './creature-facts.js';
import { actAs } from './action-bar.js';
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
}
const openWay = (a, b) => openBetween(a, b, CELL, board.wallsFor({ ...a, sz: 1 }));

function moved(t, was) {
  const { CB } = game;
  // only a creature moving on its own turn: one that is pushed, dragged or teleported (or that the DM moves at another time) provokes nothing
  if (!(CB.on && CB.started) || !t || isMarker(t) || t.forced || (t.cond || []).includes('dead')) return;
  if (!CB.ord[CB.pos] || CB.ord[CB.pos].id !== t.id || !oaTrigger(B.aslots)) return;
  const from = { ...t, x: was.x, y: was.y };
  const slips = slipsAway(t) || (t.k !== 'p' && monsterHas(monOf(t), 'flyby'));
  const free = slipsFromStruck(t); // from those it made a melee attack against this turn
  if (isHostile(t)) return void (net.RS && net.RS.on && fromParty(t, from, slips, free));
  if (t.k !== 'p' || slips) return;
  for (const m of creatures()) {
    if (!isHostile(m) || m.hide || m.lv !== t.lv || (free && hasStruck(t.id, m.id))) continue;
    const ms = B.mon.get(m.id);
    if (!canReact(m, m.npc ? sheetState(m.sh).r : ms && ms.r)) continue;
    const ft = leftReach(m, from, t, reachOf(m), CELL);
    if (ft && sees(m, t) && openWay(m, from)) offerTo(m, t, ft);
  }
}
const reachOf = (m) => (charOf(m) ? reachOfCharacter(charOf(m), sheetState(m.sh)) : reachOfMonster(monOf(m)));

// an enemy moved: the characters whose reach it left, or came into
function fromParty(t, from, slips, free) {
  // never one the players can't see (hidden by the DM, out of their sight): its id isn't sent
  if (t.hide || (game.tokPlayers && !game.tokPlayers(t, from.x, from.y))) return;
  for (const pt of board.V.tokens) {
    if (pt.k !== 'p' || !pt.ch || pt.lv !== t.lv || !canReact(pt, sheetState(pt.sh).r) || !sees(pt, t)) continue;
    const c = charOf(pt);
    if (!c) continue;
    const reach = reachOfCharacter(c, sheetState(pt.sh));
    const ft = leftReach(pt, from, t, reach, CELL);
    // a feature that stops a creature (Sentinel's slot) gets its opportunity attack even when it disengaged
    if (ft && (!slips || (CLS.read && CLS.read.oaStops(c))) && !(free && hasStruck(t.id, pt.id)) && openWay(pt, from)) offerTo(pt, t, ft);
    // one with an 'enters reach' trigger (Polearm Master, Brace, Halo of Spores) when it comes that near
    if (openWay(pt, t)) offerSlots(pt, 'enters reach', t, {}, 'm', { came: from, reach });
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
      const ms = B.mon.get(m.id) || { a: 0, b: 0, r: 0, x: 0, ft: 0, dsh: 0, px: m.x, py: m.y, rs: {} };
      ms.r = 1;
      B.mon.set(m.id, ms);
    }
    actAs(m.id, true);
    setTimeout(() => reactAttack(t.id, { label: 'opportunity attack', w: L[k - 1] ? L[k - 1].id : '', ft }), 50);
  };
  b.append(el); // it stays (and nudges) until it is answered or no longer matters
  return shut;
}
