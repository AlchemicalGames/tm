// Tokens on the board: making them (the map's own monsters and NPCs), snapping them to the grid, the cells they stand on,
// finding the one under the pointer, free spots to put several, and the party following the stairs to another level.
// A token is a plain object on V.tokens; after a change to its place, size or look call tokChanged().
import { isSolidCell, mapScene } from '../../../engine/scene/index.js';
import { CELL } from '../../../stamps/art/index.js';
import { V } from '../../../viewer/board.js';
import { draw } from '../../../viewer/frame.js';
import { cam } from '../../../viewer/view.js';
import { monFill } from '../monsters/srd.js';
import { tokPlayers } from '../screen/spell-areas.js';
import { dmOn, scr } from '../screen/state.js';
import { lvData, lvList } from '../session.js';
import { screenLink } from '../screen-link.js';
import { KIND, szNear } from './kinds.js';

export const tokId = () => Date.now().toString(36) + (scr.tokSeq++).toString(36) + Math.random().toString(36).slice(2, 5);
export const tokR = (t) => t.sz * CELL * 0.44;
export function snapTok(x, y, sz) {
  let X, Y;
  if (sz >= 2 && sz % 2 === 0) {
    X = Math.round(x / CELL) * CELL;
    Y = Math.round(y / CELL) * CELL;
  } else {
    X = (Math.floor(x / CELL) + 0.5) * CELL;
    Y = (Math.floor(y / CELL) + 0.5) * CELL;
  }
  const h = Math.max(0.5, sz / 2) * CELL;
  return [Math.max(h, Math.min(mapScene.cols * CELL - h, X)), Math.max(h, Math.min(mapScene.rows * CELL - h, Y))];
}
// cells a token stands on
export function tokCells(t, x, y) {
  x = x === undefined ? t.x : x;
  y = y === undefined ? t.y : y;
  if (t.sz < 1) return [[Math.floor(x / CELL), Math.floor(y / CELL)]];
  const n = t.sz,
    x0 = Math.round(x / CELL - n / 2),
    y0 = Math.round(y / CELL - n / 2),
    out = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) out.push([x0 + i, y0 + j]);
  return out;
}
// prepared monsters and NPCs from the editor (token stamps on every level)
export function mapTokens() {
  const out = [];
  const add = (objs, lv) => {
    for (const o of objs || []) {
      if (o.type !== 'token') continue;
      const k = (o.v || 0) % 2 ? 'n' : 'm',
        sz = szNear(o.scale || 1);
      const [x, y] = snapTok(o.x, o.y, sz);
      out.push({
        id: tokId(),
        k,
        nm: o.nm || (k === 'm' ? 'Monster' : 'NPC'),
        sz,
        col: null,
        cond: [],
        hide: false,
        lv,
        x,
        y,
      });
    }
  };
  add(mapScene.objects, mapScene.cur);
  for (const n of lvList()) if (n !== mapScene.cur && lvData(n)) add(lvData(n).objects, n);
  const by = {};
  out.forEach((t) => {
    if (!/\d$/.test(t.nm)) (by[t.nm] = by[t.nm] || []).push(t);
  });
  for (const k in by) if (by[k].length > 1) by[k].forEach((t, j) => (t.nm = k + ' ' + (j + 1)));
  return monFill(out);
}
export const okTok = (t) => t && typeof t.id === 'string' && isFinite(t.x) && isFinite(t.y) && KIND[t.k] && isFinite(t.lv);
export function tokAt(p) {
  if (!V.loaded) return null;
  const L = V.tokens.filter((t) => t.lv === mapScene.cur && (tokPlayers(t) || dmOn()));
  const under = L.filter((t) => Math.hypot(p.x - t.x, p.y - t.y) <= tokR(t) + 5 / cam.zoom).reverse(); // the topmost first
  return under.find((t) => !(t.cond || []).includes('dead')) || under[0] || null; // whoever stands on a body is meant, not the body
}
/** Is this point on the token itself? (tokAt gives it a wider edge, to be easy to grab when zoomed out) */
export const onToken = (t, p) => Math.hypot(p.x - t.x, p.y - t.y) <= tokR(t);
export function freeSpots(cx, cy, n, skip) {
  const out = [],
    used = new Set(
      V.tokens
        .filter((t) => t.lv === mapScene.cur && !(skip && skip.has(t)))
        .map((t) => Math.floor(t.x / CELL) + ',' + Math.floor(t.y / CELL)),
    );
  const c0 = Math.floor(cx / CELL),
    r0 = Math.floor(cy / CELL);
  for (let r = 0; r < 12 && out.length < n; r++)
    for (let dy = -r; dy <= r && out.length < n; dy++)
      for (let dx = -r; dx <= r && out.length < n; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = c0 + dx,
          y = r0 + dy;
        if (x < 0 || y < 0 || x >= mapScene.cols || y >= mapScene.rows || isSolidCell(x, y) || used.has(x + ',' + y))
          continue;
        used.add(x + ',' + y);
        out.push([(x + 0.5) * CELL, (y + 0.5) * CELL]);
      }
  while (out.length < n) out.push([(c0 + 0.5) * CELL, (r0 + 0.5) * CELL]);
  return out;
}
// saveSession also pushes the new state to the TV
export function tokChanged() {
  screenLink.saveSession();
  draw();
}
// the party travels together: party tokens follow the stairs to the new level
export function tokFollow(from, at, who = null) { // who: only these
  const P = who || V.tokens.filter((t) => t.k === 'p' && t.lv === from);
  if (!P.length) return;
  const sp = freeSpots(at.x, at.y, P.length, new Set(P));
  P.forEach((t, j) => {
    t.lv = mapScene.cur;
    const [x, y] = snapTok(sp[j][0], sp[j][1], t.sz);
    t.x = x;
    t.y = y;
  });
}
