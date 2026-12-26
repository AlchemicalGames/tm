// @ts-check
// real mechanics for common spells, on the DM table (it decides every result; rules help, never
// enforce). Hold Person / Hold Monster repeat their save at the end of each of the target's turns; Spiritual Weapon puts a
// weapon on the map (its bonus-action attack is on the caster's bar, action-bar.js); Spirit Guardians and Moonbeam ask
// for a save from a creature that enters them or starts its turn in them; Spike Growth hurts for every 5 ft moved
// through it; Heat Metal marks the creature holding the hot metal (disadvantage on its attacks); Toll the Dead tells the caster's screen to roll d12s against a creature missing HP. Loaded with dm-play.js.
import { game, board, net } from '../table-api.js';
import { PL, loadLive, whoOf, seenByPlayers, toPlayer } from '../play/index.js';
import { CELL } from '../../stamps/art/index.js';
import { scaledDamage } from '../../rules/targeting.js';
import { squaresOf } from '../../rules/effects.js';
import { isMarker } from './creatures.js';
import { spotsBy } from './dm-spots.js';
import { CLS } from '../../rules/blocks/cls.js';

/** Spells whose failed save keeps a condition until a later save (end of each of the target's turns). */
export const REPEAT = { 'hold person': 'paralyzed', 'hold monster': 'paralyzed' };
/** Areas that ask a save when a creature enters or starts its turn inside: ability, dice, upcast dice, type, who. */
export const AURAS = {
  'spirit guardians': { a: 'wis', dice: [8, 8, 8], up: [8], lvl: 3, type: 'radiant', foes: true },
  moonbeam: { a: 'con', dice: [10, 10], up: [10], lvl: 2, type: 'radiant', foes: false },
};
/** Spike Growth: 2d4 piercing for every 5 ft moved inside. */
export const SPIKES = { dice: [4, 4], type: 'piercing' };

let api = null;
export function spellsStart(a) {
  api = a;
}
// summons, movable effects, forms, illusions, compulsions and lasting zones (dm-blocks.js, loaded at the first
// spell or when a saved game has some)
let bk = null;
const BK = () => import('./dm-blocks.js').then((m) => (bk || (m.start(api), (bk = m)), m));
/** castFor: a spell's blocks (`d` with the cast's `cc`, `dur` and `slot`); returns what its save round does with a failed save. */
export function blocks(me, sp, d, targets, dc) {
  if (!d.on) BK().then((m) => m.onCast(me, sp, d, targets, dc));
  return (t) => BK().then((m) => m.onFail(me, sp, t, dc, d));
}
/** A concentration (its id) is over: the shapes and summoned creatures it held (dm-over.js). */
export function over(id, willing) {
  if (board.V.tokens.some((o) => o.sumCc === id || (o.tf && o.tf.cc === id))) BK().then((m) => m.over(id, willing));
}
/** End a creature's other shape, or send a summoned one away. */
export const endOwn = (x, own, why) => BK().then((m) => m.endOwn(x, own, why));
export const compel = (...x) => BK().then((m) => m.compelled(...x));
export const pxmv = (me, d) => BK().then((m) => m.pxmv(me, d));
/** logUse: an ability used from a bar (Wild Shape, a feature with a summons). */
export function used(t, what) {
  if (/wild shape/i.test(what)) return void BK().then((m) => m.onCast(t, 'Wild Shape', {}, [t], 0));
  // a feature that makes something (a cannon, a spirit, a tentacle)
  const c = t.k === 'p' && CLS.read ? api.charOf(t) : null;
  if (c && CLS.read.features(c).some(({ s }) => s.name === what && !s.roll && (s.always || []).some((b) => ['summon', 'proxy', 'transform'].includes(b.b)))) BK().then((m) => m.onCast(t, what, {}, [t], 0));
}
const now = () => (PL.clock ? PL.clock.s : 0);
const key = (sp) => String(sp || '').toLowerCase().trim();
const cellsOf = (T) => new Set(board.tplCells(T).map(([x, y]) => x + ',' + y));
/** The dice of an aura at the slot it was cast with. */
export function auraDice(A, slot) {
  const d = A.dice.slice();
  for (let i = A.lvl; i < (slot || A.lvl); i++) d.push(...A.up);
  return d;
}
/** Squares (5 ft each) of a straight move from `a` to `b` that are inside `cells` (the square it starts in doesn't count). */
export function squaresInside(a, b, cells) {
  const x0 = Math.floor(a.x / CELL);
  const y0 = Math.floor(a.y / CELL);
  const x1 = Math.floor(b.x / CELL);
  const y1 = Math.floor(b.y / CELL);
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  let k = 0;
  for (let i = 1; i <= n; i++) if (cells.has(Math.round(x0 + ((x1 - x0) * i) / n) + ',' + Math.round(y0 + ((y1 - y0) * i) / n))) k++;
  return k;
}

/**
 * A spell was cast (castFor, before the usual saves and markers). me: the caster; T: the spell's area on the map (if any).
 * Returns options for its save round: { repeat, always, spec } (or {}).
 */
export function onCast(me, sp, d, I, targets, dc, slot) {
  const k = key(sp);
  const T = d.tpl ? board.V.tpls.find((q) => q.id === d.tpl) : null;
  if (T) Object.assign(T, { own: me.id, sl: slot || 0, dc: dc || 13 }); // who keeps it going, how strong
  // an aura round the caster (Spirit Guardians) is centred on them: their token carries it
  if (k === 'spirit guardians' && !T) {
    const N = api.placeTpl(me, { sh: 'emanation', ft: 15, nm: 'Spirit Guardians', dmg: 'radiant', x: me.x, y: me.y });
    Object.assign(N, { own: me.id, sl: slot || 3, dc: dc || 13 });
  }
  if (d.on) return {}; // used again: what it left on the map is there already
  if (k === 'spiritual weapon') summon(me, targets[0], slot || 2, d);
  if (k === 'heat metal' && targets[0]) {
    if (api.setCond(targets[0], 'heated', 1, me, 60) && me.ccSp === sp) api.concTag(targets[0], 'heated', me.ccId);
  }
  if (k === 'toll the dead' && targets[0]) {
    const hurt = targets[0].hpMax > 0 && targets[0].hp < targets[0].hpMax;
    const p = playerOf(me);
    if (p && !d.byDm) toPlayer(p, { t: 'prompt', kind: 'toll', id: String(d.sid || '').slice(0, 64), nm: '', d: hurt ? 12 : 8 });
    if (d.byDm && I.dmg) {
      const s = scaledDamage(I, slot, (me && me.lvl) || 1);
      return { spec: { ...s, dice: s.dice.map(() => (hurt ? 12 : 8)) } };
    }
  }
  if (REPEAT[k]) return { repeat: true };
  return {};
}
function summon(me, near, slot, d) {
  const spot = !near && Number.isFinite(d.x) && Number.isFinite(d.y); // where the player clicked
  // the nearest free square to its target (or the one clicked, when nobody stands there)
  const free = spot && !board.V.tokens.some((o) => o.lv === me.lv && squaresOf(o, CELL).includes(Math.floor(d.x / CELL) + ',' + Math.floor(d.y / CELL)));
  const [[x, y] = [me.x + CELL, me.y]] = free ? [[d.x, d.y]] : spotsBy(near || (spot ? { ...me, x: d.x, y: d.y, sz: 1 } : me), 1);
  const t = { id: game.tokId(), k: 'n', nm: `${String(me.nm || 'Someone').slice(0, 24)}’s weapon`, sz: 1, col: '#e6c84a', x, y, lv: me.lv, sw: me.id, swl: slot, swEnd: now() + 60 };
  for (const o of board.V.tokens) if (o.sw === me.id) o.swEnd = 0; // a new one replaces the old one
  board.V.tokens.push(t);
  api.log(me, [[me.nm || 'Someone', 1], [' summons a spiritual weapon (bonus action: attack with it; it can move 20 ft)']], !seenByPlayers(me));
  game.tokChanged();
}
const playerOf = (t) => {
  if (!t || !net.RS || !net.RS.on) return null;
  for (const p of net.RS.pl.values()) if (p.on && p.tok === t.id && !(net.RS.away && net.RS.away.has(t.id))) return p; // silent for 16 s = no screen
  return null;
};

/** A creature's turn starts (prev: whose turn just ended): repeat saves for prev, aura saves for t. */
export function onTurn(t, prev) {
  if (prev && prev.rsv && (prev.rsv.when || 'end') === 'end') repeatSave(prev, 'end of turn');
  if (t && t.rsv && t.rsv.when === 'start') repeatSave(t, 'start of turn');
  if (t) auraSaves(t, 'start');
  if (bk) bk.onTurn(t, prev);
}
/**
 * A failed save's repeat (S3): the save again; a success ends the condition, a failure may hurt (Phantasmal
 * Killer). Gone once the condition is (the DM took it off, or it ended).
 */
export function repeatSave(t, why) {
  const R = t.rsv;
  if (!R) return;
  // over with its condition, or (a compulsion) with the reminder it keeps
  const holds = R.c ? (t.cond || []).includes(R.c) : !!t.cmp || (R.also || []).some((c) => (t.cond || []).includes(c));
  if (!holds) return void delete t.rsv;
  api.startSave({ targets: [t.id], a: R.a, dc: R.dc, why: `${R.why} (${why})`.slice(0, 70), from: R.from, endOn: R.c || '*', endAlso: R.also || null, dmg: R.dmg || null, spell: !!R.spell });
}
/** A token was moved (was: where from): entering an aura, and Spike Growth's thorns along the way. */
export function onMoved(t, was, way) {
  if (!t || !was) return;
  auraSaves(t, 'enter', was);
  if (bk) bk.onMoved(t, was, way);
  for (const T of board.V.tpls || []) {
    if (key(T.nm) !== 'spike growth' || T.lv !== t.lv) continue;
    const n = squaresInside(was, t, cellsOf(T));
    if (!n) continue;
    loadLive().then((live) => {
      const caster = game.tokById(T.own);
      const r = live.dm.dmRoll({ dice: Array(n).fill(SPIKES.dice).flat().slice(0, 40), bonus: [], label: `Spike Growth: ${t.nm || 'someone'}, ${n * 5} ft`.slice(0, 80), who: caster ? caster.id : undefined, secret: true });
      if (r && r.total > 0) api.damage(t, r.total, { who: whoOf(caster ? caster.id : 'dm'), label: 'Spike Growth' });
    });
  }
}
function auraSaves(t, why, was) {
  if (isMarker(t) || (t.cond || []).includes('dead')) return;
  const stamp = (game.CB && game.CB.round) + ':' + (game.CB && game.CB.ord && game.CB.ord[game.CB.pos] ? game.CB.ord[game.CB.pos].id : '');
  for (const T of board.V.tpls || []) {
    const A = AURAS[key(T.nm)];
    if (!A || T.lv !== t.lv) continue;
    const caster = game.tokById(T.tok || T.own);
    if (caster && caster.id === t.id) continue;
    if (A.foes && caster && (caster.k === 'p') === (t.k === 'p')) continue;
    const cells = cellsOf(T);
    const inside = (o) => squaresOf(o, CELL).some((k) => cells.has(k)); // any of its squares
    if (!inside(t)) continue;
    if (why === 'enter' && was && inside({ ...t, x: was.x, y: was.y })) continue; // it was already inside
    t.aur = t.aur || {};
    if (t.aur[T.id] === stamp) continue; // once a turn
    t.aur[T.id] = stamp;
    const dice = auraDice(A, T.sl || A.lvl);
    api.startSave({ targets: [t.id], a: A.a, dc: T.dc || 13, why: `${(caster && caster.nm) || 'Someone'}: ${T.nm}`.slice(0, 70), half: true, from: caster ? caster.id : '',
      spellDmg: true, spell: true, spec: { dice, bonus: 0, type: A.type } });
  }
}
const casterGone = (id) => {
  const by = game.tokById(id);
  return !by || (by.cond || []).includes('dead');
};
/** Once a second: Spiritual Weapons whose minute is over, or whose caster is dead, go away. */
export function tick() {
  if (bk) bk.tick();
  else if (board.V.tokens.some((o) => o.tf || o.cmp || o.sumEnd) || board.V.tpls.some((T) => T.zn || T.dif || T.pe)) BK(); // a saved game's
  const L = board.V.tokens;
  const gone = L.filter((o) => o.sw && ((o.swEnd || 0) <= now() || casterGone(o.sw)));
  if (!gone.length) return;
  board.V.tokens = L.filter((o) => !gone.includes(o));
  game.tokChanged();
}
