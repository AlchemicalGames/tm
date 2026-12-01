// The wildlife plug-in: v63's animals, birds and fish, worked out from the map, scared by the mouse and by tokens,
// sheltering in gales. Its code is v63's own (wildlife.js to wildlife-6.js); this file wires it to the table.
import * as part1 from './wildlife.js';
import * as part4 from './wildlife-4.js';
import * as part5 from './wildlife-5.js';
import * as part6 from './wildlife-6.js';
import { V } from '../table-api.js';
import { WL, wlPick } from './wildlife.js';
import { wlSnd } from './wildlife-4.js';
import { wlFrame, wlRecv, wlToggle } from './wildlife-5.js';
import { wlStepOnly } from './wildlife-6.js';

export * from './wildlife.js';
export * from './wildlife-2.js';
export * from './wildlife-3.js';
export * from './wildlife-4.js';
export * from './wildlife-5.js';
export * from './wildlife-6.js';

export const plugin = {
  name: 'wildlife',
  roles: ['dm', 'tv', 'player'],
  loads: 'when wildlife is on',
  start() {
    part1.load();
    part4.load();
    part5.load();
    part6.load();
  },
  hooks: {
    pointer: (p) => {
      WL.mouse = { x: p.x, y: p.y, t: performance.now() };
    },
    tvMessage: (m) => m.t === 'wl' && (V.loaded && wlRecv(m), true),
    remoteMessage: (m) => m.t === 'wls' && (V.loaded && wlSnd(m.k, { x: +m.x, y: +m.y }, m.n), true),
    key: (e, k) => (k === 'w' || k === 'W') && (wlToggle(), true),
    soundTest(kind) {
      if (kind !== 'wildlife') return false;
      WL.sndAt = {};
      wlSnd(wlPick(['flutter', 'quack', 'plop', 'caw', 'hooves', 'cluck', 'gull']), null, 6);
      return true;
    },
    stillStep: (now) => wlStepOnly(now),
  },
  layers: { creatures: wlFrame },
};
export { pv as wildlifeVars } from './vars.js'; // this plug-in's own working state (for tests and the console)
