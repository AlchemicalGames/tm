// The small part of rules/slots.js the always-loaded bar code needs (ids, the rule lists and putting a slot's
// rules on what the bar built), kept apart so the effect-block code loads only with the slot files. Pure functions.

/** A slot id from a name: "Hunter's Mark" → "hunters-mark". */
export const slug = (n) => String(n || '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const spellId = (n) => 'spell.' + slug(n);
/** A monster action's slot id: "goblin/m:Scimitar". */
export const monsterSlotId = (m, t) => slug(m && m.n) + '/' + t.id;

/** The spell rules a slot holds (what the SRD text says, for any caster). */
export const SPELL_RULES = ['lvl', 'time', 'range', 'dur', 'conc', 'rng', 'save', 'atk', 'dmg', 'heal', 'temp', 'cond', 'up', 'scale', 'half', 'buff', 'onHit', 'smite', 'marks', 'pick', 'rand', 'sub', 'land', 'again', 'later', 'willing', 'foes', 'sure', 'leap', 'critOn', 'critX', 'cdur', 'ctill', 'also', 'rep', 'tele', 'ends', 'back', 'under', 'pool', 'gate', 'wakes', 'buffAt', 'counters', 'multi'];
/** …and its area and aim, which the table's presets and the DM's book rows replace. */
export const SPELL_AREA = ['area', 'aim'];
/** What only a slot says about an area: it goes round corners, the caster picks who, only these kinds. */
const AREA_MORE = ['spreads', 'pick', 'of'];
/** A monster action's rules. */
export const MONSTER_RULES = ['hit', 'dmg', 'parts', 'rider', 'area', 'aim', 'rng', 'lng', 'ranged', 'alts', 'save', 'dc', 'on', 'critX', 'notes', 'refs', 'rays', 'picks', 'drain', 'info', 'parry', 'heal', 'ends', 'vanish'];

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const copy = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

/** Put a spell slot's rules onto spellInfo()'s result. `fixedArea`: a preset or book row decides the area. */
export function applySpellSlot(info, slot, { fixedArea = false } = {}) {
  // a slot file holds only SPELL_RULES and SPELL_AREA, so every rule it has is applied
  let changed = false;
  const more = fixedArea && info.area && slot && slot.rules && slot.rules.area;
  if (more) for (const k of AREA_MORE) if (k in more && info.area[k] !== more[k]) {
    info.area = { ...info.area, [k]: more[k] }; // a preset knows its shape, not this
    changed = true;
  }
  for (const [k, v] of Object.entries((slot && slot.rules) || {}))
    if (!(fixedArea && SPELL_AREA.includes(k)) && !same(info[k], v)) {
      info[k] = copy(v);
      changed = true;
    }
  return changed;
}

/** Put a monster slot's rules onto a monster slot the bar built. Returns whether anything changed. */
export function applyMonsterSlot(t, slot) {
  const R = (slot && slot.rules) || {};
  let changed = false;
  if (slot && slot.icon) t.ic = slot.icon; // the file's icon (icons-more.js, once loaded)
  for (const k of MONSTER_RULES)
    if (k in R && !same(t[k], R[k])) {
      if (R[k] === null && t[k] === undefined) continue;
      t[k] = copy(R[k]);
      changed = true;
    }
  if (changed && t.k === 'atk' && t.hit !== null && t.hit !== undefined) {
    const extra = (t.r || []).slice(2);
    t.r = [['To hit', (t.hit >= 0 ? '+' : '') + t.hit], ['Damage', t.dmg || '—'], ...extra];
  }
  return changed;
}
