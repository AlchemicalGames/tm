// Lasting effects as blocks (tm1.12.0-plan.md). A slot's `buff` block (the lasting effect) puts a marker on a
// token (a condition key such as 'dodging'), and its `has` list says what that marker does while it is on: advantage or
// disadvantage, a bonus, resistance, AC, a reroll. Slot files register their markers here when they load (registerFx);
// the always-loaded roll, AC and damage code then asks what a creature's markers do. Small on purpose: it is in every
// first download. Pure functions; rules help, the DM decides.
import { mod } from '../../core/ability.js';

/** marker → { n: name, ends, lost, dur, has: [blocks] } */
export const FX = new Map();
const list = (v) => (Array.isArray(v) ? v : []);
const RESULTS = ['hit', 'crit', 'miss', 'fail', 'save', 'always', 'start', 'end'];

const WHATS = ['str', 'dex', 'con', 'int', 'wis', 'cha', 'attack', 'save', 'check', 'melee', 'ranged', 'spell', 'weapon', 'finesse', 'heavy', 'light', 'thrown', 'caster', 'proficient', 'death'];
/** Whether a block's `what` is something the rolls can be asked about (not a sentence for the DM). */
export const knownWhat = (what) => partsOf(what).every((x) => WHATS.includes(x) || !!SKILL_AB[x] || !!PHRASES[x] || SAVE_ABOUT.includes(x) || WEAPON_NAME.test(x));
// what a save can be against (the asker says: `about`), and a weapon named by its kind
const SAVE_ABOUT = ['spells', 'magical effects', 'poison', 'dragon breath weapons', 'blinded', 'charmed', 'deafened', 'frightened', 'paralyzed', 'poisoned', 'stunned',
  // and what the asker knows about the roll: a save to keep concentrating, one asked of nobody else; an attack on somebody surprised, or who hasn't had a turn yet
  'concentration', 'only you', 'surprised', 'not acted'];
const WEAPON_NAME = /^[a-z]+(?:bow|sword|axe|hammer)$/;
// whole phrases: AC with nothing on (gear: what acNow says is worn), attacks made as a creature leaves its reach
const PHRASES = {
  'no armour or shield': (c) => !c.gear || (!c.gear.armour && !c.gear.shield),
  'opportunity attacks': (c) => !!(c.aslot && (c.aslot.oa || c.aslot.id === 'opportunity')),
  'ranged weapon attacks': (c) => !!(c.aslot && c.aslot.ranged && !c.aslot.spellAtk && c.aslot.k !== 'spell'),
};
const partsOf = (what) => {
  const w = String(what || '').toLowerCase().trim().replace(/^against /, '');
  return PHRASES[w] ? [w] : w.split(/\s*(?:,|\bor\b|\band\b)\s*/).filter(Boolean);
};
const PASSIVE = {
  advantage: (b) => !!b.on && knownWhat(b.what) && knownWhat(b.against),
  bonus: (b) => b.to === 'damage taken' || (knownWhat(b.what) && knownWhat(b.against)),
  damageReduce: (b) => !!b.saved || (!!b.bonus && !!b.type),
  crit: (b) => !!b.against && knownWhat(b.against),
  rider: (b) => !!(b.save && b.dc && b.dice),
  retaliate: () => true,
  minMax: (b) => !!b.max && b.what === 'healing',
  defence: (b) => (b.cond ? !b.but : (!!b.type || b.from === 'spells' || b.from === 'unseen attackers') && (!b.but || /magical/.test(b.but))),
  ac: (b) => !!(b.bonus || b.min || baseAc(b.set, 0)),
  speed: (b) => !b.mode && !!(b.zero || b.times || b.add || b.max),
  reroll: () => true,
  disengage: () => true,
};
/** Whether this block does something for as long as it is on a creature. */
export const passive = (b) => !!(b && PASSIVE[b.b] && PASSIVE[b.b](b));
/**
 * The lasting effects in one of a spell's result lists (`k`: hit, fail, always…). Passive blocks written straight in the
 * list (Barkskin's AC, Holy Aura's advantage) belong to the list's own effect, or make one named after the spell.
 */
export function buffsOf(s, k, L = s[k]) {
  const own = list(L).filter((b) => b && b.b === 'buff' && b.look);
  const feat = (s.for === 'feature' || s.for === 'class') && !!s.roll && ((k === 'fail' && !!s.roll.save) || (k === 'hit' && !!s.roll.attack));
  const loose = s.for === 'spell' || feat ? list(L).filter(passive) : [];
  if (!loose.length) return own;
  if (own.length) return [{ ...own[0], n: own[0].n || s.name, has: [...list(own[0].has), ...loose] }, ...own.slice(1)];
  return [{ b: 'buff', look: String(s.name).toLowerCase().replace(/[^a-z]/g, '').slice(0, 16) + '_' + k[0], n: s.name, has: loose, ...(feat ? { dur: (list(L).find((b) => b && b.b === 'condition' && b.dur) || {}).dur || 0 } : {}) }]; // (a feature has no duration of its own: its condition's)
}

// An ally's aura reaches characters whose page has no paladin's file: what it does is known everywhere.
FX.set('aop', { n: 'Aura of Protection', ends: '', lost: '', dur: 0, has: [{ b: 'bonus', to: 'save', n: '?' }], by: '', cls: '' });
// a ward block's own marker: its hit points are the DM table's (dm-guard.js)
FX.set('arcward', { n: 'Arcane Ward', ends: '', lost: '', dur: 0, has: [], by: '', cls: '' });
// what a noHeal block leaves on a creature (Chill Touch): plugins/dnd/dm-play.js healTok asks for it
FX.set('noheal', { n: 'Barred from healing', ends: '', lost: '', dur: 0, has: [{ b: 'noHeal' }], by: '', cls: '' });

// a golem's or a copper dragon's Slow (no AC or save penalty, unlike the spell's marker 'slowed'): no reactions, one attack, an action
// or a bonus action (effects.js slowedDown); a lowered hit point maximum; inside a monster (plugins/dnd/dm-drain.js, dm-swallow.js)
FX.set('sluggish', { n: 'Slowed down', ends: '', lost: '', dur: 0, has: [{ b: 'speed', times: 0.5 }], by: '', cls: '' });
FX.set('lifedrain', { n: 'Life drained', ends: '', lost: '', dur: 0, has: [], by: '', cls: '' });
FX.set('lethargic', { n: 'Lethargic', ends: '', lost: '', dur: 0, has: [{ b: 'speed', zero: true }], by: '', cls: '' }); // after Haste
FX.set('rooted', { n: 'Can’t move', ends: '', lost: '', dur: 0, has: [{ b: 'speed', zero: true }], by: '', cls: '' });
FX.set('noreact', { n: 'No reactions', ends: '', lost: '', dur: 0, has: [], by: '', cls: '' }); // effects.js canReact
// a gold dragon's Weakening Breath
FX.set('weakened', { n: 'Weakened', ends: '', lost: '', dur: 0, has: [{ b: 'advantage', dis: true, on: 'attacks by it', what: 'str' }, { b: 'advantage', dis: true, on: 'checks', what: 'str' }, { b: 'advantage', dis: true, on: 'saves', what: 'str' }], by: '', cls: '' });
// a minotaur's Reckless (a barbarian's own slot says the same); dm-play.js ends it with the turn
FX.set('reckless', { n: 'Reckless', ends: '', lost: '', dur: 0, has: [{ b: 'advantage', on: 'attacks by it', what: 'str', own: true }, { b: 'advantage', on: 'attacks against it' }], by: '', cls: '' });
FX.set('displaced', { n: 'Displaced image', ends: '', lost: 'incapacitated or speed 0', dur: 0, has: [{ b: 'advantage', dis: true, on: 'attacks against it' }], by: '', cls: '' });
FX.set('swallowed', { n: 'Swallowed', ends: '', lost: '', dur: 0, has: [], by: '', cls: '' });
FX.set('engulfed', { n: 'Engulfed', ends: '', lost: '', dur: 0, has: [], by: '', cls: '' });

/** marker → the one it leaves on its creature for a turn when it wears off (Haste: `leaves`). */
export const LEAVES = new Map();
/** Register every lasting effect (a buff block with a marker) in these slots. Returns the markers it found. */
export function registerFx(slots) {
  const out = [];
  const go = (L, s, k) => {
    for (const b of buffsOf(s, k, L)) {
      if (b.leaves) LEAVES.set(b.look, b.leaves);
      if (list(b.has).length || b.ends || b.lost || b.n || b.not) {
        FX.set(b.look, { n: b.n || b.look, ends: b.ends || '', lost: b.lost || '', dur: b.dur || 0, has: list(b.has), by: s.id, cls: s.cls || '', ...(s.for === 'spell' && b.aura ? { aura: +b.aura } : {}), ...(b.not ? { not: b.not } : {}) });
        out.push(b.look);
      }
    }
    for (const b of list(L)) {
      if (b && b.b === 'save') go(b.fail, s, k);
      if (b && b.b === 'choose') go(b.with, s, k);
      if (b && b.b === 'zone') for (const at of ['enter', 'start', 'end']) go(b[at], s, k);
    }
  };
  for (const s of slots || []) if (s && typeof s === 'object') for (const k of RESULTS) go(s[k], s, k);
  return out;
}

const has = (t, c) => !!(t && Array.isArray(t.cond) && t.cond.includes(c));
const INCAP = ['incapacitated', 'paralyzed', 'stunned', 'unconscious', 'petrified'];
const STILL = ['grappled', 'restrained'];
/** A marker's effect: its own, or for "resp.fire" the effect of "resp" with "fire" for its '?' (Potion of Resistance). */
export const fxOf = (c) => FX.get(c) || (String(c).includes('.') && FX.get(String(c).split('.')[0])) || null;
/** The registered markers on a token that work now: [[marker, effect]]. */
export function active(t) {
  const out = [];
  // t.wear — the Armoury items it carries or wears that work all the time (a Ring of Protection's +1)
  for (const c of [...list(t && t.cond), ...list(t && t.wear)]) {
    const e = fxOf(c);
    if (!e) continue;
    if (e.lost && INCAP.some((x) => has(t, x))) continue;
    if (/blinded/.test(e.lost) && (has(t, 'blinded') || has(t, 'deafened'))) continue; // Danger Sense
    if (e.lost === 'incapacitated or speed 0' && STILL.some((x) => has(t, x))) continue;
    out.push([c, e]);
  }
  return out;
}

export const SKILL_AB = { athletics: 'str', acrobatics: 'dex', 'sleight of hand': 'dex', sleight: 'dex', animal: 'wis', stealth: 'dex', arcana: 'int', history: 'int', investigation: 'int', nature: 'int', religion: 'int', 'animal handling': 'wis', insight: 'wis', medicine: 'wis', perception: 'wis', survival: 'wis', deception: 'cha', intimidation: 'cha', performance: 'cha', persuasion: 'cha' };
/** Whether a block's `what` filter fits this roll. ctx: { ab, skill, kind, aslot, about: what a save is against ('spells', 'poison'…), gear:
 *  what is worn }. Empty fits everything. */
export function fits(what, ctx = {}) {
  const w = partsOf(what);
  if (!w.length) return true;
  const a = ctx.aslot || null;
  const props = String((a && a.props) || '').toLowerCase();
  const about = ctx.about ? String(ctx.about).split(',') : [];
  return w.some((x) => (PHRASES[x] ? PHRASES[x](ctx) : false) || about.includes(x) || (x === 'magical effects' && about.includes('spells')) ||
    (a && x === 'spells' && (a.k === 'spell' || !!a.spellAtk)) || (a && WEAPON_NAME.test(x) && isWeapon(a) && new RegExp(`\\b${x}\\b`).test(`${a.wid || ''} ${a.n || ''}`.toLowerCase())) ||
    x === ctx.ab || x === ctx.skill || (ctx.skill && SKILL_AB[ctx.skill] === x) || x === ctx.kind ||
    (a && x === 'melee' && !a.ranged && !a.spellAtk) || (a && x === 'ranged' && !!a.ranged) || (a && x === 'spell' && (a.k === 'spell' || !!a.spellAtk)) ||
    (x === 'caster' && !!ctx.caster) || (x === 'proficient' && !!ctx.prof) || (a && x === 'weapon' && isWeapon(a)) || (a && props && props.includes(x)) || (a && x === 'str' && !a.ranged && !/finesse/.test(props) && a.ab !== 'dex' && (a.w !== undefined || a.ab === 'str' || !!(a.unarmedStrike || a.unarmed || a.flurry))));
}
const isWeapon = (a) => a.w !== undefined || (a.k === 'atk' && !a.spellAtk && !a.unarmedStrike && !a.flurry);
// A bonus by the class's level ("2@1,3@9,4@16": Rage) or an ability's modifier ("cha": Sacred Weapon), for
// the character `c` (a number stays as it is; without a character it counts 0)
const AB = /^(str|dex|con|int|wis|cha)$/;
function amount(v, e, c) {
  if (typeof v === 'number' || !v) return +v || 0;
  if (!c) return 0;
  if (AB.test(v)) return mod((c.ab && c.ab[v]) || 10);
  const m = new RegExp(e.cls + '\\s+(\\d+)', 'i').exec(String(c.cls || ''));
  const L = m ? +m[1] : +c.lvl || 1;
  let out = 0;
  for (const [, n, at] of String(v).matchAll(/(-?\d+)@(\d+)/g)) if (L >= +at) out = +n;
  return out;
}
const KIND = { atk: 'attack', save: 'save', check: 'check', init: 'initiative', dmg: 'damage' };
const ON = { atk: 'attacks by it', save: 'saves', check: 'checks', init: 'initiative' };
const sidesOf = (d) => {
  const m = /^\s*(-)?\s*(\d*)d(\d+)\s*$/i.exec(String(d || ''));
  return m ? { n: +m[3], times: Math.min(4, +(m[2] || 1)), sign: m[1] ? -1 : 1 } : null;
};

/** Is this a check with a skill the character is proficient in (its bonus is at least the ability's and the proficiency bonus)? */
function proficient({ c, skill }) {
  if (!c || !skill || !c.sk) return false;
  const v = c.sk[{ 'sleight of hand': 'sleight', 'animal handling': 'animal' }[skill] || skill] || 0;
  return v - mod((c.ab && c.ab[SKILL_AB[skill]]) || 10) >= (c.prof || 2);
}
/**
 * The ability an attack is made with: a spell's own, Dexterity for a ranged weapon, the better one for a finesse weapon, else Strength;
 * another when only that one explains the sheet's to-hit (a blade swung with Charisma).
 */
export function attackAb(a, c) {
  if (!a || !c || !c.ab) return '';
  if (a.k === 'spell' || a.spellAtk) return String((c.sc && c.sc.ab) || '').toLowerCase();
  const m = (k) => mod(c.ab[k] || 10);
  const ab = a.ranged && !/thrown/.test(a.props || '') ? 'dex' : /finesse/.test(a.props || '') && m('dex') >= m('str') ? 'dex' : 'str';
  const left = a.hit === undefined || a.hit === null ? null : a.hit - (c.prof || 2) - (a.magic || 0);
  if (left === null || left === m(ab)) return ab;
  return ['cha', 'int', 'wis'].find((k) => m(k) === left && left > m(ab)) || ab;
}
/**
 * What a roller's markers do to a d20 roll: { adv: [why], dis: [why], bonus: [{ v, k }], dice: [{ n,
 * k, sign }], use: [markers used up by this roll], rr (reroll a d20 of this or less), mn (a d20 under it counts as it), tri (with advantage, the lower d20 is rolled again) }.
 * kind: 'atk' | 'save' | 'check' | 'init'; ctx: { ab, skill, aslot, target, c: the character, off: it isn't its turn }. (Attacks
 * against a creature: fxAgainst.) An advantage with `own` counts only on its own turn (Reckless Attack).
 * `what: 'caster'`: only against the one who put the marker on (Bestow Curse).
 */
export function fxRoll(roller, kind, ctx = {}) {
  const out = { adv: [], dis: [], bonus: [], dice: [], use: [], rr: 0, mn: 0 };
  const known = proficient(ctx);
  for (const [m, e] of active(roller)) {
    const c = { prof: known, ...ctx, kind: KIND[kind], caster: !!ctx.target && !!roller.mkBy && roller.mkBy[m] === ctx.target.id };
    let used = false;
    for (const b of e.has) {
      if (!b) continue;
      if (b.b === 'advantage' && b.on === ON[kind] && !(b.own && ctx.off) && fits(b.what, c) && (!b.against || fits(b.against, c))) (b.dis ? out.dis : out.adv).push(e.n.toLowerCase()), (used = true);
      else if (b.b === 'bonus' && b.to === KIND[kind] && fits(b.what, c) && (!b.against || fits(b.against, c))) {
        const n = b.n === '?' ? +String(m).split('.')[1] || 0 : amount(b.n, e, ctx.c); // "aop.3": the number is in the marker
        if (n) out.bonus.push({ v: n, k: e.n });
        const d = sidesOf(b.dice);
        if (d) for (let i = 0; i < d.times; i++) out.dice.push({ n: d.n, k: e.n, sign: d.sign * (b.n < 0 ? -1 : 1) });
        used = true;
      } else if (b.b === 'reroll' && b.low) {
        if (kind === 'atk' && fits(b.what, { ab: attackAb(ctx.aslot, ctx.c) })) out.tri = 1;
      } else if (b.b === 'reroll' && (b.on || 'd20') === 'd20' && kind !== 'init' && fits(b.what, c)) {
        if (b.le) out.rr = Math.max(out.rr, b.le);
        if (b.min) out.mn = Math.max(out.mn, b.min);
        used = true;
      }
    }
    if (used && e.ends === 'when used') out.use.push(m);
  }
  return out;
}
const against = (b, aslot) => !!b && b.b === 'advantage' && b.on === 'attacks against it' && (!knownWhat(b.what) || fits(b.what, { aslot, kind: 'attack' }));
/** Advantage or disadvantage on attacks (with `aslot`) against this creature from its markers (Dodge): { adv: [why], dis: [why] }. */
export function fxAgainst(target, aslot = null) {
  const out = { adv: [], dis: [] };
  for (const [, e] of active(target)) for (const b of e.has) if (against(b, aslot)) (b.dis ? out.dis : out.adv).push(`target is ${e.n.toLowerCase()}`);
  return out;
}
/** The markers on a creature that an attack against it uses up (Guiding Bolt). */
export const fxSpent = (target, aslot = null) => active(target).filter(([, e]) => e.ends === 'when used' && e.has.some((b) => against(b, aslot))).map(([m]) => m);
/** A creature's speed with its markers' speed blocks (one that grants a way of moving is the DM's). */
export function fxSpeed(t, spd) {
  let v = spd;
  for (const [, e] of active(t)) for (const b of e.has) if (b && b.b === 'speed' && passive(b)) v = b.zero ? 0 : Math.min(b.max || Infinity, v * (b.times || 1) + (v ? b.add || 0 : 0));
  return Math.max(0, Math.floor(v));
}
/** The flying speed its markers give it (`spd`: its walking speed, for one that only says it flies), 0 for none. */
export const fxFly = (t, spd) => Math.max(0, ...active(t).flatMap(([, e]) => e.has.filter((b) => b && b.b === 'speed' && b.mode === 'fly').map((b) => b.add || spd)));
/** Other ways it moves, its size and what it sees while its markers last, in words for the sheet (`spd`: its walking speed): ["fly 30 ft", "one size larger"]. */
export function fxWords(t, spd = 30) {
  const out = [];
  for (const [, e] of active(t)) for (const b of e.has) {
    if (b && b.b === 'speed' && b.mode) out.push(`${b.mode} ${b.add || spd} ft`);
    else if (b && b.b === 'size') out.push(`${Math.abs(b.steps || 1) > 1 ? Math.abs(b.steps) + ' sizes' : 'one size'} ${b.steps < 0 ? 'smaller' : 'larger'}`);
    else if (b && b.b === 'sense' && b.sense) out.push(`${b.sense}${b.ft ? ` ${b.ft} ft` : ''}`);
  }
  return [...new Set(out)];
}
/** The slots its markers give it while they last: [{ slot, n: how many uses, c: the marker }] (Potion of Fire Breathing). */
export const fxGrants = (t) => active(t).flatMap(([c, e]) => e.has.filter((b) => b && b.b === 'grant' && b.slot).map((b) => ({ slot: b.slot, n: b.n || 0, c })));
/** Whether it walks away without opportunity attacks: Disengage, or a lasting effect that says so. */
export const slipsAway = (t) => has(t, 'disengaged') || active(t).some(([, e]) => e.has.some((b) => b && b.b === 'disengage' && !b.from));
/** Whether the creatures it made a melee attack against this turn get none either. */
export const slipsFromStruck = (t) => active(t).some(([, e]) => e.has.some((b) => b && b.b === 'disengage' && b.from === 'struck'));
/** Whether nobody has advantage against it for being unseen. */
export const notUnseen = (t) => active(t).some(([, e]) => e.has.some((b) => b && b.b === 'defence' && b.from === 'unseen attackers'));
/** What makes this creature's hit a critical one: the name of an effect whose crit block fits `about` ('surprised'), or ''. */
export const fxCrit = (attacker, about) => (active(attacker).find(([, e]) => e.has.some((b) => b && b.b === 'crit' && b.against && fits(b.against, { about }))) || [0, { n: '' }])[1].n;
/** What its weapon does to whoever it hits while an effect lasts, with a save against it (a poisoned blade): [{ n, dice, type, save, dc, cond }]. */
export const fxRiders = (attacker) => active(attacker).flatMap(([, e]) => e.has.filter((b) => b && b.b === 'rider' && PASSIVE.rider(b)).map((b) => ({ n: e.n, dice: b.dice, type: b.type || '', save: b.save, dc: b.dc, cond: b.cond || '' })));
/** What is on it that makes damage of these types worse: [{ c: the marker, n: its name, v, type }] (a creature covered in oil, and fire). */
export const fxTaken = (t, types) => active(t).flatMap(([c, e]) => e.has.filter((b) => b && b.b === 'bonus' && b.to === 'damage taken' && b.n > 0 && types.includes(b.what)).map((b) => ({ c, n: e.n, v: b.n, type: b.what })));
/** A base AC written "15 + DEX", "15 + DEX (max 2)" or "18": its number for this Dexterity modifier (0: it isn't one). */
export function baseAc(set, dex) {
  const m = /^(\d+)(\s*\+\s*dex(?:\s*\(max (\d+)\))?)?$/i.exec(String(set || '').trim());
  return m ? +m[1] + (m[2] ? Math.min(m[3] ? +m[3] : 99, dex) : 0) : 0;
}
/**
 * AC from a token's markers: { v, why: ['Name +2'] }, `min` when its AC can't be lower (Barkskin), and `base`, what its AC is
 * before those with no armour on (Robe of the Archmagi). `gear`: what it wears (rules/gear.js acNow), when that is known;
 * `aslot`: the attack it is for, when one is being judged (Arrow-Catching Shield), and `by`, the id of who makes it.
 */
export function fxAc(t, gear = null, aslot = null, by = '') {
  let v = 0;
  let min = 0;
  let base = 0;
  const why = [];
  for (const [m, e] of active(t)) for (const b of e.has) {
    if (b && b.b === 'ac' && b.min) min = Math.max(min, b.min);
    if (b && b.b === 'ac' && b.set && gear && !gear.armour) base = Math.max(base, baseAc(b.set, gear.dex || 0) + (gear.sb || 0));
    if (b && b.what && !fits(b.what, { gear, aslot, caster: !!by && !!t.mkBy && t.mkBy[m] === by })) continue;
    const n = b && ((b.b === 'ac' && b.bonus) || (b.b === 'bonus' && b.to === 'ac' && b.n)) || 0;
    if (n) (v += n, why.push(`${e.n} ${n > 0 ? '+' : '−'}${Math.abs(n)}`));
  }
  return { v, why, ...(min ? { min } : {}), ...(base ? { base } : {}) };
}
/** Resistances, immunities and vulnerabilities from a token's markers: { res, imm, vul } (damage types), and `when`: those that
 *  only count against nonmagical attacks (`but` in the block). `cut`: what comes off a nonmagical weapon's damage; `saved`: what
 *  makes a Dexterity save for half take none, for its reaction. */
export function fxDef(t) {
  /** @type {import('../combat/read.js').Defences} */
  const out = { res: [], imm: [], vul: [] };
  for (const [m, e] of active(t)) for (const b of e.has) {
    if (b && b.b === 'damageReduce' && b.saved) out.saved = e.n;
    else if (b && b.b === 'damageReduce' && passive(b)) out.cut = [...(out.cut || []), { name: e.n, n: b.bonus, types: String(b.type).split(/\s*,\s*/) }];
    if (b && b.b === 'defence' && b.from === 'spells') out.when = [...(out.when || []), { kind: b.kind === 'immunity' ? 'imm' : 'res', types: b.type ? String(b.type).split(/\s*,\s*/) : [], from: 'spell' }]; // Aura of Warding
    if (!b || b.b !== 'defence' || !b.type || b.from) continue;
    const type = b.type === '?' ? String(m).split('.')[1] || '' : b.type;
    if (!type) continue;
    const kind = b.kind === 'immunity' ? 'imm' : b.kind === 'vulnerability' ? 'vul' : 'res';
    const types = String(type).split(/\s*,\s*/);
    if (/magical/.test(b.but || '')) out.when = [...(out.when || []), { kind, types, from: 'nonmagical' }];
    else out[kind].push(...types);
  }
  return out;
}
/** The conditions a token's markers make it immune to (one with a `but` is the DM's to judge). */
export const fxImmune = (t) => active(t).flatMap(([, e]) => e.has.filter((b) => b && b.b === 'defence' && b.kind === 'immunity' && b.cond && !b.but).map((b) => b.cond));
/** Extra damage from the attacker's markers for this attack: { bonus: [{ v, k }], dice: [{ n, k, sign: -1 when it is taken off }], rd: reroll damage dice of this or less }. */
export function fxDamage(attacker, aslot, ch = null) {
  const out = { bonus: [], dice: [], rd: 0 };
  const c = { aslot, kind: 'damage' };
  for (const [m, e] of active(attacker)) for (const b of e.has) {
    if (b && b.b === 'bonus' && b.to === 'damage' && fits(b.what, c)) {
      const n = b.n === '?' ? +String(m).split('.')[1] || 0 : amount(b.n, e, ch);
      if (n) out.bonus.push({ v: n, k: e.n });
      const d = sidesOf(b.dice);
      if (d) for (let i = 0; i < d.times; i++) out.dice.push({ n: d.n, k: e.n, ...(d.sign < 0 ? { sign: -1 } : {}) });
    }
    if (b && b.b === 'reroll' && b.on === 'damage dice' && b.le && fits(b.what, c)) out.rd = Math.max(out.rd, b.le);
  }
  return out;
}
/** Does healing give this creature the most its dice can (Beacon of Hope)? */
export const fxFullHeal = (t) => active(t).some(([, e]) => e.has.some((b) => b && b.b === 'minMax' && b.max && b.what === 'healing'));
/** What hurts whoever hits it: [{ c: the marker, n: its name, b: the retaliate block }] (Armor of Agathys). */
export const fxRetaliate = (t) => active(t).flatMap(([c, e]) => e.has.filter((b) => b && b.b === 'retaliate').map((b) => ({ c, n: e.n, b })));
/** The markers on a creature that end this way ('healed', 'no temporary HP'). */
export const fxEndsBy = (t, how) => active(t).filter(([, e]) => e.ends === how).map(([m]) => m);
/** Markers that end at a moment of their creature's turn: 'start of your next turn' | 'end of your turn'. */
export const fxEnding = (when) => [...FX].filter(([, e]) => e.ends === when).map(([m]) => m);

/** The damage types a Potion of Resistance can be (its '?'). */
export const DAMAGE_TYPES_SHORT = ['acid', 'cold', 'fire', 'force', 'lightning', 'necrotic', 'poison', 'psychic', 'radiant', 'thunder'];
