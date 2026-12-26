// @ts-check
// Somebody hidden did something that asks others for a save (a spell, an item, a breath): only an attack gives them away by the
// rules, so the DM says whether this did. One card for each creature at a time; it does nothing until he answers.

import { PL, dock } from '../play/index.js';
import { game } from '../table-api.js';
import { esc } from '../../ui/html.js';

/** @type {any} dm-play.js: setCond */
let api = null;
export const hiddenStart = (/** @type {any} */ a) => (api = a);

/** @type {Map<string, HTMLElement>} */
const OPEN = new Map();
const isHidden = (/** @type {any} */ t) => !!t && (t.cond || []).includes('hidden');

/** @param {any} t who did it @param {string} what */
export function noticed(t, what) {
  if (!isHidden(t) || PL.lab || (OPEN.get(t.id) || { isConnected: false }).isConnected) return;
  const el = document.createElement('div');
  el.className = 'round dnHid';
  el.innerHTML = `<h4>${esc(t.nm || 'Someone')} is hidden</h4><div class="sub">They used ${esc(what)}. Does it give them away?</div><div class="rRow"><button class="primary" data-k="end" title="They are no longer hidden">Hidden ends</button><button data-k="stay" title="Nobody noticed where it came from">Still hidden</button></div>`;
  el.addEventListener('click', (e) => {
    const b = /** @type {HTMLElement} */ (e.target).closest('[data-k]');
    if (!(b instanceof HTMLElement)) return;
    el.remove();
    OPEN.delete(t.id);
    const now = game.tokById(t.id);
    if (b.dataset.k === 'end' && isHidden(now)) api.setCond(now, 'hidden', 0, null);
  });
  OPEN.set(t.id, el);
  dock(el);
}
