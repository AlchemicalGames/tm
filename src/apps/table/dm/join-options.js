// @ts-check
// Who may join the DM's table and how: "Let players join with just a name" (off by default: players bring a D&D
// Beyond character or take one the DM saved). Read by the roster and the join (host.js), set in Screen settings
// (host-gate.js gateUI).
import { prefs } from '../prefs.js';

const NAME_KEY = 'remote-nameonly'; // '1': a name alone is enough
export const nameOnlyOn = () => prefs.getItem(NAME_KEY) === '1';
export function setNameOnly(on) {
  try {
    prefs.setItem(NAME_KEY, on ? '1' : '0');
  } catch {
    // this page only
  }
}
