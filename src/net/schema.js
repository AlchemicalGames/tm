// Every message the DM table, the TV and remote players send each other, with a validator for each.
//
// "down" messages go from the DM table to a screen (the TV or a remote player); "up" messages come back.
// A message whose type is not listed here, or that fails its validator, is dropped and counted: nothing a
// remote player sends reaches the table's game code unchecked. Adding a message type means adding it here
// (a unit test fails for a type sent anywhere in the code without an entry).

/** Bumped when the messages change in a way older pages can't follow. The version handshake also compares APP_VERSION. */
export const PROTOCOL = 1;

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
const point = (v) => Array.isArray(v) && v.length === 2 && isNum(v[0]) && isNum(v[1]);
const rect = (v) => obj(v) && isNum(v.x) && isNum(v.y) && num(0)(v.w) && num(0)(v.h);
const size = (v) => obj(v) && num(0, 1e5)(v.w) && num(0, 1e5)(v.h);
const PICTURE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const picture = (max) => (v) => typeof v === 'string' && v.length <= max && PICTURE.test(v);
const MB = 1024 * 1024;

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
      tokens: arr(2000, obj), tpls: arr(2000, obj), scars: arr(5000, any), wind: any, wx: any, cb: any, gore: any,
    },
  )(s);
// A patch: changed top-level fields, and token / spell-area / mark lists by id.
const listPatch = (v) => obj(v) && shape({}, { set: arr(2000, obj), del: arr(2000, id), ord: arr(5000, id) })(v);
const patchBody = (d) =>
  obj(d) &&
  shape({}, { set: obj, del: arr(100, str(40)), lists: (l) => obj(l) && Object.values(l).every(listPatch) })(d);

export const DOWN = {
  // the map: the TV gets the DM's file, a remote player the players' copy (playerMap); `hash` names that copy
  map: shape({ id: str(200), raw: (v) => typeof v === 'string' && v.length <= 40 * MB }, { name: nul(str(300)), lvl: level, hash: str(64) }),
  nomap: shape(),
  // the TV: the whole state each time (same computer); remote players: a snapshot, then numbered patches
  state: shape({ s: viewState }),
  snap: shape({ seq: int(0, 2 ** 31), s: viewState }),
  patch: shape({ seq: int(1, 2 ** 31), d: patchBody }),
  view: shape({ r: rect }),
  center: shape({ x: isNum, y: isNum }),
  goto: shape({ r: rect }, { lv: level, bring: flag }),
  live: shape({}, { ruler: any, drag: any, tpl: any, fxd: any }),
  pic: shape({ id, d: nul(picture(300000)) }, { tvOnly: flag }),
  prul: shape({ k: id, pts: nul(arr(40, point)) }, { lv: level }),
  ping: shape({ x: isNum, y: isNum }),
  spark: shape({ x: isNum, y: isNum }, { r: isNum, seed: isNum, small: flag, dl: isNum }),
  trap: shape({ i: int(0, 1e7), seed: isNum }),
  wl: shape({}, { lv: level, c: arr(5000, any) }),
  wls: shape({ k: str(40), x: isNum, y: isNum }, { n: any }),
  wind: shape({ w: any }),
  wx: shape({ w: any }),
  wxf: shape(),
  dmhello: shape(),
  // remote players only
  welcome: shape({ ver: str(40) }, { tok: nul(id), name: str(64), proto: int(0, 1000) }),
  roster: shape({ list: arr(40, (q) => obj(q) && id(q.id) && str(64)(q.nm || '') && (q.pic === null || q.pic === undefined || picture(300000)(q.pic))) }),
  msg: shape({ m: str(300) }),
  end: shape({ why: str(20) }),
  hb: shape(),
};

export const UP = {
  // the TV
  hello: shape({}, { size }),
  size: shape({ size }),
  bye: shape(),
  noop: shape(),
  // remote players
  join: shape({ pid: (v) => typeof v === 'string' && /^[a-z0-9]{12,40}$/.test(v), ver: str(40) },
    { name: str(200), pic: nul(picture(180000)), claim: id, proto: int(0, 1000) }),
  roster: shape({}, { ver: str(40) }),
  hb: shape(),
  need: shape(),
  move: shape({ id, x: num(-1e7, 1e7), y: num(-1e7, 1e7) }),
  drag: shape({ id, x: num(-1e7, 1e7), y: num(-1e7, 1e7) }),
  use: shape({ i: int(0, 1e7) }, { x: isNum, y: isNum }),
  ping: shape({ x: num(-1e7, 1e7), y: num(-1e7, 1e7) }),
  ruler: shape({ pts: nul(arr(40, point)) }),
  spell: shape({ T: (T) => obj(T) && shape({ sh: str(20) },
    { x: isNum, y: isNum, ang: isNum, ft: isNum, w: isNum, dmg: str(20), nm: str(80), fx: nul(str(40)) })(T) }),
  spellDel: shape({ id }),
  init: shape({ v: num(-100, 1000) }),
  endturn: shape(),
};

const TABLES = { down: DOWN, up: UP };

/** Messages dropped so far, by direction and type (for tests and the console). */
export const dropped = { total: 0, byType: {} };

/** True if `m` is a known message of that direction and passes its validator; otherwise it is counted and false. */
export function validate(direction, m) {
  const table = TABLES[direction];
  const ok = obj(m) && typeof m.t === 'string' && Object.hasOwn(table, m.t) && table[m.t](m);
  if (!ok) {
    const key = direction + ':' + (obj(m) && typeof m.t === 'string' ? m.t.slice(0, 20) : '?');
    dropped.total++;
    dropped.byType[key] = (dropped.byType[key] || 0) + 1;
  }
  return ok;
}

/** True if the type is known in that direction (the senders check their own messages with this in tests). */
export const known = (direction, type) => Object.hasOwn(TABLES[direction], type);
