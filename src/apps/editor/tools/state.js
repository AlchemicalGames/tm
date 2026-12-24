// The editor's working state: which tool is in hand, what is selected, the camera, the drag in progress.
// One shared object; every field starts here.
export const ed = {
  playerMode: false,
  // tools and the library
  tool: 'select',
  stampSet: 'made',
  curPane: 'stamps',
  curCat: 'All',
  curStamp: 'tree',
  curTerrain: 'flagstone',
  curWall: 'wall',
  wallMode: 'line',
  ghostRot: 0,
  snapOn: true,
  favs: new Set(),
  recents: [],
  // selection and editing
  sel: null,
  multi: new Set(),
  picked: null,
  clip: null,
  hover: null,
  drag: null,
  spaceDown: false,
  anchor: [0.5, 0.5],
  edBusyT: 0,
  edFirst: false,
  // the view
  zoom: 1,
  panX: 0,
  panY: 0,
  tileView: false,
  edAnims: [],
  peek: null,
  ring: null, // what Check map points at
  // the player window and the trap sounds
  pwin: null,
  pcv: null,
  SFX_CTX: null,
};
