// @ts-check
// Areas that stay (Web, Cloudkill, Wall of Fire…): what they do to a creature that goes into them, starts or ends its turn
// there, or has one moved onto it. A move is looked at square by square, so running straight through counts; each creature
// is asked once a turn. A failed save lands the way any spell's does (dm-riders.js), pushed or pulled as the area lies.
// Loaded with dm-blocks.js; the DM table only.
import { game, board } from '../table-api.js';
import { loadLive, whoOf, seenByPlayers } from '../play/index.js';
import { CELL } from '../../stamps/art/index.js';
import { diceList } from '../../rules/blocks/dice.js';
import { upDice } from '../../rules/targeting.js';
import { stepsIn, wentIn } from '../../rules/space/area-reach.js';
import { straightWay } from '../../rules/space/way.js';
import { creatures } from './creatures.js';
import { cellsOf, inside, onceATurn, reachedBy } from './dm-area.js';
import { heldBy, onFail as rider } from './dm-riders.js';
import { log } from './dm.js';

/** @type {any} dm-play.js: startSave, setCond, concTag, damage */
let api = null;
/** @type {(name: string) => Promise<any>} */
let slotNamed = async () => null;
export function zonesStart(/** @type {any} */ a, /** @type {(name: string) => Promise<any>} */ named) {
  api = a;
  slotNamed = named;
}
const say = (/** @type {any} */ t, /** @type {string} */ text, secret = !seenByPlayers(t)) => log(t, [[t.nm || 'Someone', 1], [text]], secret);
const dead = (/** @type {any} */ t) => (t.cond || []).includes('dead');
const all = (/** @type {any} */ v) => (Array.isArray(v) ? v : []);
const zoneOf = (/** @type {any} */ s) => all(s && s.always).find((b) => b && b.b === 'zone');

/** The squares and those within `ft` of them. @param {Set<string>} cells @param {number} ft */
function wider(cells, ft) {
  const n = Math.round(ft / 5);
  const out = new Set();
  for (const k of cells) {
    const [x, y] = k.split(',').map(Number);
    for (let dy = -n; dy <= n; dy++) for (let dx = -n; dx <= n; dx++) out.add(x + dx + ',' + (y + dy));
  }
  return out;
}
/** Where a zone does its work: the squares it gets to, and those near them when it says so. */
const zoneCells = (/** @type {any} */ T) => (T.znN ? wider(reachedBy(T), T.znN) : reachedBy(T));

/** Where a push or a pull of this area goes from: along the line it blows, else its middle. */
function pushFrom(/** @type {any} */ Z, /** @type {any} */ x) {
  if (Z.sh === 'line' || Z.sh === 'cone') return { x: x.x - Math.cos(Z.ang || 0) * 40 * CELL, y: x.y - Math.sin(Z.ang || 0) * 40 * CELL };
  const by = Z.tok && game.tokById(Z.tok);
  return by ? { x: by.x, y: by.y } : { x: Z.x, y: Z.y };
}
/** What a failed save against this area does besides its damage and its first condition. Z: the area as it was then (kept.js makes these again from it). */
export function zoneWork(/** @type {any} */ { Z, b, once }) {
  const by = game.tokById(Z.own);
  const cc = Z.cc || ''; // what it puts on somebody ends with the area's concentration
  const fail = all(b.fail);
  const cd = fail.find((x) => x.b === 'condition' && x.cond !== 'stopped');
  const rest = fail.filter((x) => x !== cd && !['damage', 'buff', 'condition'].includes(x.b));
  const put = (/** @type {any[]} */ x, /** @type {any} */ c, /** @type {any[]} */ ...how) => api.setCond(x, c, 1, by || undefined, ...how) && api.concTag(x, c, cc);
  const sprung = () => { // a trap has done its work, whoever saved
    board.V.tpls = board.V.tpls.filter((/** @type {any} */ q) => q.id !== Z.id);
    game.tokChanged();
  };
  const onFail = (/** @type {any} */ x) => {
    const cur = game.CB && game.CB.started && game.CB.ord[game.CB.pos];
    for (const y of fail) {
      if (y === cd) continue;
      if (y.b === 'buff') put(x, y.look, y.dur || 0);
      else if (y.b === 'condition' && y.cond === 'stopped') put(x, 'stopped', 6, { who: cur ? cur.id : x.id, at: 'end' }); // for the rest of this turn
      else if (y.b === 'condition') put(x, y.cond, y.dur || 0);
    }
    if (cd && cd.escape) setTimeout(() => heldBy(x, by || x, cd.escape, cd.cond), 0); // once the condition is on
    if (rest.length) rider(by || { id: '', nm: Z.zn, x: Z.x, y: Z.y }, { n: Z.zn, cc }, x, { fx: rest, at: pushFrom(Z, x) });
    if (once) sprung();
  };
  return { onFail, onSave: once ? sprung : null };
}

/** Run a zone's list on a creature. `when`: 'enter', 'start' or 'end' (of its turn), or 'onto': the area was moved over it. */
async function zoneRun(/** @type {any} */ T, /** @type {any} */ t, /** @type {string} */ when) {
  if (t.sw || dead(t)) return;
  const s = await slotNamed(T.zn);
  const z = zoneOf(s);
  if (!z || (when === 'onto' && !z.onto)) return;
  const list = all(when === 'onto' ? z.enter || z.end : z[when]);
  if (!list.length) return;
  const by = game.tokById(T.own);
  if (z.foes && by && (by.k === 'p') === (t.k === 'p')) return; // only creatures hostile to its caster
  // (Prismatic Wall's light does nothing more to a creature it has blinded)
  if (list.every((b) => b.b === 'save' && (b.fail || []).length && b.fail.every((/** @type {any} */ x) => x.b === 'condition' && (t.cond || []).includes(x.cond)))) return;
  // "the first time on a turn, or when it starts its turn there" is one or the other; some ask for each (Web, Grease)
  const each = z.each || !z.enter;
  if (!onceATurn(t, T.id + (each ? when : ''), when === 'end')) return;
  const why = `${(by && by.nm) || 'Someone'}: ${T.zn}`.slice(0, 70);
  const cc = T.cc || '';
  const up = upDice({ up: s.scale && s.scale.slot, lvl: s.level || 0 }, T.sl); // cast higher, every turn's damage is too
  for (const b of list) {
    if (b.b === 'save') {
      const dm = all(b.fail).find((x) => x.b === 'damage');
      const cd = all(b.fail).find((x) => x.b === 'condition' && x.cond !== 'stopped');
      const src = { k: 'zone', b, once: !!z.once, Z: { id: T.id, zn: T.zn, own: T.own, cc, sh: T.sh, x: T.x, y: T.y, ang: T.ang || 0, ...(T.tok ? { tok: T.tok } : {}) } };
      api.startSave({ targets: [t.id], a: b.a, dc: b.dc || T.dc || 13, why, half: !!b.half, from: by ? by.id : '', cond: cd ? cd.cond : '', dur: cd && cd.cond !== 'prone' ? cd.dur || 0 : 0, spell: s.for !== 'item', cc, ...zoneWork(src), src, // until removed unless it says
        ...(dm ? { spellDmg: true, spec: { dice: (diceList(dm.dice) || []).concat(up), bonus: dm.bonus || 0, type: dm.type || '' } } : {}) });
    } else if (b.b === 'damage') {
      const live = await loadLive();
      const r = live.dm.dmRoll({ dice: (diceList(b.dice) || []).concat(up), bonus: b.bonus ? [b.bonus] : [], label: `${T.zn}: ${t.nm || 'someone'}`.slice(0, 80), who: by ? by.id : undefined, secret: true });
      if (r && r.total > 0) api.damage(t, r.total, { who: whoOf(by ? by.id : 'dm'), label: T.zn });
    }
  }
}
/** A creature's turn starts (prev: whose turn just ended). */
export function zonesTurn(/** @type {any} */ t, /** @type {any} */ prev) {
  for (const T of board.V.tpls || []) {
    if (!T.zn) continue;
    const cells = zoneCells(T);
    if (prev && prev.lv === T.lv && inside(prev, cells)) zoneRun(T, prev, 'end');
    if (t && t.lv === T.lv && inside(t, cells)) zoneRun(T, t, 'start');
  }
}
/** A token moved (was: where from; way: every square): the zones it went into, and a line for the difficult ground of a spell it crossed (its path has counted that). */
export function zonesMoved(/** @type {any} */ t, /** @type {any} */ was, /** @type {any} */ way) {
  const from = [was.x, was.y];
  const to = [t.x, t.y];
  const each = t.tp || !way ? [from, to] : way.each; // a teleport is only where it lands
  const at = (/** @type {Set<string>} */ cells) => (/** @type {number[]} */ [x, y]) => inside({ ...t, x, y }, cells);
  for (const T of board.V.tpls || []) {
    if (T.lv !== t.lv || (!T.dif && !T.zn)) continue;
    if (T.zn && wentIn(each, at(zoneCells(T)))) zoneRun(T, t, 'enter');
    if (!T.dif || t.forced || !way || T.tok === t.id) continue; // (a push or a teleport walks through nothing, and its own wind doesn't slow it)
    const n = stepsIn(way.each, at(cellsOf(T)));
    if (!n) continue;
    const ft = n * 5 * ((T.dif > 1 ? T.dif : 2) - 1); // Plant Growth and Wall of Thorns cost 4 ft per foot
    say(t, ` crossed ${n * 5} ft of difficult ground (${T.nm}): +${ft} ft of movement`, true);
  }
}
/** Its owner moves a movable effect (act 'pxmv' from a player's page, or the DM's bar). One that does something to whoever it is moved over asks them. */
export function pxmv(/** @type {any} */ me, /** @type {any} */ d) {
  const T = board.V.tpls.find((/** @type {any} */ q) => q.id === d.id);
  if (!T || T.own !== me.id || !Number.isFinite(d.x) || !Number.isFinite(d.y)) return;
  const ft = Math.round((Math.max(Math.abs(d.x - T.x), Math.abs(d.y - T.y)) / CELL) * 5);
  const was = cellsOf(T);
  const over = new Set(straightWay([T.x, T.y], [d.x, d.y]).slice(1).flatMap(([x, y]) => [...cellsOf({ ...T, x, y })]));
  T.x = d.x;
  T.y = d.y;
  say(me, ` moves ${T.nm} ${ft} ft${T.pm && ft > T.pm + 2 ? ` (it can move ${T.pm})` : ''}`);
  if (T.zn) for (const t of creatures()) if (t.lv === T.lv && !inside(t, was) && inside(t, over)) zoneRun(T, t, 'onto');
  game.tokChanged();
}
