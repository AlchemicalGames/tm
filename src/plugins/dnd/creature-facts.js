// @ts-check
// A token on the DM's table as the combat rules see it (rules/combat/): its sheet, stat block, conditions, lasting effects
// and spent uses put together. The DM table only (loaded with remote play).
import { library } from '../table-api.js';
import { creatureFacts } from '../../rules/combat/facts.js';
import { charOf } from './dm.js';
import { B, stateOf } from './bar-state.js';

/** A token's stat block (the SRD's or a book's), or null. */
export const monOf = (t) => (t && t.mon && library.srd && library.srd.m[t.mon]) || null;
/** What kind of creature it is, for what passes some over: its stat block, or a character (its race, a humanoid). */
export const kindOf = (t) => monOf(t) || { n: (charOf(t) || {}).race || '', t: 'humanoid' };
/** What the combat outcomes need to know about a token, as it is now. */
export function factsOf(t) {
  const state = t && B.mon.get(t.id);
  return creatureFacts({ token: t, character: charOf(t), monster: monOf(t), used: (state && state.rs) || {} });
}
/** Spend one Legendary Resistance from the monster's counter; false when none is left. */
export function spendLegendary(t) {
  const { legendary } = factsOf(t);
  if (!legendary || !legendary.left) return false;
  const state = stateOf(t);
  const spent = state.rs || {};
  state.rs = { ...spent, [legendary.id]: (spent[legendary.id] || 0) + 1 };
  return true;
}
