// What a class or book feature does when it is used, as the table works it out: its attack, or the save it asks for with
// everything that follows (damage, conditions, repeats, pushes, lasting effects). The rules are the same ones a spell's
// blocks give (blocks/read.js), so the bar's aiming, the DM's save panel and the areas carry a feature out as they do a
// spell. Loads with the class reader (class-read.js), never in a first download. Pure functions.
import { mod } from './character.js';
import { rulesOf } from './blocks/read.js';
import { diceList, diceText } from './blocks/dice.js';
import { featureBits } from './slots.js';
import { atLevel } from './class-level.js';

const list = (v) => (Array.isArray(v) ? v : []);
const abOf = (c, k) => mod((c && c.ab && c.ab[k]) || 10);
/** A value a block takes from its slot's scale ("@die"), or by the class's level ("1@3,2@10"). */
const at = (v, s, L) => (String(v ?? '').startsWith('@') ? +atLevel((s.scale || {})[String(v).slice(1)], L) || 0 : +atLevel(v, L) || 0);

/** A damage block with its dice, die size and bonus worked out for this character: what is left is plain dice. */
export function scaledBlock(b, s, L, c) {
  if (!b || typeof b !== 'object') return b;
  if (Array.isArray(b.fail)) return { ...b, fail: b.fail.map((x) => scaledBlock(x, s, L, c)) };
  if (b.b !== 'damage' && b.b !== 'ongoing') return b;
  const { n, die, lvl, ab, prof, ...plain } = b;
  let dice = diceList(b.dice) || [];
  if (die) dice = dice.map(() => at(die, s, L) || 4);
  if (n) dice = Array(at(n, s, L)).fill(dice).flat();
  const bonus = (b.bonus || 0) + (lvl ? L * lvl : 0) + (ab ? abOf(c, ab) : 0) + (prof ? (c && c.prof) || 2 : 0);
  return { ...plain, dice: diceText(dice), bonus };
}
const scaledSlot = (s, L, c) => ({ ...s, ...Object.fromEntries(['hit', 'fail', 'save', 'always'].filter((k) => s[k]).map((k) => [k, s[k].map((b) => scaledBlock(b, s, L, c))])) });

// what the bar itself does with an always block (class-read.js barOf): not the DM table's
const BARS = ['buff', 'heal', 'tempHP', 'resource', 'trigger', 'note', 'choose', 'invoke', 'grant', 'damageReduce', 'end', 'attack', 'toggle', 'reroll', 'crit'];
/** Does this feature ask creatures for a save (Turn Undead, with its own list of creatures, has its own way)? */
export const asksSave = (s) => !!(s.roll && s.roll.save && !s.only && (s.aim === 'foe' || (s.aim === 'area' && s.area)));
/** Is it an attack roll of its own? */
export const attacks = (s) => /^[mr]$/.test((s.roll && s.roll.attack) || '');

/** The rules of a feature with a save or something beside its attack's damage (a spell's fields), or null. */
function featureInfo(z) {
  const R = /** @type {any} */ (rulesOf({ ...z, for: 'spell', save: [], always: list(z.always).filter((b) => !BARS.includes(b.b)) }));
  delete R.smite; // riders have their own way (class-read.js rideOf)
  delete R.onHit;
  const saved = list(z.save).filter((b) => b.b === 'damage').map((b) => ({ dice: diceList(b.dice) || [], bonus: b.bonus || 0, type: b.type || '' }));
  return { ...R, n: z.name, lvl: 0, heal: null, temp: null, up: null, scale: '', dur: '', conc: false, feat: 1, ...(z.by ? { by: z.by } : {}),
    ...(saved.length ? { saved } : {}), // damage on a success only (Quivering Palm)
    ...(list(z.fail).some((b) => b.b === 'kill' && !b.below && !b.pool) ? { kill: 1 } : {}),
    ...(z.roll && z.roll.side ? { side: z.roll.side } : {}) }; // 'foes': creatures of your choice, or hostile ones
}

/** What to add to a feature's bar slot: its attack, or its save with its area and target. */
export function featureActs(s, L, c) {
  if (!asksSave(s) && !attacks(s)) return null;
  const z = scaledSlot(s, L, c);
  const info = featureInfo(z);
  if (attacks(s)) {
    const { rng, ranged, hit, dmg } = featureBits(z, c);
    const extra = info.cond || info.marks || info.land || info.sub;
    const R = s.roll;
    return { k: R.spell ? 'abil' : 'atk', aim: 'foe', rng, ranged, hit, dmg, info: extra ? { ...info, dmg: null } : null, atk: R.weapon ? 1 : 0,
      dice: (diceList((list(z.hit).find((b) => b.b === 'damage') || {}).dice) || []), r: [['To hit', (hit >= 0 ? '+' : '') + hit], ['Damage', dmg]],
      ...(R.spell ? { magic: 1 } : {}), ...(R.props ? { props: R.props } : {}), ...(extra ? { casts: 1 } : {}) };
  }
  return { info, aim: s.aim, rng: info.rng || (s.aim === 'foe' ? 5 : 0), ...(s.area ? { area: s.area } : {}) };
}
