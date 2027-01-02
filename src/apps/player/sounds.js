// Sounds a player hears come from what they see happen (their own speakers, their own Sound settings); nothing from
// places they can't see.
import { RPS } from './state.js';
import { doorSfx, travelSfx } from '../table/sound/effects.js';
import { cellVisible, CHESTS, chestSfx, tokById, TV, V } from '../table/table.js';
import { fxSound } from '../table/sound/effects.js';
import { mapScene } from '../../engine/scene/index.js';
import { linkTaken } from '../shared/links.js';
import { CELL } from '../../stamps/art/index.js';
// sounds a player hears come from what they see happen (their own speakers, their own Sound settings); nothing from places they can't see
export const rpSeen = (x, y) => cellVisible(x, y);
export function rpDoorSeen(o) {
  const a = (o.rot * Math.PI) / 180,
    nx = -Math.sin(a) * CELL * 0.45,
    ny = Math.cos(a) * CELL * 0.45;
  return rpSeen(o.x + nx, o.y + ny) || rpSeen(o.x - nx, o.y - ny);
}
export function rpStateSfx(S) {
  if (!V.loaded || S.id !== TV.mapId) return;
  const me = (S.tokens || []).find((t) => t.id === RPS.tok),
    old = RPS.tok && tokById(RPS.tok);
  if (me && old && me.lv !== old.lv) {
    travelSfx(linkTaken(old, me.lv) || { type: 'stairs', x: me.x, y: me.y }, me.lv > old.lv);
    RPS.lvMoved = 1;
  }
  if (S.lvl === mapScene.cur) {
    const was = V.open,
      now = new Set(S.open || []);
    for (const i of new Set([...was, ...now])) {
      if (was.has(i) === now.has(i)) continue;
      const o = mapScene.objects[i];
      if (!o) continue;
      const op = now.has(i);
      if (CHESTS.has(o.type)) {
        if (rpSeen(o.x, o.y)) chestSfx(op);
      } else if (rpDoorSeen(o)) doorSfx(o, op);
    }
  }
  const ids = new Set();
  for (const T of S.tpls || []) {
    ids.add(T.id);
    if (RPS.tplSeen && !RPS.tplSeen.has(T.id) && T.lv === S.lvl) {
      const O = T.tok ? (S.tokens || []).find((t) => t.id === T.tok) || T : T;
      if (S.lvl !== mapScene.cur || rpSeen(O.x, O.y)) fxSound(T);
    }
  }
  RPS.tplSeen = ids;
}
