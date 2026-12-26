// @ts-check
// The DM table's D&D part through a refresh of the page: whose turn it had begun, the save rounds still open, the attacks
// waiting for the DM, the offers nobody has answered, and what the bar had in hand. It travels in the session (and in a
// saved game) as plain data; what a save's result does is made again from the slot it came from (`src`).
import { game } from '../table-api.js';
import { castSaves, destroyWork, hitsBack, keepHits } from './dm-acts.js';
import { landSaves } from './dm-land.js';
import { zoneAgain } from './dm-spells.js';
import { keepHolds, riderSave, useHolds } from './dm-riders.js';
import { cardsBack, keepCards } from './dm-verdict.js';
import { keepOffers, offersBack } from './dm-prompts.js';
import { keepBar, useBar } from './bar-kept.js';
import { keepStirred, useStirred } from './dm-rage.js';
import { turnBegun } from './dm.js';

/** @type {any} dm-play.js: { rounds: Map, draw, last, setLast } */
let api = null;
export const keptStart = (/** @type {any} */ a) => (api = a);

const WORK = ['onFail', 'onSave', 'onDamage', 'immune'];
/** A save round as plain data. `hand`: it does something that can't be made again, so the DM is told. */
function plainRound(/** @type {any} */ r) {
  const { shut: _s, rolling: _r, onFail: _f, onSave: _o, onDamage: _d, immune: _i, ...rest } = r;
  return { ...rest, ...(!r.src && WORK.some((k) => r[k]) ? { hand: 1 } : {}) };
}
/** What its results do, from where it came from. */
function workOf(/** @type {any} */ src) {
  if (src && src.k === 'zone') return zoneAgain(src);
  if (src && src.k === 'undead') return destroyWork(src);
  const by = src && game.tokById(src.k === 'rider' ? src.by : src.cast.me);
  if (!by) return null;
  if (src.k === 'rider') {
    const S = riderSave(by, src.t, src.R, src.at);
    return Object.fromEntries(WORK.map((k) => [k, S[k]]));
  }
  const cast = { ...src.cast, me: by };
  if (src.k === 'cast') return castSaves(cast);
  return { onFail: landSaves({ list: src.list, cast }).onFail };
}
export const keep = () => ({ turn: turnBegun(), last: api.last(), rounds: [...api.rounds.values()].map(plainRound), cards: keepCards(), offers: keepOffers(), holds: keepHolds(), hits: keepHits(), stirred: keepStirred(), bar: keepBar() });

/** The bar's own part goes back before the bar first looks at whose turn it is. */
export const barBack = (/** @type {any} */ K) => K && useBar(K.bar);
export function putBack(/** @type {any} */ K) {
  if (!K) return;
  api.setLast(K.last || '');
  api.rounds.clear();
  for (const r of K.rounds || []) {
    const work = r.src ? workOf(r.src) : null;
    api.rounds.set(r.sid, { ...r, ...Object.fromEntries(WORK.map((k) => [k, null])), ...work, at: Date.now(), ...(r.src && !work ? { hand: 1 } : {}),
      pend: !!r.pend && r.rows.some((/** @type {any} */ x) => x.total === null && x.st !== 'done' && x.st !== 'skip') }); // all in, and only waiting for a reaction: the DM's Apply
  }
  useHolds(K.holds);
  hitsBack(K.hits);
  useStirred(K.stirred);
  cardsBack(K.cards);
  offersBack(K.offers);
  api.draw();
}
