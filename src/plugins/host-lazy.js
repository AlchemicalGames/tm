// @ts-check
// plug-ins that a remote player's page loads only once they are needed (wind, weather, wildlife, ambience).
// The page first runs a small stand-in for each: it remembers the map opening and the DM's snapshot, and when a hook says
// the scenery is in use (wind blowing, weather set, an animal on the map, a sound) it loads the real plug-in, swaps it
// in at the same place in the hook order and replays what it missed. The DM table and the TV load them all up front.
import { pluginModules, swapPlugin } from './host.js';

/**
 * A stand-in for a plug-in loaded later. `load()` resolves to the plug-in's index module; `wants` maps hook names to a
 * test of the hook's arguments that says the plug-in is needed now. Every hook in `wants` is remembered for the replay.
 */
export function lazyPlugin(name, roles, load, wants) {
  const seen = {}; // hook name -> the last arguments (open, tvApply), or for messages the last one of each kind
  let loading = null;
  const want = (hook, args) => {
    if (hook === 'tvMessage' || hook === 'remoteMessage') (seen[hook] ??= new Map()).set(args[0] && args[0].t, args);
    else seen[hook] = args;
    const yes = wants[hook](...args);
    if (yes && !loading) loading = start();
    return hook === 'tvMessage' || hook === 'remoteMessage' || hook === 'key' ? !!yes : undefined;
  };
  const start = async () => {
    const module = await load();
    pluginModules[name] = module;
    const real = swapPlugin(name, module.plugin);
    if (real.start) real.start();
    const h = real.hooks || {};
    for (const hook of ['open', 'tvApply']) if (seen[hook] && h[hook]) h[hook](...seen[hook]);
    for (const hook of ['tvMessage', 'remoteMessage']) for (const args of (seen[hook] || new Map()).values()) if (h[hook]) h[hook](...args);
    return real;
  };
  const hooks = Object.fromEntries(Object.keys(wants).map((hook) => [hook, (...args) => want(hook, args)]));
  return { name, roles, lazy: true, hooks, layers: {}, load: () => (loading ??= start()) };
}
