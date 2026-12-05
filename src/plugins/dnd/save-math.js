// TM1.0.6 (section 2): how a save round's damage lands on each creature. The DM table only (loaded with remote play).
// - A save's damage waits until every row has a result (A1); then each row gets full, half or none.
// - Resistance, immunity and vulnerability per creature and per damage type (A4); a rider with two types (a dragon's
//   piercing + fire bite) is judged part by part (C6).
// - Evasion: no damage on a successful Dexterity save, half on a failed one (A5).
// - Magic Resistance: advantage on saves against spells. Legendary Resistance: the DM can turn a fail into a success
//   (3/Day, spent from the monster's counter).
// Rules help, never enforce: the DM can still change any of it from the token menu.
import { TABLE } from '../table-api.js';
import { classLevel } from '../../rules/character.js';
import { idOf } from '../../rules/monsters.js';
import { defOf } from './dm-verdict.js';
import { charOf } from './dm.js';
import { B } from './bar-state.js';

const monOf = (t) => (t && t.mon && TABLE.vs.SRD && TABLE.vs.SRD.m[t.mon]) || null;
const trait = (t, re) => ((monOf(t) || {}).tr || []).find(([n]) => re.test(n)) || null;

/** Does this creature have Evasion (a rogue or monk of level 7+, a sheet that says so, a monster trait)? */
export function hasEvasion(t) {
  if (!t || (t.cond || []).some((c) => ['incapacitated', 'paralyzed', 'stunned', 'unconscious', 'petrified'].includes(c))) return false;
  const c = charOf(t);
  if (c) return classLevel(c, 'rogue') >= 7 || classLevel(c, 'monk') >= 7 || /\bevasion\b/i.test(c.feats || '');
  return !!trait(t, /^evasion/i);
}
/** Advantage on saves against spells (a monster's Magic Resistance trait, or a sheet that has it). */
export function magicResistant(t) {
  const c = charOf(t);
  if (c) return /\bmagic resistance\b/i.test(c.feats || '');
  return !!trait(t, /^magic resistance/i);
}
/** Legendary Resistance: { id, max, left } or null. */
export function legendary(t) {
  const tr = trait(t, /^legendary resistance/i);
  if (!tr) return null;
  const max = +((/(\d+)\s*\/\s*day/i.exec(tr[0]) || [0, 3])[1]) || 3;
  const id = 'pd' + idOf(tr[0]);
  const ms = B.mon.get(t.id);
  const used = (ms && ms.rs && ms.rs[id]) || 0;
  return { id, max, left: Math.max(0, max - used) };
}
/** Spend one Legendary Resistance from the monster's counter. */
export function spendLegendary(t) {
  const L = legendary(t);
  if (!L || !L.left) return false;
  const ms = B.mon.get(t.id) || { a: 0, b: 0, r: 0, x: 0, ft: 0, dsh: 0, px: t.x, py: t.y, rs: {} };
  ms.rs = { ...(ms.rs || {}), [L.id]: (ms.rs && ms.rs[L.id] ? ms.rs[L.id] : 0) + 1 };
  B.mon.set(t.id, ms);
  return true;
}
/** x0, x½, x1 or x2 for one damage type on this creature, and the word for the panel. */
export function defK(t, type) {
  const ty = String(type || '').toLowerCase();
  if (!t || !ty) return { k: 1, w: '' };
  const d = defOf(t);
  if (d.imm.includes(ty)) return { k: 0, w: `immune to ${ty}` };
  if (d.res.includes(ty)) return { k: 0.5, w: `resists ${ty}` };
  if (d.vul.includes(ty)) return { k: 2, w: `vulnerable to ${ty}` };
  return { k: 1, w: '' };
}
/** Is every row of the round in (rolled, skipped)? */
export const allIn = (r) => r.rows.every((x) => x.total !== null || x.st === 'skip' || x.st === 'done');
/** The round's damage parts: [{ type, n }] (a rider rolled as one roll is split back into its parts). */
export function partsOf(r) {
  if (r.parts && r.parts.length) return r.parts;
  return [{ type: r.type || '', n: r.dmgTotal || 0 }];
}
/** Split a rider's single roll back into its parts by dice. */
export function splitParts(dmg, roll) {
  if (!roll || !Array.isArray(roll.res) || dmg.length < 2) return null;
  const out = [];
  let i = 0;
  for (const d of dmg) {
    let n = d.bonus || 0;
    for (let j = 0; j < d.dice.length; j++) n += roll.res[i++] || 0;
    out.push({ type: d.type || '', n });
  }
  return out;
}
/**
 * One row's damage and the words for the panel: { n, w }.
 * passed: the save succeeded (or Legendary Resistance made it); half: half damage on a success; always: Heat Metal.
 */
export function rowDamage(r, t, passed) {
  let save = passed && !r.always ? (r.half ? 0.5 : 0) : 1;
  const why = [];
  if (r.half && r.a === 'dex' && hasEvasion(t) && !r.always) {
    save = passed ? 0 : 0.5;
    why.push('Evasion');
  }
  let n = 0;
  for (const p of partsOf(r)) {
    const base = save === 1 ? p.n : save === 0.5 ? Math.floor(p.n / 2) : 0;
    const D = defK(t, p.type);
    if (D.w && base) why.push(D.w);
    n += Math.floor(base * D.k);
  }
  return { n, w: [...new Set(why)].join(', ') };
}
