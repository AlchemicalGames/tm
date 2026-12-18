// @ts-check
// The built-in plug-ins. The order here is the order their hooks and layers run in (wind before weather in the air,
// as v63 drew them); START_ORDER is the order they start in (v63's load order).
// the scenery plug-ins (wind, weather, wildlife) are no longer in the first download. The DM table
// and the TV load them before they start (as before); a remote player's page starts with stand-ins and loads each one
// once the map shows it is needed (host-lazy.js), so a player's first download is smaller.
import { definePlugin, pluginModules } from './host.js';
import { lazyPlugin } from './host-lazy.js';
import { plugin as animated } from './animated/index.js';
import { plugin as ambience } from './ambience/index.js';
import * as ambienceModule from './ambience/index.js';
import { plugin as play } from './play/index.js';
import { plugin as dnd } from './dnd/index.js';
import * as animatedModule from './animated/index.js';
import * as playModule from './play/index.js';
import * as dndModule from './dnd/index.js';

const SCENERY = {
  wind: () => import('./wind/index.js'),
  weather: () => import('./weather/index.js'),
  wildlife: () => import('./wildlife/index.js'),
};
// what tells a player's page that a scenery plug-in is needed (the DM's snapshot, a message, an animal)
const blowing = (w) => !!w && (w.e > 0 || !!w.sw);
const wet = (x) => !!x && (!!x.tg && x.tg !== 'clear' || x.wet > 0 || x.snow > 0 || !!x.frc);
const WANTS = {
  wind: { open: () => false, tvApply: (S) => blowing(S && S.wind), tvMessage: (m) => m.t === 'wind' && blowing(m.w) },
  weather: { open: () => false, tvApply: (S) => wet(S && S.wx), tvMessage: (m) => (m.t === 'wx' && wet(m.w)) || m.t === 'wxf', remoteMessage: (m) => m.t === 'wxf' },
  wildlife: { open: () => false, tvMessage: (m) => m.t === 'wl' && !!m.c && m.c.length > 0, remoteMessage: (m) => m.t === 'wls' },
};
const ROLES = { wind: ['dm', 'tv', 'player'], weather: ['dm', 'tv', 'player'], wildlife: ['dm', 'tv', 'player'] };

/** Each built-in plug-in's code (for tests and the console: tmTable's `fx`); a player's scenery appears once loaded. */
export const MODULES = pluginModules;
Object.assign(MODULES, { animated: animatedModule, ambience: ambienceModule, play: playModule, dnd: dndModule });

/** Add the built-in plug-ins for this page: the scenery loaded now (DM table) or later (a player's page). The TV has its own list (tv.js). */
export async function definePlugins(role) {
  const late = role === 'player';
  const loaded = late ? {} : Object.fromEntries(await Promise.all(Object.entries(SCENERY).map(async ([k, load]) => [k, await load()])));
  Object.assign(MODULES, loaded);
  const scenery = (k) => (late ? lazyPlugin(k, ROLES[k], SCENERY[k], WANTS[k]) : loaded[k].plugin);
  // play (turns, the game clock, dice, group rolls and the game log; remote play only)
  // dnd (the rules library, monster card rolls, player characters and their sheets)
  for (const p of [scenery('wind'), scenery('weather'), scenery('wildlife'), animated, ambience, play, dnd]) definePlugin(p);
}
export const START_ORDER = ['ambience', 'animated', 'wildlife', 'wind', 'weather', 'play', 'dnd'];
export { offered, startPlugins, runningPlugins } from './host.js';
