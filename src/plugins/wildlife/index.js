// @ts-check
// The wildlife plug-in: v63's animals, birds and fish, worked out from the map, scared by the mouse and by tokens,
// sheltering in gales. Its code is v63's own (the files beside it); this file wires it to the table.
import * as part1 from './wildlife.js';
import * as part4 from './animal-art.js';
import * as part5 from './wildlife-frame.js';
import * as part6 from './shelter.js';
import { board, camera, net } from '../table-api.js';
import { WL, wlPick } from './wildlife.js';
import { wlSnd } from './animal-art.js';
import { wlFrame, wlRecv } from './wildlife-frame.js';
import { wlStepOnly } from './shelter.js';

export * from './wildlife.js';
export * from './populations.js';
export * from './movement.js';
// @ts-expect-error every part has its own load(), so none is passed on
export * from './animal-art.js';
// @ts-expect-error every part has its own load(), so none is passed on
export * from './wildlife-frame.js';
// @ts-expect-error every part has its own load(), so none is passed on
export * from './shelter.js';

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
    tvMessage: (m) => m.t === 'wl' && (board.V.loaded && wlRecv(m), true),
    tvPack: () => ({ wl: { on: WL.on ? 1 : 0, amt: WL.amt } }), // the DM's switch and How many, for players' own animals
    tvApply(S) {
      if (!net.RP || !S || !S.wl) return;
      const on = !!S.wl.on,
        amt = +S.wl.amt > 0 && +S.wl.amt <= 3 ? +S.wl.amt : 1;
      if (on === WL.on && amt === WL.amt) return;
      WL.on = on;
      if (amt !== WL.amt) WL.sig = ''; // made again with the new number
      WL.amt = amt;
      camera.draw();
    },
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
