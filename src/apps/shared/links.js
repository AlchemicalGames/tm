// Where stairs, ladders and trapdoors lead, and what levels are called, with the short names the code moved
// from v63 uses. Shared by the editor and the DM table.
// The rules themselves live in the model (src/model/edit.js and objects.js).
import { hasLinkTo, linkDown, linkUp, setLinks } from '../../model/edit.js';
import { linkedLevels, syncCaveEntryLength } from '../../model/objects.js';
import { isLink, mapScene } from '../../engine/scene/index.js';
import { CELL } from '../../model/constants.js';

export const lkAll = (object) => (object ? linkedLevels(object) : []);
export const lkHas = hasLinkTo;
export const lkUp = (object, from = mapScene.cur) => linkUp(object, from);
export const lkDn = (object, from = mapScene.cur) => linkDown(object, from);
export const lkSet = setLinks;

/** A cave entrance's width follows its variant. Returns the object, as v63's caveLen did. */
export function caveLen(object) {
  if (object && object.type === 'caveentry') syncCaveEntryLength(object);
  return object;
}

export const lvNum = (n) => (n > 0 ? '+' + n : n < 0 ? '−' + -n : '0');
export const lvDefName = (n) =>
  n === 0
    ? 'Surface'
    : n > 0
      ? ['', 'First floor', 'Second floor', 'Third floor', 'Fourth floor', 'Fifth floor'][n]
      : n === -1
        ? 'Basement'
        : 'Deep level ' + -n;

/**
 * Where a connector arrives on level `levelNumber`: the nearest connector there that leads back to the level on
 * the board, else any connector within three squares, else the same spot (v63's lvPartner).
 */
export function partnerOf(map, object, levelNumber) {
  const objects = levelNumber === mapScene.cur ? mapScene.objects : (map.levels.get(levelNumber) || { objects: [] }).objects;
  let best = null;
  let bestDistance = 1e18;
  let fallback = null;
  let fallbackDistance = CELL * CELL * 9;
  for (const candidate of objects) {
    if (!isLink(candidate)) continue;
    const distance = (candidate.x - object.x) ** 2 + (candidate.y - object.y) ** 2;
    if (lkHas(candidate, mapScene.cur) && distance < bestDistance) {
      bestDistance = distance;
      best = candidate;
    } else if (distance < fallbackDistance) {
      fallbackDistance = distance;
      fallback = candidate;
    }
  }
  return best || fallback || { x: object.x, y: object.y };
}

/** The stairs, ladder or trapdoor someone at `from` ({x, y, lv}) just used to reach level `to`: the nearest within three squares on the level shown, or null. */
export function linkTaken(from, to) {
  if (mapScene.cur !== from.lv) return null;
  let best = null;
  let bestDistance = CELL * CELL * 9;
  for (const candidate of mapScene.objects) {
    if (!isLink(candidate) || !lkHas(candidate, to)) continue;
    const distance = (candidate.x - from.x) ** 2 + (candidate.y - from.y) ** 2;
    if (distance > bestDistance) continue;
    bestDistance = distance;
    best = candidate;
  }
  return best && { ...best, to };
}
