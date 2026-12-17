// @ts-check
// The weather plug-in: v63's weather (rain, snow, thunderstorm, hail, fog, blizzard, rolled every 5 minutes by season),
// wet ground, puddles and snow dusting, thunder. Its code is v63's own (weather.js, weather-air.js); this file wires it.
import * as part1 from './weather.js';
import * as part2 from './weather-air.js';
import { WXH, WXI, WXP, WXS, WXSt, wxFlash, wxOnOpen, wxPack, wxRecv, wxSess, wxSky, wxStep, wxToggle } from './weather.js';
import { thunderSfx, wxAir, wxKeepGoing } from './weather-air.js';

export * from './weather.js';
// @ts-expect-error every part has its own load(), so none is passed on
export * from './weather-air.js';

let moving = false; // what wxStep said this frame (v63's wxMov)
export const plugin = {
  name: 'weather',
  roles: ['dm', 'tv', 'player'],
  loads: 'when weather is on for the map, outdoors',
  start() {
    part1.load();
    part2.load();
  },
  hooks: {
    open: (session) => wxOnOpen(session),
    session: () => ({ wx: wxSess() }),
    tvPack: () => ({ wx: wxPack() }),
    tvApply: (S) => {
      if (S.wx) wxRecv(S.wx);
    },
    tvMessage(m) {
      if (m.t === 'wx') wxRecv(m.w);
      else if (m.t === 'wxf') wxFlash();
      else return false;
      return true;
    },
    // a remote player hears the thunder a moment after the flash
    remoteMessage(m) {
      if (m.t !== 'wxf') return false;
      setTimeout(
        () => {
          try {
            thunderSfx(Math.random() < 0.4);
          } catch (e) {
            // no sound yet (the page has had no click)
          }
        },
        1200 + Math.random() * 2800,
      );
      return true;
    },
    key: (e, k) => (k === 'y' || k === 'Y') && (wxToggle(), true),
    soundTest: (kind) => kind === 'weather' && (thunderSfx(true), true),
    frameStart: (now) => {
      moving = wxStep(now);
    },
    frameEnd: () => wxKeepGoing(moving),
    stillChanged: () => {
      WXP.length = WXI.length = WXS.length = WXH.length = WXSt.length = 0;
    },
    stillStep: (now) => wxStep(now),
  },
  layers: { sky: wxSky, air: wxAir },
};
export { pv as weatherVars } from './vars.js'; // this plug-in's own working state (for tests and the console)
