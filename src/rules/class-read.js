// TM1.13.0: the SRD class features as the bar uses them, read from the class slot files (slots/classes/*.slots.json,
// made by tools/make-classes.mjs): which features a character has (each class by its own level; a subclass or a choice
// such as a fighting style or a Metamagic option only when the sheet names it), their uses and pools, and what each
// gives the bar. Loads with the first class file a character needs (srd/load.js), never in a first download. Pure
// functions; rules help, the DM decides.
import { classesOf, mod } from './character.js';
import { norm } from './features.js';
import { registerFx } from './blocks/fx.js';
import { actionRules } from './blocks/act-read.js';
import { CLS } from './blocks/cls.js';
import ACTIONS from './slots/actions.slots.json' with { type: 'json' };

const FILES = new Map(); // class key → its file
const list = (v) => (Array.isArray(v) ? v : []);
const TAB = { action: 'a', bonus: 'b', reaction: 'r', rider: 'a', free: 'a' };
const num = (v) => (/^\d+\/\d+$/.test(String(v)) ? String(v).split('/').reduce((a, b) => a / b) : isNaN(+v) ? v : +v);
/** A value by level: "2@1,3@9,4@16" → the last step at or under `L`; anything else as it is. */
export function atLevel(spec, L) {
  const s = String(spec ?? '');
  if (!s.includes('@')) return num(s);
  let out = '';
  for (const part of s.split(',')) {
    const [v, at] = part.split('@');
    if (L >= +at) out = v;
  }
  return num(out);
}
const ab = (c, k) => mod((c && c.ab && c.ab[k]) || 10);
const sides = (dice) => {
  const out = [];
  for (const [, n, d] of String(dice || '').matchAll(/(\d*)d(\d+)/g)) for (let i = 0; i < (+n || 1); i++) out.push(+d);
  return out;
};
const cap = (s) => String(s).replace(/^./, (x) => x.toUpperCase());

/** Make these class files the ones the reader uses (and register their lasting effects). */
export function useClasses(files) {
  for (const f of files) {
    if (!f || !f.cls) continue;
    FILES.set(f.cls, f);
    CLS.have.add(f.cls);
    registerFx(f.slots);
  }
  memo.key = null;
  CLS.read = READ;
}

// ---- which features a character has
const memo = { key: null, v: null };
const sheetText = (c) => ' ' + norm(`${(c && c.feats) || ''} ${(c && c.acts) || ''}`) + ' ';
const named = (s, T) => [s.name, ...list(s.aka)].some((n) => T.includes(' ' + norm(n) + ' '));
/** [{ s: slot, L: its class's level, k: class }] for every class feature this character has. */
export function featuresOf(c) {
  const key = c ? `${c.cls}|${c.lvl}|${c.feats || ''}|${c.acts || ''}` : '';
  if (memo.key === key && memo.v) return memo.v;
  const out = [];
  const T = sheetText(c);
  for (const { k, lvl: L } of classesOf(c && c.cls, c && c.lvl)) {
    const f = FILES.get(k);
    if (!f) continue;
    const sub = T.includes(' ' + norm(f.subName) + ' ') || f.slots.some((s) => s.sub && s.lvl <= L && named(s, T));
    for (const s of f.slots) if (s.lvl <= L && (!s.sub || sub) && (!s.opt || named(s, T))) out.push({ s, L, k });
  }
  memo.key = key;
  memo.v = out;
  return out;
}

// ---- pools
function poolMax(v, c, L) {
  const s = String(atLevel(v, L)).toLowerCase();
  if (s === 'level') return L;
  if (/^\d+\*level$/.test(s)) return +s.split('*')[0] * L;
  if (/^(str|dex|con|int|wis|cha)\+\d+$/.test(s)) return Math.max(1, ab(c, s.slice(0, 3)) + +s.slice(4));
  if (/^(str|dex|con|int|wis|cha)$/.test(s)) return Math.max(1, ab(c, s));
  return +s || 0;
}
/** The class counters: [{ id, n, max, per, kind: 'g' | 'rd', dice: [] }] (a later one with the same id wins). */
export function poolsOf(c) {
  const out = new Map();
  for (const { s, L } of featuresOf(c)) for (const b of list(s.always)) {
    if (b.b !== 'resource' || !b.max) continue;
    out.set(b.res, { kind: b.red ? 'rd' : 'g', dice: [], id: b.res, n: b.label || s.name, max: poolMax(b.max, c, L), per: String(atLevel(b.per, L)) });
  }
  return [...out.values()];
}
/** Attacks one Attack action makes (Extra Attack, Thirsting Blade): the most any feature gives. */
export const attacksOf = (c) => featuresOf(c).reduce((n, { s, L }) => (s.scale && s.scale.attacks ? Math.max(n, +atLevel(s.scale.attacks, L) || 1) : n), 1);

// ---- the bar
const actionSlot = (id) => ACTIONS.slots.find((x) => x.id === id) || null;
function rideOf(r, s, L, c) {
  const n = String(r.n || '').startsWith('@') ? +atLevel(s.scale[r.n.slice(1)], L) : +(r.n || 0);
  const d = sides(r.dice);
  const dice = n && d.length ? Array(n).fill(d[0]) : d;
  const o = { n: s.name, dice, type: r.type || '', what: r.what || '' };
  for (const k of ['once', 'need', 'perSlot', 'vs', 'save', 'cond', 'push', 'note', 'label', 'auto']) if (r[k]) o[k] = r[k];
  if (r.bonus) o.bonus = ab(c, r.bonus);
  if (r.save) o.dc = 8 + ((c && c.prof) || 2) + ab(c, s.dcAb || 'wis');
  return o;
}
/** One class slot as the bar's slot. */
export function barOf(s, L, c) {
  const v = (k) => atLevel(s.scale && s.scale[k], L);
  const o = { k: s.kind === 'attack' ? 'atk' : 'abil', id: s.key || s.id.split('.').pop(), i: s.icon, n: s.name, m: String(s.does).replace(/\{(\w+)\}/g, (m, k) => (k === 'lvl' ? L : v(k))) };
  if (s.aim === 'foe' || s.aim === 'ally') Object.assign(o, { aim: s.aim, rng: (s.range && s.range.ft) || 5 });
  if (s.when === 'rider') o.when = 'hit';
  if (s.free || s.when === 'free' || s.when === 'rider') o.free = 1;
  if (s.ann) o.ann = 1;
  if (s.nomech) o.nomech = s.nomech;
  if (s.only) Object.assign(o, { turn: 1, only: s.only });
  if (s.roll && s.roll.save) o.save = s.roll.save;
  const fc = list(s.fail).find((b) => b.b === 'condition');
  if (fc) o.cond = fc.cond;
  if (s.dcAb && o.save) o.dcAb = s.dcAb;
  if (s.area) o.area = s.area;
  if (s.rolls) o.rolls = [+(s.rolls === 'die' ? v('die') : s.rolls)];
  if (s.aka) o.aka = s.aka;
  if (s.anim) o.anim = s.anim;
  let look = '';
  for (const b of list(s.always)) {
    if (b.b === 'resource') {
      if (b.max) continue;
      if (b.convert) o.flex = 1;
      else if (b.n < 0) o.recover = b.res === 'pact' ? { pact: 1 } : { up: v(b.up) };
      else o.cost = { ...(o.cost || {}), [b.res]: b.n };
    } else if (b.b === 'heal') {
      if (b.pool) o.loh = 1;
      else if (b.budget) o.preserve = v(b.budget);
      else {
        const d = sides(b.dice);
        const bonus = (b.lvl ? L * b.lvl : 0) + (String(b.bonus || '').startsWith('@') ? +v(b.bonus.slice(1)) : +(b.bonus || 0));
        o.heal = d.length > 1 ? [d[0], bonus, d.length] : [d[0] || 0, bonus];
      }
    } else if (b.b === 'tempHP') o.temp = Math.max(1, (b.ab ? ab(c, b.ab) : 0) + (b.lvl ? L : 0));
    else if (b.b === 'buff') {
      if (b.self) {
        look = b.look;
        o.self = b.look;
      } else {
        o.give = b.look;
        if (s.scale && s.scale.die) o.die = v('die');
      }
    } else if (b.b === 'condition' && b.self) o.selfs = [...(o.selfs || []), b.cond];
    else if (b.b === 'grant' && b.slot === 'action') o.surge = 1;
    else if (b.b === 'invoke') {
      if (b.slots === 'action.unarmed') {
        Object.assign(o, { aim: o.aim || 'foe', rng: o.rng || 5, unarmed: 1 });
        if (b.n > 1) o.flurry = b.n;
      } else if (actionSlot(b.slots)) Object.assign(o, actionRules(actionSlot(b.slots)));
    } else if (b.b === 'choose') {
      o.choose = String(b.of).split(',').map((x) => {
        const a = actionSlot(x);
        if (a) return [a.name, actionRules(a)];
        if (x.startsWith('check:')) return ['Sleight of Hand', { chk: x.slice(6) }];
        return [cap(x), { self: look + '.' + x }];
      });
      if (look) delete o.self;
    } else if (b.b === 'note') {
      if (b.tell && !o.nomech) o.nomech = 'tell';
      if (b.dm && !o.nomech) o.nomech = 'dm';
    } else if (b.b === 'trigger') o.trig = b.on;
    else if (b.b === 'damageReduce') {
      if (b.half) o.halve = 1;
      else o.reduce = { dice: sides(b.dice), bonus: (b.ab ? ab(c, b.ab) : 0) + (b.lvl ? L : 0) };
    } else if (b.b === 'end') o.cure = String(b.what).split(',');
    else if (b.b === 'attack') o.wpn = b.kind || 'melee';
  }
  const rides = list(s.hit).filter((b) => b.b === 'rider' && !b.auto).map((r) => rideOf(r, s, L, c));
  if (rides.length) {
    o.ride = rides;
    if (rides[0].need === 'advantage or ally') o.sneak = rides[0].dice.length;
    if (rides[0].perSlot) o.smite = 1;
  }
  return o;
}
/** The class slots on a character's bar: { a, b, r } (passive features are on the sheet only). */
export function barSlots(c) {
  const T = { a: [], b: [], r: [] };
  for (const { s, L } of featuresOf(c)) {
    const tab = TAB[s.when];
    if (tab) T[tab].push(barOf(s, L, c));
  }
  return T;
}
/** Riders that go on every fitting hit by themselves (Improved Divine Smite). */
export const autoRides = (c) => featuresOf(c).flatMap(({ s, L }) => list(s.hit).filter((b) => b.b === 'rider' && b.auto).map((r) => rideOf(r, s, L, c)));
/** The Metamagic options the sheet names: [{ n, sp (0: the spell's level), k }]. */
export const metasOf = (c) => featuresOf(c).filter(({ s }) => s.meta).map(({ s }) => ({ n: s.name, ...s.meta }));
/** The Martial Arts die (0 when not a monk). */
export const martialDie = (c) => {
  const f = featuresOf(c).find(({ s }) => s.key === 'martial');
  return f ? +atLevel(f.s.scale.die, f.L) : 0;
};
/** A failed save rolled again (Indomitable, Diamond Soul): [{ n, res }] — res: the counter it spends. */
export const saveRerolls = (c) => featuresOf(c).flatMap(({ s }) => list(s.always).filter((b) => b.b === 'reroll' && b.what === 'failed save').map((b) => ({ n: s.name, res: b.cost })));
/** Whether a character has a reaction that does this: 'uncanny' (halves a hit's damage), 'deflect' (reduces a ranged hit's). */
export function reacts(c, kind) {
  const r = barSlots(c).r;
  return kind === 'uncanny' ? r.some((t) => t.trig === 'hit' && t.halve) : kind === 'deflect' ? r.some((t) => t.trig === 'ranged hit' && t.reduce) : false;
}
/** Every class file loaded (the Lab), each slot once. */
/** TM1.13.0: a book recipe on a class slot (`base`: Divine Strike for another domain), as the bar's slot at the
 *  character's level in that class; null when that class file isn't loaded or the character has no level in it. */
export function recipe(id, c) {
  const s = [...FILES.values()].flatMap((f) => f.slots).find((x) => x.id === id);
  const k = s && classesOf(c.cls, c.lvl).find((x) => x.k === s.cls);
  return k ? barOf(s, k.lvl, c) : null;
}
export const allClassSlots = () => [...FILES.values()].flatMap((f) => f.slots);

const READ = { bar: barSlots, pools: poolsOf, attacks: attacksOf, autoRides, metas: metasOf, martialDie, saveRerolls, reacts, features: featuresOf, recipe };
