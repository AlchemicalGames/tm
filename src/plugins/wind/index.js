// @ts-check
// The wind plug-in: v63's dynamic wind (six levels re-rolled every minute, gusts, direction), swaying tree crowns,
// leaves, wind lines and waves on big water. Its code is v63's own (wind.js, wind-air.js); this file wires it to the table.
import { pv } from './vars.js';
import * as part1 from './wind.js';
import * as part2 from './wind-air.js';
import { swayLive, swayPass, swaySetK, swayVer } from './tree-crowns.js';
import { WD, WP, WR, WS, swayOn, windForce, windLock, windOnOpen, windPack, windRecv, windStep, windToggle } from './wind.js';
import { windAir, windKeepGoing, windWater } from './wind-air.js';

export * from './wind.js';
// @ts-expect-error every part has its own load(), so none is passed on
export * from './wind-air.js';
export * from './tree-crowns.js';

let moving = false; // what windStep said this frame (v63's wAnim)
export const plugin = {
  name: 'wind',
  roles: ['dm', 'tv', 'player'],
  loads: 'outdoors, when the wind can blow (Max wind above 0 or forced)',
  start() {
    part1.load();
    part2.load();
  },
  hooks: {
    open: (session) => windOnOpen(session),
    session: () => ({ wind: { lvl: WD.lvl, ta: WD.ta, lock: WD.lock, frc: WD.frc, max: WD.max } }),
    tvPack: () => ({ wind: windPack() }),
    tvApply: (S) => {
      if (S.wind) windRecv(S.wind);
    },
    tvMessage: (m) => m.t === 'wind' && (windRecv(m.w), true),
    key(e, k) {
      if (e.shiftKey && /^Digit[0-5]$/.test(e.code)) windForce(+e.code.slice(5));
      else if (k === 'n' || k === 'N') windToggle();
      else if (k === 'k' || k === 'K') windLock(!WD.lock);
      else return false;
      return true;
    },
    frameStart: (now) => {
      moving = windStep(now);
    },
    frameEnd: () => windKeepGoing(moving),
    swayOn: () => swayOn(),
    crownsLive: (...a) => swayLive(...a),
    swaySet: (k) => swaySetK(k), // the trees left out of the tiles at tile zoom k (drawn live)
    swayVer: () => swayVer(),
    crownLayer: () => pv.SWC,
    stillChanged: () => {
      WP.length = WS.length = WR.length = 0;
    },
    stillStep: (now) => windStep(now),
  },
  layers: { crowns: swayPass, water: windWater, air: windAir },
};
export { pv as windVars } from './vars.js'; // this plug-in's own working state (for tests and the console)
