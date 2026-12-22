// TM1.12.0: lasting effects as blocks (tm1.12.0-plan.md). A slot's `buff` block (the lasting effect) puts a marker on a
// token (a condition key such as 'dodging'), and its `has` list says what that marker does while it is on: advantage or
// disadvantage, a bonus, resistance, AC, a reroll. Slot files register their markers here when they load (registerFx);
// the always-loaded roll, AC and damage code then asks what a creature's markers do. Small on purpose: it is in every
// first download. Pure functions; rules help, the DM decides.
import { mod } from '../../core/ability.js';

/** marker → { n: name, ends, lost, dur, has: [blocks] } */
export const FX = new Map();
const list = (v) => (Array.isArray(v) ? v : []);
const RESULTS = ['hit', 'crit', 'miss', 'fail', 'save', 'always', 'start', 'end'];

const WHATS = ['str', 'dex', 'con', 'int', 'wis', 'cha', 'attack', 'save', 'check', 'melee', 'ranged', 'spell', 'weapon', 'finesse', 'heavy', 'light', 'thrown', 'caster', 'proficient'];
/** Whether a block's `what` is something the rolls can be asked about (not a sentence for the DM). */
export const knownWhat = (what) => String(what || '').toLowerCase().split(/\s*(?:,|\bor\b)\s*/).filter(Boolean).every((x) => WHATS.includes(x) || !!SKILL_AB[x]);
const PASSIVE = {
  advantage: (b) => !!b.on && knownWhat(b.what),
  bonus: (b) => knownWhat(b.what),
  defence: (b) => (b.cond ? !b.but : !!b.type && (!b.but || /magical/.test(b.but))),
  ac: (b) => !!(b.bonus || b.min),
  speed: (b) => !b.mode && !!(b.zero || b.times || b.add),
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

/** Register every lasting effect (a buff block with a marker) in these slots. Returns the markers it found. */
export function registerFx(slots) {
  const out = [];
  const go = (L, s, k) => {
    for (const b of buffsOf(s, k, L))
      if (list(b.has).length || b.ends || b.lost || b.n || b.not) {
        FX.set(b.look, { n: b.n || b.look, ends: b.ends || '', lost: b.lost || '', dur: b.dur || 0, has: list(b.has), by: s.id, cls: s.cls || '', ...(b.not ? { not: b.not } : {}) });
        out.push(b.look);
      }
    for (const b of list(L)) {
      if (b && b.b === 'save') go(b.fail, s, k);
      if (b && b.b === 'choose') go(b.with, s, k);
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
  // TM1.20.0 (E): t.wear — the Armoury items it carries or wears that work all the time (a Ring of Protection's +1)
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
/** Whether a block's `what` filter fits this roll. ctx: { ab, skill, kind, aslot }. Empty fits everything. */
export function fits(what, ctx = {}) {
  const w = String(what || '').toLowerCase().trim();
  if (!w) return true;
  const a = ctx.aslot || null;
  const props = String((a && a.props) || '').toLowerCase();
  return w.split(/\s*(?:,|\bor\b)\s*/).filter(Boolean).some((x) =>
    x === ctx.ab || x === ctx.skill || (ctx.skill && SKILL_AB[ctx.skill] === x) || x === ctx.kind ||
    (a && x === 'melee' && !a.ranged && !a.spellAtk) || (a && x === 'ranged' && !!a.ranged) || (a && x === 'spell' && (a.k === 'spell' || !!a.spellAtk)) ||
    (x === 'caster' && !!ctx.caster) || (x === 'proficient' && !!ctx.prof) || (a && x === 'weapon' && (a.w !== undefined || (a.k === 'atk' && !a.spellAtk && !a.unarmedStrike && !a.flurry))) || (a && props && props.includes(x)) || (a && x === 'str' && !a.ranged && !/finesse/.test(props) && a.ab !== 'dex' && (a.w !== undefined || !!(a.unarmedStrike || a.unarmed || a.flurry))));
}
// TM1.13.0: a bonus by the class's level ("2@1,3@9,4@16": Rage) or an ability's modifier ("cha": Sacred Weapon), for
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
 * What a roller's markers do to a d20 roll: { adv: [why], dis: [why], bonus: [{ v, k }], dice: [{ n,
 * k, sign }], use: [markers used up by this roll], rr (reroll a d20 of this or less), mn (a d20 under it counts as it) }.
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
      if (b.b === 'advantage' && b.on === ON[kind] && !(b.own && ctx.off) && fits(b.what, c)) (b.dis ? out.dis : out.adv).push(e.n.toLowerCase()), (used = true);
      else if (b.b === 'bonus' && b.to === KIND[kind] && fits(b.what, c)) {
        const n = b.n === '?' ? +String(m).split('.')[1] || 0 : amount(b.n, e, ctx.c); // "aop.3": the number is in the marker
        if (n) out.bonus.push({ v: n, k: e.n });
        const d = sidesOf(b.dice);
        if (d) for (let i = 0; i < d.times; i++) out.dice.push({ n: d.n, k: e.n, sign: d.sign * (b.n < 0 ? -1 : 1) });
        used = true;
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
const against = (b, aslot) => !!b && b.b === 'advantage' && b.on === 'attacks against it' && (!b.what || !aslot || !knownWhat(b.what) || fits(b.what, { aslot, kind: 'attack' }));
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
  for (const [, e] of active(t)) for (const b of e.has) if (b && b.b === 'speed' && passive(b)) v = b.zero ? 0 : v * (b.times || 1) + (v ? b.add || 0 : 0);
  return Math.max(0, Math.floor(v));
}
/** Whether it walks away without opportunity attacks: Disengage, or a lasting effect that says so. */
export const slipsAway = (t) => has(t, 'disengaged') || active(t).some(([, e]) => e.has.some((b) => b && b.b === 'disengage'));
/** AC from a token's markers: { v, why: ['Name +2'] }, and `min` when its AC can't be lower (Barkskin). */
export function fxAc(t) {
  let v = 0;
  let min = 0;
  const why = [];
  for (const [, e] of active(t)) for (const b of e.has) {
    if (b && b.b === 'ac' && b.min) min = Math.max(min, b.min);
    const n = b && ((b.b === 'ac' && b.bonus) || (b.b === 'bonus' && b.to === 'ac' && b.n)) || 0;
    if (n) (v += n, why.push(`${e.n} ${n > 0 ? '+' : '−'}${Math.abs(n)}`));
  }
  return { v, why, ...(min ? { min } : {}) };
}
/** Resistances, immunities and vulnerabilities from a token's markers: { res, imm, vul } (damage types), and `when`: those that
 *  only count against nonmagical attacks (`but` in the block). */
export function fxDef(t) {
  /** @type {import('../combat/read.js').Defences} */
  const out = { res: [], imm: [], vul: [] };
  for (const [m, e] of active(t)) for (const b of e.has) {
    if (!b || b.b !== 'defence' || !b.type) continue;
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
/** Extra damage from the attacker's markers for this attack: { bonus: [{ v, k }], dice: [{ n, k }], rd: reroll damage dice of this or less }. */
export function fxDamage(attacker, aslot, ch = null) {
  const out = { bonus: [], dice: [], rd: 0 };
  const c = { aslot, kind: 'damage' };
  for (const [, e] of active(attacker)) for (const b of e.has) {
    if (b && b.b === 'bonus' && b.to === 'damage' && fits(b.what, c)) {
      const n = amount(b.n, e, ch);
      if (n) out.bonus.push({ v: n, k: e.n });
      const d = sidesOf(b.dice);
      if (d) for (let i = 0; i < d.times; i++) out.dice.push({ n: d.n, k: e.n });
    }
    if (b && b.b === 'reroll' && b.on === 'damage dice' && b.le && fits(b.what, c)) out.rd = Math.max(out.rd, b.le);
  }
  return out;
}
/** Markers that end at a moment of their creature's turn: 'start of your next turn' | 'end of your turn'. */
export const fxEnding = (when) => [...FX].filter(([, e]) => e.ends === when).map(([m]) => m);

/** The damage types a Potion of Resistance can be (its '?'). */
export const DAMAGE_TYPES_SHORT = ['acid', 'cold', 'fire', 'force', 'lightning', 'necrotic', 'poison', 'psychic', 'radiant', 'thunder'];
