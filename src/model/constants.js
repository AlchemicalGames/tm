// Fixed facts about maps. The values match v63 so map files stay compatible both ways.

export const MAP_FORMAT = 1; // written as "tm":1 in map files
export const CELL = 60; // world units per grid cell (object x/y are stored in these units)

export const MIN_SIZE = 4;
export const MAX_SIZE = 200;
export const DEFAULT_COLS = 32;
export const DEFAULT_ROWS = 18;

export const LEVEL_MIN = -5;
export const LEVEL_MAX = 5;
export const MAX_ELEVATION = 3; // raised ground (cliffs): 1 to 3, separate from levels

export const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
export const GRID_STYLES = ['lines', 'dashed', 'dots'];
export const MOODS = ['none', 'warm', 'golden', 'overcast', 'mist', 'night', 'moon', 'underground',
  'torchlit', 'infernal', 'arcane', 'winter', 'parchment'];
export const MAX_WIND = 5;

export const LEVEL_NAME_LENGTH = 40;
export const OBJECT_NAME_LENGTH = 32;

export const isLevelNumber = (value) => Number.isInteger(value) && value >= LEVEL_MIN && value <= LEVEL_MAX;

/** Ground a brand-new level starts with: rock below the surface, open air above it. */
export const defaultGround = (levelNumber) => (levelNumber < 0 ? 'solid' : levelNumber > 0 ? 'open' : 'grass');
