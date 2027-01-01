// @ts-check
// Time of day drives the light (remote play only): the map's lighting follows the light periods (night darkens
// outdoor maps; light sources then matter). Underground and indoor levels keep their own light. The map's own mood is
// kept (mapScene.mood.base) and comes back when remote play stops; it is never written into the map file.
import { camera } from '../table-api.js';
import { mapScene } from '../../engine/scene/index.js';
import { MOODS, SOLID } from '../../stamps/art/index.js';
import { EXTRA_MOODS, lightAt, lightStep } from '../../rules/clock.js';

const INDOOR = new Set(['underground', 'torchlit', 'infernal', 'arcane', 'parchment']);
for (const k in EXTRA_MOODS) if (!MOODS[k]) MOODS[k] = EXTRA_MOODS[k];

/** The map's own mood for this level (what the editor set). */
export const ownMood = () => {
  const m = mapScene.mood || { type: 'none', strength: 1 };
  return m.tod ? m.base : m;
};
/** Does the time of day light this level? Only the surface (level 0) of outdoor maps. */
export function outdoors() {
  const own = ownMood();
  return mapScene.cur === 0 && mapScene.bg !== SOLID && !INDOOR.has(own.type);
}

/** Light the level for game time `sec` (or put the map's own light back with null). Redraws only on a change, never with `quiet` (the level is about to be drawn). */
export function applyLight(sec, quiet = false) {
  const cur = mapScene.mood || { type: 'none', strength: 1 };
  const base = ownMood();
  let want = base;
  if (sec != null && outdoors()) {
    const L = lightStep(lightAt(sec, base));
    want = { type: L.type, strength: L.strength, tod: 1, base };
  }
  const same = cur.type === want.type && cur.strength === want.strength && !!cur.tod === !!want.tod;
  if (same) return false;
  mapScene.mood = want;
  if (quiet) return true;
  try {
    camera.refreshFrames(false);
  } catch (e) {
    // the level is still opening: its tiles are made with the new light
  }
  camera.draw();
  return true;
}
