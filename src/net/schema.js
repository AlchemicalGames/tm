// Every message the DM table, the TV and remote players send each other, with a validator for each.
//
// "down" messages go from the DM table to a screen (the TV or a remote player); "up" messages come back.
// A message whose type is not listed here, or that fails its validator, is dropped and counted: nothing a
// remote player sends reaches the table's game code unchecked. Adding a message type means adding it here
// (a unit test fails for a type sent anywhere in the code without an entry).

/** Bumped when the messages change in a way older pages can't follow. The version handshake also compares APP_VERSION. */
export const PROTOCOL = 7; // the scene contract's version too (docs/scene-contract.md): in map, snap, patch and the TV's hello

// ---- checks (each returns true when the value is acceptable)
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const num = (lo = -1e9, hi = 1e9) => (v) => isNum(v) && v >= lo && v <= hi;
const int = (lo, hi) => (v) => Number.isInteger(v) && v >= lo && v <= hi;
const str = (max) => (v) => typeof v === 'string' && v.length <= max;
const flag = (v) => v === 0 || v === 1 || typeof v === 'boolean';
const obj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const arr = (max, item = () => true) => (v) => Array.isArray(v) && v.length <= max && v.every(item);
const nul = (check) => (v) => v === null || check(v);
const any = () => true;
const id = str(64);
const level = int(-5, 5);
const version = int(0, 1000);
const point = (v) => Array.isArray(v) && v.length === 2 && isNum(v[0]) && isNum(v[1]);
const rect = (v) => obj(v) && isNum(v.x) && isNum(v.y) && num(0)(v.w) && num(0)(v.h);
const size = (v) => obj(v) && num(0, 1e5)(v.w) && num(0, 1e5)(v.h);
const PICTURE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const picture = (max) => (v) => typeof v === 'string' && v.length <= max && PICTURE.test(v);
const MB = 1024 * 1024;
const colour = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
// a character (rules/character.js cleans it fully on the DM table; here only its size and shape are checked)
const character = (c) => obj(c) && str(40)(c.nm) && c.nm.length > 0 && JSON.stringify(c).length <= 64000;
// the DM's D&D rules (Settings → Rules)
const houseRules = (v) => obj(v) && ['a', 'b', 'f'].includes(v.potion) && [0, 1].includes(v.shove) && [0, 1].includes(v.contest) && [undefined, 0, 1].includes(v.ds) && [undefined, 0, 1].includes(v.ammo) && [undefined, 0, 1].includes(v.fin) && [undefined, 0, 1].includes(v.endq) && Object.keys(v).length <= 7; // ds (show death saves), ammo (ammo depletion); fin (Finisher Animations)
const voice = (v) => ['talk', 'whisper', 'shout'].includes(v);
const word = (v) => typeof v === 'string' && /^[a-z]{1,10}$/.test(v);
const coinKey = (v) => ['cp', 'sp', 'ep', 'gp', 'pp'].includes(v);
const sheetSt = (s) => obj(s) && JSON.stringify(s).length <= 30000; // item counts and charges are kept by long item ids
// a roll (dice d4-d100, bonuses, advantage) and a game log entry, as the DM table sends them
const dieList = arr(41, (n) => [4, 6, 8, 10, 12, 20, 100].includes(n));
const bonusList = arr(6, (b) => obj(b) && num(-99, 99)(b.v) && str(30)(b.k) && (b.t === undefined || int(0, 5)(b.t))); // t: which of the roll's damage types
const pattern = (v) => typeof v === 'string' && /^[a-z]{1,12}$/.test(v);
const who = (w) => obj(w) && str(64)(w.id) && str(64)(w.nm) && str(4)(w.k) && nul(colour)(w.col ?? null) && (w.pat === undefined || pattern(w.pat));
const rollMsg = (r) => obj(r) && str(40)(r.id) && who(r.who) && dieList(r.dice) && arr(41, int(1, 100))(r.res) &&
  r.res.length === r.dice.length && str(80)(r.label) && bonusList(r.bonus) && int(-1, 40)(r.keep) && int(-1, 40)(r.drop) &&
  num(-1e4, 1e4)(r.natural) && num(-1e4, 1e4)(r.total) && str(40)(r.g || '');
const logEntry = (e) => obj(e) && str(40)(e.id) && str(12)(e.kind) && who(e.who) && arr(12, (p) => Array.isArray(p) && str(120)(p[0]))(e.text) &&
  str(160)(e.sub || '') && num(0, 1e10)(e.tm || 0) && int(0, 1e6)(e.round || 0);

/**
 * A message shape: required fields and optional fields, each with its check. Fields not listed are allowed
 * (the transports add their own, such as "src" and "mid" on the TV channel), but are never trusted.
 */
const shape = (required = {}, optional = {}) => (m) => {
  for (const key in required) if (!required[key](m[key])) return false;
  for (const key in optional) if (m[key] !== undefined && !optional[key](m[key])) return false;
  return true;
};

// The table's state as a screen sees it (after playerView() for remote players). Checked loosely: it comes from
// the DM table, which the screens trust; the limits only stop a broken message from hanging a screen.
const indexList = arr(200000, int(0, 1e7));
const viewState = (s) =>
  obj(s) &&
  shape(
    { id: str(200), lvl: level },
    {
      found: indexList, open: indexList, sprung: indexList, entered: indexList, seen: indexList, manual: indexList,
      seeds: arr(200000, (e) => Array.isArray(e) && e.length === 2), fog: nul(arr(1e6, str(16))),
      dark: flag, sticky: flag, grid: flag, anim: flag, diag: str(20), look: obj,
      tokens: arr(2000, obj), tpls: arr(2000, obj), scars: arr(5000, any), wind: any, wx: any, wl: obj, cb: any, gore: any,
      shown: arr(200000, (e) => Array.isArray(e) && e.length === 2 && int(0, 1e7)(e[0]) && obj(e[1])),
    },
  )(s);
// A patch: changed top-level fields, and token / spell-area / mark lists by id.
const listPatch = (v) => obj(v) && shape({}, { set: arr(2000, obj), del: arr(2000, id), ord: arr(5000, id) })(v);
const patchBody = (d) =>
  obj(d) &&
  shape({}, { set: obj, del: arr(100, str(40)), lists: (l) => obj(l) && Object.values(l).every(listPatch) })(d);

export const DOWN = {
  // the map: the TV gets the DM's file, a remote player the players' copy (playerMap); `hash` names that copy
  map: shape({ id: str(200), raw: (v) => typeof v === 'string' && v.length <= 40 * MB }, { name: nul(str(300)), lvl: level, hash: str(64), v: version }),
  nomap: shape(),
  // the table's state for one screen: a snapshot, then numbered patches. The whole state (`state`) never goes out, so it isn't here
  snap: shape({ seq: int(0, 2 ** 31), s: viewState }, { v: version }),
  patch: shape({ seq: int(1, 2 ** 31), d: patchBody }, { v: version }),
  view: shape({ r: rect }),
  center: shape({ x: isNum, y: isNum }),
  goto: shape({ r: rect }, { lv: level, bring: flag }),
  live: shape({}, { ruler: any, drag: any, tpl: any, fxd: any }),
  pic: shape({ id, d: nul(picture(300000)) }),
  prul: shape({ k: id, pts: nul(arr(40, point)) }, { lv: level }),
  ping: shape({ x: isNum, y: isNum }, { c: colour }), // c, the pinger's theme colour
  spark: shape({ x: isNum, y: isNum }, { r: isNum, seed: isNum, small: flag, dl: isNum }),
  trap: shape({ i: int(0, 1e7), seed: isNum }, { o: obj }), // o: the trap itself, for the TV
  wl: shape({}, { lv: level, c: arr(5000, any) }),
  wind: shape({ w: any }),
  wx: shape({ w: any }),
  wxf: shape(),
  dmhello: shape(),
  // remote players only
  welcome: shape({ ver: str(40) }, { tok: nul(id), name: str(64), proto: int(0, 1000) }),
  roster: shape({ list: arr(40, (q) => obj(q) && id(q.id) && str(64)(q.nm || '') && str(80)(q.sub || '') && (q.pic === null || q.pic === undefined || picture(300000)(q.pic))) }, { taken: arr(20, colour), nameOk: (v) => typeof v === 'boolean', camp: (v) => obj(v) && str(60)(v.nm) && str(24)(v.ic || '') }), // the campaign's name and icon (never its description)
  msg: shape({ m: str(300) }),
  wait: shape(), // waiting for the DM to let you in (nothing about the game comes until then)
  twin: shape(), // that name is playing from another device: move it here? (the join comes again with `take`)
  end: shape({ why: str(20) }),
  hb: shape(),
  // a roll every remote screen plays (the DM decided it), and the game log (all of it, or new entries)
  roll: shape({ r: rollMsg }),
  log: shape({}, { all: arr(300, logEntry), add: arr(20, logEntry) }),
  // a player's own character sheet and its state in this game (HP, temporary HP, slots, this turn); a prompt to
  // make an opportunity attack against a creature leaving their reach
  sheet: shape({ c: nul(character) }, { hr: houseRules, st: sheetSt, rx: arr(80, (r) => obj(r) && str(80)(r.n) && JSON.stringify(r).length < 4000), ar: arr(60, (e) => obj(e) && str(80)(e.id) && str(120)(e.name) && JSON.stringify(e).length < 4000) }), // ar — the Armoury entries of their own items // rules rows for their spells (the DM's private data)
  oa: shape({ id, nm: str(64) }, { pid: str(24), ft: int(0, 100) }), // ft: how far away it was; pid: the offer's id
  // roll a saving throw (a spell or a monster's attack hit you): the DC stays on the DM table
  save: shape({ sid: str(24), a: (v) => ['str', 'dex', 'con', 'int', 'wis', 'cha'].includes(v), why: str(80) }, { dis: flag, ab: str(80) }), // dis: with disadvantage (Heightened Spell); ab: what it is against (spells, poison…), never its DC
  saveEnd: shape({ sid: str(24) }, { ok: flag, to: id }), // also an offer's id: it is over ('*': every open one), or ok: whether their yes still counted
  // the DM's verdict on a roll that waited (hit / crit / miss; apply / half / none / double), who and how (the
  // animation); damage or healing that landed (n is 0 for monsters: their HP never reaches players); an action without
  // a roll; an animation; a DM roll shown after he rolled it in private; a reaction offered at its moment; a dice picture
  verdict: shape({ rid: str(40), v: (v) => ['hit', 'crit', 'miss', 'apply', 'half', 'none', 'double', 'show', 'hide'].includes(v) }, { from: id, to: id, fx: str(40), blk: flag, full: flag }), // full — the target isn't hurt yet (Colossus Slayer). blk — a miss that plays as Blocked
  hit: shape({ to: id, n: int(-9999, 9999) }, { type: str(20), half: flag, by: str(64), mon: flag, heal: flag, temp: flag, rid: str(40), fin: flag }), // rid — shown once that roll's dice land; fin — the finisher (kills the last enemy)
  ann: shape({ who: id, act: str(80) }, { nm: str(64), ic: str(12) }),
  fx: shape({ kind: str(12) }, { from: id, to: id, fx: str(40), rid: str(40), tgts: arr(20, id), hold: flag, old: flag, ok: flag, half: flag, x: isNum, y: isNum, r: num(0, 1e5), dmg: str(20), sh: str(12), ft: num(0, 1000), ang: isNum, w: num(0, 100), ic: str(12), nm: str(40), end: str(12), tvOnly: flag }), // kind 'fin' + end — the finisher, to the in-person TV only
  reveal: shape({ r: rollMsg }),
  prompt: shape({ kind: (v) => ['strike', 'reduce', 'slot', 'commander', 'shield', 'uncanny', 'deflect', 'shove', 'toll', 'death', 'drag', 'counter'].includes(v), id: str(64), nm: str(64) }, { d: int(0, 20), n: int(0, 9999), rid: str(40), sid: str(40), sn: str(64), on: str(20), stops: flag, pid: str(24), free: flag }), // pid — the offer's id at the table; free — not a reaction; rid — the roll it answers; stops — Shield's +5 AC would make it miss
  // your side of a contested check (grapple, shove, escape): which skill
  contest: shape({ sid: str(24), why: str(80) }, { opts: arr(2, (v) => v === 'athletics' || v === 'acrobatics') }),
  dicepic: shape({ id }, { d: nul(picture(60000)) }),
  // a creature speaks (no id: a voice, nobody knows whose; x, y: where it stands, for the TV, which has no tokens), shows
  // an emote, and whether the DM lets the players do either. Each player gets their own: a whisper goes to nobody else
  say: shape({ k: voice, m: str(160), s: num(1, 60) }, { id, to: str(64), z: num(0.5, 2.5), x: isNum, y: isNum }),
  emote: shape({ id, e: word }, { still: flag, x: isNum, y: isNum }),
  talkset: shape({ on: flag }),
  // the + catalogue's list for a player: the DM's book and custom slots (name, kind, level, timing, one line)
  // someone gave this player coins (the Coin Pouch)
  coins: shape({ from: str(64), coin: coinKey, n: int(1, 1e6) }),
  gift: shape({ n: str(80), q: int(1, 99) }), // the DM gave this player an item (Give item)
  cat: shape({ list: arr(1500, (e) => obj(e) && str(120)(e.id) && str(80)(e.n) && JSON.stringify(e).length < 400) }),
};

export const UP = {
  // the TV
  hello: shape({}, { size, v: version }),
  size: shape({ size }),
  bye: shape(),
  noop: shape(),
  // remote players
  join: shape({ pid: (v) => typeof v === 'string' && /^[a-z0-9]{12,40}$/.test(v), ver: str(40) },
    { name: str(200), pic: nul(picture(180000)), claim: id, ddb: int(1, 1), take: flag, bid: (v) => typeof v === 'string' && /^[a-z0-9]{12,40}$/.test(v), proto: int(0, 1000), col: colour, pat: (v) => typeof v === 'string' && /^[a-z]{1,12}$/.test(v) }),
  roster: shape({}, { ver: str(40) }),
  hb: shape(),
  need: shape(),
  move: shape({ id, x: num(-1e7, 1e7), y: num(-1e7, 1e7) }),
  drag: shape({ id, x: num(-1e7, 1e7), y: num(-1e7, 1e7) }),
  use: shape({ i: int(0, 1e7) }, { x: isNum, y: isNum }),
  ping: shape({ x: num(-1e7, 1e7), y: num(-1e7, 1e7) }),
  ruler: shape({ pts: nul(arr(40, point)) }),
  spell: shape({ T: (T) => obj(T) && shape({ sh: str(20) },
    { x: isNum, y: isNum, ang: isNum, ft: isNum, w: isNum, dmg: str(20), nm: str(80), fx: nul(str(40)), o: isNum, at: str(24), free: flag })(T) }),
  spellDel: shape({ id }),
  init: shape({ v: num(-100, 1000) }),
  endturn: shape(),
  // a player rolls; the DM table decides the result (g: a group roll's id; insp: spend inspiration)
  roll: shape({ rid: str(24), dice: arr(40, (n) => [4, 6, 8, 10, 12, 20, 100].includes(n)), label: str(80) },
    { bonus: bonusList, adv: int(-1, 1), g: str(40), insp: flag, to: id, sid: str(24),
      pend: flag, fx: str(40), of: str(24), neg: arr(4, int(0, 40)), ct: str(24), cr: int(2, 19), src: str(4), rr: int(1, 19), rd: int(1, 11), mn: int(2, 20), tri: flag, md: int(2, 4), mx: flag, types: arr(6, str(12)), dt: arr(40, int(0, 5)), how: str(1) }), // waits for the DM's verdict; its animation; adds to another roll. dice that count against it (Bane); a contest's id
  // a player sends their character (a D&D Beyond PDF read on their page, the in-app sheet or a file), and changes
  // to their own sheet in play (HP, temporary HP, slots spent, death saves, action/bonus/reaction used)
  char: shape({ c: character }, { ed: int(0, 1), was: character }), // ed = the player's own sheet edit (not a level-up); was = the sheet that edit began from
  chset: shape({}, { hp: int(0, 9999), thp: int(0, 9999), ch: sheetSt }), // ch: what changed on the sheet's state (rules/sheet-merge.js)
  // what a player did from the Action bar that the DM table carries out (rules help: the DM can undo any of it):
  // cast a spell (concentration, a mark, a save for its target or area), a condition or marker (Dodge, getting up from
  // prone), healing, a plain action for the log, or "I don't roll that save"
  act: shape({ k: (v) => ['cast', 'cond', 'heal', 'use', 'nosave', 'cmd', 'contest', 'push', 'turn', 'react', 'pxmv', 'letgo', 'onhit', 'sanct', 'smite', 'cover', 'unform', 'spot'].includes(v) },
    { sp: str(80), n: num(-999, 999), to: id, id, c: str(20), on: flag, tpl: id, sid: str(40), tab: str(1), txt: str(80), a: str(3), dc: int(0, 40), man: str(40), tgts: arr(24, id), tpls: arr(12, id), slot: int(0, 9), rid: str(40), x: num(-1e6, 1e6), y: num(-1e6, 1e6) }), // onhit: a slot's hit effects (txt: its id) // pxmv's spot // contests, pushes, Turn Undead; several targets; the slot cast with
  // a picture for this player's dice (shrunk to 128 × 128 in their browser)
  dicepic: shape({}, { d: nul(picture(60000)) }),
  // their token look (initials or a class icon) and theme colour, from the join card or the Sheet
  look: shape({}, { th: (v) => typeof v === 'string' && /^[a-z]{1,10}$/.test(v), ini: (v) => typeof v === 'string' && /^[\p{L}\d]{0,3}$/u.test(v), dc: (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v), dp: (v) => typeof v === 'string' && /^[a-z]{1,12}$/.test(v), cic: (v) => typeof v === 'string' && /^[a-z]{0,12}$/.test(v) }),
  cat: shape(), // a player opened the + catalogue
  say: shape({ k: voice, m: str(160) }, { to: id }), // they speak, always as their own creature
  emote: shape({ e: word }),
  coins: shape({ to: id, coin: coinKey, n: int(1, 1e6) }), // a player gives coins to another
};

const TABLES = { down: DOWN, up: UP };

/** Messages dropped so far, by direction and type (for tests and the console). */
export const dropped = { total: 0, byType: {} };

/** True if `m` is a known message of that direction and passes its validator; otherwise it is counted and false. */
export function validate(direction, m) {
  const table = TABLES[direction];
  const ok = obj(m) && typeof m.t === 'string' && Object.hasOwn(table, m.t) && table[m.t](m) && (m.cid === undefined || str(24)(m.cid)); // cid: a player's request's own id (apps/player/connection.js rpSend)
  if (!ok) {
    const key = direction + ':' + (obj(m) && typeof m.t === 'string' ? m.t.slice(0, 20) : '?');
    dropped.total++;
    dropped.byType[key] = (dropped.byType[key] || 0) + 1;
  }
  return ok;
}

/** True if the type is known in that direction (the senders check their own messages with this in tests). */
export const known = (direction, type) => Object.hasOwn(TABLES[direction], type);
