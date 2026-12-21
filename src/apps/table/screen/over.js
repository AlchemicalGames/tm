// Everything a table screen draws over the map, after the effects plug-ins' layers (the viewer calls it each frame
// through viewer/link.js): marks on the ground, blood, lasting spell effects, spell areas, rulers and measure lines,
// pings, sparkles, and the tags beside doors and stairs. The DM table adds its own parts through `table` (the tokens
// and their paths, the DM-only marks and the hover badges); the in-person TV draws only what is here.
import { fpMark } from '../../../viewer/frame-parts.js';
import { V } from '../../../viewer/board.js';
import { cam } from '../../../viewer/view.js';
import { mapScene } from '../../../engine/scene/index.js';
import { themeHex } from '../../../ui/play-look.js';
import { drawGore } from './gore.js';
import { drawMeasure, drawPings, drawSparks, PRUL, rulerPts, SPARKS } from './marks.js';
import { drawScars, tplQuiet } from './scars.js';
import { drawTpl, fxCol, tplVisible } from './spell-areas.js';
import { drawSpellFx } from './spell-live.js';
import { dmOn, scr } from './state.js';
import { vDoorTags, vLinkTags } from './tags.js';

const nothing = () => {};
/**
 * The DM table's own parts, all optional. live(): what is being measured or dragged on this screen (else what the DM
 * table sent, scr.LIVE); quietTpl(g, s, T): a spell area whose marks are down; tokens(g, s, L, live, tpls): the tokens
 * and their paths; after(g, s): the last thing in world space; marks(vg, s, dpr): the DM-only marks (when dmOn());
 * hovers(vg, s, dpr): the badges under the mouse.
 */
const NONE = { quietTpl: nothing, tokens: nothing, after: nothing, marks: nothing, hovers: nothing };

/** The DM's and players' screens (html.pl), not the TV: a player's page runs as ROLE 'tv' too, so ROLE can't tell. */
export const themedScreen = () => document.documentElement.classList.contains('pl');
/** A measure line in the theme colour of whoever measures (yellow for gold, and on the TV). */
export const myMeasureCol = () => (themedScreen() ? themeHex(document.documentElement.dataset.theme) : '') || '#ffd66e';

/** The board's marks, spell areas, rulers and pings, in world space at scale s. */
export function drawTable(g, s, table = NONE) {
  const L = table.live ? table.live() : scr.LIVE || {};
  drawScars(g, s);
  drawGore(g, s);
  drawSpellFx(g, s);
  const tpls = V.tpls.filter((T) => T.lv === mapScene.cur && tplVisible(T));
  for (const T of tpls) {
    if (!tplQuiet(T)) drawTpl(g, s, T, false, false);
    else table.quietTpl(g, s, T);
  }
  const live = L.tpl && L.tpl.lv === mapScene.cur && tplVisible(L.tpl) ? L.tpl : null;
  if (live) drawTpl(g, s, live, true, false);
  table.tokens(g, s, L, live, tpls);
  if (L.ruler) drawMeasure(g, s, rulerPts(L.ruler), myMeasureCol());
  // players' rulers in their theme colours: a player's own in theirs, one with no colour (gold) in gold
  for (const [k, R] of PRUL) if (R.lv === mapScene.cur && R.pts) drawMeasure(g, s, R.pts, k === 'me' ? myMeasureCol() : /^#[0-9a-f]{6}$/i.test(R.c || '') ? R.c : '#ffd66e');
  if (L.fxd) {
    const T = V.tpls.find((q) => q.id === L.fxd.id);
    if (T && T.lv === mapScene.cur && tplVisible(T)) drawMeasure(g, s, [L.fxd.from, L.fxd.to], fxCol(T), true);
  }
  drawPings(g, s);
  table.after(g, s);
}

/** Everything over the map: the viewer's `over` part. */
export function drawOver(vg, s, dpr, fp, shx, shy, now, table = NONE) {
  vg.setTransform(s, 0, 0, s, cam.panX * dpr + shx, cam.panY * dpr + shy);
  drawTable(vg, s, table);
  if (fp) fpMark('tokens');
  vg.setTransform(1, 0, 0, 1, 0, 0);
  if (SPARKS.length) {
    vg.setTransform(s, 0, 0, s, cam.panX * dpr, cam.panY * dpr);
    drawSparks(vg, now, s);
    vg.setTransform(1, 0, 0, 1, 0, 0);
  }
  if (dmOn()) table.marks(vg, s, dpr);
  vDoorTags(vg, dpr);
  vLinkTags(vg, dpr);
  table.hovers(vg, s, dpr);
  if (fp) fpMark('hud');
}
