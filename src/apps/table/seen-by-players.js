// What the party can see on the level on the board right now: what the filters in src/net/ (player-view.js, tv-view.js)
// leave in for the players' pages and the in-person TV. Runs on the DM table only.
import { MONSTERS, V, cellVisible, iconOf, picKey, tokBl, tokById, tokPlayers, scr, tplOrigin } from './table.js';
import { isSolidCell, mapScene } from '../../engine/scene/index.js';
import { CELL } from '../../stamps/art/index.js';
import { playerWords } from '../../rules/player-words.js';
import { reachOfMonster } from '../../rules/effects.js';

const cellSeen = (x, y) => cellVisible((x + 0.5) * CELL, (y + 0.5) * CELL);

/** Can the party see this spell area: its creature, or any side of the point it starts from? Not one whose spell may still be countered. */
export function tplSeen(T) {
  if (T.wait) return false;
  const O = tplOrigin(T);
  if (!O) return false;
  if (O.t) return tokPlayers(O.t, O.x, O.y);
  return [[-1, -1], [1, -1], [-1, 1], [1, 1]].some(([dx, dy]) => {
    const x = O.x + dx * 2;
    const y = O.y + dy * 2;
    return !isSolidCell(Math.floor(x / CELL), Math.floor(y / CELL)) && cellVisible(x, y);
  });
}

/** playerView()'s `viewer` for the table's state S on this level, without the object numbers. */
export function seenNow(S) {
  const level = mapScene.cur;
  const tokensSeen = new Set();
  const bloodied = new Set();
  const looks = new Map();
  for (const t of S.tokens || []) {
    if ((t.hpMax > 0 || t.hp !== undefined) && tokBl(t)) bloodied.add(t.id);
    if (t.k === 'p') continue;
    if (tokPlayers(t)) tokensSeen.add(t.id);
    const ic = iconOf(t);
    const k = picKey(t);
    // a long reach (a giant's 10 ft): anyone can see it, and their page warns of opportunity attacks by it
    const m = t.mon && MONSTERS.data && MONSTERS.data.m[t.mon];
    const reach = m ? reachOfMonster(m) : 5;
    if (ic || k || reach > 5) looks.set(t.id, { ic: ic || null, mk: k ? k.slice(3) : null, ...(reach > 5 ? { rch: reach } : {}) });
  }
  const tplsSeen = new Set((S.tpls || []).filter((T) => T.lv === level && tplSeen(T)).map((T) => T.id));
  const G = S.gore || V.gore || {};
  const here = (list, seen) => (list || []).filter((q) => q[0] === level && seen(q));
  const gore = {
    s: here(G.s, (q) => cellSeen(q[1], q[2])),
    // players always see footprints, even in undiscovered areas (a trail into the dark is a clue)
    f: here(G.f, (q) => q.length >= 10 || cellVisible(q[1], q[2])),
    g: here(G.g, (q) => cellSeen(q[1], q[2])),
  };
  const scars = (S.scars || []).filter((M) => M.lv === level && M.cells.some(([x, y]) => cellSeen(x, y)));
  const known = (t) => t.k === 'p' || tokensSeen.has(t.id);
  return { say: playerWords(S.tokens || [], known), level, tokensSeen, tplsSeen, bloodied, looks, gore, scars, deathSaves: !!scr.showDs };
}

/** What is being dragged, measured or aimed (message `live`), without what the party can't see. */
export function liveSeen(m) {
  const { drag, tpl, fxd } = m;
  const t = drag && tokById(drag.id);
  const moved = fxd && V.tpls.find((T) => T.id === fxd.id);
  return {
    ...m,
    drag: t && (t.k === 'p' || tokPlayers(t, drag.to[0], drag.to[1])) ? drag : null,
    tpl: tpl && tplSeen(tpl) ? tpl : null,
    fxd: moved && tplSeen(moved) ? fxd : null,
  };
}
