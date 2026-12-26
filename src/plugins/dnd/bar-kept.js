// @ts-check
// What an Action bar has in hand and a refresh of the page would lose: an attack the DM hasn't called yet, a hit or a save
// whose damage isn't rolled, an armed smite, what was used once this turn and (on the DM table) what the monsters have
// used. A player's page keeps it in this tab; the DM table's goes into its session (kept.js).
import { game, net } from '../table-api.js';
import { B, BAR } from './bar-state.js';
import { onVerdict, saveNext, waitVerdict } from './bar-flow.js';

const KEY = 'tm1:bar';
/** An attack without what the page makes afresh (who it is, its target). */
const plain = (/** @type {any} */ P) => ({ who: P.A.t.id, t: P.t, to: P.tgt ? P.tgt.id : '', r: P.r, extra: P.extra });

export function keepBar() {
  const due = B.due && B.next && B.next.dataset.due === B.due.id ? B.due : null;
  return {
    key: B.turnKey, once: B.once, smite: B.smite, mon: [...B.mon],
    struck: B.struck && { k: B.struck.k, s: [...B.struck.s] },
    acted: B.acted instanceof Set ? [...B.acted] : B.acted,
    wait: [...B.pend.values()].filter((P) => P.kind === 'atk').map(plain),
    due: !due ? null : due.kind === 'hit' ? { kind: 'hit', m: due.m, P: plain(due.P) } : { kind: 'save', who: due.A.t.id, t: due.t, d: due.d, sid: due.id, head: due.head, dice: due.dice() },
  };
}
/** This creature's bar, whoever the DM is acting as. */
function actorFor(/** @type {string} */ id) {
  const prev = B.actAs;
  if (B.role === 'dm') B.actAs = id;
  try {
    const A = B.aslots && BAR.actor ? BAR.actor() : null;
    return A && A.t.id === id && (A.kind === 'mon' || A.c) ? A : null;
  } finally {
    B.actAs = prev;
  }
}
/** Put back what keepBar kept: at once what the turn has seen, and the open attacks once the bar has its slots. */
export function useBar(/** @type {any} */ K) {
  if (!K) return;
  Object.assign(B, { turnKey: K.key || '', monKey: K.key || '', once: K.once || {}, smite: K.smite || null, acted: Array.isArray(K.acted) ? new Set(K.acted) : K.acted || null, struck: K.struck ? { k: K.struck.k, s: new Set(K.struck.s) } : null });
  if (B.role === 'dm') B.mon = new Map(K.mon || []);
  const open = [...(K.wait || []), ...(K.due ? [K.due] : [])];
  B.hold = K.key && K.key !== 'out' ? Infinity : 0;
  let tries = 0;
  /** @type {any[]} */
  const early = []; // decided before the bar had its slots again
  const hear = (/** @type {any} */ e) => early.push(e.detail);
  addEventListener('tm1:verdict', hear);
  const again = setInterval(() => {
    const ids = open.map((x) => (x.P || x).who);
    const all = ids.map(actorFor);
    const there = B.role === 'dm' || (B.aslots && BAR.actor && BAR.actor());
    if ((!there || all.some((A) => !A)) && ++tries < 60) return;
    if (B.hold) B.hold = Date.now() + 4000;
    clearInterval(again);
    removeEventListener('tm1:verdict', hear);
    const same = K.key === B.turnKey; // the turn they belong to is still going on
    for (const [i, x] of open.entries()) if (all[i]) reopen(x, all[i], same);
    for (const m of early) onVerdict(m);
  }, 300);
}
function reopen(/** @type {any} */ x, /** @type {any} */ A, /** @type {boolean} */ same) {
  if (x.kind === 'save') return void (same && saveNext(A, x.t, x.d, x.sid, x.head, () => x.dice));
  const P = x.P || x;
  const tgt = P.to ? game.tokById(P.to) : null;
  if (P.to && !tgt) return;
  if (x.kind === 'hit') {
    if (!same) return;
    B.pend.set(P.r.id, { A, t: P.t, tgt, r: P.r, extra: P.extra, kind: 'atk' });
    return onVerdict(x.m);
  }
  if (same) waitVerdict(A, P.t, tgt, P.r, P.extra);
  else B.pend.set(P.r.id, { A, t: P.t, tgt, r: P.r, extra: P.extra, kind: 'atk' });
  if (B.role === 'player') net.rpSend({ t: 'act', k: 'react', c: 'verdict', rid: P.r.id }); // decided while this page was away?
}
/** A player's page: kept in this tab, for this character. */
export function keepInTab() {
  const tok = () => (net.RPS && net.RPS.tok) || '';
  /** @type {any} */
  let K = null;
  try {
    K = JSON.parse(sessionStorage.getItem(KEY) || 'null');
  } catch {
    // nothing kept, or no storage: a fresh bar
  }
  // the bar can be up before the table has said whose page this is
  const mine = () => {
    if (!K || !tok()) return !K;
    if (K.tok === tok()) useBar(K);
    K = null;
    return true;
  };
  if (!mine()) {
    const wait = setInterval(() => mine() && clearInterval(wait), 100);
  }
  addEventListener('pagehide', () => {
    if (K) return; // refreshed again before that: what is stored still counts
    try {
      sessionStorage.setItem(KEY, JSON.stringify({ ...keepBar(), mon: [], tok: tok() }));
    } catch {
      // no storage: a refresh starts afresh
    }
  });
}
