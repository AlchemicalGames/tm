// @ts-check
// The animated stamps plug-in: flames, steam, water, mist, portals, windmills and the rest, each drawn from its own
// small picture redrawn 4-12 times a second (v63's code: animated.js). The editor shows them through the scene engine.
import * as part1 from './animated.js';
import { animPass } from './animated.js';

export * from './animated.js';

export const plugin = {
  name: 'animated',
  roles: ['dm', 'tv', 'player'],
  loads: 'when the map has animated stamps',
  start() {
    part1.load();
  },
  layers: { animated: animPass },
};
export { pv as animatedVars } from './vars.js'; // this plug-in's own working state (for tests and the console)
