// @ts-check
// The offers that are open: every reaction, choice and death save the DM table has asked a player (or the DM, for a party
// member with no screen) and that nobody has answered yet. The table keeps each one, takes it back when it no longer
// matters (the DM decided, the turn passed, the reaction went on something else, the fight ended, its creature is gone),
// sends it again when the player's page is reloaded, and is the one who says whether an answer still counts: a "yes"
// first asks here (`take`), and only then does the page spend a slot or the reaction.
import { game, net } from '../table-api.js';
import { toPlayer } from '../play/index.js';
import { sheetState } from '../../rules/character.js';
import { canReact } from '../../rules/effects.js';
import { B, BAR } from './bar-state.js';
import { prompt as barPrompt, saveEnd as closeBox } from './action-bar.js';

const OUT_OF_FIGHT = 600000; // with no turns to go by, an offer waits ten minutes
/** @type {Map<string, any>} id → { pid, tok, msg, at, turn, fight, ds, where: 'player' | 'dm' | 'panel', live, shut } */
const OPEN = new Map();
let n = 0;

/** The player at the screen of this token, or null (silent for 16 s = no screen). */
export function playerOf(t) {
  if (!t || !net.RS || !net.RS.on) return null;
  for (const p of net.RS.pl.values()) if (p.on && p.tok === t.id && !(net.RS.away && net.RS.away.has(t.id))) return p;
  return null;
}
const current = () => {
  const { CB } = game;
  return CB && CB.on && CB.started && CB.ord[CB.pos] ? { id: CB.ord[CB.pos].id, key: `${CB.round}:${CB.ord[CB.pos].id}` } : null;
};
/** The bar of a creature, as if the DM were acting as it (his own pick isn't touched): its slots and what it can pay. */
export function actorOf(t) {
  const prev = B.actAs || '';
  B.actAs = t.id;
  try {
    return BAR.actor ? BAR.actor() : null;
  } finally {
    B.actAs = prev;
  }
}
/** The DM's own pop-up, acting as this creature while it is made (a click on it acts as them). */
function dmBox(t, msg) {
  const prev = B.actAs || '';
  B.actAs = t.id;
  try {
    barPrompt({ ...msg, for: t.nm || 'Them' });
  } finally {
    B.actAs = prev;
  }
}
/**
 * Ask this creature's player, or the DM when it has no screen. `live`: whether it still matters, besides what every offer
 * goes by; `panel`: the DM's own box for it, made by whoever asks ((pid) → how to close it). Returns the offer's id.
 */
export function askOf(t, msg, { live = null, panel = null } = {}) {
  const pid = 'q' + Date.now().toString(36).slice(-6) + (n++).toString(36);
  // the same thing again (it came back and left once more): the new offer takes the old one's place
  const same = (m) => ['t', 'kind', 'id', 'sid', 'to', 'rid'].every((k) => (m[k] || '') === (msg[k] || ''));
  for (const e of [...OPEN.values()]) if (e.tok === t.id && same(e.msg)) withdraw(e.pid);
  const cur = current();
  const s = sheetState(t.sh).ds;
  const e = { pid, tok: t.id, msg: { ...msg, pid }, at: Date.now(), turn: cur && cur.key, live, panel, ds: s[0] + s[1], where: '', shut: null };
  OPEN.set(pid, e);
  put(e, t);
  return pid;
}
function put(e, t) {
  const p = playerOf(t);
  if (p) {
    e.where = 'player';
    toPlayer(p, e.msg);
  } else if (e.panel) {
    e.where = 'panel';
    e.shut = e.panel(e.pid);
  } else {
    e.where = 'dm';
    dmBox(t, e.msg);
  }
}
/** Take an offer back: its box goes, wherever it is. */
export function withdraw(pid) {
  const e = OPEN.get(pid);
  if (!e) return;
  OPEN.delete(pid);
  if (e.where === 'panel') return void (e.shut && e.shut());
  if (e.where === 'dm') return void closeBox({ sid: pid });
  if (e.where === 'back') return;
  const p = playerOf(game.tokById(e.tok));
  if (p) toPlayer(p, { t: 'saveEnd', sid: pid });
}
/** The DM decided the roll these answered. */
export function settled(rid) {
  for (const e of [...OPEN.values()]) if (e.msg.rid && e.msg.rid === String(rid).slice(0, 40)) withdraw(e.pid);
}
/** Is anybody still being asked about this roll? */
export const openFor = (rid) => [...OPEN.values()].some((e) => e.msg.rid === String(rid).slice(0, 40));
const isDown = (t) => (t.hp || 0) <= 0;
/** Does it still matter? */
function matters(e) {
  const t = game.tokById(e.tok);
  if (!t) return false;
  const { kind } = e.msg;
  const cur = current();
  if (kind === 'death') {
    const s = sheetState(t.sh).ds;
    return isDown(t) && s[0] + s[1] === e.ds;
  }
  if (e.msg.id && !game.tokById(e.msg.id)) return false;
  if (e.live && !e.live()) return false;
  if (!e.turn && Date.now() - e.at > OUT_OF_FIGHT) return false;
  if (kind === 'shove' || kind === 'drag') return Date.now() - e.at < OUT_OF_FIGHT; // a choice, not a reaction
  const mine = t.k === 'p' || t.npc ? sheetState(t.sh).r : (B.mon.get(t.id) || {}).r;
  if (e.msg.free ? (t.cond || []).includes('dead') : !canReact(t, mine)) return false;
  if (!e.turn) return true;
  if (!cur) return false; // the fight is over
  if (cur.key === e.turn) return true;
  // what answers one blow goes with its turn; anything else waits until their own turn comes round
  return !(e.msg.rid || ['shield', 'uncanny', 'deflect', 'reduce'].includes(kind)) && cur.id !== e.tok;
}
/** Everything that no longer matters is taken back. */
export function sweep() {
  for (const e of [...OPEN.values()]) if (!matters(e)) withdraw(e.pid);
}
/** Somebody answers: `on` a yes. Whether it still counts (an offer is answered once). */
export function take(t, pid, on = true) {
  const e = OPEN.get(pid);
  if (!e || !t || e.tok !== t.id) return false;
  const ok = matters(e);
  OPEN.delete(pid);
  return on && ok;
}
/** A player's answer: their page waits for ours before it spends anything. */
export function answeredBy(t, d) {
  const ok = take(t, d.rid, !!d.on);
  const p = playerOf(t);
  if (d.on && p) toPlayer(p, { t: 'saveEnd', sid: d.rid, ok: ok ? 1 : 0 });
}
/** A player is back on their screen, or has another character now: what is open for this one, afresh. */
export function resendTo(p, t) {
  sweep();
  for (const e of t ? OPEN.values() : []) {
    if (e.tok !== t.id) continue;
    if (e.where === 'panel' && e.shut) e.shut();
    if (e.where === 'dm') closeBox({ sid: e.pid });
    e.where = 'player';
    toPlayer(p, e.msg);
  }
}
/** The offers still open, as plain data (kept.js); one that goes by something only this page knows (`live`) isn't kept. */
export const keepOffers = () => [...OPEN.values()].filter((e) => !e.live).map(({ live: _l, panel, shut: _s, where: _w, ...e }) => ({ ...e, ...(panel ? { box: 1 } : {}) }));
/** Open again after a refresh: each waits a moment for its player to be back, then goes to the DM. */
export function offersBack(list) {
  for (const e of [...OPEN.values()]) withdraw(e.pid);
  for (const e of list || []) OPEN.set(e.pid, { ...e, live: null, panel: null, shut: null, where: 'back' });
  setTimeout(() => {
    for (const e of [...OPEN.values()]) if (e.where === 'back') {
      const t = game.tokById(e.tok);
      if (!t || e.box) OPEN.delete(e.pid); // (the DM's own box for it can't be made again)
      else put(e, t);
    }
  }, 20000);
}
export function promptsStart() {
  setInterval(sweep, 400);
}
/** For tests: the offers open now. */
export const openOffers = () => [...OPEN.values()].map((e) => ({ pid: e.pid, tok: e.tok, where: e.where, ...e.msg, ...(e.msg.t ? { t: e.msg.t } : {}) }));
