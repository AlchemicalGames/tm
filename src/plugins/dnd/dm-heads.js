// @ts-check
// A hydra's heads (or a creature's tentacles) on the DM table: enough damage in one turn takes one, two grow back for each
// at the end of its turn unless fire touched it, and with none left it dies. How many are gone is a counter on its bar
// (rules/monsters.js monsterResources 'heads'), so the DM can put it right with a click; Multiattack bites once for each.
import { game } from '../table-api.js';
import { headsOf } from '../../rules/mon-traits.js';
import { monOf } from './creature-facts.js';
import { typesOf } from './dm-regen.js';
import { card, name } from './dm-mon-traits.js';
import { stateOf } from './bar-state.js';
import { slay } from './dm-cast.js';
import { log } from './dm.js';

/** @type {any} dm-play.js: healTok */
let api = null;
export const headsStart = (/** @type {any} */ a) => (api = a);
/** How many it has now, 0 when it has none to count. */
export function headsNow(/** @type {any} */ t) {
  const h = headsOf(monOf(t));
  return h ? Math.max(0, h.n - (stateOf(t).rs.heads || 0)) : 0;
}
/** @type {Map<string, { k: string, n: number, cut: boolean }>} creature → the damage it took this turn */
const TOOK = new Map();
const turnKey = () => (game.CB && game.CB.on && game.CB.started ? `${game.CB.round}:${game.CB.pos}` : `t${Math.floor(Date.now() / 60000)}`);

/** Damage landed (hooks.landed). */
export function onLanded(/** @type {any} */ t, /** @type {number} */ dmg, /** @type {any} */ roll) {
  const h = t && t.k !== 'p' && dmg > 0 ? headsOf(monOf(t)) : null;
  if (!h || (t.cond || []).includes('dead')) return;
  const S = stateOf(t).rs; // (its counters: the rest starts afresh with its turn)
  if (h.stop && typesOf(roll).includes(h.stop)) S.hdStop = 1;
  const was = TOOK.get(t.id);
  const x = was && was.k === turnKey() ? was : { k: turnKey(), n: 0, cut: false };
  x.n += dmg;
  TOOK.set(t.id, x);
  if (x.cut || x.n < h.cut || !headsNow(t)) return;
  x.cut = true;
  S.heads = (S.heads || 0) + 1;
  S.hdLost = (S.hdLost || 0) + 1;
  const one = h.what.replace(/s$/, '');
  const left = headsNow(t);
  log(t, [[name(t), 1], [`: a ${one} dies (${left} left)`]], true);
  game.tokChanged();
  card(`${name(t)}: a ${one} dies`, `${x.n} damage in one turn. ${left ? `${left} left.` : h.dies ? 'That was the last one: it dies.' : 'That was the last one.'}`, [
    left || !h.dies ? ['OK', () => {}] : ['It dies', () => slay(t, null, 'its last head')],
    ['Undo', () => {
      const now = stateOf(t).rs;
      now.heads -= 1;
      now.hdLost = Math.max(0, (now.hdLost || 0) - 1);
      game.tokChanged();
    }],
  ]);
}
/** Its turn has ended: what grows back. */
export function onTurnEnd(/** @type {any} */ t) {
  const h = t && t.k !== 'p' ? headsOf(monOf(t)) : null;
  if (!h) return;
  const S = stateOf(t).rs;
  const lost = S.hdLost || 0;
  const stop = S.hdStop;
  S.hdLost = 0;
  S.hdStop = 0;
  if (!lost || !h.grows || (t.cond || []).includes('dead')) return;
  const n = lost * h.grows;
  /** @type {[string, () => void]} */
  const grow = [`Grow ${n}`, () => {
    const now = stateOf(t).rs;
    now.heads = (now.heads || 0) - n;
    if (h.heal) api.healTok(t, h.heal * n, t, {});
    log(t, [[name(t), 1], [` grows ${n} ${h.what} (${headsNow(t)} now)`]]);
    game.tokChanged();
  }];
  /** @type {[string, () => void]} */
  const none = ['None grow', () => {}];
  card(`${name(t)}: ${h.what} grow back`, stop ? `It took ${h.stop} damage since its last turn, so none grow.` : `${lost} died since its last turn: ${n} grow, and it regains ${h.heal * n} hit points.`, stop ? [none, grow] : [grow, none]);
}
