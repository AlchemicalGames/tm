// What a character's features do to their own spells (spellMod and pierce blocks): half damage from a cantrip that was saved
// against, an ability's modifier on a school's damage, their own side left out of an area, a damage type nothing resists.
// Pure functions over the features the class reader found (class-read.js featuresOf); it loads with it.

const list = (v) => (Array.isArray(v) ? v : []);
const blocks = (features, kind) => features.flatMap(({ s }) => list(s.always).filter((b) => b && b.b === kind).map((b) => ({ ...b, name: s.name })));
const ofSchool = (b, school) => !b.school || b.school === String(school || '').toLowerCase();
const TYPE = /\b(acid|cold|fire|lightning|thunder|poison|necrotic|radiant|force|psychic)\b/i;

/** The feature that keeps half a cantrip's damage after a successful save, or ''. */
const half = (features) => (blocks(features, 'spellMod').find((b) => b.half) || { name: '' }).name;
/** The abilities whose modifier goes on one damage roll of a spell of this school: [{ n, ab }]. */
const plus = (features, school) => blocks(features, 'spellMod').filter((b) => b.ab && ofSchool(b, school)).map((b) => ({ n: b.name, ab: b.ab }));
/** How many of the caster's own side a spell of this school leaves out, cast at this level: { n: the feature, count } or null. */
function spares(features, school, slot) {
  const b = blocks(features, 'spellMod').find((x) => x.spare && ofSchool(x, school));
  return b ? { n: b.name, count: 1 + (slot || 0) } : null;
}
/** The damage types their spells do whatever resists them: [{ n, type, min }]. A `?` is the type written after the feature's name on the sheet
 *  ("Elemental Adept (Fire)"), one for each time it is there; no type written, nothing. */
function pierces(features, sheet) {
  return blocks(features, 'pierce').flatMap((b) => {
    if (b.type && b.type !== '?') return [{ n: b.name, type: b.type, min: b.min || 0 }];
    const parts = String(sheet || '').toLowerCase().split(b.name.toLowerCase()).slice(1);
    // the type chosen comes before the feat's own words, which can name all of them
    const types = parts.map((p) => TYPE.exec(p.slice(0, 40))).filter(Boolean).map((m) => m[1]);
    return [...new Set(types)].map((type) => ({ n: b.name, type, min: b.min || 0 }));
  });
}
export const SPELL_MODS = { half, plus, spares, pierces };
