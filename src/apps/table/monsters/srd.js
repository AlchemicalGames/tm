// The monster list on the table: name suggestions, a token's size and HP from its monster, and the silhouette drawn in a
// monster's token.
import { MONSTERS, joinMonsters, loadMonsters, monFind, monOf } from '../../../rules/monster-list.js';
import { rollHitDice } from '../../../rules/hit-dice.js';
import { V } from '../../../viewer/board.js';
import { draw } from '../../../viewer/frame.js';
import { $ } from '../../../viewer/view.js';
import { game } from '../game-link.js';
import { sessionLink } from '../session-link.js';

/* Monster statistics: System Reference Document 5.1 by Wizards of the Coast LLC,
   CC BY 4.0 (creativecommons.org/licenses/by/4.0). Monster silhouettes: game-icons.net (Lorc, Delapouite and contributors),
   CC BY 3.0. The list itself is in rules/monster-list.js. */
/* built-in SRD monsters. Type a monster's name when adding monsters (or pick it in the token menu): size and
   HP fill in, the token shows a silhouette of the creature instead of initials, and the DM gets a stat card on hover
   (only while DM things are showing \u2014 two screens, or T \u2014 or with Shift held on a shared screen). The DM can give any
   monster a picture of their own: for every monster of that kind (kept in this browser) or for one token only.
   Players get the icon / picture key, never which monster's stats a token uses. */
export const SZN = { T: 0.5, S: 1, M: 1, L: 2, H: 3, G: 4 };
export const SZW = { T: 'Tiny', S: 'Small', M: 'Medium', L: 'Large', H: 'Huge', G: 'Gargantuan' };
let ready = null;
/** The monster list, with the name suggestions made and the board drawn again (silhouettes) once it's there. */
export function srdLoad() {
  return (ready ||= loadMonsters().then((D) => {
    if (D) srdList(), draw();
    return D;
  }));
}
export function srdList() {
  if (!MONSTERS.data || $('srdList')) return;
  const L = document.createElement('datalist');
  L.id = 'srdList';
  for (const k of Object.keys(MONSTERS.data.m).sort((a, b) => MONSTERS.data.m[a].n.localeCompare(MONSTERS.data.m[b].n))) {
    const o = document.createElement('option');
    o.value = MONSTERS.data.m[k].n;
    L.append(o);
  }
  document.body.append(L);
}
export const iconOf = (t) => (t.k === 'p' ? null : t.ic || (monOf(t) || {}).ic || null);
// the silhouette inside the token
export const ICP = new Map();
export function monIcon(g, t, R, dead) {
  if (!MONSTERS.data && t.k !== 'p') srdLoad(); // the TV and players' pages fetch the monster data when a monster is first drawn
  const ic = iconOf(t);
  if (!ic || !MONSTERS.data || !MONSTERS.data.i[ic]) return false;
  let P = ICP.get(ic);
  if (!P) {
    P = new Path2D(MONSTERS.data.i[ic]);
    ICP.set(ic, P);
  }
  const w = R * 1.36,
    k = w / 512;
  g.save();
  g.translate(-w / 2, -w / 2 + R * 0.02);
  g.scale(k, k);
  g.fillStyle = 'rgba(10,8,6,.45)';
  g.translate(9, 12);
  g.fill(P);
  g.translate(-9, -12);
  g.fillStyle = dead ? '#d8d4cc' : '#fff8ea';
  g.fill(P);
  g.restore();
  return true;
}
// Tokens panel: typing a monster's name fills in its size and HP
export function monPlaceItem(d, base) {
  const k = MONSTERS.data ? monFind(base) : null;
  if (!k) return d;
  d.mon = k;
  if (!(d.hp > 0)) d.hp = MONSTERS.data.m[k].hp; // HP left blank: the monster's own (average) HP
  if (sessionLink.renderTokPanel.roll) {
    const r = rollHitDice(MONSTERS.data.m[k].hd);
    if (r) d.hp = r;
  }
  return d;
}
// old maps: monsters placed with the editor's token stamp get their HP from the SRD when the name matches
export function monFill(L) {
  const hpOf = (t) => {
    const m = t.k !== 'p' && !(t.hpMax > 0) && monOf(t);
    return m ? { hpMax: m.hp, hp: m.hp } : null;
  };
  if (MONSTERS.data) return L.map((t) => ({ ...t, ...hpOf(t) }));
  srdLoad().then(() => {
    if (V.tokens !== L || !game) return;
    for (const t of L) {
      const stats = hpOf(t);
      if (stats) game.dispatch({ type: 'setStats', tokenId: t.id, stats });
    }
  });
  return L;
}
/** The DM's book monsters join the list: the picker, the search, the stat card and the monster slots find them like the SRD's. */
export async function addMonsters(M) {
  await srdLoad();
  const n = await joinMonsters(M);
  const L = $('srdList');
  if (n && L) L.remove(), srdList();
  return n;
}
