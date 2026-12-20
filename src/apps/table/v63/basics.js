// Page lookups, what a click opens, and the open and shut door art.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import { vs } from './vars.js';
import { pageRole, playerPage } from '../../../viewer/frame.js';
import { mapScene, sceneVars } from '../../../engine/scene/index.js';
import { L, RR, STAMPS, WOOD, artVars, ddDraw, doorFrame, doorLeaf, fixed } from '../../../stamps/art/index.js';

export const $ = (id) => document.getElementById(id);
export const hover = null;
export const spaceDown = false;
export const drag = null;
export const downloads = null;
/* ======================================================================
   Tabletop Map Viewer — read-only players' screen.
   Everything above this line is the editor's own stamp, terrain, wall and
   lighting code (copied verbatim by build.py), so maps look identical.
   The viewer adds: a cached render (scenery is painted once, not every
   frame), openable doors and windows, dark rooms until their door opens,
   and roofs on buildings until the party goes in (drawn automatically when
   the map has no roof stamps for that building).
   v20: one joined roof per building (wings meet in valleys, not stacked
   roofs), and hovering a roof hides it while the mouse is over it.
   ====================================================================== */
export const VKEY = playerPage() ? 'remote-player' : 'viewer-session'; // TM0.5: a remote player's own settings (as v63)
// v61: a remote player's own settings
vs.ROLE = pageRole();
// v32: 'tv' = the players' screen, driven by the DM window
// v60: a remote player's screen (#join=<code>): the TV view, fed over the network
export const PICS = new Map();
// v61 PRUL: players' live rulers   // v60: remote screens host / player state; token pictures (token id → data URL)
//   // v32: 'tv' = the players' screen, driven by the DM window
