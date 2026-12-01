// The built-in plug-ins. The order here is the order their hooks and layers run in (wind before weather in the air,
// as v63 drew them); START_ORDER is the order they start in (v63's load order).
import { definePlugin } from './host.js';
import { plugin as wind } from './wind/index.js';
import { plugin as weather } from './weather/index.js';
import { plugin as wildlife } from './wildlife/index.js';
import { plugin as animated } from './animated/index.js';
import { plugin as ambience } from './ambience/index.js';
import * as windModule from './wind/index.js';
import * as weatherModule from './weather/index.js';
import * as wildlifeModule from './wildlife/index.js';
import * as animatedModule from './animated/index.js';
import * as ambienceModule from './ambience/index.js';

for (const p of [wind, weather, wildlife, animated, ambience]) definePlugin(p);
export const START_ORDER = ['ambience', 'animated', 'wildlife', 'wind', 'weather'];
export { startPlugins, runningPlugins } from './host.js';
/** Each built-in plug-in's code (for tests and the console: tmTable's `fx`). */
export const MODULES = { wind: windModule, weather: weatherModule, wildlife: wildlifeModule, animated: animatedModule, ambience: ambienceModule };
