// TM1.10.1 (S10): upcasting that only the DM table needs (kept out of targeting.js, which every joined player downloads).
import { upDice } from './targeting.js';

/** The dice a higher slot adds to what comes after the hit: a burst's save, damage each turn (Ice Knife, Ensnaring Strike). */
export const upAfter = (info, slot) => (info.up && ['dmg', 'burst'].includes(info.up.per) ? upDice({ ...info, up: { ...info.up, per: 'dmg' } }, slot) : []);
/** What a spell adds to a creature's hits, cast at `slot` (Elemental Weapon: "1@3,2@5,3@7", how many of its dice and + to hit). */
export function riderAt(info, slot) {
  const R = info.onHit;
  let n = 1;
  for (const [, k, at] of String(R.n || '').matchAll(/(\d+)@(\d+)/g)) if ((slot || info.lvl) >= +at) n = +k;
  return { dice: Array(n).fill(R.dice).flat(), type: R.type || '', what: R.what || '', hit: R.hit ? n : 0 };
}

/** A failed save's repeat (Phantasmal Killer's 4d10 each turn) with its damage upcast at `slot`. */
export const repeatAt = (info, slot) => (info.rep && info.rep.dmg && slot ? { ...info.rep, dmg: info.rep.dmg.map((d, i) => (i ? d : { ...d, dice: d.dice.concat(upDice(info, slot)) })) } : info.rep);
