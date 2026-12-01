// The terrain registry: one entry per ground type.
//
// TM0.1 holds only keys and names, read from the generated v63 list. TM0.2 adds the textures,
// blend families and flags to the same entries.
import { V63_TERRAINS } from './v63-catalog.js';

const terrains = new Map();

export function defineTerrain(key, { name, flags = {} }) {
  if (terrains.has(key)) throw new Error(`Terrain "${key}" is defined twice`);
  const terrain = { key, name, flags: { ...flags } };
  terrains.set(key, terrain);
  return terrain;
}

export const getTerrain = (key) => terrains.get(key);
export const hasTerrain = (key) => terrains.has(key);
export const terrainKeys = () => [...terrains.keys()];

for (const [key, name] of V63_TERRAINS) defineTerrain(key, { name });
