// @ts-check
// The background ambience plug-in: wind, cave air, water, sea, fire, lava, birdsong and night creatures, by level
// (v63's code: ambience.js). The TV never plays sound, so it runs on the DM table and a remote player's page.
import * as part1 from './ambience.js';
import { ui, sound } from '../table-api.js';
import { AMB, ambStop, ambienceRefresh, setAmb } from './ambience.js';

export * from './ambience.js';

export const plugin = {
  name: 'ambience',
  roles: ['dm', 'player'],
  loads: 'on the first sound (sounds start on a click or key)',
  start() {
    part1.load();
  },
  hooks: {
    soundRefresh: () => ambienceRefresh(),
    soundStop: () => ambStop(),
    soundApply: (set) => {
      if (AMB.sub) for (const k in AMB.sub) for (const g of AMB.sub[k]) set(g, sound.sndGain(k));
    },
    key(e, k) {
      if (k !== 'b' && k !== 'B') return false;
      if (!sound.on) {
        ui.toast('Sounds are off. Press S to turn them on.');
        return true;
      }
      setAmb(!sound.levels.amb.on);
      ui.toast(sound.levels.amb.on ? 'Background ambience on.' : 'Background ambience off.');
      return true;
    },
  },
};
export { pv as ambienceVars } from './vars.js'; // this plug-in's own working state (for tests and the console)
