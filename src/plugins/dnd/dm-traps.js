// @ts-check
// A trap under somebody's feet, on the DM table: when one of the party walks over (or lands on) a trap that hasn't gone
// off, a card asks the DM whether it does. Only he sees it: a hidden trap stays the players' to find.
import { game, board } from '../table-api.js';
import { dock } from '../play/index.js';
import { mapScene } from '../../engine/scene/index.js';
import { esc } from '../../ui/html.js';
import { hooks } from './dm.js';

let panel = /** @type {() => HTMLElement} */ (/** @type {unknown} */ (null));
export function trapsStart(/** @type {() => HTMLElement} */ box) {
  panel = box;
  const AWAY = [-1e4, -1e4];
  hooks.placed.push((t, was) => { // only where it lands: a teleport, the end of the stairs
    if (t.tp || was.lv !== t.lv) stepped(t, [was.lv === t.lv ? [was.x, was.y] : AWAY, [t.x, t.y]]);
  });
  hooks.moved.push((t, was, way) => {
    if (!t.tp) stepped(t, way.each);
  });
}
function stepped(/** @type {any} */ t, /** @type {number[][]} */ each) {
  if (t.k !== 'p') return;
  for (const { i, name } of board.trapsUnder(t, each)) card(t, i, name);
}
function card(/** @type {any} */ t, /** @type {number} */ i, /** @type {string} */ name) {
  const box = panel();
  const id = t.lv + ':' + i;
  for (const old of box.querySelectorAll('.round.trap')) if (/** @type {HTMLElement} */ (old).dataset.id === id) old.remove(); // one card for each trap
  const el = document.createElement('div');
  el.className = 'round trap';
  el.dataset.id = id;
  el.innerHTML = `<h4>A trap</h4><div class="sub">${esc(t.nm || 'Someone')} stepped on it: ${esc(name)}.${t.lv === mapScene.cur ? '' : ' It is on another level.'}</div><div class="row"><button type="button" class="primary" data-t="go" title="Its animation and sound, on every screen that can see it">Spring it</button><button type="button" data-t="no" title="Nothing happens; the players hear nothing of it">Leave it</button></div>`;
  el.addEventListener('click', async (e) => {
    const b = /** @type {HTMLElement} */ (e.target).closest('[data-t]');
    if (!b) return;
    el.remove();
    if (/** @type {HTMLElement} */ (b).dataset.t !== 'go') return;
    const lv = +id.split(':')[0];
    if (lv !== mapScene.cur) await board.showLevel(lv);
    if (lv === mapScene.cur && !board.V.sprung.has(i)) board.springTrap(i); // (a sprung one would be set again)
    game.tokChanged();
  });
  box.append(el);
  dock(box);
}
