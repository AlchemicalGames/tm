// The map on the DM table (and on the TV): opening it and switching between its levels.
//
// The viewer code moved from v63 runs the level "on the board" (the engine's scene), as it ran v63's `state`.
// This module is the seam between it and the TM1 map model. The table never changes the map itself: doors,
// lit rooms, tokens and the like are the viewer's own state, kept apart from the map (as in v63).
import { showLevel, startLevel, touchFog } from '../../engine/level-scene.js';
import { mapScene, sceneVars } from '../../engine/scene/index.js';
import { levelNumbers } from '../../model/edit.js';
import { MapFileError, createMap, loadMap } from '../../model/map.js';
import { mapCatalog } from '../../stamps/map-catalog.js';
import { lvDefName, lvNum, partnerOf } from '../shared/links.js';

let map = createMap();
// fog revealed on levels the table has left, while the session lasts (v63 kept it in the level it stashed)
const fogNow = new Map();

export const currentMap = () => map;
export const lvHas = (levelNumber) => map.levels.has(levelNumber);
/** Level numbers, top first. */
export const lvList = () => levelNumbers(map);
/** A level of the map (not necessarily the one on the board), or null. */
export const lvData = (levelNumber) => map.levels.get(levelNumber) || null;
export { lvNum };
export const lvName = (levelNumber) => map.meta.levelNames[levelNumber] || lvDefName(levelNumber);
export const lvLabel = (levelNumber) => 'Level ' + lvNum(levelNumber) + ' · ' + lvName(levelNumber);
/** The fog revealed so far on a level the table has left (null if none yet): TM0.5, for remote players there. */
export const lvFogNow = (levelNumber) => fogNow.get(levelNumber) || null;
export const lvPartner = (object, levelNumber) => partnerOf(map, object, levelNumber);

/**
 * Open a map: `data` is the parsed map file. Shows the level the editor was on. Returns '' once it is open, or why the
 * model refused the file. The screen shows it: this file never touches the page, so loading it lazily doesn't cut the
 * screen code into one more download.
 */
export function load(data) {
  let opened;
  try {
    opened = loadMap(JSON.stringify(data), mapCatalog);
  } catch (error) {
    return error instanceof MapFileError ? error.message : 'That file isn’t a map saved from the editor.';
  }
  map = opened.map;
  fogNow.clear();
  showLevel(map, startLevel(map));
  touchFog();
  return '';
}

/** Put another level on the board. The grid on/off the DM chose and the fog revealed so far go with the table. */
export function lvSwitch(levelNumber) {
  if (!map.levels.has(levelNumber) || levelNumber === mapScene.cur) return;
  fogNow.set(mapScene.cur, [...sceneVars.fogRev]);
  showLevel(map, levelNumber, { grid: { ...mapScene.grid } });
  const kept = fogNow.get(levelNumber);
  if (kept) sceneVars.fogRev = new Set(kept);
  touchFog();
}

/** The level a map opens on: the one on the board if the Party start is there, else the first level that has it, else 0. */
export function lvStartLevel() {
  if (mapScene.objects.some((o) => o.type === 'partystart')) return mapScene.cur;
  for (const n of lvList()) if (n !== mapScene.cur && lvData(n).objects.some((o) => o.type === 'partystart')) return n;
  return 0;
}
