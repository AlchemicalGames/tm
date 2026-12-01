// The file round-trip check used by the unit tests and by the milestone gate.
import { createIdSource } from '../../src/core/ids.js';
import { seededRandom } from '../../src/core/random.js';
import { loadMap, saveMap, withoutTm1Additions } from '../../src/model/map.js';
import { mapCatalog } from '../../src/stamps/map-catalog.js';
import { canonicalMapText } from './canonical.mjs';

/**
 * Load `originalText` in TM1, save it, and compare with what v63 saved for the same file.
 *   sameData     same map data as v63's save (raised-ground and fog cell order aside)
 *   sameBytes    byte-for-byte the same as v63's save once "tm" and "ids" are removed
 *   stable       loading TM1's save and saving again gives the same text (ids kept)
 */
export function checkRoundtrip(originalText, v63SavedText, seed = 1) {
  const idSource = createIdSource(seededRandom(seed));
  const { map, report } = loadMap(originalText, mapCatalog, { idSource });
  const saved = saveMap(map);
  const again = saveMap(loadMap(saved, mapCatalog).map);
  return {
    saved,
    report,
    sameData: canonicalMapText(saved) === canonicalMapText(v63SavedText),
    sameBytes: withoutTm1Additions(saved) === v63SavedText,
    stable: again === saved,
    unchangedFromFile: v63SavedText === originalText,
  };
}
