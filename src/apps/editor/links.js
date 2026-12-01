// Where stairs, ladders and trapdoors lead, with the short names the editor code moved from v63 uses.
// The rules themselves live in the model (src/model/edit.js and objects.js).
import { hasLinkTo, linkDown, linkUp, setLinks } from '../../model/edit.js';
import { linkedLevels, syncCaveEntryLength } from '../../model/objects.js';
import { mapScene } from '../../engine/scene/index.js';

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
