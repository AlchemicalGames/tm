// The party on more than one level: what they can see on each (not only the one on the DM's screen), the levels a fight
// goes on on, and the rooms that light up because one of them is in there.
import { mapScene } from '../../../engine/scene/index.js';
import { V, computeVisible, inShelter, refreshState, regionAt, scr, shelterList, shelterShut, shown, tokPlayers, vLvGet } from '../table.js';
import { RS_CUR, rsWith } from './host-actions.js';

/** The levels with somebody of the party on them; without any tokens for the party (minis), the DM's own. */
export function partyLevels() {
  const L = new Set(V.tokens.filter((t) => t.k === 'p').map((t) => t.lv));
  return L.size ? L : new Set([mapScene.cur]);
}

const SEEN = new Map(); // level -> { key, ids: the creatures the party sees there }
/** Can the party see this creature (standing at x, y), whichever level it is on? */
export function partySees(t, x, y) {
  if (t.lv === mapScene.cur) return tokPlayers(t, x, y);
  if (t.k === 'p') return true;
  if (t.hide || !partyLevels().has(t.lv)) return false;
  if (t.pal && t.k === 'n') return true;
  if (RS_CUR !== null) return !!SEEN.get(t.lv)?.ids.has(t.id); // another level is swapped in: what was seen last
  if (x !== undefined) return !!rsWith(t.lv, () => tokPlayers(t, x, y));
  const here = V.tokens.filter((q) => q.lv === t.lv && q.k !== 'p');
  const key = JSON.stringify([V.raw.length, V.dark, V.lvs && V.lvs[t.lv], here.map((q) => [q.id, q.x, q.y, q.hide]), V.tpls.filter((T) => T.lv === t.lv).map((T) => [T.id, T.x, T.y, T.ft, T.obs])]);
  let kept = SEEN.get(t.lv);
  if (!kept || kept.key !== key) SEEN.set(t.lv, (kept = { key, ids: new Set(rsWith(t.lv, () => here.filter((q) => tokPlayers(q)).map((q) => q.id)) || []) }));
  return kept.ids.has(t.id);
}

const LIT = new Map(); // level -> the rooms lit here because one of the party was in them
/** Where the party's tokens stand on a level: one in the DM's hand still counts where it was picked up. */
const standing = (lv) => V.tokens.filter((t) => t.k === 'p' && t.lv === lv).map((t) => {
  const P = scr.ptr;
  return P && P.mode === 'tok' && P.tok === t && P.t0 ? { x: P.t0[0], y: P.t0[1] } : { x: t.x, y: t.y };
});
/** On the level that is in: light the rooms and open the shut tents these places are in. Says whether anything changed. */
function light(lv, places) {
  const mine = LIT.get(lv) || new Set();
  LIT.set(lv, mine);
  const rooms = new Set(places.map((p) => regionAt(p.x, p.y)).filter((r) => r >= 0));
  let changed = false;
  for (const r of rooms) if (!V.vis[r] || (!V.sticky && !V.manual.has(r))) {
    V.manual.add(r);
    mine.add(r);
    changed = true;
  }
  if (!V.sticky) for (const r of mine) if (!rooms.has(r)) { // rooms go dark again when they leave
    mine.delete(r);
    changed = V.manual.delete(r) || changed;
  }
  for (const i of shelterList()) if (shelterShut(i) && places.some((p) => inShelter(mapScene.objects[i], p))) {
    V.open.add(i);
    changed = true;
  }
  return changed;
}
const DONE = new Map(); // level -> where the party stood there and what was open and lit, when it was last looked at
/** A player who is in a room sees it, however they got there. Looked at each time the table's state goes out. */
export function lightParty() {
  if (!V.loaded || !V.dark || !V.vis || RS_CUR !== null || scr.vGoing) return;
  for (const lv of new Set([mapScene.cur, ...V.tokens.filter((t) => t.k === 'p').map((t) => t.lv)])) {
    const places = standing(lv);
    if (lv === mapScene.cur) {
      if (!places.length && !(LIT.get(lv) || []).size) continue;
      const was = shown();
      if (light(lv, places)) refreshState(true, was);
      continue;
    }
    const key = JSON.stringify([places, V.sticky, V.lvs && V.lvs[lv]]);
    if (DONE.get(lv) === key) continue;
    rsWith(lv, () => {
      if (light(lv, places)) {
        computeVisible();
        V.lvs = { ...V.lvs, [lv]: vLvGet() };
      }
    });
    DONE.set(lv, JSON.stringify([places, V.sticky, V.lvs && V.lvs[lv]]));
  }
}
/** Is somebody of the party in this room, on the level on the screen? */
export const partyIn = (r) => standing(mapScene.cur).some((p) => regionAt(p.x, p.y) === r);
