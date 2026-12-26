// @ts-check
// What an attack, a save or damage comes to (D&D 5e, 2014), from numbers and a creature's facts (facts.js). Every
// rounding is down, one step at a time. Rules help, never enforce: these are suggestions the DM can change.

import { halfParts, lessParts, sumOf } from './parts.js';

/**
 * @typedef {import('./facts.js').Facts} Facts
 * @typedef {import('./read.js').Defences} Defences
 * @typedef {{ type: string, n: number }} Part damage of one type
 * @typedef {{ magic?: boolean, spell?: boolean, metals?: string[], pierce?: string[] }} Source what the damage comes from: a magic weapon or attack, a spell,
 *   a silvered or adamantine weapon; pierce: the damage types it does whatever resists them. Nothing known: a nonmagical attack
 * @typedef {{ v: 'crit' | 'hit' | 'miss', why: string }} Verdict
 */

// ---- damage
/** What a clause counts against, in words. @param {import('./read.js').Clause} clause */
const against = ({ from, but }) => (from === 'spell' ? 'spells' : from === 'magic' ? 'magic weapons' : `nonmagical${but ? `, not ${but.join(' or ')}` : ''}`);
/** A creature's defences for the DM's card: the plain types, then each clause with its condition. @param {Defences} defences @param {'res' | 'imm' | 'vul'} kind */
export const defenceWords = (defences, kind) =>
  [...new Set([...defences[kind], ...(defences.when || []).filter((c) => c.kind === kind).map((c) => `${c.types.join('/') || 'damage'} (${against(c)}${c.if ? ', ' + c.if : ''})`)])].join(', ');
/**
 * Does a clause's "from nonmagical attacks that aren't silvered" fit what the damage comes from?
 * @param {import('./read.js').Clause} clause
 * @param {string} type
 * @param {Source} source
 */
function clauseFits(clause, type, source) {
  if (clause.types.length && !clause.types.includes(type)) return false;
  if (clause.from === 'spell') return !!source.spell;
  const magic = !!(source.magic || source.spell);
  if (clause.from === 'magic') return magic;
  return !magic && !(clause.but || []).some((metal) => (source.metals || []).includes(metal));
}
/**
 * How a creature takes one damage type: ×0, ×½, ×1 or ×2, and why. Immunity comes first; resistance and vulnerability to the
 * same damage cancel out. A clause with an `if` only the DM can judge halves (and says so), but never doubles by itself.
 * @param {Defences} defences
 * @param {string | undefined} type
 * @param {Source} [source]
 */
export function defenceAgainst(defences, type, source = {}) {
  const ty = String(type || '').toLowerCase();
  if (!ty) return { k: 1, w: '' };
  /** @param {'res' | 'imm' | 'vul'} kind @returns {string | null} what makes it so ('': always), or null */
  const why = (kind) => {
    if (defences[kind].includes(ty)) return '';
    const clause = (defences.when || []).find((c) => c.kind === kind && clauseFits(c, ty, source));
    return clause ? ` (${clause.if ? clause.if : against(clause)})` : null;
  };
  const past = (source.pierce || []).includes(ty) && why('res') !== null;
  const [imm, res, vul] = [why('imm'), past ? null : why('res'), why('vul')];
  if (imm !== null) return { k: 0, w: `immune to ${ty}${imm}` };
  if (past && vul === null) return { k: 1, w: `its resistance to ${ty} is ignored` };
  if (vul && /wielded/.test(vul)) return { k: res === null ? 1 : 0.5, w: `vulnerable to ${ty} if${vul.replace(/[()]/g, '')}: your call` };
  if (res !== null && vul !== null) return { k: 1, w: `resists ${ty} and is vulnerable to it: they cancel out` };
  if (res !== null) return { k: 0.5, w: `resists ${ty}${res}` };
  if (vul !== null) return { k: 2, w: `vulnerable to ${ty}${vul}` };
  return { k: 1, w: '' };
}
/**
 * Damage by type after the creature's defences: the total, and each reason.
 * @param {Part[]} parts
 * @param {Defences} defences
 * @param {Source} [source]
 */
export function applyDefences(parts, defences, source = {}) {
  let n = 0;
  const why = [];
  for (const part of parts) {
    const d = defenceAgainst(defences, part.type, source);
    if (d.w && part.n) why.push(d.w);
    n += Math.floor(part.n * d.k);
  }
  return { n, why };
}
/**
 * One roll of several types' dice (a bite's piercing and fire) split back into its types; null when there is nothing to split.
 * @param {{ dice: number[], bonus?: number, type?: string }[]} damage
 * @param {{ res?: number[] } | null | undefined} roll
 * @returns {Part[] | null}
 */
export function splitParts(damage, roll) {
  if (!roll || !Array.isArray(roll.res) || damage.length < 2) return null;
  const rolled = roll.res;
  let at = 0;
  return damage.map((d) => {
    let n = d.bonus || 0;
    for (let i = 0; i < d.dice.length; i++) n += rolled[at++] || 0;
    return { type: d.type || '', n };
  });
}
const CHOICES = { apply: 1, half: 0.5, none: 0, double: 2 };
/**
 * The damage the DM's button lays on.
 * @param {number} total
 * @param {keyof typeof CHOICES} choice
 */
export const chosenDamage = (total, choice) => Math.floor(total * CHOICES[choice]);
/**
 * The button to suggest for this damage, each type judged by itself. `each`: they don't all come to the same, so no one button
 * is right for the whole of it, and `n` is what they come to together.
 * @param {Part[]} parts
 * @param {Facts | null} facts
 * @param {Source} [source]
 * @returns {{ v: keyof typeof CHOICES | 'each', why: string, n?: number }}
 */
export function suggestDamage(parts, facts, source = {}) {
  const dealt = parts.filter((p) => p.n > 0);
  if (!facts || !dealt.some((p) => p.type)) return { v: 'apply', why: '' };
  const judged = dealt.map((p) => ({ ...p, ...defenceAgainst(facts.defences, p.type, source) }));
  const { k } = judged[0];
  if (judged.every((p) => p.k === k)) return { v: k === 0 ? 'none' : k === 0.5 ? 'half' : k === 2 ? 'double' : 'apply', why: [...new Set(judged.map((p) => p.w || p.type).filter(Boolean))].join(' · ') };
  return { v: 'each', n: applyDefences(parts, facts.defences, source).n, why: judged.map((p) => `${p.n} ${p.type || 'damage'}${p.w ? ` (${p.w})` : ''}`).join(' + ') };
}
/**
 * What the target takes off a weapon's damage before anything halves it (heavy armour and the training for it), and whose that is.
 * Each comes off once, however many types the hit has.
 * @param {Part[]} parts
 * @param {Facts | null} facts
 * @param {Source} [source]
 */
export function cutDamage(parts, facts, source = {}) {
  const out = parts.map((p) => ({ ...p }));
  const by = [];
  let cut = 0;
  for (const c of facts && !source.magic && !source.spell ? facts.cut : []) {
    let left = c.n;
    for (const p of out) {
      const off = c.types.includes(p.type) ? Math.min(p.n, left) : 0;
      p.n -= off;
      left -= off;
      cut += off;
    }
    if (left < c.n) by.push(c.name);
  }
  return { parts: out, n: sumOf(out), cut, why: cut ? `−${cut} (${by.join(', ')})` : '' };
}
/**
 * Damage after the target's reactions: Deflect Missiles comes off first, then Uncanny Dodge halves.
 * @param {Part[]} parts
 * @param {{ reduce?: number, halve?: boolean }} reactions
 */
export function afterReactions(parts, { reduce = 0, halve = false }) {
  const left = lessParts(parts, reduce);
  return halve ? halfParts(left) : left;
}

// ---- attacks
/**
 * Does an attack hit? `natural`: the d20; `close`: the attacker is within 5 ft; `critOn`: the lowest d20 that is a critical
 * hit; `sure`: what makes any hit a critical one (an effect's name). Only a natural 20 hits whatever the AC: a 19 has to reach it.
 * @param {{ natural: number | null, total: number, ac: number | null, close?: boolean, facts?: Facts | null, critOn?: number, sure?: string }} attack
 * @returns {Verdict}
 */
export function attackOutcome({ natural, total, ac, close = false, facts = null, critOn = 20, sure = '' }) {
  if (natural === 20) return { v: 'crit', why: 'a natural 20' };
  if (natural === 1) return { v: 'miss', why: 'a natural 1' };
  if (natural !== null && natural >= critOn && (!ac || total >= ac)) return { v: 'crit', why: `a natural ${natural} (critical on ${critOn}–20)` };
  if (sure && (!ac || total >= ac)) return { v: 'crit', why: `${ac ? `${total} hits AC ${ac}; ` : ''}${sure}` };
  if (!ac) return { v: 'hit', why: 'no AC known' };
  if (total >= ac && close && facts && facts.helpless) return { v: 'crit', why: `${total} hits AC ${ac}; paralyzed or unconscious within 5 ft` };
  return { v: total >= ac ? 'hit' : 'miss', why: `${total} against AC ${ac}` };
}
/**
 * Would the Shield spell's +5 AC turn this hit into a miss?
 * @param {number} total
 * @param {number | null} ac
 */
export const shieldWouldStop = (total, ac) => !!ac && total < ac + 5;
/**
 * The verdict once Shield is up (its +5 already in `ac`).
 * @param {{ natural: number | null, total: number, ac: number | null, critOn?: number }} attack
 * @returns {Verdict}
 */
export const withShield = ({ natural, total, ac, critOn = 20 }) =>
  ({ v: natural === 20 ? 'crit' : natural === 1 || ac === null || total < ac ? 'miss' : natural !== null && natural >= critOn ? 'crit' : 'hit', why: `${total} against AC ${ac} · +5 AC (Shield)` });

// ---- saving throws
/**
 * A save's result: null while it isn't rolled, or when there is no DC (the DM decides).
 * @param {{ total: number | null, lr?: boolean, auto?: string, safe?: string }} row lr: a Legendary Resistance was spent on it; auto: the
 *   condition that fails it without a roll (autoFails); safe: what makes it succeed without one (Careful Spell)
 * @param {number | null | undefined} dc
 * @returns {'saved' | 'failed' | 'legendary' | null}
 */
export function saveOutcome({ total, lr = false, auto = '', safe = '' }, dc) {
  if (safe) return 'saved';
  if (auto) return lr ? 'legendary' : 'failed';
  if (!dc || total === null) return null;
  return lr ? 'legendary' : total >= dc ? 'saved' : 'failed';
}
/**
 * Advantage (1), disadvantage (-1) or neither (0): one of each cancels out, however many there are.
 * @param {string[]} adv
 * @param {string[]} dis
 */
export const advantage = (adv, dis) => (adv.length && !dis.length ? 1 : dis.length && !adv.length ? -1 : 0);
/**
 * Why this creature has advantage on a save, beyond its conditions: Magic Resistance, against spells only; Brave, Fey Ancestry and
 * the like, against the condition they name.
 * @param {Facts} facts
 * @param {boolean} spell
 * @param {string} [about] what the save is against (effects.js saveAbout)
 */
export const saveAdvantage = (facts, spell, about = '') => [...(spell && facts.magicResistance ? ['Magic Resistance'] : []), ...(facts.steady || []).filter((x) => x.about.some((c) => about.split(',').includes(c))).map((x) => x.n)];
/**
 * A save round's damage on one creature, and the words for the panel. half: half damage on a success; always: the save
 * doesn't change the damage (Heat Metal). spare: what keeps this creature out of the damage once it has saved (Sculpt Spells). `guard` in what
 * comes back: the damage is none because of a reaction it now spends, by name.
 * @param {{ a?: string, half?: boolean, always?: boolean, parts?: Part[] | null, type?: string, dmgTotal?: number | null, spell?: boolean, source?: Source, spare?: string }} round
 * @param {Facts} facts
 * @param {boolean} passed
 */
export function saveDamage(round, facts, passed) {
  let share = passed && !round.always ? (round.half ? 0.5 : 0) : 1;
  const why = [];
  const dodges = round.a === 'dex' && facts.evasion ? 'Evasion' : facts.avoidance ? 'Avoidance' : '';
  if (round.half && dodges && !round.always) {
    share = passed ? 0 : 0.5;
    why.push(dodges);
  }
  const spared = passed && !round.always && round.spare;
  const guard = share > 0 && !spared && passed && round.half && round.a === 'dex' && !round.always ? facts.guard : '';
  if (spared || guard) {
    share = 0;
    why.push(spared || guard);
  }
  const parts = round.parts && round.parts.length ? round.parts : [{ type: round.type || '', n: round.dmgTotal || 0 }];
  const taken = applyDefences(parts.map((p) => ({ type: p.type, n: Math.floor(p.n * share) })), facts.defences, { ...round.source, ...(round.spell ? { spell: true } : {}) });
  return { n: taken.n, w: [...new Set([...why, ...taken.why])].join(', '), ...(guard ? { guard } : {}) };
}
/**
 * Has every creature in the round rolled (or been skipped)?
 * @param {{ total: number | null, st: string }[]} rows
 */
export const allIn = (rows) => rows.every((row) => row.total !== null || row.st === 'skip' || row.st === 'done');
/**
 * Keeping concentration after damage: half the damage, at least 10.
 * @param {number} damage
 * @param {number} [lowest]
 */
export const concentrationDC = (damage, lowest = 10) => Math.max(lowest, Math.floor(damage / 2));
/**
 * Relentless Rage: 10, and 5 more each time until a rest.
 * @param {number} before times used since a rest
 */
export const relentlessDC = (before) => 10 + 5 * before;
/**
 * What Disciple of Life adds to a healing spell of this level (a cantrip: nothing).
 * @param {number | undefined} level
 */
export const discipleOfLife = (level) => (level ? 2 + level : 0);
