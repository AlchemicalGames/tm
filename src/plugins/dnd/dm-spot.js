// @ts-check
// A player aims at a square inside Fog Cloud or Darkness: their page doesn't know what is there, so the DM says. The creature
// stays unseen: the player hears only that something is there, and rolls against "something unseen".
import { dock, toPlayer } from '../play/index.js';
import { CELL } from '../../stamps/art/index.js';
import { gapFt } from '../../rules/effects.js';
import { esc } from '../../ui/html.js';
import { log } from './dm.js';
import { creatures } from './creatures.js';

/** The creatures the DM may mean, those standing on the spot first, then the ones beside it. @param {any[]} list @param {any} spot */
export const whoMayBe = (list, spot) => list.map((t) => ({ t, ft: gapFt(t, spot, CELL) })).filter((q) => q.ft <= 5).sort((a, b) => a.ft - b.ft).slice(0, 6);

/** The DM's card: who is in the square this player aims at? @param {any} p @param {any} me @param {any} d @param {HTMLElement} box */
export function whatIsThere(p, me, d, box) {
  const spot = { x: d.x || 0, y: d.y || 0, lv: me.lv, sz: 1 };
  const near = whoMayBe(creatures().filter((/** @type {any} */ t) => t.lv === me.lv && t.id !== me.id && !(t.cond || []).includes('dead')), spot);
  for (const el of box.querySelectorAll('.round.spot')) if (/** @type {HTMLElement} */ (el).dataset.id === me.id) el.remove(); // aimed again: one card
  const el = document.createElement('div');
  el.className = 'round spot';
  el.dataset.id = me.id;
  const there = near.length && near[0].ft <= 0;
  el.innerHTML = `<h4>Something unseen?</h4><div class="sub">${esc(me.nm || 'Someone')} aims ${esc(d.txt || 'an attack')} at a square they can’t see into. ${there ? 'What is there stays hidden.' : 'Nothing stands in it.'}</div><div class="row">` +
    near.map((q, i) => `<button type="button" data-i="${i}" class="${i === 0 && there ? 'primary' : ''}" title="They attack it, without learning what it is">${esc(q.t.nm || 'Someone')}${q.ft > 0 ? ' (beside it)' : ''}</button>`).join('') +
    `<button type="button" data-i="" class="${there ? '' : 'primary'}" title="The attack or spell is used up and hits nothing">Nobody there</button></div>`;
  el.addEventListener('click', (e) => {
    const b = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (e.target).closest('[data-i]'));
    if (!b) return;
    el.remove();
    const q = b.dataset.i ? near[+b.dataset.i] : null;
    log(me, [[me.nm || 'Someone', 1], [' aims at an unseen square: '], [q ? q.t.nm || 'someone' : 'nobody there']], true);
    toPlayer(p, { t: 'saveEnd', sid: d.sid, ok: q ? 1 : 0, ...(q ? { to: q.t.id } : {}) });
  });
  box.append(el);
  dock(box);
}
