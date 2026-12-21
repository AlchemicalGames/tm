// Settings, caches and counters of the scene being drawn, shared by the scene drawing files.
// Every field starts here, so no file has to load before another: the first import of this file sets them all.

/* Grid look is a display setting, not map data: the editor always uses GRID_LOOK; the viewer lets the DM change it per screen. */
export const GRID_LOOK = { color: '#22180a', opacity: 0.5, width: 1.5 };

export const sceneVars = {
  gridLook: { ...GRID_LOOK },
  // fog of war: revealed cells and their version
  fogRev: new Set(),
  fogVer: 0,
  /* Terrain change tracking: caches key on terrVer instead of re-serialising the terrain every frame */
  terrVer: 0,
  terrFP: undefined,
  // animated stamps (steam, smoke): on, and the length of one loop in ms
  ANIM_ON: true,
  ANIM_T: 2600,
  // glow from lit terrain (mood.js)
  tglow: { key: null, d: null },
  /* Stamp sprites are capped by memory (objects.js). The editor gives each frame a time budget for drawing new sprites
     (spriteDeadline); past it, a sprite of the same stamp at another size stands in (or nothing yet) and the frame is
     drawn again, so a big map fills in over a few frames instead of freezing. The viewer never sets a deadline. */
  spriteBytes: 0,
  spriteDeadline: Infinity,
  spriteDeferred: false,
  spriteFloor: 0,
  // the fog of war picture (objects.js fogMask)
  fogC: { ver: -1, c: null },
  // ground blend masks and the solid rock rim (terrain-blend.js)
  maskCache: { key: null, masks: [] },
  carveCache: { key: null, d: null },
  // ground painting (terrain-paint.js): the layer canvas and raised ground levels
  layerC: null,
  elevCache: { key: null, levels: [] },
};
