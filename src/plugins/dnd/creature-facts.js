// @ts-check
// A token on the DM's table as the combat rules see it (rules/combat/): its sheet, stat block, conditions, lasting effects
// and spent uses put together. The DM table only (loaded with remote play).
import { library } from '../table-api.js';
import { creatureFacts } from '../../rules/combat/facts.js';
import { charOf } from './dm.js';
import { B } from './bar-state.js';

/** A token's stat block (the SRD's or a book's), or null. */
export const monOf = (t) => (t && t.mon && library.srd && library.srd.m[t.mon]) || null;
/** What the combat outcomes need to know about a token, as it is now. */
export function factsOf(t) {
  const state = t && B.mon.get(t.id);
  return creatureFacts({ token: t, character: charOf(t), monster: monOf(t), used: (state && state.rs) || {} });
}
/** Spend one Legendary Resistance from the monster's counter; false when none is left. */
export function spendLegendary(t) {
  const { legendary } = factsOf(t);
  if (!legendary || !legendary.left) return false;
  const state = B.mon.get(t.id) || { a: 0, b: 0, r: 0, x: 0, ft: 0, dsh: 0, px: t.x, py: t.y, rs: {} };
  const spent = state.rs || {};
  state.rs = { ...spent, [legendary.id]: (spent[legendary.id] || 0) + 1 };
  B.mon.set(t.id, state);
  return true;
}
