// @ts-check
// The plug-ins the in-person TV runs: the scenery (wind, weather, wildlife) and animated stamps, the same ones in the
// same order as on the DM table (index.js), without the ones the TV never runs (ambience, play, dnd), so the TV doesn't
// download them.
import { definePlugin, pluginModules } from './host.js';
import { plugin as animated } from './animated/index.js';
import * as animatedModule from './animated/index.js';

/** Each plug-in's code, as index.js MODULES (for tests and the console). */
export const MODULES = pluginModules;

/** Add the TV's plug-ins. */
export async function defineTvPlugins() {
  const [wind, weather, wildlife] = await Promise.all([import('./wind/index.js'), import('./weather/index.js'), import('./wildlife/index.js')]);
  Object.assign(MODULES, { wind, weather, wildlife, animated: animatedModule });
  for (const p of [wind.plugin, weather.plugin, wildlife.plugin, animated]) definePlugin(p);
}
export const TV_START_ORDER = ['animated', 'wildlife', 'wind', 'weather'];
export { startPlugins, runningPlugins } from './host.js';
