// What the map loader needs to know about stamps and terrains, in the shape src/model expects.
// (The model layer sits below the registry, so the registry is handed to it rather than imported.)
import { hasTerrain } from '../terrain/registry.js';
import { getStamp, isHideable, migrateRetiredStamp } from './registry.js';

const described = new Map();

function describe(key) {
  if (described.has(key)) return described.get(key);
  const stamp = getStamp(key);
  const description = stamp && {
    variants: stamp.variants,
    link: !!stamp.flags.link,
    secretDoor: !!stamp.flags.secretDoor,
    hideable: isHideable(stamp),
    named: !!stamp.flags.named,
    caveEntry: !!stamp.flags.caveEntry,
  };
  described.set(key, description);
  return description;
}

export const mapCatalog = {
  stamp: describe,
  hasTerrain,
  migrate: migrateRetiredStamp,
};
