// @ts-check
// When a rage is over before its minute (the DM table): at once when the barbarian falls unconscious (Relentless Rage's
// save is let finish first), and, once its turn ends with no attack made and no damage taken since its last one, when the
// DM says so. Persistent Rage (15th level) goes on through an idle turn.
import { game, board } from '../table-api.js';
import { dock, seenByPlayers } from '../play/index.js';
import { characterHas } from '../../rules/combat/features.js';
import { charOf, hooks, log } from './dm.js';
import { esc } from '../../ui/html.js';

/** @type {any} dm-play.js: { setCond, rounds } */
let api = null;
/** Who has attacked or been hurt since their last turn ended. @type {Set<string>} */
const busy = new Set();
/** @type {Map<string, HTMLElement>} */
const cards = new Map();
const rages = (/** @type {any} */ t) => !!t && (t.cond || []).includes('raging');

export function rageStart(/** @type {any} */ a) {
  api = a;
  hooks.roll.unshift((/** @type {any} */ roll) => {
    if (roll.who && (roll.dice || []).includes(20) && /attack/i.test(roll.label || '') && !/damage|save/i.test(roll.label)) stirred(roll.who.id);
    return false;
  });
  hooks.landed.push((/** @type {any} */ t, /** @type {number} */ dmg) => dmg > 0 && t && stirred(t.id));
}
function stirred(/** @type {string} */ id) {
  busy.add(id);
  shut(id);
}
function shut(/** @type {string} */ id) {
  cards.get(id)?.remove();
  cards.delete(id);
}
export const keepStirred = () => [...busy];
export function useStirred(/** @type {string[]} */ ids) {
  busy.clear();
  for (const id of ids || []) busy.add(id);
}
/** Its turn has just ended. */
export function rageTurnOver(/** @type {any} */ t) {
  if (!t) return;
  const idle = !busy.delete(t.id);
  shut(t.id);
  if (!idle || !rages(t) || (t.k === 'p' && characterHas(charOf(t), 'persistent-rage'))) return;
  const el = document.createElement('div');
  el.className = 'dnSaveP dnRage';
  el.innerHTML = `<h3>${esc(t.nm || 'They')}: does the rage end?</h3><p>No attack made and no damage taken since the last turn: by the rules the rage is over.</p><div class="row"><button type="button" class="primary" data-g="1">End the rage</button><button type="button" data-g="0">Keep raging</button></div>`;
  el.onclick = (e) => {
    const b = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('[data-g]'));
    if (!b) return;
    shut(t.id);
    if (b.dataset.g === '1' && rages(t)) api.setCond(t, 'raging', 0, null);
  };
  cards.set(t.id, el);
  dock(el);
}
/** Once a second: whoever is down rages no more. */
export function rageTick() {
  for (const [id] of cards) if (!rages(game.tokById(id))) shut(id);
  for (const t of board.V.tokens) {
    if (!rages(t) || !(t.cond || []).includes('unconscious')) continue;
    const saving = [...api.rounds.values()].some((r) => r.up1 && r.rows.some((/** @type {any} */ x) => x.id === t.id && x.total === null && x.st !== 'skip' && x.st !== 'done'));
    if (saving) continue;
    api.setCond(t, 'raging', 0, null);
    log(t, [[t.nm || 'Someone', 1], [' is down: the rage ends']], !seenByPlayers(t));
  }
}
