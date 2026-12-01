// What the picture tests compare with v63. tools/golden-v63.mjs records these from the frozen v63 page
// (`pictures` command) and tests/e2e/pictures.test.mjs draws the same things with TM1.

export const SPRITE_RES = 32; // pixels per grid square in the stamp sheets
export const SHEET_WIDTH = 2048;
export const SHEET_MAX_HEIGHT = 4096;
export const GROUND_CROP = 128; // top-left corner of each 512-pixel ground texture
export const GROUNDS_PER_ROW = 16;
export const MAP_PICTURE = { width: 1280, height: 720 };

/** A pixel counts as different when any channel is further apart than this (allows anti-aliasing noise). */
export const CHANNEL_TOLERANCE = 8;
/** The plan's limit: at most 1% of the pixels of a picture may differ. */
export const MAX_DIFFERENT = 0.01;

/**
 * Stamps whose picture is mostly a letter: text is drawn by the computer's font engine, which smooths the
 * same font slightly differently on different machines (GitHub's machine vs Claude's workspace), and on a
 * small sprite that is several percent of its pixels. Only the retired Monster / NPC token does this.
 */
export const SPRITE_LIMITS = { token: 0.15 };

// Whole maps: fixture file, top-level fields to change before loading, the level and what is drawn on top.
export const MAP_CASES = [
  { name: 'demo-catalog', file: 'demo-catalog.json', level: 0, grid: true },
  { name: 'grounds', file: 'grounds.json', level: 0, grid: true },
  { name: 'grounds-hard-edges', file: 'grounds.json', change: { smooth: false, shore: false }, level: 0, grid: true },
  { name: 'grounds-winter', file: 'grounds.json', change: { season: 'winter', grid: { show: true, style: 'dots' } }, level: 0, grid: true },
  { name: 'grounds-night', file: 'grounds.json', change: { mood: { type: 'night', strength: 1 }, paper: false, grain: false }, level: 0, grid: false },
  { name: 'levels-cellar-dm', file: 'levels.json', level: -1, grid: true, fog: true, dmMarkers: true },
  { name: 'levels-ground', file: 'levels.json', level: 0, grid: true },
  { name: 'levels-upstairs', file: 'levels.json', level: 1, grid: true },
  { name: 'demo-catalog-no-roofs', file: 'demo-catalog.json', change: { roofs: false, season: 'autumn' }, level: 0, grid: false },
  { name: 'old-format', file: 'old-format.json', level: 0, grid: true, dmMarkers: true },
];

/** The sprites recorded for one stamp: every variant; for plants also the other seasons; joined walls also stretched. */
export function spriteCasesFor({ key, variants, seasonal, evergreen, joined, animated }) {
  if (animated) return []; // animated stamps have no sprite; whole-map pictures cover their still frame
  const seasons = [''];
  if (seasonal) seasons.push(...(evergreen ? ['winter2'] : ['spring0', 'autumn1', 'winter2']));
  const lengths = joined ? [0, 2.5] : [0];
  const cases = [];
  for (let v = 0; v < variants; v++) for (const sk of seasons) for (const jl of lengths) cases.push({ key, v, sk, jl });
  return cases;
}

export function applyChange(mapText, change) {
  return change ? JSON.stringify({ ...JSON.parse(mapText), ...change }) : mapText;
}
