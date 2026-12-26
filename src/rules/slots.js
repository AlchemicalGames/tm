// slots as data (tm-maps project-docs/tm1/slots-plan.md). Every SRD spell, standard action and SRD monster
// action is a slot in src/rules/slots/*.json: who it is (id, name, kind, when, icon), its rules (the same fields the
// bar has always worked from) and its animation. The files are the only source, edited by hand or in the Lab: editing a
// value in one changes what the bar does. Their shape is schemas/slots.schema.json.
// Values that depend on the caster (Eldritch Blast's beams by level) or on the table (its spell-area presets, rows
// from the DM's own books) are still worked out here, and win over the file. Pure functions.

import { slug, spellId, monsterSlotId, SPELL_RULES, SPELL_AREA, MONSTER_RULES, applySpellSlot, applyMonsterSlot } from './slot-apply.js';
import { rulesOf } from './blocks/read.js';
import { matchSlot, weaponBits, weaponSlotOf, carried, ammoLeft, hitEffects, isConsumable } from './blocks/use.js';
import { registerFx } from './blocks/fx.js';
import { itemAct } from './item-act.js';
import { mod } from '../core/ability.js';

export { slug, spellId, monsterSlotId, SPELL_RULES, SPELL_AREA, MONSTER_RULES, applySpellSlot, applyMonsterSlot };

/** Merge slot files in order (main → monster → books → custom): a later slot with the same id replaces an earlier one. */
export function mergeSlots(...files) {
  const out = new Map();
  // a slot says what it does as effect blocks; `rules` is what those blocks give the table (blocks/read.js)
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
  // another file's slots over these (the DM's book slots), a later id replacing an earlier one
  out.add = (file) => {
    for (const [id, t] of mergeSlots(file)) out.set(id, t);
    registerFx((file && file.slots) || []);
    byFor.clear();
  };
  const byFor = new Map(); // weapon / item slots, kept between bar redraws
  const of = (k) => byFor.get(k) || byFor.set(k, [...out.values()].filter((t) => t.for === k)).get(k);
  registerFx([...out.values()]); // every lasting effect in these files (blocks/fx.js)
  // a sheet's weapon row gets its SRD weapon's properties, range, reach, ammunition and choices (its own
  // to-hit and damage stay); a name the weapons don't know is left as it is
  out.arm = (w) => {
    const s = /^unarmed strike/i.test(w.n) ? out.get('action.unarmed') : matchSlot(of('weapon'), w.n, 'weapon');
    if (!s) return w;
    const b = weaponBits(s, w.n);
    if (!b.ranged && w.rng > b.rng && !/thrown/.test(b.props)) b.rng = w.rng; // a longer reach the sheet knows
    Object.assign(w, b, { r: [...(w.r || []).filter((x) => x[0] !== 'Properties'), ...(b.props ? [['Properties', b.props]] : [])] });
    return w;
  };
  /** A weapon or attack slot as a bar slot with worked-out numbers (no sheet row). */
  out.weaponSlot = (s, c, name) => weaponSlotOf(s, c, name);
  /** The item slots a character carries, with how many are left. */
  out.carried = (gear, used) => carried(of('item'), gear, used);
  out.ammo = ammoLeft;
  out.consumable = (s) => isConsumable(s, of('item'));
  out.hitEffects = hitEffects;
  out.itemAct = itemAct;
  /** An item (or what a potion lets you do) by its name, as the bar slot that carries it out. */
  out.itemNamed = (name) => {
    const s = [...of('item'), out.get('item.fire-breath')].find((x) => x && x.name.toLowerCase() === name);
    return (s && itemAct(s)) || null;
  };
  // a slot from the DM's books (or his edit of an SRD spell) that came with its row, put on spellInfo()'s result
  out.apply = (info, s, fixedArea) => {
    const r = s && s.for ? rulesOf(s) : null;
    if (r) applySpellSlot(info, { rules: r }, { fixedArea });
  };
  // a feature the sheet names gets its slot's range, DC, uses (the sheet's own counter wins) and attack
  out.feat = (s, c, t) => {
    const f = featureBits(s, c);
    if (t.cost) delete f.cost;
    Object.assign(t, f);
    if (f.hit !== undefined) t.r.push(['To hit', (f.hit >= 0 ? '+' : '') + f.hit], ['Damage', f.dmg || '—']);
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

/**
 * what a book feature's slot gives the bar: its range, a fixed DC or the ability its DC uses (8 +
 * proficiency + that modifier), its uses ("1 channel divinity", "2 ki", "prof / long rest": a counter of its own, 'us' or
 * 'ul' + a hash of its id, back on a short or long rest) and, for roll.attack m / r, a weapon-style attack: proficiency + roll.ab
 * (else STR, DEX for r) to hit, its hit damage + that modifier. Here (not rules/actions.js) so it stays out of a player's
 * first download: the bar reaches it through the slot set (`set.feat`), the + catalogue imports it.
 */
export function featureBits(s, c) {
  const R = s.roll || {};
  const ab = (k) => mod((c && c.ab && c.ab[k]) || 10);
  const out = {};
  if (s.range && s.range.ft) out.rng = s.range.ft;
  if (R.dc) out.dc = R.dc;
  if (s.dcAb) out.dcAb = s.dcAb;
  if (s.anim && s.anim.use) out.anim = s.anim; // its own animation
  const cost = String(s.cost || '');
  const n = +((/(\d+)/.exec(cost) || [0, 1])[1]);
  const per = /^(\d+|prof|str|dex|con|int|wis|cha)\s*\/\s*(short|long)/i.exec(cost);
  if (/channel divinity/i.test(cost)) out.cost = { cd: 1 };
  else if (/\bki\b/i.test(cost)) out.cost = { ki: n };
  else if (/sorcery/i.test(cost)) out.cost = { sp: n };
  else if (/superiority/i.test(cost)) out.cost = { sup: 1 };
  else if (per) {
    const k = per[1].toLowerCase();
    const id = (per[2].toLowerCase() === 'short' ? 'us' : 'ul') + [...String(s.id)].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7).toString(36).slice(-6); // a counter id the sheet keeps (8 letters at most)
    out.cost = { [id]: 1 };
    out.uses = { id, max: k === 'prof' ? (c && c.prof) || 2 : /\d/.test(k) ? +k : Math.max(1, ab(k)) };
  }
  if (c && /^[mr]$/.test(R.attack || '')) {
    const m = ab(R.ab || (R.attack === 'r' ? 'dex' : 'str'));
    const d = list(s.hit).find((b) => b.b === 'damage') || {};
    const b = (d.bonus || 0) + (R.nomod ? 0 : m);
    Object.assign(out, { k: 'atk', aim: 'foe', rng: out.rng || 5, ranged: R.attack === 'r', hit: (c.prof || 2) + m, dmg: `${d.dice || ''}${b ? (b > 0 ? '+' : '') + b : ''} ${d.type || ''}`.trim(), spellAtk: 0, info: null, atk: 0 });
  }
  return out;
}
const list = (v) => (Array.isArray(v) ? v : []);
