// @ts-check
// Take Cover on the DM table: a creature takes cover, the DM says how much, and it lasts until the creature moves for any
// reason. The app doesn't work cover out from the map: it counts against everyone, and the attack card (dm-verdict.js) has a
// tick to leave it out of one attack.
import { dock, PL } from '../play/index.js';
import { CELL } from '../../stamps/art/index.js';
import { COVERS, coverOf, leftPlace } from '../../rules/cover.js';
import { esc } from '../../ui/html.js';
import { hooks } from './dm.js';

let api = /** @type {any} */ ({}); // dm-play.js: setCond, logUse, panel
export function coverStart(fns) {
  api = fns;
  hooks.placed.push((t, was) => {
    if (coverOf(t) && leftPlace(t, was, CELL)) give(t, '');
  });
}
/** This much cover (a marker), and no other; '' for none. */
function give(t, key) {
  for (const c of Object.keys(COVERS)) if (c !== key && (t.cond || []).includes(c)) api.setCond(t, c, 0, null);
  if (key) api.setCond(t, key, 1, t);
}
/** Someone takes cover: the DM's card asks how much. */
export function takeCover(t) {
  if (!t) return;
  api.logUse(t, 'takes cover', null, '');
  if (PL.lab) return give(t, 'coverhalf'); // the Lab plays a slot with no clicks
  const box = api.panel();
  for (const el of box.querySelectorAll('.round.cover')) if (/** @type {HTMLElement} */ (el).dataset.id === t.id) el.remove(); // asked again: one card
  const el = document.createElement('div');
  el.className = 'round cover';
  el.dataset.id = t.id;
  el.innerHTML = `<h4>Take cover</h4><div class="sub">${esc(t.nm || 'Someone')} takes cover. How much? It lasts until they move.</div><div class="row">` +
    Object.entries({ ...COVERS, '': 'No cover' }).map(([k, n]) => `<button type="button" data-c="${k}">${n}</button>`).join('') + '</div>';
  el.addEventListener('click', (e) => {
    const b = /** @type {HTMLElement} */ (e.target).closest('[data-c]');
    if (!b) return;
    el.remove();
    give(t, /** @type {HTMLElement} */ (b).dataset.c || '');
  });
  box.append(el);
  dock(box);
}
