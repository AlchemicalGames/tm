// The editor's tools, by job: placing, walls, the area box, selection, raising ground, levels, the library and
// map settings, with the scene they draw. Each file wires its own buttons in a wire function; wireEditor runs them
// once the editor's HTML is on the page.
import { wireArea } from './area.js';
import { wireCheck } from './check-button.js';
import { wireFlyout } from './flyout.js';
import { wireLevels } from './levels.js';
import { wireLibrary } from './library.js';
import { wirePointer } from './pointer.js';
import { wireSelection } from './selection.js';
import { wireSettings } from './settings.js';

/** Wire the page's controls. The order is the one the buttons were first wired in, which later steps rely on
 * (the library's tiles exist before the flyout fills its icons). */
export function wireEditor() {
  wirePointer();
  wireSelection();
  wireLibrary();
  wireSettings();
  wireFlyout();
  wireArea();
  wireLevels();
  wireCheck();
}
export { $ } from './page.js';
export { checkForget, checkSaved } from './check-button.js';
export { oneStart, startObj } from './party-start.js';
export { SFX_ON, trapSfx } from './trap-sounds.js';
export {
  DIRS,
  DOWNOF,
  UPOF,
  applyWalls,
  curVar,
  findWall,
  gridPt,
  lvDefName,
  lvLabel,
  lvName,
  lvNum,
  wallSegs,
  wallV,
} from './walls.js';
export { edBusy, elevAt, elevStep } from './raise.js';
export {
  drawScene,
  fogAt,
  fogBrushRect,
  openPlayerWindow,
  renderPlayer,
  setFog,
  uiDot,
  vg,
  view,
} from './scene.js';
export {
  KEEPCLEAR,
  NOSCAT,
  SCAT_POOLS,
  SCAT_TYPES,
  SUMMER,
  animTick,
  brushRect,
  handlePos,
  hitObj,
  hugWall,
  inObj,
  jitter,
  paintAt,
  render,
  renderFrame,
  roofDash,
  roofUnder,
  scatRect,
  scatterAt,
  scatterCell,
  setTileView,
  snapAlong,
  snapObj,
  terrAt,
  toWorld,
} from './place.js';
export { fit, setZoom } from './pointer.js';
export {
  HINTS,
  PANE_OF,
  RAIL_OF,
  cloneSet,
  duplicate,
  flipSel,
  lrLabel,
  removeSel,
  reorder,
  rotSel,
  selList,
  setSel,
  setTool,
  stepVar,
  syncSel,
  thumb,
  toggleSel,
} from './selection.js';
export {
  DM_SUB,
  FX_OF,
  INTER,
  INTER_G,
  INTER_ORD,
  MORE_TAGS,
  NAT_GROUND,
  NAT_WATER,
  RUINS,
  RULE_SUB,
  SETS,
  SUB_ORDER,
  TAGS,
  TOK_SUB,
  TRAP_SUB,
  TRAP_VIS,
  TREE_KEYS,
  UICAT,
  V12_TAGS,
  V13_TAGS,
  V14_TAGS,
  V15_TAGS,
  VEH,
  chips,
  chooseStamp,
  drawRecent,
  fillCatSel,
  filterLib,
  lazy,
  lev,
  lib,
  libBtn,
  libTiles,
  matches,
  noteRecent,
  recKey,
  saveFavs,
  setSub,
  showTab,
  stampLabel,
  stampWords,
  stem,
  tagged,
  thumbIO,
  uiCat,
  wordHit,
  wordsOf,
} from './library.js';
export {
  TGROUPS,
  anc,
  bgSel,
  closeModal,
  exportImage,
  moodSel,
  renderExport,
  setPlayer,
  showModal,
  syncUI,
  tlib,
  toast,
  toggleRoofs,
  updateExpInfo,
} from './settings.js';
export {
  Fly,
  applyRoom,
  bucketFill,
  hideMenus,
  lastOf,
  pickAt,
  roomSegs,
  roomSides,
  showInLib,
  syncCur,
  syncOpts,
  wallEdges,
} from './flyout.js';
export {
  AREA,
  AREA_STRUCT,
  PAPERS,
  areaCancel,
  areaCells,
  areaClear,
  areaDo,
  areaFollow,
  areaFromPts,
  areaObjs,
  areaPlace,
  areaShow,
  areaStruct,
  areaWipe,
  closeDlgs,
  copySel,
  drawAreaUI,
  drawMultiUI,
  openDlg,
  pasteClip,
  plural,
  showCtx,
  showDlg,
  showStartDlg,
  showMap,
  syncEmpty,
} from './area.js';
export {
  fillTo,
  lkPick,
  lvDefTo,
  lvGhost,
  lvPlaceTip,
  lvStep,
  lvTravel,
  lvUiDraw,
  syncLvUI,
} from './levels.js';
export { ed } from './state.js';
