// Gear — what a character carries and has on, and the Armour Class that follows from it. The armour
// table is the SRD 5.1 one (base AC, Dexterity cap, Strength needed, stealth disadvantage). Pure functions.
//
// D&D Beyond's AC can include things the app can't see (a Defense fighting style, a magic ring, Mage Armor). The first
// time, the app picks the equipped set that matches the sheet's AC, and keeps any difference as "other bonuses" for that
// state (armour on or off), so its numbers agree with D&D Beyond to start with.
import { mod, classLevel } from './character.js';
import { closest, known } from './item-name.js';

/** SRD armour: [name pattern, kind, base AC, Dex cap (99 = none), Strength needed, stealth disadvantage]. */
export const ARMOUR = [
  [/\bpadded\b/i, 'light', 11, 99, 0, 1], [/\bstudded leather\b/i, 'light', 12, 99, 0, 0], [/\bleather\b(?! (?:armou?r )?(?:boots|gloves))/i, 'light', 11, 99, 0, 0],
  [/\bhide\b/i, 'medium', 12, 2, 0, 0], [/\bchain shirt\b/i, 'medium', 13, 2, 0, 0], [/\bscale mail\b/i, 'medium', 14, 2, 0, 1],
  [/\bbreastplate\b/i, 'medium', 14, 2, 0, 0], [/\bhalf plate\b/i, 'medium', 15, 2, 0, 1],
  [/\bring mail\b/i, 'heavy', 14, 0, 0, 1], [/\bchain mail\b/i, 'heavy', 16, 0, 13, 1], [/\bsplint\b/i, 'heavy', 17, 0, 15, 1], [/\bplate\b/i, 'heavy', 18, 0, 15, 1],
];
/** The slot icon for armour of a weight ('light' | 'medium' | 'heavy'; unknown stays the plain light-armour icon). */
export const armourIcon = (kind) => (kind === 'medium' || kind === 'heavy' ? 'armour-' + kind : 'armour');
const SHIELD = /\bshield\b/i;
const WEAPON = /\b(club|dagger|greatclub|handaxe|javelin|light hammer|mace|quarterstaff|sickle|spear|crossbow|dart|shortbow|sling|battleaxe|flail|glaive|greataxe|greatsword|halberd|lance|longsword|maul|morningstar|pike|rapier|scimitar|shortsword|trident|war pick|warhammer|whip|blowgun|longbow|net|staff|sword|axe|bow|hammer)\b/i;

// What the Armoury says each thing is (rules/armoury.js gearTable): [{ n, match, kind, a, bonus, magic }]. It is asked first, so
// "Mithral Plate" gets its own numbers, a Flame Tongue is a weapon and a Staff of Healing isn't
let ARMOURY = [];
const KINDS = new Map(); // each name's answer: the bar asks for every item at every draw
export function setArmouryGear(rows) {
  KINDS.clear();
  ARMOURY = (Array.isArray(rows) ? rows : []).filter((r) => r && r.n).map((r) => known(r, { name: r.n, match: r.match, magic: r.magic, strict: r.kind === 'armour' || r.kind === 'shield' }));
}
function armouryKind(n) {
  const r = closest(ARMOURY, n);
  if (!r || r.kind === 'plain') return null; // plain armour: the table above has it
  if (r.kind === 'weapon' || r.kind === 'item') return { kind: r.kind };
  return r.kind === 'shield' ? { kind: 'shield', bonus: r.bonus || 2, arm: r.id } : { kind: 'armour', a: r.a, bonus: r.bonus || 0, arm: r.id };
}

/** What an item is: { kind: 'armour' | 'shield' | 'weapon' | 'item', a: the armour row } */
export function itemKind(name) {
  const n = String(name || '');
  if (KINDS.size > 2000) KINDS.clear();
  return KINDS.get(n) || KINDS.set(n, readKind(n)).get(n);
}
function readKind(n) {
  const own = armouryKind(n);
  if (own) return own;
  if (SHIELD.test(n) && !/shield (?:spell|of)\b/i.test(n)) return { kind: 'shield', bonus: 2 + magic(n) };
  // "Crossbow Bolts", "Arrows": ammunition, not a weapon to equip
  if (/\b(bolts?|arrows?|bullets?|needles?)\b/i.test(n) && !/\bbow\b(?! bolts?)/i.test(n.replace(/crossbow bolts?/i, ''))) return { kind: 'item' };
  for (const a of ARMOUR) if (a[0].test(n) && !/\b(armou?r of|cloak|ring(?! mail)|boots|gloves|bracers)\b/i.test(n)) return { kind: 'armour', a, bonus: magic(n) };
  if (WEAPON.test(n) || /\bLS\b/.test(n)) return { kind: 'weapon' };
  return { kind: 'item' };
}
const magic = (n) => +((/\+(\d)\b(?!d)/.exec(n) || [])[1] || 0);

/** The character's items: their PDF gear, then any added by hand (sheet state `gx`): [{ n, q, kind, a, bonus, i }]. */
export function itemsOf(c, sh) {
  const base = (c && Array.isArray(c.gear) ? c.gear : []).map((g) => ({ n: g.n, q: g.q || 1 }));
  const extra = (sh && Array.isArray(sh.gx) ? sh.gx : []).map((n) => ({ n, q: 1, added: 1 }));
  return [...base, ...extra].map((g, i) => ({ ...g, ...itemKind(g.n), i }));
}

/** AC from an equipped set (indexes into itemsOf), with no "other bonuses": { ac, armour, shield, how }. */
export function acFrom(c, items, eq) {
  const on = new Set(eq);
  const dex = mod((c.ab && c.ab.dex) || 10);
  const worn = items.filter((g) => on.has(g.i));
  const armour = worn.filter((g) => g.kind === 'armour').sort((a, b) => b.a[2] + b.bonus - a.a[2] - a.bonus)[0] || null;
  const shield = worn.filter((g) => g.kind === 'shield').sort((a, b) => b.bonus - a.bonus)[0] || null;
  let ac;
  let how;
  if (armour) {
    ac = armour.a[2] + armour.bonus + (armour.a[3] ? Math.min(armour.a[3], dex) : 0); // (heavy armour: a bad Dexterity doesn't count either)
    how = armour.n;
    if (/fighting style:?\s*defen[cs]e|\* defen[cs]e\b|\| defen[cs]e\b/i.test(c.feats || '')) {
      ac += 1;
      how += ' + Defense';
    }
  } else {
    // unarmoured: 10 + Dex, or Unarmored Defense (barbarian: + Con, shield allowed; monk: + Wis, no shield)
    const barb = classLevel(c, 'barbarian') > 0;
    const monk = classLevel(c, 'monk') > 0;
    const con = mod((c.ab && c.ab.con) || 10);
    const wis = mod((c.ab && c.ab.wis) || 10);
    const options = [[10 + dex, 'No armour']];
    if (barb) options.push([10 + dex + con, 'Unarmored Defense (barbarian)']);
    if (monk && !shield) options.push([10 + dex + wis, 'Unarmored Defense (monk)']);
    [ac, how] = options.sort((a, b) => b[0] - a[0])[0];
  }
  if (shield) {
    ac += shield.bonus;
    how += ' + shield';
  }
  return { ac, armour, shield, how, dex };
}

/** The set equipped when the player hasn't chosen one: every weapon, plus the armour/shield set that best matches the
 *  sheet's AC (exactly if it can; otherwise the best armour and a shield). What was added at the table is only carried
 *  until it is put on: the sheet's AC knows nothing of it. */
export function startSet(c, items) {
  const armours = items.filter((g) => g.kind === 'armour' && !g.added);
  const shields = items.filter((g) => g.kind === 'shield' && !g.added);
  const weapons = items.filter((g) => g.kind === 'weapon').map((g) => g.i);
  const tries = [];
  for (const a of [null, ...armours]) for (const s of [null, ...shields]) tries.push([a, s]);
  const want = Number.isFinite(c.ac) ? c.ac : null;
  let best = null;
  for (const [a, s] of tries) {
    const eq = [a, s].filter(Boolean).map((g) => g.i);
    const r = acFrom(c, items, eq);
    const score = want === null ? r.ac : -Math.abs(r.ac - want) * 100 + (a ? 2 : 0) + (s ? 1 : 0) - (r.ac > want ? 50 : 0);
    if (!best || score > best.score) best = { eq, score, ac: r.ac };
  }
  return [...new Set([...(best ? best.eq : []), ...weapons])];
}

/**
 * The AC now: { ac, base (AC with everything the sheet started with), other (the "other bonuses" counted now), armour,
 * shield, how, slow (heavy armour without the Strength: −10 ft), stealth (disadvantage), lower (lower than the start) }.
 */
/**
 * The AC now. `mageArmor` (the creature has Mage Armor on): while no armour is worn its base AC is
 * 13 + DEX (a shield still adds; never lower than what it had without the spell).
 */
export function acNow(c, sh, mageArmor = false) {
  const r = acBase(c, sh);
  if (!mageArmor || r.armour) return r;
  const dex = mod((c && c.ab && c.ab.dex) || 10);
  const ma = 13 + dex + (r.shield ? 2 : 0);
  if (ma <= r.ac) return r;
  return { ...r, ac: ma, lower: false, how: `Mage Armor 13 ${dex < 0 ? '−' : '+'} ${Math.abs(dex)}${r.shield ? ' + 2 shield' : ''}`, mage: true };
}
function acBase(c, sh) {
  const items = itemsOf(c, sh);
  const first = startSet(c, items);
  const eq = sh && Array.isArray(sh.eq) ? sh.eq : first;
  const start = acFrom(c, items, first);
  const now = acFrom(c, items, eq);
  // the difference between the sheet's AC and what the app worked out, kept for the same state (armour on or off)
  const diff = Number.isFinite(c.ac) ? c.ac - start.ac : 0;
  const other = !!now.armour === !!start.armour ? diff : 0;
  const ac = now.ac + other;
  const strength = (c.ab && c.ab.str) || 10;
  const mithral = !!now.armour && /\bmithral\b/i.test(now.armour.n); // light enough for anyone, and quiet
  return {
    ac, base: start.ac + diff, other, armour: now.armour ? now.armour.n : '', shield: !!now.shield, sb: now.shield ? now.shield.bonus : 0, dex: now.dex, how: now.how + (other ? ` ${other > 0 ? '+' : '−'} ${Math.abs(other)} other` : ''),
    slow: !!(now.armour && !mithral && now.armour.a[4] && strength < now.armour.a[4]), stealth: !!(now.armour && !mithral && now.armour.a[5]), heavy: !!(now.armour && now.armour.a[1] === 'heavy'),
    lower: ac < start.ac + diff, eq,
  };
}

/** The names of weapons that are carried but not equipped, as the sheet's attacks and the items call them: dimmed on the bar (still usable). */
export function unequippedWeapons(c, sh) {
  const items = itemsOf(c, sh).filter((g) => g.kind === 'weapon');
  const eq = new Set(sh && Array.isArray(sh.eq) ? sh.eq : startSet(c, itemsOf(c, sh)));
  const off = new Set();
  for (const n of [...((c && c.atk) || []).map((w) => w.n), ...items.map((g) => g.n)]) {
    const mine = items.filter((g) => same(g.n, n));
    if (mine.length && !mine.some((g) => eq.has(g.i))) off.add(n);
  }
  return off;
}
const same = (a, b) => String(a).toLowerCase().replace(/[^a-z]/g, '') === String(b).toLowerCase().replace(/[^a-z]/g, '');

// Coins. Copper pieces per coin (SRD 5.1); a character's coins are the sheet's until anything at the table
// changes them, then the table state's `coins` (a whole replacement) wins.
export const COIN_CP = { cp: 1, sp: 10, ep: 50, gp: 100, pp: 1000 };
const COIN_KEYS = Object.keys(COIN_CP);
const wholeCoins = (o) => Object.fromEntries(COIN_KEYS.map((k) => [k, Math.max(0, Math.floor(+(o && o[k]) || 0))]));
const countOk = (n) => Number.isInteger(n) && n > 0;
const isCoin = (k) => COIN_KEYS.includes(k);

/** The coins a character has now: { cp, sp, ep, gp, pp }. */
export function coinsOf(c, sh) {
  return wholeCoins(sh && sh.coins && typeof sh.coins === 'object' ? sh.coins : c && c.coins);
}

/** All the coins' worth in gold pieces (2 gp 5 sp → 2.5). */
export function coinTotalGp(coins) {
  const w = wholeCoins(coins);
  return COIN_KEYS.reduce((s, k) => s + w[k] * COIN_CP[k], 0) / 100;
}

/** Change n coins of `from` into `to` (10 sp → 1 gp; 1 gp → 10 sp): the new coins, or null when it doesn't come out
 *  in whole coins or there aren't enough. */
export function exchange(coins, from, to, n) {
  if (!isCoin(from) || !isCoin(to) || from === to || !countOk(n)) return null;
  const w = wholeCoins(coins);
  const cp = n * COIN_CP[from];
  if (w[from] < n || cp % COIN_CP[to]) return null;
  return { ...w, [from]: w[from] - n, [to]: w[to] + cp / COIN_CP[to] };
}

/** Give n coins of one kind from one purse to another: { from, to } (the new purses), or null when there aren't enough. */
export function giveCoins(fromCoins, toCoins, coin, n) {
  if (!isCoin(coin) || !countOk(n)) return null;
  const a = wholeCoins(fromCoins);
  if (a[coin] < n) return null;
  const b = wholeCoins(toCoins);
  return { from: { ...a, [coin]: a[coin] - n }, to: { ...b, [coin]: b[coin] + n } };
}
