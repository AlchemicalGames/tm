// What every table screen (the DM table, the TV, a player's page) shares about this screen: its role, what is being
// dragged or measured live, the hovers that draw a badge, and the link to the TV window. The v63 code still reads these as
// `vs` fields (an adapter in v63/vars.js).
import { V } from '../../../viewer/board.js';

/** This screen's working state. ROLE: 'dm' or 'tv' (a player's page runs as 'tv' too). */
export const scr = { ROLE: 'dm', LIVE: null, DRAG: null, DTAG: true, hoverDoor: -1, hoverLink: -1, hoverTrap: -1, hoverHid: -1, hoverLinkT: undefined, clockS: undefined };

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
