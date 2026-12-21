// What every table screen (the DM table, the TV, a player's page) shares about this screen: its role, what is being
// dragged or measured live, the hovers that draw a badge, the tool in hand, and the link to the TV window. The
// Speed test also counts here: maskN (sight masks redrawn) and netRx (updates a player's page received), unset until counted.
import { V } from '../../../viewer/board.js';

/** This screen's working state. ROLE: 'dm' or 'tv' (a player's page runs as 'tv' too). */
export const scr = {
  ROLE: 'dm', LIVE: null, DRAG: null, DTAG: true, hoverDoor: -1, hoverLink: -1, hoverTrap: -1, hoverHid: -1, hoverLinkT: undefined, clockS: undefined,
  // the pointer's gesture (set in pointer.js), the tool in hand and the party being placed
  ptr: null, vTool: null, PLACE: null,
  // tokens: the hovered one, whose turn ring shows (the play plug-in), death save marks for everyone, the id counter
  hoverTok: null, turnRing: undefined, showDs: undefined, tokSeq: 0,
  // the ruler; spell areas: the one being chosen (TPLC), placed (TPLP), hovered in the panel (TPLHOV), the moving effect
  // being dragged (FXD); their ground marks: on or off, the cast counter, the hovered spell whose outline shows (HOVT)
  RULER: null, TPLC: { nm: 'Fireball', sh: 'sphere', ft: 20, w: 5, dmg: 'fire', ang: 0 }, TPLP: null, TPLHOV: null, FXD: null,
  SCAR_ON: true, castN: 0, HOVT: null,
  // the token whose menu is open, the party list (Creatures panel), the map's id in the library (null: opened from a file)
  menuTok: null, PARTY: { name: 'My party', members: [] }, libId: null,
  // the hovered chest; timers: saving the session, the grid panel, the camera snap and its zoom, the idle toolbar, Reset's
  // second click; a level being opened; the DM screen standing still; the last ping; what was sent the TV and when; files
  // being dragged over the page; when the map last changed and was last saved
  hoverChest: -1, saveT: 0, gridT: 0, snapAnim: 0, snapZT: 0, idleT: 0, resetArm: 0, resetT: 0, vGoing: false, DMS_WAS: false,
  lastPing: null, tvPushT: 0, tvViewT: 0, tvViewAt: 0, liveT: 0, liveAt: 0, dragN: 0, changedAt: undefined, savedAt: undefined,
};

export const TV = {
  bc: null,
  win: null,
  seen: new Set(),
  linked: false,
  mapId: '',
  size: null,
  view: null,
  sig: '',
  openSig: '',
  pend: null,
  hiAt: 0,
};
/* ---------- who sees what ---------- */
export const dmOn = () => scr.ROLE === 'dm' && (V.markers || V.screens === 'two' || V.screens === 'own');
/* ---------- 4. the DM screen when a TV window shows the players' view: no animation at all ---------- */
export function dmStill() {
  return scr.ROLE === 'dm' && TV.linked && V.screens === 'two';
}
