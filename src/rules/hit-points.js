// The sums behind damage and healing (2014 rules). What else happens at 0 HP is in src/game/creature.js.

/** Damage to a creature with temporary HP: temporary HP goes first. Healing never goes over max. Returns { hp, thp }. */
export function applyHp({ hp, hpMax, thp = 0 }, amount) {
  if (amount >= 0) return { hp: Math.min(hpMax, hp + amount), thp };
  let dmg = -amount;
  const fromTemp = Math.min(thp, dmg);
  dmg -= fromTemp;
  return { hp: Math.max(0, hp - dmg), thp: thp - fromTemp };
}

/**
 * Healing: { hp, thp, gained } — never above max HP (the real amount gained is returned), temporary HP don't stack (the
 * higher stays). `kind`: 'heal' | 'temp' | 'max' (Aid: max and current both go up).
 */
export function heal({ hp, hpMax, thp = 0, maxPlus = 0 }, n, kind = 'heal') {
  if (kind === 'temp') return { hp, hpMax, thp: Math.max(thp, n), gained: Math.max(0, n - thp), maxPlus };
  if (kind === 'max') return { hp: hp + n, hpMax: hpMax + n, thp, gained: n, maxPlus: maxPlus + n };
  const to = Math.min(hpMax, hp + Math.max(0, n));
  return { hp: to, hpMax, thp, gained: to - hp, maxPlus };
}
