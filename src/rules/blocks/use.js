// What the bar takes from weapon, item and pool blocks (tm1.12.0-plan.md): a sheet's weapon row matched to
// its SRD weapon slot by name (its properties, range, reach, ammunition and choices; the sheet's to-hit and damage
// win), a weapon's numbers worked out when there is no sheet row (added by hand, the Lab, unarmed, improvised), a
// resource block's pool, reaction triggers, and the items a character carries. Loads with the slot files, never in a
// player's first download. Pure functions; rules help, the DM decides.
import { mod } from '../../core/ability.js';
import { iconsFor } from '../attack-icon.js';
import { CLS } from './cls.js';

const list = (v) => (Array.isArray(v) ? v : []);
const blocks = (s) => [...list(s && s.hit), ...list(s && s.always)];
// plural to singular, loosely: "Torches" → torch, "Pouches" → pouch, "Arrows" → arrow (never "Handaxes" → handax)
const one = (w) => (w.length > 4 && /(ch|sh|ss)es$/.test(w) ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);
const words = (n) => String(n || '').toLowerCase().replace(/\+\s*\d/g, ' ').replace(/[^a-z ]+/g, ' ').split(/\s+/).filter(Boolean).map(one);
// the numbers that tell items apart: "+2", "5th" (never "(20)" or "50 feet")
const marks = (n) => [...String(n || '').matchAll(/\+\s*(\d)\b(?!d)|\b(\d)(?:st|nd|rd|th)\b/gi)].map((m) => (m[1] ? '+' + m[1] : m[2]));
/** "+1" in a name ("Longsword +1", "+2 Shield") → 1. */
export const magicOf = (n) => +((/\+\s*(\d)\b(?!d)/.exec(String(n || '')) || [])[1] || 0);

/**
 * The slot a name means among these slots of one `for` (weapon, item): every word of the slot's name (or `match`) is in
 * it and none of its `not` words (the Hammer item never takes a Light Hammer); the longest wins. A slot for another number
 * ("+2", "5th level") than the name's is never it; between equals, the one with the name's own number, then one without any.
 */
export function matchSlot(slots, name, kind = 'weapon') {
  const have = new Set(words(name));
  const nums = marks(name);
  let best = null;
  let n = 0;
  let fit = -1;
  for (const s of slots) {
    if (!s || s.for !== kind) continue;
    if (s.not && words(s.not).some((x) => have.has(x))) continue;
    const w = words((s.match || s.name));
    if (!w.length || w.length < n || !w.every((x) => have.has(x))) continue;
    const own = marks(s.name);
    const same = own.some((x) => nums.includes(x));
    if (own.length && nums.length && !same) continue;
    const f = same ? 2 : own.length ? 0 : 1;
    if (w.length > n || f > fit) (best = s), (n = w.length), (fit = f);
  }
  return best;
}

/** A slot's attack block (a weapon, unarmed strike, an improvised weapon, a flask). */
export const attackOf = (s) => blocks(s).find((b) => b && b.b === 'attack') || null;
/** What a hit with this slot does besides its damage (Alchemist's Fire burns, a Net restrains): the DM table carries it out. */
export const hitEffects = (s) => list(s && s.hit).filter((b) => b && ['condition', 'ongoing', 'forcedMove', 'buff'].includes(b.b));
/** A weapon slot's magic bonus: its name's "+N", else its own (Defender is +3 without saying so). */
export const slotMagic = (s, name = '') => magicOf(name) || +((attackOf(s) || {}).magic || 0);
/**
 * Whether using this item uses it up: only a consumable does. The Armoury's type decides, also for a basic item slot that
 * an Armoury entry builds on (`ref`: Chalk is a consumable, a Healer's Kit isn't); without one, the slot's own tag.
 */
export function isConsumable(s, slots = []) {
  let type = s && s.type;
  if (!type) for (const x of slots) if (x && x.ref === s.id && x.type) { type = x.type; break; }
  return type ? type === 'consumable' : blocks(s).some((b) => b && b.b === 'resource' && !!b.item);
}
const toggles = (s) => list(s && s.always).filter((b) => b && b.b === 'toggle').map((b) => ({ label: b.label || 'Choice', ...(b.hit ? { hit: b.hit } : {}), ...(b.dice ? { dice: b.dice } : {}), ...(b.bonus ? { bonus: b.bonus } : {}), ...(b.thrown ? { thrown: 1 } : {}) }));

/**
 * What a weapon slot gives the bar's weapon (built from a sheet row): { wid, props, light, ranged, rng, lng, ammo,
 * tog, ic, anim, magic }. The sheet's to-hit and damage stay (they hold what the app can't see).
 */
export function weaponBits(s, name = '') {
  const a = attackOf(s) || {};
  const props = String(a.props || '');
  const thrown = /\bthrown\b/.test(props);
  const ranged = a.kind === 'ranged'; // a Dart or a Net too: thrown is the only way it is used
  const out = { wid: s.id, props, light: /\blight\b/.test(props), ranged, rng: ranged || thrown ? a.rng || 5 : a.reach || 5, lng: ranged || thrown ? a.lng || 0 : 0, ic: s.icon };
  if (a.ammo) out.ammo = a.ammo;
  if (a.crit) out.critOn = a.crit;
  if (s.rarity) out.mg = 1; // an Armoury weapon with a rarity is a magic one, also without a +N
  const tg = toggles(s);
  if (tg.length) out.tog = tg;
  // a rider on the slot's own hit (more dice of another type, a push): rolled after the weapon's damage
  const rd = blocks(s).find((b) => b && b.b === 'rider' && b.when !== 'before the roll');
  if (rd) {
    const dice = [];
    for (const [, n, d] of String(rd.dice || '').matchAll(/(\d*)d(\d+)/g)) for (let i = 0; i < (+n || 1); i++) dice.push(+d);
    out.hitx = { n: s.name, dice, type: rd.type || '', push: rd.push || 0, ...(rd.save ? { save: rd.save, dc: rd.dc || 0, cond: rd.cond || '' } : {}) };
  }
  if (s.anim && s.anim.use) out.anim = s.anim;
  const on = hitEffects(s);
  if (on.length) out.on = on;
  const m = slotMagic(s, name);
  if (m) out.magic = m;
  return out;
}

const modOf = (c, k) => mod((c && c.ab && c.ab[k]) || 10);
const sidesIn = (v) => [...String(v || '').matchAll(/(\d*)d(\d+)/g)].flatMap(([, n, d]) => Array(+n || 1).fill(+d));
const sign = (v) => (v ? (v > 0 ? '+' : '') + v : '');
/** A weapon's to-hit and damage worked out (no sheet row): { hit, dmg, dice: [sides] }. `magic`: +1, +2, +3. */
export function weaponAttack(s, c, magic = 0) {
  const a = attackOf(s) || {};
  const str = modOf(c, 'str');
  const dex = modOf(c, 'dex');
  const own = a.ab === 'finesse' ? Math.max(str, dex) : a.ab === 'dex' || (a.kind === 'ranged' && !a.ab) ? dex : a.ab === 'spell' ? 0 : str;
  // a feature that swings a weapon with another ability (one held in one hand; the sheet's own rows have it already)
  const other = s.for === 'weapon' && !/two-handed/.test(String(a.props || '')) && c && CLS.read && CLS.read.weaponAb ? CLS.read.weaponAb(c) : '';
  const m = other ? Math.max(own, modOf(c, other)) : own;
  if (a.hit !== undefined) return { hit: a.hit, dmg: `${a.dice || ''}${sign(a.bonus)} ${a.type || ''}`.trim(), dice: sidesIn(a.dice) }; // the item's own (the Ring of the Ram's +7)
  const prof = a.noprof ? 0 : (c && c.prof) || 2;
  const dice = String(a.dice || '');
  const b = (a.bonus || 0) + m + magic;
  const dmg = dice ? `${dice}${sign(b)} ${a.type || ''}`.trim() : a.bonus ? `${Math.max(1, b)} ${a.type || ''}`.trim() : ''; // a flask: no damage of its own
  return { hit: prof + m + magic, dmg, dice: sidesIn(dice) };
}

/** A whole bar slot for a weapon or an attack slot with no sheet row (the + catalogue, the Lab, unarmed strike). */
export function weaponSlotOf(s, c, name = '') {
  const magic = slotMagic(s, name);
  const { hit, dmg, dice } = weaponAttack(s, c, magic);
  const b = weaponBits(s, name);
  return {
    id: '+:' + s.id, ...iconsFor(name || s.name, b.ranged, s.icon), k: 'atk', n: name || s.name, m: s.does || '',
    r: [['To hit', sign(hit) || '+0'], ['Damage', dmg], ...(b.props ? [['Properties', b.props]] : [])],
    aim: 'foe', hit, dmg, atk: 1, dice, ...b, tab: 'a',
  };
}

/**
 * A resource block's pool for this character: { id, max, per } or null. `max`: a number, "prof", an ability ("cha":
 * its modifier, at least 1), "level", or by level "2@1,3@3,4@6" (the last step at or under the level).
 */
export function poolOf(b, c, lvl = (c && c.lvl) || 1) {
  if (!b || b.b !== 'resource' || !b.max) return null;
  const v = String(b.max).toLowerCase().trim();
  let max = 0;
  if (/^\d+$/.test(v)) max = +v;
  else if (v === 'prof') max = (c && c.prof) || 2;
  else if (v === 'level') max = lvl;
  else if (/^(str|dex|con|int|wis|cha)$/.test(v)) max = Math.max(1, modOf(c, v));
  else for (const [, n, at] of v.matchAll(/(\d+)\s*@\s*(\d+)/g)) if (lvl >= +at) max = +n;
  return { id: String(b.res || 'pool').slice(0, 12), max, per: b.per || '' };
}

/** The slots among these whose trigger block waits for this event ('leaves reach', 'hit', 'missed'…). */
export const triggered = (slots, event) => list(slots).filter((s) => blocks(s).some((b) => b && b.b === 'trigger' && b.on === event));

/**
 * The items a character carries that match item slots: [{ s: the slot, n: the sheet's name, q: how many are left }].
 * `used`: the sheet state's count of each used up (sh.iu, by slot id).
 */
export function carried(slots, gear, used = {}) {
  const out = [];
  for (const g of list(gear)) {
    const s = matchSlot(slots, g.n, 'item');
    if (!s) continue;
    const have = out.find((x) => x.s === s);
    const q = Math.max(0, (+g.q || 1) * (s.per || 1));
    if (have) have.q += q;
    else out.push({ s, n: g.n, q });
  }
  for (const x of out) x.q = Math.max(0, x.q - ((used && used[x.s.id]) || 0));
  return out;
}
/** Ammunition left for a weapon: the carried item whose name has its ammo word (arrows, bolts…), or null. */
export function ammoLeft(gear, ammo, used = {}) {
  if (!ammo) return null;
  const w = words(ammo)[0];
  const rows = list(gear).filter((g) => words(g.n).includes(w));
  if (!rows.length) return null;
  const n = rows.reduce((s, g) => s + (+g.q || 1) * (/\(\s*(\d+)\s*\)/.exec(g.n) ? +/\(\s*(\d+)\s*\)/.exec(g.n)[1] : 1), 0);
  return Math.max(0, n - ((used && used['ammo.' + w]) || 0));
}
