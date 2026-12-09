// What a remote player may know. Everything a remote player's screen receives about the map and the game passes
// through these two pure functions (v63's rsMap and rsState, with v63's later monster and blood additions folded in).
//
// playerObjects(): the objects of one level as the players' copy of the map carries them: no monster/NPC prep
// stamps, no trap triggers until sprung, no Party start (kept only on levels with a cave entrance, where it decides
// the cave side), hidden objects only once found, and an unfound secret door sent as the wall it sits in.
//
// playerView(): the table's state for one level as a player sees it: only party tokens and the tokens and spell
// areas the party can see, no hit points (a "bloodied" flag instead), no monster stat block names, blood only where
// the party can see, object numbers translated to the players' copy of the map.

import { fxWords } from '../rules/effect-words.js';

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
 *   bloodied: Set<string>, looks?: Map<string, {ic?: string, mk?: string}>, gore?: object}} viewer
 *   index: DM object number -> players' number (from playerObjects); tokensSeen / tplsSeen: ids the party can see;
 *   bloodied: monsters at half hit points or less; looks: the icon and picture key a monster token shows;
 *   gore: the blood marks the party can see on this level
 */
export function playerView(S, viewer) {
  const ix = viewer.index;
  const mapped = (list) => (list || []).filter((i) => ix.has(i)).map((i) => ix.get(i));
  const out = {
    ...S,
    found: [],
    open: mapped(S.open),
    sprung: mapped(S.sprung),
    seeds: (S.seeds || []).filter((e) => ix.has(e[0])).map((e) => [ix.get(e[0]), e[1]]),
    tokens: (S.tokens || []).filter((t) => t.k === 'p' || viewer.tokensSeen.has(t.id)).map((t) => tokenForPlayers(t, viewer)),
    tpls: (S.tpls || []).filter((T) => T.lv === viewer.level && viewer.tplsSeen.has(T.id)).map((T) => (T.ill ? (({ ill, ...o }) => (void ill, o))(T) : T)), // TM1.9.0: an illusion looks real
  };
  // TM1.15.0: the words for the slot effects on the tokens this player sees (the effect popups), never a slot file
  const fxw = fxWords(out.tokens);
  if (Object.keys(fxw).length) out.fxw = fxw;
  else delete out.fxw;
  if (viewer.gore) out.gore = viewer.gore;
  else delete out.gore;
  return out;
}

function tokenForPlayers(t, viewer) {
  let r = t;
  if (t.hpMax > 0 || t.hp !== undefined) {
    const { hp, hpMax, ...rest } = t; // eslint-disable-line no-unused-vars
    r = rest;
    if (viewer.bloodied.has(t.id)) r.bl = 1;
  }
  if (r.rsv && r.rsv.dc) r = { ...r, rsv: (({ dc, ...o }) => (void dc, o))(r.rsv) }; // TM1.15.0: a repeat save's DC stays with the DM
  if (t.k === 'p') return r;
  r = { ...r };
  delete r.mon; // players never learn which monster's stats a token uses
  const look = viewer.looks && viewer.looks.get(t.id);
  if (look && look.ic) r.ic = look.ic;
  if (look && look.mk) r.mk = look.mk;
  return r;
}
