// Tables shared by stamps, grounds and the engine: mood lighting, level links, secret doors, seeded noise, ground families (built, wet, volcanic, which blend) and the walls drawn as one joined network.
//
// Moved from the frozen v63 app (the code is v63's own, reformatted; see tm1 notes "How the art was moved").
// Change behaviour here only on purpose: tests compare every picture with v63.
import '../art/stairs-doors-2.js'; // load order: this file's code runs after the one before it, as in v63

/* ---------- Lighting & mood overlays ---------- */
export const MOODS = {
  none: { name: 'None (plain daylight)' },
  warm: { name: 'Warm afternoon', layers: [{ c: '#ffb85c', a: 0.22, m: 'soft-light' }], vig: ['#3a2208', 0.18] },
  golden: {
    name: 'Golden hour',
    layers: [
      { c: '#ff9c5a', a: 0.32, m: 'multiply' },
      { c: '#ffcf7a', a: 0.1, m: 'screen' },
    ],
    vig: ['#40180a', 0.3],
  },
  overcast: {
    name: 'Overcast',
    layers: [
      { c: '#808890', a: 0.5, m: 'saturation' },
      { c: '#a7b0ba', a: 0.3, m: 'multiply' },
    ],
    vig: ['#000000', 0.15],
  },
  mist: {
    name: 'Misty morning',
    layers: [{ c: '#9fb0b8', a: 0.35, m: 'saturation' }],
    fog: 0.55,
    vig: ['#d8e0e6', 0.3],
  },
  night: {
    name: 'Night (purple)',
    layers: [{ c: '#2c2160', a: 0.85, m: 'multiply', lit: 1 }],
    vig: ['#05030f', 0.45],
    lights: 1,
  },
  moon: {
    name: 'Moonlit (blue)',
    layers: [
      { c: '#6f86b8', a: 0.3, m: 'saturation', lit: 1 },
      { c: '#4a68a8', a: 0.72, m: 'multiply', lit: 1 },
    ],
    vig: ['#020814', 0.35],
    lights: 1,
  },
  underground: {
    name: 'Underground',
    layers: [{ c: '#06050a', a: 0.68, m: 'source-over', lit: 1 }],
    vig: ['#000000', 0.55],
    lights: 1,
  },
  torchlit: {
    name: 'Torchlit dungeon',
    layers: [{ c: '#0a0603', a: 0.86, m: 'source-over', lit: 1 }],
    vig: ['#000000', 0.4],
    lights: 1,
    glow: 1.5,
  },
  infernal: {
    name: 'Infernal',
    layers: [
      { c: '#ff4a1f', a: 0.42, m: 'multiply' },
      { c: '#ff7a2a', a: 0.08, m: 'screen' },
    ],
    vig: ['#2a0200', 0.55],
  },
  arcane: {
    name: 'Arcane',
    layers: [
      { c: '#6f4cff', a: 0.35, m: 'multiply' },
      { c: '#38e0d0', a: 0.07, m: 'screen' },
    ],
    vig: ['#0a0420', 0.45],
  },
  winter: {
    name: 'Winter frost',
    layers: [
      { c: '#7f8a99', a: 0.35, m: 'saturation' },
      { c: '#cfe3ff', a: 0.28, m: 'multiply' },
      { c: '#ffffff', a: 0.1, m: 'screen' },
    ],
    vig: ['#e8f2ff', 0.22],
  },
  parchment: {
    name: 'Old parchment',
    layers: [
      { c: '#a8834f', a: 0.75, m: 'color' },
      { c: '#f0dcb0', a: 0.18, m: 'multiply' },
    ],
    vig: ['#3a2410', 0.42],
  },
};
export const LINKS = {
  stairs: -1,
  stairsup: 1,
  trapdoor: -1,
  ladder: 1,
  spiralstairs: 0,
  mausoleum: -1,
  pathsteps: 0,
  logsteps: 0,
  cutsteps: 0,
  grandstairs: 0,
  woodstairs: 0,
  ropeladder: 0,
  ironrungs: 0,
  loftladder: 0,
};
export const SECRET_DOORS = new Set(['door', 'doubledoor', 'irondoor']);
// mask samples per cell
export function hash2(x, y) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export const NATURAL_EDGE = {
  patchy: 1,
  stonygrass: 1,
  stonydirt: 1,
  dunegrass: 1,
  patchysnow: 1,
  cracked: 1,
  shallows: 1,
  deepwater: 1,
  abyss: 1,
  sunken: 1,
  sludge: 1,
  volcanic: 1,
  basalt: 1,
  lavacracks: 1,
  dirtdark: 1,
  dirtred: 1,
  dirtgrey: 1,
  pathsand: 1,
  tilled: 1,
  cropfield: 1,
  wheatfield: 1,
  lush: 1,
  meadow: 1,
  shore: 1,
  grass: 1,
  dirt: 1,
  sand: 1,
  water: 1,
  cave: 1,
  lava: 1,
  void: 1,
  gravel: 1,
  snow: 1,
  forest: 1,
  mud: 1,
  damp: 1,
  scree: 1,
  fungus: 1,
  pool: 1,
};
/* Underground: 'solid' is unseen rock. Floors painted into it are carved out, and walls are drawn where floor meets rock:
   rough cave walls next to natural floors, dressed stone next to built floors (flagstone, dungeon tiles, cobbles, wood, marble). */
export const SOLID = 'solid';
export const BUILT = {
  flagstone: 1,
  dtiles: 1,
  cobble: 1,
  wood: 1,
  marble: 1,
  setts: 1,
  brick: 1,
  stonepath: 1,
  mossflag: 1,
  ice: 1,
};
export const UNDER_BG = {
  solid: 1,
  cave: 1,
  damp: 1,
  scree: 1,
  dtiles: 1,
  lava: 1,
  void: 1,
  fungus: 1,
  volcanic: 1,
  basalt: 1,
  lavacracks: 1,
  sludge: 1,
};
/* Liquids: where two of them touch they fade into each other over ~1.5 cells, with no ink line. Open-water ones also share one riverbank. */
export const WET = new Set(['water', 'pool', 'shallows', 'deepwater', 'abyss', 'sunken', 'sludge']);
export const SHORE_WET = new Set(['water', 'shallows', 'deepwater', 'abyss', 'sunken']);
export const VOLC = { volcanic: 1, basalt: 1, lavacracks: 1, lava: 1 };
/* v18 blend families: two terrains that share a family fade into each other (no ink line, no brown fringe, no tufts).
   Transition textures sit in two families, so they bridge them. Man-made floors, fields, the sand path and lava have none,
   so they always keep a crisp inked edge. w liquid · g grass · d dirt · s natural stone · a sand · n snow · c cave · v volcanic */
export const FAMS = {
  water: 'w',
  pool: 'w',
  shallows: 'w',
  deepwater: 'w',
  abyss: 'w',
  sunken: 'w',
  sludge: 'w',
  grass: 'g',
  lush: 'g',
  meadow: 'g',
  forest: 'g',
  patchy: 'gd',
  stonygrass: 'gs',
  dunegrass: 'ga',
  patchysnow: 'ngd',
  dirt: 'd',
  dirtdark: 'd',
  dirtred: 'd',
  dirtgrey: 'd',
  cracked: 'd',
  mud: 'd',
  stonydirt: 'ds',
  gravel: 's',
  scree: 'sc',
  sand: 'a',
  shore: 'a',
  snow: 'n',
  cave: 'c',
  damp: 'c',
  fungus: 'c',
  volcanic: 'v',
  basalt: 'v',
  lavacracks: 'v',
};
export const blends = (a, b) => {
  if (a === b) return false;
  const p = FAMS[a],
    q = FAMS[b];
  if (!p || !q) return false;
  for (const c of p) if (q.includes(c)) return true;
  return false;
};
/* ---------- Joined walls ----------
   Solid walls are drawn as one network: one merged shadow, then every ink outline, then every wall body on top, so the
   ink where two segments meet is hidden. Where walls bend, branch or change type, a mitred corner piece of the heaviest wall
   fills the joint; free ends get a squared ink cap. Walls stay separate objects in the map JSON. */
export const JOINW = new Set([
  'castlewall',
  'wall',
  'brickwall',
  'dungeonwall',
  'woodwall',
  'windowwall',
  'brokenplank',
  'drystone',
]);
