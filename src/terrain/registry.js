// The ground (terrain) registry: one entry per ground type, with its texture painter and flags.
//
// Each entry is { key, name, flags, families, art }:
//   flags     built (man-made floor: keeps a hard inked edge), wet (liquid), openWater (shares one
//             riverbank), volcanic, underground (cave-like base ground), naturalEdge (rough edge with tufts),
//             glow (lights the mood overlay), solid (unseen rock), open (open air: shows the level below)
//   families  letters of the blend families it belongs to; two grounds sharing a letter fade into each other
//   art       the entry moved from v63: gen(g, random, size) paints one tileable texture
// The order of the entries is the layer order: later grounds are painted on top of earlier ones.
import { BUILT, FAMS, NATURAL_EDGE, SHORE_WET, SOLID, TERRAIN, UNDER_BG, VOLC, WET } from '../stamps/art/index.js';

const terrains = new Map();

export function defineTerrain(key, { name, flags = {}, families = '', art = null }) {
  if (terrains.has(key)) throw new Error(`Terrain "${key}" is defined twice`);
  const terrain = { key, name, flags: { ...flags }, families, art };
  terrains.set(key, terrain);
  return terrain;
}

export const getTerrain = (key) => terrains.get(key);
export const hasTerrain = (key) => terrains.has(key);
export const terrainKeys = () => [...terrains.keys()];
export const terrainsWithFlag = (flag) => [...terrains.values()].filter((terrain) => terrain.flags[flag]);

/** Do two different grounds fade into each other (no ink line between them)? */
export function groundsBlend(keyA, keyB) {
  if (keyA === keyB) return false;
  const a = terrains.get(keyA)?.families || '';
  const b = terrains.get(keyB)?.families || '';
  return [...a].some((letter) => b.includes(letter));
}

for (const [key, art] of Object.entries(TERRAIN)) {
  const flags = {};
  if (BUILT[key]) flags.built = true;
  if (WET.has(key)) flags.wet = true;
  if (SHORE_WET.has(key)) flags.openWater = true;
  if (VOLC[key]) flags.volcanic = true;
  if (UNDER_BG[key]) flags.underground = true;
  if (NATURAL_EDGE[key]) flags.naturalEdge = true;
  if (art.light) flags.glow = true;
  if (key === SOLID) flags.solid = true;
  if (key === 'open') flags.open = true;
  defineTerrain(key, { name: art.name || key, flags, families: FAMS[key] || '', art });
}
