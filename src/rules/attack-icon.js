// @ts-check
// An attack's icon from its name. A body part (claws, bite, horns…) never shows a sword; a weapon shows its
// own kind (dagger, axe, mace…). Used by the character's weapons (actions.js), monsters' attacks (monsters.js), the
// + catalogue's weapons (blocks/use.js), the Items tab and the Armoury. Pure: icon keys only, no drawings.

/** @type {[RegExp, string][]} */
const NATURAL = [
  [/\b(claws?|talons?)\b/i, 'claw'],
  [/\b(bite|jaws|fangs?|beak|peck)\b/i, 'bite'],
  [/\b(horns?|gore|tusks?|antlers?|ram)\b/i, 'horn'],
  [/\btail\b/i, 'tail'],
  [/\btentacles?\b/i, 'tentacle'],
  [/\b(sting|stinger)\b/i, 'sting'],
  [/\b(slam|hoof|hooves|kick|headbutt|stomp|trample)\b/i, 'slam'],
  [/\b(unarmed|fists?|punch)\b/i, 'fist'],
];
/** A body-part attack's icon ('claw', 'bite'…), or '' for anything else.
 * @param {string} name
 */
export function naturalIcon(name) {
  const n = String(name || '');
  for (const [re, k] of NATURAL) if (re.test(n)) return k;
  return '';
}

/** @type {[RegExp, string][]} */
const WEAPON = [
  [/crossbow|\bbolts?\b/i, 'crossbow'],
  [/\bbow\b|longbow|shortbow/i, 'bow'],
  [/sickle/i, 'sickle'],
  [/dagger|knife/i, 'dagger'],
  [/battle ?axe|greataxe/i, 'battleaxe'],
  [/handaxe|\baxe\b/i, 'axe'],
  [/\bmace\b|morningstar|flail/i, 'mace'],
  [/hammer|maul|\bclub\b|greatclub/i, 'hammer'],
  [/glaive|halberd|\bpike\b|polearm/i, 'polearm'],
  [/trident/i, 'trident'],
  [/spear|javelin|lance/i, 'spear'],
  [/staff/i, 'staff'],
  [/\bsling\b/i, 'sling'],
  [/\bwhip\b/i, 'whip'],
];
/** A weapon's icon from its name ('sword' when nothing else fits).
 * @param {string} name
 */
export function weaponIcon(name) {
  const n = String(name || '');
  for (const [re, k] of WEAPON) if (re.test(n)) return k;
  return 'sword';
}
/** An attack's icon: a body part first, then the weapon's kind.
 * @param {string} name
 */
export const attackIcon = (name) => naturalIcon(name) || weaponIcon(name);
/** The icon to show until the late icon set loads (icons.js has only these): fist, bite (any other body part), bow, sword. @param {string} k */
export const baseIcon = (k) => (k === 'bite' || k === 'fist' || k === 'bow' || k === 'sword' ? k : ['claw', 'horn', 'tail', 'tentacle', 'sting', 'slam'].includes(k) ? 'bite' : k === 'crossbow' ? 'bow' : 'sword');
/**
 * An attack slot's icon fields: `i` from the first icon set (shown at once), `ic` the better one from the late set
 * when there is one. `own` is a slot file's own icon, which wins. Ranged weapons keep the bow (or crossbow).
 * @param {string} name
 * @param {boolean} [ranged]
 * @param {string} [own]
 */
export function iconsFor(name, ranged = false, own = '') {
  const k = naturalIcon(name) || (ranged ? (/crossbow/i.test(String(name)) ? 'crossbow' : 'bow') : weaponIcon(name));
  const i = baseIcon(k);
  const ic = own || (k !== i ? k : '');
  return ic ? { ic, i } : { i };
}
