// @ts-check
// Puddings and jellies split: hit by a damage type that does it (their slot's `split` block), the DM gets a card with a
// Split button. It halves the hit points, makes the creature one size smaller, and puts the other half beside it and next in
// the turn order. They are usually immune to that damage, so a hit that does nothing asks too (dm-verdict.js, dm-play.js).
import { board, game, library } from '../table-api.js';
import { dock, seenByPlayers } from '../play/index.js';
import { B } from './bar-state.js';
import { CELL } from '../../stamps/art/index.js';
import { nextName, splitInto } from '../../rules/mon-after.js';
import { sizeRank } from '../../rules/effects.js';
import { slug } from '../../rules/slots.js';
import { monOf } from './creature-facts.js';
import { spotsBy } from './dm-spots.js';
import { esc } from '../../ui/html.js';

let api = /** @type {any} */ ({}); // dm-play.js: log, panel
export const splitStart = (/** @type {any} */ fns) => (api = fns);

const blockOf = (/** @type {any} */ t) => {
  const m = t && t.k !== 'p' && monOf(t);
  const s = m && B.aslots && B.aslots.get(slug(m.n) + '/r:Split');
  return s && (s.always || []).find((/** @type {any} */ b) => b.b === 'split');
};
const intoOf = (/** @type {any} */ t, /** @type {string[]} */ types) => {
  const b = blockOf(t);
  return b && !(t.cond || []).includes('dead') ? splitInto(b, { hp: t.hp || 0, rank: sizeRank(t, library.srd) }, types) : null;
};

/** Damage of these types hit it, whether or not it hurt: the card, when it splits. */
export function hitBy(/** @type {any} */ t, /** @type {string[]} */ types) {
  if (!intoOf(t, types)) return;
  const box = api.panel();
  for (const el of box.querySelectorAll('.round.split')) if (el.dataset.id === t.id) el.remove(); // hit again: one card
  const el = document.createElement('div');
  el.className = 'round split';
  el.dataset.id = t.id;
  el.innerHTML = `<h4>Split</h4><div class="sub">${esc(t.nm || 'It')} was hit by ${esc(types.join(' and '))}: it splits in two, each one size smaller with half its hit points.</div>` +
    '<div class="row"><button type="button" class="primary" data-k="split">Split</button><button type="button" data-k="no">Not now</button></div>';
  el.addEventListener('click', (e) => {
    const b = /** @type {HTMLElement} */ (e.target).closest('[data-k]');
    if (!b) return;
    el.remove();
    if (/** @type {HTMLElement} */ (b).dataset.k === 'split') split(t, types);
  });
  box.append(el);
  dock(box);
}

function split(/** @type {any} */ t, /** @type {string[]} */ types) {
  const into = game.tokById(t.id) === t && intoOf(t, types); // as it is now: it may have been hurt since
  if (!into) return;
  const was = t.sz || 1;
  t.spl = (t.spl || 0) + 1;
  t.sz = into.sz;
  if (was !== into.sz) { // it keeps the top left corner of the squares it stood on
    t.x += ((into.sz - was) / 2) * CELL;
    t.y += ((into.sz - was) / 2) * CELL;
    t.forced = 1; // it didn't walk: no opportunity attacks
  }
  game.dispatch({ type: 'setStats', tokenId: t.id, stats: { hpMax: into.hp, hp: into.hp } });
  const [[x, y] = [t.x, t.y]] = spotsBy(t, 1);
  const two = { id: game.tokId(), k: t.k, nm: nextName(t.nm || 'It', board.V.tokens.map((/** @type {any} */ o) => String(o.nm || ''))), mon: t.mon, sz: t.sz, col: t.col, cond: [], hide: !!t.hide, lv: t.lv, x, y, hp: into.hp, hpMax: into.hp, spl: t.spl };
  board.V.tokens.push(two);
  const CB = game.CB;
  const at = CB && CB.started ? CB.ord.find((/** @type {any} */ o) => o.id === t.id) : null;
  if (at) {
    game.cbInsert({ id: two.id, init: at.init, tb: at.tb - 0.001 }); // straight after it
    game.cbChanged();
  }
  api.log(t, [[t.nm || 'It', 1], [' splits in two']], !seenByPlayers(t));
  game.tokChanged();
}
