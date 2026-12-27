// Every stamp, ground and drawing-kit name, in one place.
// Import from here, never from the files beside it: this index is what registers them. Each art file only declares
// at load; its register() adds its stamps, walls and grounds to the shared tables. Later files adjust stamps defined in
// earlier ones, so the order below is the one v63 ran them in.
import { register as textureKit } from '../../terrain/art/texture-kit.js';
import { register as groundsPathsWater } from '../../terrain/art/grounds-paths-water.js';
import { register as transitions } from '../../terrain/art/transitions.js';
import { register as draw } from '../kit/draw.js';
import { register as coreSet } from './core-set.js';
import { register as dungeonNature } from './dungeon-nature.js';
import { register as furnitureTransport } from './furniture-transport.js';
import { register as cabinTown } from './cabin-town.js';
import { register as gravesCamp } from './graves-camp.js';
import { register as wearDetails } from './wear-details.js';
import { register as tableware } from './tableware.js';
import { register as householdFishing } from './household-fishing.js';
import { register as yardWaterside } from './yard-waterside.js';
import { register as foliageFarm } from './foliage-farm.js';
import { register as rocksPaths } from './rocks-paths.js';
import { register as farmFences } from './farm-fences.js';
import { register as brokenFences } from './broken-fences.js';
import { register as battleCastle } from './battle-castle.js';
import { register as castleWalls } from './castle-walls.js';
import { register as shipsWater } from './ships-water.js';
import { register as waterfallRoofs } from './waterfall-roofs.js';
import { register as hutsVolcanic } from './huts-volcanic.js';
import { register as sewersForest } from './sewers-forest.js';
import { register as ruinsRidges } from './ruins-ridges.js';
import { register as traps } from './traps.js';
import { register as variants } from './variants.js';
import { register as animated } from './animated.js';
import { register as lairsPrison } from './lairs-prison.js';
import { register as trapDevices } from './trap-devices.js';
import { register as interiorsTown } from './interiors-town.js';
import { register as curiosMills } from './curios-mills.js';
import { register as workshopsGraves } from './workshops-graves.js';
import { register as coldMines } from './cold-mines.js';
import { register as flamesEffects } from './flames-effects.js';
import { register as animatedScenery } from './animated-scenery.js';
import { register as windStamps } from './wind-stamps.js';
import { register as stairsDoors } from './stairs-doors.js';
import { register as shelters } from './shelters.js';
import { register as graveyard } from './graveyard.js';

for (const register of [
  textureKit,
  groundsPathsWater,
  transitions,
  draw,
  coreSet,
  dungeonNature,
  furnitureTransport,
  cabinTown,
  gravesCamp,
  wearDetails,
  tableware,
  householdFishing,
  yardWaterside,
  foliageFarm,
  rocksPaths,
  farmFences,
  brokenFences,
  battleCastle,
  castleWalls,
  shipsWater,
  waterfallRoofs,
  hutsVolcanic,
  sewersForest,
  ruinsRidges,
  traps,
  variants,
  animated,
  lairsPrison,
  trapDevices,
  interiorsTown,
  curiosMills,
  workshopsGraves,
  coldMines,
  flamesEffects,
  animatedScenery,
  windStamps,
  stairsDoors,
  shelters,
  graveyard,
]) register();
export {
  CELL,
  PAINTS,
  TAU,
  TEX_PX,
  TEX_WORLD,
  TINK,
  bondSegs,
  bondTiles,
  gridTiles,
  hatchClusters,
  hsl2rgb,
  mulberry,
  paintMap,
  recolor,
  rgb2hsl,
  scratches,
  speckle,
  ticks,
  watercolorize,
  wrap,
} from '../../terrain/art/texture-kit.js';
export { TERRAIN } from '../../terrain/art/grounds.js';
export { caustics, crackNet, dirtGen, ripples } from '../../terrain/art/grounds-paths-water.js';
export { TEX, TEX_MAKE, blobMask, overlayTex, rocksTex, tex, tuftsTex } from '../../terrain/art/transitions.js';
export {
  C,
  GOLD,
  INK,
  INK_RGB,
  L,
  P,
  PAL,
  RR,
  WA,
  WOOD,
  WOOD_D,
  ampFor,
  bareCrown,
  book,
  candle,
  dfm,
  doorFrame,
  doorLeaf,
  finish,
  flame,
  foliage,
  glow,
  hatch,
  hsl,
  inkify,
  lumpArc,
  lumpPath,
  matTexture,
  mute,
  muteCache,
  rrPts,
  seasonRGB,
  tracePts,
  treeClumps,
  wash,
} from '../kit/draw.js';
export { STAMPS, WALLS, WE, glowC, hx, jTicks, rockShape, wBody } from './core-set.js';
export { BLANKETS, PLANK, RUGS, fixed } from './cabin-town.js';
export { BOARD, DARK, MUD, ROPE, blob, boards, bootPrint, leaf, twig } from './wear-details.js';
export { PAL_BIRCH, STRAW, blades, crow, taper } from './foliage-farm.js';
export { WALLS3 } from './farm-fences.js';
export { WALLS2 } from './broken-fences.js';
export {
  BTEAM,
  CHAR,
  STEEL,
  STEEL_D,
  STONE_C,
  STONE_D,
  STONE_L,
  bArrowAt,
  bEmbers,
  bFlame,
  bRing,
  bShieldShape,
  bSoldier,
  bSoot,
  bSword,
} from './battle-castle.js';
export { BONE, BONE_D, WALLS4, bBone } from './castle-walls.js';
export {
  CANVAS,
  HULL_D,
  PLANK14,
  RMATS,
  ROOFMAT,
  SLATE,
  cannonAt,
  chimneyAt,
  coil,
  coneRoof,
  foamRing,
  grate,
  hullHW,
  hullPts,
  lavaBlob,
  mastAt,
  ridge,
  roofFacet,
  roofSet,
  shipHull,
  shipWheel,
  stake,
} from './ships-roofs-caves.js';
export { EXTRA, RECAT, TP, TRAP_KINDS, WALLS5, fxPuff, trapIcon } from './traps.js';
export {
  DUN_EXTRA,
  FURN_EXTRA,
  ROCKS,
  ROCK_EXTRA,
  TRAVEL_EXTRA,
  TREES,
  TREE_EXTRA,
  WALL_EXTRA,
} from './variants.js';
export {
  ANIM_STILL,
  FLAMES,
  PLUME,
  TIDES,
  WIND,
  flameBlob,
  flameFrame,
  flameSparks,
  plumeFrame,
  rippleFrame,
  rippleRing,
  tideFrame,
  windGust,
  windL,
  windT,
} from './animated.js';
export {
  SPR41,
  ST41,
  V41_KEYS,
  blit41,
  bone41,
  bonePile41,
  chain41,
  egg41,
  ell41,
  leaves41,
  nestRing41,
  skull41,
  spider41,
  spr41,
  swirl41,
  teeth41,
  tr41,
  web41,
} from './lairs-dungeon.js';
export { BARW, keg41, mug41 } from './interiors-town.js';
export { MILL_HUB, MILL_L, arm41, millArms41, millBody41, millCap, millTail, millTower, wheel41 } from './curios-mills.js';
export { cactus41 } from './workshops-graves.js';
export {
  ARC,
  BUB,
  FEL,
  FIRE41,
  FLAME_MIG,
  PORT,
  RIVER,
  WARM,
  WFS,
  box41,
  bubbleFrame,
  disc41,
  fade41,
  fire41,
  halo41,
  mistFrame,
  riverFrame,
  sprayFrame,
} from './flames-effects.js';
export {
  ANTS,
  FOG41,
  GLYPH,
  MILLA,
  MUSH,
  MUSH_PTS,
  WORM,
  antFrame,
  fogFrame,
  mushFrame,
  portalFrame,
  sailsFrame,
  wheelFrame,
  wormFrame,
} from './animated-scenery.js';
export {
  W53BAN,
  W53FLAG,
  W53SOCK,
  W53TENT,
  W53VANE,
  W53VP,
  W53VS,
  W53WASH,
  w53Banner,
  w53Cloth,
  w53Flag,
  w53Post,
  w53Shade,
  w53Sock,
  w53Tent,
  w53Vane,
  w53VaneAng,
  w53VanePath,
  w53Wash,
} from './wind-objects.js';
export { W53 } from './wind-stamps.js';
export {
  DDOOR,
  chestInside47,
  cutSteps47,
  ddDraw,
  ddFrame,
  ddLeaf,
  grandStairs47,
  ironRungs47,
  loftLadder47,
  logSteps47,
  pathSteps47,
  ropeLadder47,
  sh47,
  slab47,
  stone47,
  tokenDisc,
  tuft47,
  wfallFrame,
  wfallRocks42,
  woodStairs47,
} from './stairs-doors.js';
export {
  HUT_CUR,
  HUT_WALL,
  RIDGE_CV,
  SHELTERS,
  curtainBunch,
  curtainFlap,
  hutRoof,
  knownIcon,
  shelterCols,
  shelterDark,
  shelterGeo,
  shelterWalls,
  tentRoof,
} from './shelters.js';
export {
  BUILT,
  FAMS,
  JOINW,
  LINKS,
  MOODS,
  NATURAL_EDGE,
  SECRET_DOORS,
  SHORE_WET,
  SOLID,
  UNDER_BG,
  VOLC,
  WET,
  blends,
  hash2,
} from '../kit/tables.js';
export { TM1_STAMPS } from './graveyard.js';
export { artVars } from '../kit/art-vars.js';
