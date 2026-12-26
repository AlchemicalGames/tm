// @ts-check
// A spell is over, on the DM table: what it changed or brought goes with it. Another shape (Polymorph, Wild Shape) changes back, with
// what was left of the damage that ended it; a creature it summoned disappears, or stays and turns on its caster when the slot says
// so (Conjure Elemental, its concentration broken). Each carries the id of the concentration that holds it (`tf.cc`, `sumCc`).
// Loaded with dm-blocks.js; dm-spells.js reaches it.
import { game, board, ui } from '../table-api.js';
import { seenByPlayers } from '../play/index.js';
import { askDead } from './dm-death.js';
import { concIdle } from './dm-ends.js';
import { log, sendSheet, setCharHp } from './dm.js';

const say = (/** @type {any} */ t, /** @type {string} */ text) => log(t, [[t.nm || 'Someone', 1], [text]], !seenByPlayers(t));

/** It has its own shape and hit points again. `why`: for the log. */
export function revert(/** @type {any} */ t, why = '') {
  const F = t.tf;
  if (!F) return;
  const past = F.past || 0; // damage left over from the blow that ended it
  const fell = (t.cond || []).includes('unconscious'); // the shape was knocked out, not its owner
  delete t.tf;
  delete t.shp;
  t.mon = F.mon || undefined;
  if (!t.mon) delete t.mon;
  t.sz = F.sz || 1;
  if (F.spd) t.spd = F.spd;
  const cond = (t.cond || []).filter((/** @type {string} */ c) => c !== 'dead' && c !== 'unconscious' && !(c === 'prone' && fell));
  const own = Math.max(0, (F.hp || 0) - past);
  game.dispatch({ type: 'setStats', tokenId: t.id, stats: { hpMax: F.hpMax, aid: F.aid, cond, ...(t.k === 'p' ? {} : { hp: F.hp }) } });
  if (t.k === 'p') {
    setCharHp(t, own);
    t.sh = { ...(t.sh || {}), ax: F.ax || [] };
  } else if (past && F.hpMax > 0) game.dispatch({ type: 'setHp', tokenId: t.id, hp: own, death: game.deathOf(t) });
  say(t, ` changes back to their own form${why ? ` (${why})` : ''}${past ? `, and takes the ${past} damage left over` : ''}`);
  if (t.k === 'p') {
    const over = past - (F.hp || 0);
    if (own <= 0 && F.hpMax > 0 && over >= F.hpMax) askDead(t, { title: 'Massive damage', why: `${over} damage past 0 HP, with ${F.hpMax} maximum HP: by the rules that’s instant death.`, how: 'massive damage' });
    sendSheet(t);
  }
  game.tokChanged();
  concIdle(F.cc); // it held nothing else: its caster can stop
}

/** Take summoned creatures off the map. */
export function dismiss(/** @type {any[]} */ gone, why = '') {
  if (!gone.length) return;
  board.V.tokens = board.V.tokens.filter((/** @type {any} */ o) => !gone.includes(o));
  for (const o of gone) say(o, ` disappears${why ? ` (${why})` : ''}`);
  game.tokChanged();
  for (const cc of new Set(gone.map((o) => o.sumCc))) concIdle(cc);
}

/** A concentration (its id) is over. `willing`: its caster let it go, or its time was up; otherwise it was broken. */
export function over(/** @type {string} */ id, willing = false) {
  for (const t of board.V.tokens) if (t.tf && t.tf.cc === id) revert(t, 'the spell ended');
  const held = board.V.tokens.filter((/** @type {any} */ o) => o.sumCc === id);
  for (const o of held) delete o.sumCc;
  dismiss(held.filter((/** @type {any} */ o) => willing || !o.sumHo), 'the spell ended');
  for (const o of willing ? [] : held.filter((/** @type {any} */ x) => x.sumHo)) {
    delete o.own;
    delete o.sumHo;
    o.k = o.k === 'm' ? 'n' : 'm';
    say(o, ' is no longer under control: it is hostile now');
    ui.toast(`${o.nm || 'The creature'} stays until its hour is up, and is hostile: you run it.`, true);
    game.tokChanged();
  }
}

/** Dispel Magic, or the DM: this creature's other shape ends, or the creature itself goes. */
export function endOwn(/** @type {any} */ x, /** @type {'shape' | 'summons'} */ own, why = 'the spell ended') {
  if (own === 'shape') revert(x, why);
  else dismiss([x], why);
}
