// the SRD class features as the bar uses them, read from the class slot files (slots/classes/*.slots.json,
// the one place a feature's level, uses, rest and scaling are written): which features a character has (each class by its
// own level; a subclass or a choice
// such as a fighting style or a Metamagic option only when the sheet names it), their uses and pools, and what each
// gives the bar. Loads with the first class file a character needs (srd/load.js), never in a first download. Pure
// functions; rules help, the DM decides.
import { classesOf, mod } from './character.js';
import { norm } from './features.js';
import { onSheet, sheetNames } from './sheet-names.js';
import { registerFx } from './blocks/fx.js';
import { actionRules } from './blocks/act-read.js';
import { CLS } from './blocks/cls.js';
import { endWords } from './endable.js';
import { atLevel } from './class-level.js';
import { classLevels } from './class-levels.js';
import { asksSave, featureActs } from './class-act.js';
import { SPELL_MODS } from './spell-mods.js';
import ACTIONS from './slots/actions.slots.json' with { type: 'json' };

const FILES = new Map(); // class key → its file
const SLOT_BY_ID = new Map(); // every class slot by id, made when the files load (a click is then one look-up)
const list = (v) => (Array.isArray(v) ? v : []);
const TAB = { action: 'a', bonus: 'b', reaction: 'r', rider: 'a', free: 'a' };
export { atLevel };
const ab = (c, k) => (k === 'strdex' ? Math.max(ab(c, 'str'), ab(c, 'dex')) : mod((c && c.ab && c.ab[k]) || 10));
const dcOf = (c, k) => 8 + ((c && c.prof) || 2) + ab(c, k || 'wis');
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
  SLOT_BY_ID.clear();
  for (const f of FILES.values()) for (const sl of f.slots) if (!SLOT_BY_ID.has(sl.id)) SLOT_BY_ID.set(sl.id, sl);
  memo.clear();
  CLS.read = READ;
}
/** the DM's book features (his library's slots/books-features.slots.json, or the rows the DM table sends a
 *  player): each one acts when the sheet names it. Never part of the app: it only comes from the library. */
export function useBooks(slots) {
  const have = new Map((BOOKS.slots || []).map((s) => [s.id, s]));
  for (const s of list(slots)) if (s && s.id && s.name) have.set(s.id, s);
  BOOKS.slots = [...have.values()];
  registerFx(BOOKS.slots);
  memo.clear();
  CLS.read = READ;
}
const BOOKS = { slots: [] };

// ---- which features a character has
const memo = new Map(); // a few characters' features (a party's turns take turns, so one remembered isn't enough)
// the headings a slot's name can't stand under: a feat isn't a race's trait of that name, a trait isn't a feat
const NOT = { feat: ['species'], trait: ['feat'], ability: ['species'] };
const ofRace = (s, c) => norm(c && c.race).includes(norm(s.from).replace(/ \d+$/, ''));
/** Is this slot named on the sheet, and is it that one? A name a feat and a trait share, under no heading: the race's own first. */
function named(s, c, rivals = []) {
  const names = [s.name, ...list(s.aka)];
  if (!onSheet(c, names, [...(NOT[s.kind] || []), ...(s.opt === 'style' ? ['box'] : [])])) return false;
  const either = (x) => x.kind === 'feat' || x.kind === 'trait';
  const twin = either(s) && rivals.find((r) => either(r) && r.kind !== s.kind && names.some((n) => norm(n) === norm(r.name)));
  if (!twin || onSheet(c, names, ['other', 'box', ...NOT[s.kind]])) return true;
  return s.kind === 'trait' ? ofRace(s, c) : !ofRace(twin, c);
}
// a subclass's own words, without what every subclass of its class is called ("Path of the Berserker" → berserker)
const FILLER = /^(the|of|a|path|college|domain|circle|way|oath|school|archetype|bloodline|patron|tradition|origin|warrior|otherworldly|martial|roguish|ranger|primal|sacred|monastic|sorcerous)$/;
const core = (text) => norm(text).split(' ').filter((w) => w && !FILLER.test(w));
/** Is this the subclass typed in brackets in the class box ("Fighter 3 (Champion)")? `sub`: a book feature's own word for it. */
const isSub = (typed, ...names) => {
  const T = core(typed);
  return T.length > 0 && names.some((n) => { const N = core(n); return N.length > 0 && N.every((w) => T.includes(w)); });
};
/** The subclass typed for each class: { fighter: 'Champion' }. */
const subsOf = (c) => Object.fromEntries(classLevels(c && c.cls, c && c.lvl).filter((x) => x.sub).map((x) => [x.k, x.sub]));
/** Does the sheet name this subclass (a heading or a pick of its own, not a word in another feature's name)? */
const saysSub = (c, name) => { const S = core(name).join(' '); return !!S && [...sheetNames(c).keys()].some((n) => core(n).join(' ') === S); };
/** Has this character the book feature: named on their sheet, or their typed subclass brings it at their level? A class's
 *  own feature needs that class, unless a feat gives it. */
function hasBook(s, c, subs, cl, all) {
  const k = s.cls && cl.find((x) => x.k === s.cls);
  if (named(s, c, all) && (!s.cls || k || !cl.some((x) => x.k) || onSheet(c, [s.name, ...list(s.aka)], ['species', 'class', 'other', 'box']))) return true;
  return !!(k && s.sub && s.lvl && !s.opt && subs[s.cls]) && k.lvl >= s.lvl && s.sub.split(',').some((n) => isSub(subs[s.cls], n));
}
/** [{ s: slot, L: its class's level, k: class }] for every class feature this character has. */
export function featuresOf(c) {
  const key = (c ? `${c.cls}|${c.lvl}|${c.feats || ''}|${c.acts || ''}|${c.race || ''}` : '') + '|' + BOOKS.slots.length;
  const hit = memo.get(key);
  if (hit) return hit;
  const out = [];
  const subs = subsOf(c);
  for (const { k, lvl: L } of classesOf(c && c.cls, c && c.lvl)) {
    const f = FILES.get(k);
    if (!f) continue;
    const sub = saysSub(c, f.subName) || isSub(subs[k], f.subName) || f.slots.some((s) => s.sub && s.lvl <= L && named(s, c));
    for (const s of f.slots) if (s.lvl <= L && (!s.sub || sub) && (!s.opt || named(s, c))) out.push({ s, L, k });
  }
  // a book feature when the sheet names it, at its class's level (else the character's)
  const cl = classLevels(c && c.cls, c && c.lvl);
  for (const s of BOOKS.slots) {
    if (s.base || !hasBook(s, c, subs, cl, BOOKS.slots)) continue; // a recipe on a class slot (Divine Strike for any domain) acts through it
    const k = s.cls && cl.find((x) => x.k === s.cls);
    out.push({ s, L: k ? k.lvl : (c && c.lvl) || 1, k: s.cls || 'books' });
  }
  if (memo.size > 24) memo.clear();
  memo.set(key, out);
  return out;
}

/** Which of these book features the character has (the rows a player is sent with their sheet). */
export function booksOf(slots, c) {
  const [subs, cl] = [subsOf(c), classLevels(c && c.cls, c && c.lvl)];
  return list(slots).filter((s) => hasBook(s, c, subs, cl, list(slots)));
}

// ---- pools
function poolMax(v, c, L) {
  const s = String(atLevel(v, L)).toLowerCase();
  if (s === 'level') return L;
  if (/^\d+\*level$/.test(s)) return +s.split('*')[0] * L;
  if (/^(str|dex|con|int|wis|cha)\+\d+$/.test(s)) return Math.max(1, ab(c, s.slice(0, 3)) + +s.slice(4));
  if (/^(str|dex|con|int|wis|cha)$/.test(s)) return Math.max(1, ab(c, s));
  if (/^(\d+\*)?prof$/.test(s)) return (parseInt(s, 10) || 1) * ((c && c.prof) || 2);
  return +s || 0;
}
/** The class counters: [{ id, n, max, per, kind: 'g' | 'rd', dice: [] }] (the same counter from two classes, a cleric's
 *  and a paladin's Channel Divinity: the bigger one, never both). */
export function poolsOf(c) {
  const out = new Map();
  for (const { s, L } of featuresOf(c)) for (const b of list(s.always)) {
    if (b.b !== 'resource' || !b.max) continue;
    const max = poolMax(b.max, c, L);
    const was = out.get(b.res);
    // a pool of dice (superiority dice: d8 by level); a second source adds its own (Martial Adept: one d6)
    const dice = b.die ? Array(max).fill(+atLevel(b.die, L)) : [];
    if (was && b.die && was.dice.length) out.set(b.res, { ...was, max: was.max + max, dice: [...was.dice, ...dice].sort((x, y) => y - x) });
    else if (!was || max >= was.max) out.set(b.res, { kind: b.red ? 'rd' : 'g', dice, id: b.res, n: b.label || s.name, max, per: String(atLevel(b.per, L)) });
  }
  return [...out.values()];
}
/** Attacks one Attack action makes (Extra Attack, Thirsting Blade): the most any feature gives. */
export const attacksOf = (c) => featuresOf(c).reduce((n, { s, L }) => (s.scale && s.scale.attacks ? Math.max(n, +atLevel(s.scale.attacks, L) || 1) : n), 1);

// ---- the bar
const ACTION_BY_ID = new Map();
for (const sl of ACTIONS.slots) if (!ACTION_BY_ID.has(sl.id)) ACTION_BY_ID.set(sl.id, sl);
const actionSlot = (id) => ACTION_BY_ID.get(id) || null;
function rideOf(r, s, L, c) {
  const n = String(r.n || '').startsWith('@') ? +atLevel(s.scale[r.n.slice(1)], L) : +(r.n || 0);
  const d = r.die ? [+atLevel((s.scale || {})[String(r.die).slice(1)], L) || 4] : sides(r.dice);
  const dice = n && d.length ? Array(n).fill(d[0]) : d;
  const o = { n: s.name, dice, type: r.type || '', what: r.what || '' };
  for (const k of ['once', 'need', 'perSlot', 'vs', 'save', 'cond', 'push', 'note', 'label', 'auto', 'mark', 'own']) if (r[k]) o[k] = r[k];
  if (r.bonus) o.bonus = typeof r.bonus === 'number' ? r.bonus : r.bonus === 'prof' ? (c && c.prof) || 2 : ab(c, r.bonus);
  if (r.lvl) o.bonus = (o.bonus || 0) + Math.floor(r.lvl * L);
  if (r.save) o.dc = dcOf(c, s.dcAb);
  if (r.dice === 'sup') o.sup = 1; // a superiority die (the bar rolls the next one left)
  if (r.when === 'before the roll') o.pre = 1; // added to the attack roll while the DM decides (Precision Attack)
  if (r.sweep) o.sweep = 1;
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
  if (s.rolls === 'sup') o.supRoll = 1;
  else if (s.rolls) o.rolls = [+(s.rolls === 'die' ? v('die') : s.rolls)];
  if (s.aka) o.aka = s.aka;
  if (s.by) o.by = s.by; // its companion does it
  if (s.anim) o.anim = s.anim;
  let look = '';
  for (const b of list(s.always)) {
    if (b.b === 'resource') {
      if (b.max) continue;
      if (b.convert) o.flex = 1;
      else if (b.n < 0 && b.on) continue; // comes back by itself at its moment (backOn): using the feature gives nothing
      else if (b.n < 0) o.recover = b.res === 'pact' ? { pact: 1 } : { up: v(b.up) };
      else o.cost = { ...(o.cost || {}), [b.res]: b.n };
      if (b.days) o.wait = { res: b.res, days: b.days, lvl: L };
    } else if (b.b === 'heal') {
      if (b.pool) o.loh = 1;
      else if (b.budget) o.preserve = v(b.budget);
      else {
        const d = b.die ? [+v(b.die.slice(1)) || 4] : sides(b.dice);
        if (b.n) d.push(...Array(Math.max(1, poolMax(b.n, c, L)) - 1).fill(d[0])); // a number of them (a proficiency bonus of d4s)
        const bonus = (b.lvl ? L * b.lvl : 0) + (b.ab ? ab(c, b.ab) : 0) + (b.prof ? (c && c.prof) || 2 : 0) + (String(b.bonus || '').startsWith('@') ? +v(b.bonus.slice(1)) : +(b.bonus || 0));
        o.heal = d.length > 1 ? [d[0], bonus, d.length] : [d[0] || 0, bonus];
        if (bonus && !b.lvl) o.healBy = b.ab || b.prof ? 'Modifier' : 'Bonus'; // what the roll calls it
      }
    } else if (b.b === 'tempHP') {
      if (b.dice === 'sup') o.supTemp = ab(c, b.ab || 'cha'); // Rally: the superiority die + Charisma
      else if (b.dice) Object.assign(o, { temp: b.ab ? ab(c, b.ab) : 0, tempDice: Array(b.n ? +v(b.n.slice(1)) : 1).fill(sides(b.dice)).flat() }); // rolled once for all of them
      else o.temp = Math.max(1, (b.ab ? ab(c, b.ab) : 0) + (b.lvl ? L : 0));
      if (b.each) o.party = b.each;
      if (b.ft) o.partyFt = b.ft;
    }
    else if (b.b === 'spellMod' && b.max) o.over = b.lvl || 9; // armed, for the next spell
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
      if (b.slots === 'ally attack') o.allyAtk = 1; // Commander's Strike
      else if (b.slots === 'action.unarmed') {
        Object.assign(o, { aim: o.aim || 'foe', rng: o.rng || 5, unarmed: 1 });
        if (b.n > 1) o.flurry = b.n;
      } else if (actionSlot(b.slots)) Object.assign(o, actionRules(actionSlot(b.slots)));
    } else if (b.b === 'choose') {
      const known = (x) => actionSlot(x) || x.startsWith('check:') || look;
      if (!String(b.of).split(',').every(known)) continue; // a choice in words: the note says it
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
    } else if (b.b === 'trigger') Object.assign(o, { trig: b.on }, b.size ? { trigSize: b.size } : {}, b.how ? { trigHow: b.how } : {}, b.ft ? { trigFt: b.ft } : {}, b.ally ? { trigAlly: 1 } : {}, b.types ? { trigTypes: b.types } : {}, b.of ? { trigOf: b.of } : {});
    else if (b.b === 'revive' && b.how === 'drop to 1') o.upTo = 1; // Relentless Endurance
    else if (b.b === 'damageReduce') {
      if (b.half) o.halve = 1;
      else o.reduce = { dice: b.dice === 'sup' ? [] : b.die ? Array(b.n ? +v(b.n.slice(1)) : 1).fill(+v(b.die.slice(1)) || 6) : b.n ? Array(+v(b.n.slice(1)) || 1).fill(sides(b.dice)[0]) : sides(b.dice), ...(b.dice === 'sup' ? { sup: 1 } : {}), bonus: (b.ab ? ab(c, b.ab) : 0) + (b.lvl ? L : 0) };
    } else if (b.b === 'end' && s.aim) o.info = { n: s.name, lvl: 0, dur: '', feat: 1, ...o.info, ends: [{ what: endWords(b.what), on: 'always', ...(b.n ? { n: b.n } : {}) }] };
    else if (b.b === 'teleport') Object.assign(o, { aim: s.aim || 'point', rng: b.ft || 5, info: { n: s.name, lvl: 0, dur: '', feat: 1, ...o.info, tele: { ft: b.ft || 5, who: b.who || 'self', on: 'always' } } });
    else if (b.b === 'end') o.cure = String(b.what).split(',');
    else if (b.b === 'attack') Object.assign(o, { wpn: b.kind || 'melee' }, b.of ? { wpnOf: b.of } : {}, b.dice ? { wpnDmg: { dice: b.dice, type: b.type || '' } } : {});
    else if (b.b === 'condition' && !b.self) o.cond = b.cond;
  }
  const rides = list(s.hit).filter((b) => b.b === 'rider' && !b.auto).map((r) => rideOf(r, s, L, c));
  // a reaction attack's own rider (Riposte, Brace: the superiority die on its hit)
  const own = list(s.hit).find((b) => b.b === 'rider' && b.auto && o.wpn);
  if (own) o.ownRide = rideOf(own, s, L, c);
  if (o.save && s.dcAb) o.dc = dcOf(c, s.dcAb);
  Object.assign(o, featureActs(s, L, c)); // its attack, or its save and what follows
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
export const saveRerolls = (c) => featuresOf(c).flatMap(({ s }) => list(s.always).filter((b) => b.b === 'reroll' && b.what === 'failed save').map((b) => ({ n: s.name, res: b.cost, ...(b.while ? { while: b.while } : {}) })));
/** Whether a character has a reaction that does this: 'uncanny' (halves a hit's damage), 'deflect' (reduces a ranged hit's). */
export function reacts(c, kind) {
  const r = barSlots(c).r;
  return kind === 'uncanny' ? r.some((t) => t.trig === 'hit' && t.halve) : kind === 'deflect' ? r.some((t) => t.trig === 'ranged hit' && t.reduce) : false;
}
/** the choices a feature puts on fitting weapon attacks (Great Weapon Master, Sharpshooter: −5 / +10):
 *  [{ label, hit, bonus, what: 'heavy' | 'ranged' | '', title }]. */
export const togglesOf = (c) => featuresOf(c).flatMap(({ s }) => [...list(s.always), ...list(s.hit)].filter((b) => b.b === 'toggle').map((b) => ({ label: b.label || '−5 / +10', hit: b.hit || 0, bonus: b.bonus || 0, what: b.what || '', title: s.name })));
/** How many more of the weapon's dice a melee critical hit rolls (Brutal Critical, and another feature's own). */
export const critDice = (c) => featuresOf(c).reduce((n, { s, L }) => n + Math.max(0, ...list(s.always).filter((b) => b.b === 'crit' && b.dice).map((b) => (String(b.dice).startsWith('@') ? +atLevel(s.scale[b.dice.slice(1)], L) : +b.dice) || 0)), 0);
/** The lowest d20 that is a critical hit with a weapon (Improved Critical 19, Superior Critical 18), from the features' crit blocks. */
export const critOn = (c) => Math.min(20, ...featuresOf(c).flatMap(({ s }) => list(s.always).filter((b) => b.b === 'crit' && b.range).map((b) => +b.range)));
/** Always on, with no marker of its own (Danger Sense, Aura of Protection): [{ c: its marker, aura: feet or 0, all }]. The DM's
 *  table keeps them on the token beside what its items do (armoury-dm.js); `aura`: on every ally that close too. `gear`: what the
 *  character wears now (gear.js acNow), asked only for one that needs heavy armour or a shield (its ? is the shield's AC). */
export const wears = (c, gear = () => null) => featuresOf(c).flatMap(({ s, L }) => list(s.always).filter((b) => b.b === 'buff' && b.wear && (!b.worn || wearing(b.worn, gear()))).map((b) => ({
  c: b.look + (b.worn === 'shield' ? '.' + (gear().sb || 0) : b.ab ? '.' + Math.max(1, ab(c, b.ab)) : b.die ? '.' + atLevel((s.scale || {})[String(b.die).slice(1)], L) : ''), k: b.look, n: b.n || s.name, aura: b.aura ? +atLevel((s.scale || {})[String(b.aura).slice(1)], L) || +b.aura || 0 : 0,
})));
const wearing = (what, g) => !!g && (what === 'shield' ? !!g.shield : !!g.heavy);
/** What doesn't trouble its ranged attacks: { long (their long range), close (an enemy beside it) }. */
export const steadyOf = (c) => featuresOf(c).flatMap(({ s }) => list(s.always)).filter((b) => b.b === 'steady').reduce((o, b) => ({ long: o.long || !!b.long, close: o.close || !!b.close }), { long: false, close: false });
/** The highest challenge rating of the undead its Turn Undead destroys (Destroy Undead), 0 for none. */
export const destroysTo = (c) => featuresOf(c).filter(({ s }) => /destroy-undead$/.test(s.id) && s.scale && s.scale.cr).reduce((n, { s, L }) => Math.max(n, +atLevel(s.scale.cr, L) || 0), 0);
/** The markers a hit on this character puts on them (Multiattack Defense): [look]. */
export const onHitBuffs = (c) => featuresOf(c).flatMap(({ s }) => list(s.always).filter((b) => b.b === 'buff' && b.on === 'hit').map((b) => b.look));
/** What the features add to initiative that the sheet's own number doesn't have yet (a D&D Beyond sheet does): { v, k }, or null. */
export function initPlus(c) {
  const L = featuresOf(c).flatMap(({ s }) => list(s.always).filter((b) => b.b === 'bonus' && b.to === 'initiative').map((b) => ({ n: s.name, v: typeof b.n === 'number' ? b.n : Math.max(0, ab(c, b.n)) })));
  const v = L.reduce((n, x) => n + x.v, 0) - Math.max(0, ((c && c.init) || 0) - ab(c, 'dex'));
  return L.length && v > 0 ? { v, k: L.map((x) => x.n).join(', ').slice(0, 30) } : null;
}
/** The least a hit die gives back (0: what it rolls). */
export const hitDieMin = (c) => featuresOf(c).reduce((n, { s }) => Math.max(n, ...list(s.always).filter((b) => b.b === 'minMax' && b.what === 'hit die').map((b) => (b.ab ? Math.max(b.min, b.min * ab(c, b.ab)) : b.min))), 0);
/** The feature that rolls a melee weapon's damage dice again, once a turn, for the better total: { id, n } or null. */
export const damageAgain = (c) => { const f = featuresOf(c).find(({ s }) => list(s.always).some((b) => b.b === 'reroll' && b.best)); return f ? { id: f.s.id, n: f.s.name } : null; };
/** The feature that makes Sneak Attack work one on one, or ''. */
export const sneaksAlone = (c) => (featuresOf(c).find(({ s }) => list(s.always).some((b) => b.b === 'sneak' && b.alone)) || { s: { name: '' } }).s.name;
/** The feature that lets a spell take an opportunity attack's place, or ''. */
export const oaSpell = (c) => (featuresOf(c).find(({ s }) => list(s.always).some((b) => b.b === 'trigger' && b.spell)) || { s: { name: '' } }).s.name;
/** The ability a feature swings weapons with ('cha'), or ''. */
export const weaponAb = (c) => (featuresOf(c).flatMap(({ s }) => list(s.always)).find((b) => b.b === 'useAbility') || { ab: '' }).ab;
/** What comes back at a moment ('short' rest, 'initiative'): [{ res, n, empty: only when none is left }]. */
export const backOn = (c, on) => featuresOf(c).flatMap(({ s }) => list(s.always).filter((b) => b.b === 'resource' && b.n < 0 && b.on === on).map((b) => ({ n: s.name, res: b.res, back: -b.n, empty: !!b.empty })));
/** Hit points it regains as its turn starts, when it has few enough left (Survivor): { n, v, half } or null. */
export const turnHeal = (c) => {
  for (const { s } of featuresOf(c)) for (const b of list(s.always)) if (b.b === 'heal' && b.turns) return { n: s.name, v: (b.bonus || 0) + (b.ab ? ab(c, b.ab) : 0), half: !!b.half };
  return null;
};
// a dragon ancestor's damage type, from the sheet's words ("Dragon Ancestor: Red (Fire)")
const DRAGONS = { black: 'acid', copper: 'acid', blue: 'lightning', bronze: 'lightning', brass: 'fire', gold: 'fire', red: 'fire', green: 'poison', silver: 'cold', white: 'cold' };
export function ancestry(c) {
  const at = /(?:dragon ancestor|draconic bloodline)([\s\S]{0,240})/gi;
  for (const [, words] of `${(c && c.cls) || ''} ${(c && c.feats) || ''}`.matchAll(at)) {
    const m = /\b(acid|cold|fire|lightning|poison)\b/i.exec(words) || /\b(black|copper|blue|bronze|brass|gold|red|green|silver|white)\b/i.exec(words);
    if (m) return DRAGONS[m[1].toLowerCase()] || m[1].toLowerCase();
  }
  return '';
}
/** An ability's modifier added to a spell's damage: of the ancestor's type (Elemental Affinity), of a school (Empowered Evocation): [{ n, v }]. */
export const spellPlus = (c, type, school = '') => [
  ...(!type || ancestry(c) !== type ? [] : featuresOf(c)).flatMap(({ s }) => list(s.always).filter((b) => b.b === 'bonus' && b.to === 'damage' && b.what === 'ancestry').map((b) => ({ n: s.name, v: ab(c, b.n) }))),
  ...SPELL_MODS.plus(featuresOf(c), school).map((x) => ({ n: x.n, v: ab(c, x.ab) })).filter((x) => x.v > 0)];
/** the d20 rerolls a pool pays for (Lucky): [{ n, res, what }]. */
export const luckOf = (c) => featuresOf(c).flatMap(({ s }) => list(s.always).filter((b) => b.b === 'reroll' && b.cost && /attack/.test(b.what || 'attack')).map((b) => ({ n: s.name, res: b.cost, what: b.what || '' })));
/** Does a hit on someone already hurt give it something (Colossus Slayer)? */
const onHurt = (c) => Object.values(barSlots(c)).flat().some((x) => (x.ride || []).some((r) => r.need === 'hurt'));
/** the reaction slots a character has for one moment ('missed', 'damaged', 'ally attacked', 'enters reach'…). */
export const reactsTo = (c, on) => barSlots(c).r.filter((t) => t.trig === on);
/** whether this character's opportunity attacks stop a creature they hit (a speed-0 block on a hit: Sentinel),
 *  and whether they get them even when it disengaged. */
export const oaStops = (c) => !!c && featuresOf(c).some(({ s }) => list(s.hit).some((b) => b.b === 'speed' && b.zero));
/** Every class file loaded (the Lab), each slot once. */
/** a book recipe on a class slot (`base`: Divine Strike for another domain), as the bar's slot at the
 *  character's level in that class; null when that class file isn't loaded or the character has no level in it. */
export function recipe(id, c) {
  const s = SLOT_BY_ID.get(id);
  const k = s && classesOf(c.cls, c.lvl).find((x) => x.k === s.cls);
  return k ? barOf(s, k.lvl, c) : null;
}
/** the book features in use (the Lab's pickers). */
export const bookFeatures = () => BOOKS.slots;
export const allClassSlots = () => [...FILES.values()].flatMap((f) => f.slots);

const READ = { onHitBuffs, initPlus, hitDieMin, damageAgain, sneaksAlone, oaSpell, weaponAb, pierces: (c) => SPELL_MODS.pierces(featuresOf(c), `${(c && c.feats) || ''} ${(c && c.acts) || ''}`),
  halfOn: (c) => SPELL_MODS.half(featuresOf(c)), spares: (c, school, slot) => SPELL_MODS.spares(featuresOf(c), school, slot), critDice, wears, backOn, onHurt, turnHeal, spellPlus, booksOf, asksSave, oaStops, critOn, steady: steadyOf, destroys: destroysTo, toggles: togglesOf, luck: luckOf, reactsTo, books: () => BOOKS.slots, bar: barSlots, pools: poolsOf, attacks: attacksOf, autoRides, metas: metasOf, martialDie, saveRerolls, reacts, features: featuresOf, recipe };
