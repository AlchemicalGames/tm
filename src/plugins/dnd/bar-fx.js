// @ts-check
// the row of effect icons above the action bar (tm1.15.0-plan.md, A4): the shown creature's effects (a
// player's own token; the DM's: whoever they act as), right-aligned over the bar so the DM's "acting as" label keeps its
// place. Up to 8 show; a "+3" chip opens the rest. Hovering a chip opens the same popup as a badge on the map
// (fx-pop.js, loaded the first time). Before them, buttons that end something: the spell it concentrates on, another shape;
// a second click says yes. Never HP or a DC: the popup only says what effect-info.js says.
import { game, ui } from '../table-api.js';
import { effectIconSvg, iconKey } from '../../ui/effect-icons.js';
import { conditionName } from '../../rules/condition-rules.js';
import { esc } from '../../ui/html.js';

const CSS = `#dnFx{position:fixed;left:calc(50% + 450px * var(--ui,1));bottom:calc((var(--hudB,108px) + 18px) * var(--ui,1));transform:translateX(-100%) scale(var(--ui,1));
transform-origin:100% 100%;display:flex;flex-wrap:wrap-reverse;justify-content:flex-end;gap:5px;max-width:330px;z-index:10}#dnFx[hidden]{display:none}
#dnFx .fx{display:grid;place-items:center;width:28px;height:28px;border-radius:50%;background:#14161b;border:1.5px solid;box-shadow:0 2px 6px rgba(0,0,0,.5);
font:700 11px/1 var(--font-body),system-ui,sans-serif;cursor:default;padding:0}#dnFx .more{color:#cfcabd;border-color:var(--line);cursor:pointer}
#dnFx .end{height:28px;border-radius:14px;padding:0 11px;background:#14161b;border:1.5px solid var(--line);color:var(--gold2);font:600 12px/1 var(--font-body),system-ui,sans-serif;cursor:pointer;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,.5)}
#dnFx .end:hover{border-color:var(--gold2)}#dnFx .end.sure{border-color:#ff8a70;color:#ff8a70}
#dnFx:not(.all) .fx.x{display:none}`;
const MAX = 8;

let el = null;
let tok = null;
/** @type {(t: any, what: string) => void} */
let endIt = () => {};
let popP = null;
const pop = () => (popP ||= import('./fx-pop.js'));
function make() {
  const st = document.createElement('style');
  st.textContent = CSS;
  document.head.append(st);
  el = document.createElement('div');
  el.id = 'dnFx';
  el.hidden = true;
  el.setAttribute('aria-label', 'Effects');
  document.body.append(el);
  el.addEventListener('pointerover', (e) => {
    const b = e.target.closest('.fx[data-c]');
    if (!b || !tok) return;
    const r = b.getBoundingClientRect();
    const ctx = ui.effectContext ? ui.effectContext() : { condMap: game.CONDMAP };
    pop().then((m) => m.showFx(tok, b.dataset.c, ctx, r.left, r.top - 4));
  });
  el.addEventListener('pointerout', (e) => {
    if (e.target.closest('.fx[data-c]')) pop().then((m) => m.hideFx());
  });
  el.addEventListener('click', (e) => {
    if (e.target.closest('.more')) el.classList.toggle('all');
    const b = e.target.closest('.end');
    if (!b || !tok) return;
    if (b.classList.contains('sure')) {
      el.dataset.sig = '-'; // drawn afresh, whatever comes of it
      return endIt(tok, b.dataset.end);
    }
    const said = b.textContent;
    b.classList.add('sure');
    b.textContent = 'Click again to end it';
    setTimeout(() => {
      b.classList.remove('sure');
      b.textContent = said;
    }, 4000);
  });
}

/** The effects a token shows (its badges, without Dead). */
export const shownEffects = (t, condMap) => ((t && t.cond) || []).filter((c) => c !== 'dead' && condMap[c]);

/** What it can end by itself: its concentration; a shape with no concentration of its own behind it (the DM: any shape). */
export function ending(t) {
  const conc = (t.cond || []).includes('concentrating');
  const shape = t.tf ? !(t.tf.cc && t.tf.cc === t.ccId) : !!(t.shp && t.shp.off);
  return [...(conc ? [['conc', `End ${t.ccSp || 'the spell'}`, `Stop concentrating: ${t.ccSp || 'the spell'} ends (no action)`]] : []), ...(shape ? [['shape', 'Change back', 'Your own shape and hit points again (a bonus action for Wild Shape)']] : [])];
}
/** Draw the row for token t (null: hide it). `end`: what its buttons do. */
export function fxRow(t, show = true, end = endIt) {
  endIt = end;
  const ends = show && t ? ending(t) : [];
  const map = game.CONDMAP || {};
  const cs = show && t ? shownEffects(t, map) : [];
  if (!cs.length && !ends.length) {
    if (el && !el.hidden && popP) popP.then((m) => m.hideFx()); // its effect went while hovered
    if (el) el.hidden = true;
    tok = null;
    return;
  }
  if (!el) make();
  tok = t;
  const sig = t.id + '|' + cs.join(',') + (t.exh || '') + '|' + ends.map((x) => x[1]).join();
  if (el.dataset.sig !== sig) {
    if (el.dataset.sig && popP) popP.then((m) => m.hideFx());
    el.dataset.sig = sig;
    el.innerHTML = ends.map(([k, say, why]) => `<button type="button" class="end" data-end="${k}" title="${esc(why)}">${esc(say)}</button>`).join('') +
      cs.map((c, i) => {
        const [, name, ab, col] = map[c];
        const n = conditionName(t, c, name);
        return `<button type="button" class="fx${i >= MAX ? ' x' : ''}" data-c="${esc(c)}" aria-label="${esc(n)}" style="border-color:${col};color:${col}">${effectIconSvg(iconKey(c), col, 17) || esc(ab)}</button>`;
      }).join('') + (cs.length > MAX ? `<button type="button" class="fx more" title="Show all effects">+${cs.length - MAX}</button>` : '');
  }
  el.hidden = false;
}
