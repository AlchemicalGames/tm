// TM1.0.7: slots as data (tm-maps project-docs/tm1/slots-plan.md). Every SRD spell, standard action and SRD monster
// action is a slot in src/rules/slots/*.json: who it is (id, name, kind, when, icon), its rules (the same fields the
// bar has always worked from) and its animation. The files were made by tools/make-slots.mjs from what the app read
// out of the SRD text, so a fresh copy changes nothing; editing a value in a file changes what the bar does.
// Values that depend on the caster (Eldritch Blast's beams by level) or on the table (its spell-area presets, rows
// from the DM's own books) are still worked out here, and win over the file. Pure functions.

import { slug, spellId, monsterSlotId, SPELL_RULES, SPELL_AREA, MONSTER_RULES, applySpellSlot, applyMonsterSlot } from './slot-apply.js';
import { rulesOf } from './blocks/read.js';

export { slug, spellId, monsterSlotId, SPELL_RULES, SPELL_AREA, MONSTER_RULES, applySpellSlot, applyMonsterSlot };

/** Merge slot files in order (main → monster → books → custom): a later slot with the same id replaces an earlier one. */
export function mergeSlots(...files) {
  const out = new Map();
  // TM1.0.8: a slot says what it does as effect blocks; `rules` is what those blocks give the table (blocks/read.js)
  for (const f of files) for (const t of (f && f.slots) || []) if (t && t.id) out.set(t.id, t.for ? { ...t, rules: rulesOf(t) } : t);
  return out;
}

/**
 * The merged slots, with spell(info, name, fixedArea): applies that spell's slot to spellInfo()'s result and returns the
 * slot. rules/actions.js calls it through the set, so this file comes with the slot files (srd/load.js loadSlots) and
 * is never part of a player's first download.
 */
export function slotSet(...files) {
  const out = mergeSlots(...files);
  out.spell = (info, n, fixedArea) => {
    const t = out.get(spellId(n)) || null;
    if (t) applySpellSlot(info, t, { fixedArea });
    return t;
  };
  // TM1.0.8: another file's slots over these (the DM's book slots), a later id replacing an earlier one
  out.add = (file) => {
    for (const [id, t] of mergeSlots(file)) out.set(id, t);
  };
  // TM1.0.8: a slot from the DM's books (or his edit of an SRD spell) that came with its row, put on spellInfo()'s result
  out.apply = (info, s, fixedArea) => {
    const r = s && s.for ? rulesOf(s) : null;
    if (r) applySpellSlot(info, { rules: r }, { fixedArea });
  };
  return out;
}

const KINDS = ['attack', 'spell', 'ability', 'feat', 'trait', 'item', 'move', 'monster', 'legendary', 'lair', 'reaction', 'interaction'];
const WHEN = ['action', 'bonus', 'reaction', 'free', 'move', 'passive', 'rider', 'long', 'legendary', 'lair'];
/** Problems with a slot (an empty list when it's fine). Warnings, never blocks. */
export function checkSlot(t, recipes = null) {
  const out = [];
  if (!t || typeof t !== 'object') return ['not a slot'];
  if (!t.id || typeof t.id !== 'string') out.push('no id');
  if (!t.name) out.push(`${t.id}: no name`);
  if (t.kind && !KINDS.includes(t.kind)) out.push(`${t.id}: unknown kind ${t.kind}`);
  if (t.when && !WHEN.includes(t.when)) out.push(`${t.id}: unknown timing ${t.when}`);
  if (recipes && t.anim) for (const [k, r] of Object.entries(t.anim)) if (!recipes[r]) out.push(`${t.id}: anim.${k} names a missing recipe ${r}`);
  return out;
}
