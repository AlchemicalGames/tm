// @ts-check
// First-use stutter: the first spell, dice roll or condition marker used to fetch and set up its code mid-play, and the
// first look at a new kind of ground made its texture mid-pan. A couple of seconds after a map opens (outside the page's
// start-up), this screen fetches and makes them in idle moments. The DM's own parts load only on the DM table.
import { PAPER, mapScene, texFor } from '../../engine/scene/index.js';

const idle = (fn) => (globalThis.requestIdleCallback ? requestIdleCallback(fn, { timeout: 2000 }) : setTimeout(fn, 50));

let played = false;
/** Every map open warms its ground textures; the first also warms the effects and dice. `parts`: the play plug-in's loaders ({ fx, stage, reveal }); `dm`: this is the DM table. */
export function warmUp(parts, dm) {
  setTimeout(() => {
    idle(() => {
      try {
        PAPER();
        for (const type of new Set(Object.values(mapScene.terrain || {}))) texFor(type);
      } catch {
        // drawn when first needed instead
      }
    });
    if (played) return;
    played = true;
    idle(() => parts.fx().then((f) => f.anim()).catch(() => {}));
    idle(() => Promise.resolve(parts.stage()).catch(() => {}));
    if (dm) idle(() => parts.reveal().catch(() => {}));
  }, 2000);
}
