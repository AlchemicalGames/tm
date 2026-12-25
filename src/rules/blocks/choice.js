// A slot's choice (a `choose` block) as the caster is asked it, and what picking one does to the spell. Pure functions.
// The options are the words of `of` (split at ";" when there is one, else at commas and "or"): damage types and conditions
// act by themselves; anything else acts through `with`, one block for each option in the same order.
import { DAMAGE_TYPES_SHORT } from './fx.js';

const TYPES = [...DAMAGE_TYPES_SHORT, 'bludgeoning', 'piercing', 'slashing'];
const CONDS = ['blinded', 'charmed', 'deafened', 'frightened', 'paralyzed', 'poisoned', 'prone', 'restrained', 'stunned', 'unconscious'];
const list = (v) => (Array.isArray(v) ? v : []);

/** The options of a `choose` block: [{ n, type | cond | block }], or null when the table can't act on them. */
export function choiceOf(b) {
  const of = String((b && b.of) || '');
  const names = (of.includes(';') ? of.split(';') : of.split(/,|\bor\b/)).map((x) => x.trim()).filter(Boolean);
  if (names.length < 2) return null;
  if (list(b.with).length) return names.map((n, i) => ({ n, block: b.with[i] || null, ...(TYPES.includes(n) ? { type: n } : {}) }));
  if (names.every((n) => TYPES.includes(n))) return names.map((n) => ({ n, type: n }));
  if (names.every((n) => CONDS.includes(n))) return names.map((n) => ({ n, cond: n }));
  return null;
}

/** The spell's rules with option `i` (0 first) of its `pick` taken: typed damage, its condition, its lasting effect. */
export function chosen(info, i) {
  const o = info && info.pick && info.pick[i];
  if (!o) return info;
  const out = { ...info, pk: i };
  delete out.pick;
  if (o.type) for (const k of ['dmg', 'onHit', 'smite']) if (out[k] && !out[k].type) out[k] = { ...out[k], type: o.type };
  if (o.type && out.dmg && out.dmg.more) out.dmg = { ...out.dmg, more: out.dmg.more.map((p) => (p.type ? p : { ...p, type: o.type })) };
  for (const k of ['cond', 'cdur', 'ctill', 'rep']) if (o[k]) out[k] = o[k];
  if (o.marks) out.marks = { ...out.marks, [o.in]: [...list(out.marks && out.marks[o.in]), ...o.marks] };
  return out;
}

/** The spell's rules when it is used again: option `i` of the cast still counts; blocks of the use's own replace what the cast did. */
export function againInfo(info, i) {
  const use = info && info.again && info.again.use;
  if (!use) return chosen(info, i);
  const again = { ...info.again };
  delete again.use;
  const out = { ...info, save: '', half: false, atk: '', dmg: null, cond: '', area: null, buff: '', onHit: null, up: null, again, own: 1, ...use }; // (own: not the cast's animation)
  if (use.area) out.rng = 0; // anywhere: it starts from what the cast left (a sword, a dragon)
  for (const k of ['marks', 'land', 'rep', 'also', 'cdur', 'ctill', 'sub', 'sure', 'foes']) if (!(k in use)) delete out[k];
  return chosen(out, i);
}
