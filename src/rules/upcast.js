// TM1.10.1 (S10): upcasting that only the DM table needs (kept out of targeting.js, which every joined player downloads).
import { upDice } from './targeting.js';

/** A failed save's repeat (Phantasmal Killer's 4d10 each turn) with its damage upcast at `slot`. */
export const repeatAt = (info, slot) => (info.rep && info.rep.dmg && slot ? { ...info.rep, dmg: info.rep.dmg.map((d, i) => (i ? d : { ...d, dice: d.dice.concat(upDice(info, slot)) })) } : info.rep);
