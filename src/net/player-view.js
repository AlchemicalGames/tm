// What a remote player may know. Everything a remote player's screen receives about the map and the game passes
// through here; which fields may go is in scene-contract.js. tv-view.js does the same for the in-person TV.
//
// playerObjects(): the objects of one level as the players' copy of the map carries them: no monster/NPC prep
// stamps, no trap triggers until sprung, no Party start (kept only on levels with a cave entrance, where it decides
// the cave side), hidden objects only once found, and an unfound secret door sent as the wall it sits in.
//
// playerView(): the table's state for one level as any player on it may see it: only party tokens and the tokens and
// spell areas the party can see, no hit points (a "bloodied" flag instead), no stat block names, nothing of anyone's
// sheet, blood only where the party can see, object numbers translated to the players' copy of the map. withOwn()
// adds what only the player whose token it is may know.

import { fxWords } from '../rules/effect-words.js';
import { AREA, STATE, TOKEN, keep } from './scene-contract.js';

/**
 * @param {object[]} objects  the level's objects (the DM's copy)
 * @param {{found: Set<number>, sprung: Set<number>, seeds: Map<number, number>|Set<number>}} secrets  this level's
 *   found hidden objects, sprung traps and traps with an animation seed, by object number
 * @param {{isTrap(o): boolean, isSecretDoor(o): boolean, disguise(o, objects): object}} rules
 * @returns {{objects: object[], index: Map<number, number>}}  the players' objects, and DM number -> players' number
 */
export function playerObjects(objects, secrets, rules) {
  const cave = objects.some((o) => o.type === 'caveentry');
  const index = new Map();
  const out = [];
  objects.forEach((o, i) => {
    let r = o;
    if (o.type === 'token') return; // monster / NPC prep stamps (tokens are sent separately)
    if (rules.isTrap(o) && !secrets.sprung.has(i) && !secrets.seeds.has(i)) return; // trap triggers only once sprung
    if (o.type === 'partystart' && !cave) return;
    if (o.hid) {
      if (secrets.found.has(i)) {
        r = { ...o };
        delete r.hid;
      } else if (rules.isSecretDoor(o)) r = rules.disguise(o, objects);
      else return;
    }
    index.set(i, out.length);
    out.push(r);
  });
  return { objects: out, index };
}

/**
 * @param {object} S  the DM table's state for this level (tvSnap() shape, `lvl` = this level)
 * @param {{index: Map<number, number>, level: number, tokensSeen: Set<string>, tplsSeen: Set<string>,
 *   bloodied: Set<string>, say?: (text: string) => string, looks?: Map<string, {ic?: string, mk?: string, rch?: number}>, gore?: object, scars?: object[], deathSaves?: boolean}} viewer
 *   index: DM object number -> players' number (from playerObjects); tokensSeen / tplsSeen: ids the party can see;
 *   bloodied: monsters at half hit points or less; say: a text in the words the players may read (rules/player-words.js); looks: the icon and picture key a monster token shows;
 *   gore, scars: the blood and the burnt ground the party can see on this level; deathSaves: the DM shows their marks
 */
export function playerView(S, viewer) {
  const ix = viewer.index;
  const mapped = (list) => (list || []).filter((i) => ix.has(i)).map((i) => ix.get(i));
  const out = {
    ...keep(S, STATE.everyone, STATE, 'state'),
    found: [],
    open: mapped(S.open),
    sprung: mapped(S.sprung),
    seeds: (S.seeds || []).filter((e) => ix.has(e[0])).map((e) => [ix.get(e[0]), e[1]]),
    tokens: (S.tokens || []).filter((t) => t.k === 'p' || viewer.tokensSeen.has(t.id)).map((t) => tokenForPlayers(t, viewer)),
    tpls: (S.tpls || []).filter((T) => T.lv === viewer.level && viewer.tplsSeen.has(T.id)).map((T) => areaForPlayers(T, viewer)), // an illusion looks real
  };
  // the words for the slot effects on the tokens this player sees (the effect popups), never a slot file
  const fxw = fxWords(out.tokens);
  if (Object.keys(fxw).length) out.fxw = fxw;
  else delete out.fxw;
  if (viewer.gore) out.gore = viewer.gore;
  else delete out.gore;
  if (viewer.scars) out.scars = viewer.scars;
  // when each spell area was first seen: only of the areas they can see
  if (out.ck && out.ck.fx) out.ck = { ...out.ck, fx: Object.fromEntries(out.tpls.filter((T) => T.id in out.ck.fx).map((T) => [T.id, out.ck.fx[T.id]])) };
  return out;
}

const said = (viewer, text) => (viewer.say && typeof text === 'string' ? viewer.say(text) : text);
function areaForPlayers(T, viewer) {
  const r = keep(T, AREA.everyone, AREA, 'spell area');
  for (const key of ['nm', 'by']) if (r[key]) r[key] = said(viewer, r[key]);
  return r;
}
function tokenForPlayers(t, viewer) {
  const r = keep(t, TOKEN.everyone, TOKEN, 'token');
  if ((t.hpMax > 0 || t.hp !== undefined) && viewer.bloodied.has(t.id)) r.bl = 1;
  if (r.rsv && r.rsv.dc) r.rsv = (({ dc, ...o }) => (void dc, o))(r.rsv); // a repeat save's DC stays with the DM
  if (r.rsv && r.rsv.why) r.rsv = { ...r.rsv, why: said(viewer, r.rsv.why) };
  if (t.k === 'p') {
    const ds = deathMarks(t, viewer.deathSaves);
    if (ds) r.sh = { ds };
    return r;
  }
  const look = viewer.looks && viewer.looks.get(t.id);
  if (look && look.ic) r.ic = look.ic;
  if (look && look.mk) r.mk = look.mk;
  if (look && look.rch) r.rch = look.rch;
  return r;
}
/** The death saves everyone may see of a character: all of them when the DM shows them, else only that they are stable. */
export function deathMarks(t, shown) {
  const ds = t.sh && Array.isArray(t.sh.ds) ? t.sh.ds : [0, 0];
  if (shown && (ds[0] || ds[1])) return ds;
  return ds[0] >= 3 ? [3, 0] : null;
}

/** playerView()'s state for one player: their own token (`mine`: the DM's copy of it) also says what is only theirs. `deathSaves`: the DM shows
 *  the marks; else they are his, from their own player too. */
export function withOwn(view, mine, deathSaves = true) {
  if (!mine) return view;
  const own = {};
  for (const key of TOKEN.own) if (mine[key] !== undefined) own[key] = mine[key];
  if (own.sh && !deathSaves) own.sh = { ...own.sh, ds: deathMarks(mine, false) || [0, 0] };
  return { ...view, tokens: view.tokens.map((t) => (t.id === mine.id ? { ...t, ...own } : t)) };
}
