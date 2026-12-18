// TM1.15.0: hovering an effect badge over any token opens its popup (tm1.15.0-plan.md, A5), on the DM table, a
// player's page and the Lab; on touch, press and hold the badge. Small and always loaded; the popup and its words
// (plugins/dnd/fx-pop.js) load the first time one is shown. The play plug-in offers the clock (fxClock).
// Also keeps the words the DM table sends with the state (S.fxw) for effects this screen has no slot for.
import { vs } from './vars.js';
import { view } from '../../../viewer/view.js';
import { V } from '../../../viewer/board.js';
import { toWorldPt } from './session.js';
import { badgeHit } from './tok-badges.js';
import { CONDMAP, tokR } from './tokens.js';
import { mapScene } from '../../../engine/scene/index.js';
import { offered } from '../../../plugins/host.js';
import { dmOn } from '../screen/state.js';
import { tokPlayers } from '../screen/spell-areas.js';

export const FXW = {}; // marker → [name, words, ends], from the DM table
/** The state's effect words (tv.js tvApply): a book effect on someone else's token still gets a badge and words. */
export function takeFxw(w) {
  if (!w || typeof w !== 'object') return;
  for (const [c, v] of Object.entries(w)) {
    if (!Array.isArray(v)) continue;
    FXW[c] = v;
    if (!CONDMAP[c]) CONDMAP[c] = [c, String(v[0] || c), String(v[0] || c).slice(0, 2), '#9fe0c0'];
  }
}

/** What popups need besides the token: the clock, combat, the tokens (concentration), the sent words. */
export const fxCtx = () => {
  const k = offered.fxClock?.() || {};
  return { condMap: CONDMAP, now: k.now || 0, combat: !!k.combat, tokens: V.tokens, sent: FXW };
};

/** The effect badge under a pointer event: { t, c } or null. */
export function badgeUnder(e) {
  if (!V.loaded || vs.ROLE === 'tv') return null;
  const p = toWorldPt(e);
  const L = V.tokens.filter((t) => t.lv === mapScene.cur && (t.cond || []).length && (tokPlayers(t) || dmOn()));
  for (let i = L.length - 1; i >= 0; i--) {
    const t = L[i];
    const b = badgeHit(t, t.x, t.y, tokR(t), vs.zoom, CONDMAP, p);
    if (b) return { t, c: b.c };
  }
  return null;
}

let popP = null;
const pop = () => (popP ||= import('../../../plugins/dnd/fx-pop.js'));
let shown = false;
let want = '';
let hold = 0;
let watch = 0;
function show(hit, x, y) {
  const key = (want = hit.t.id + '|' + hit.c);
  pop().then((m) => {
    if (want !== key) return; // the pointer moved off before the popup loaded
    m.showFx(hit.t, hit.c, fxCtx(), x, y);
    shown = true;
    // the effect ends (a reset, a save, time) while the pointer rests on it: the popup goes too
    clearInterval(watch);
    watch = setInterval(() => {
      if (!(hit.t.cond || []).includes(hit.c) || !V.tokens.includes(hit.t)) hide();
    }, 400);
  });
}
function hide() {
  want = '';
  clearInterval(watch);
  if (!shown) return;
  shown = false;
  pop().then((m) => m.hideFx());
}
{
  // (the TV never finds a badge: badgeUnder() checks the role when it runs)
  view.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || vs.ptr || e.buttons) return hide();
    const hit = badgeUnder(e);
    if (hit) show(hit, e.clientX, e.clientY);
    else hide();
  });
  view.addEventListener('pointerleave', hide);
  document.addEventListener('pointerdown', (e) => e.pointerType === 'mouse' && hide(), true); // any click, anywhere
  view.addEventListener('wheel', hide, { passive: true });
  // touch: press and hold a badge
  view.addEventListener('pointerdown', (e) => {
    clearTimeout(hold);
    if (e.pointerType === 'mouse') return hide();
    const hit = badgeUnder(e);
    if (hit) hold = setTimeout(() => show(hit, e.clientX, e.clientY), 450);
  });
  view.addEventListener('pointerup', () => {
    clearTimeout(hold);
    if (shown) setTimeout(hide, 2500);
  });
}
