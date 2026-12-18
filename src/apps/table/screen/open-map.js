// Opening a map on a table screen: the DM table, and the screens that follow it (the TV, a player's page). What only the
// DM table does as a map opens (its tokens, the session, the TV, sound, the hints) comes in through `table`.
import { emit } from '../../../plugins/host.js';
import { isTrap, mapScene, sceneVars } from '../../../engine/scene/index.js';
import { touchFog } from '../../../engine/level-scene.js';
import { CELL } from '../../../stamps/art/index.js';
import { board, buildRegions, keepOpen, V } from '../../../viewer/board.js';
import { computeVisible } from '../../../viewer/roofs.js';
import { rebuildAll, VC } from '../../../viewer/tiles.js';
import { $, cam, view } from '../../../viewer/view.js';
import { load, lvHas, lvStartLevel, lvSwitch } from '../session.js';
import { resetExplore, startRegions } from './explore.js';
import { goreLoad } from './gore.js';
import { SCARC } from './scars.js';
import { scr } from './state.js';
import { toast } from './toast.js';

/** The whole map in view, on whole squares. */
export function fitMap() {
  const W = mapScene.cols * CELL,
    H = mapScene.rows * CELL,
    cw = view.clientWidth,
    ch = view.clientHeight;
  cam.zoom = Math.max(0.02, Math.min(cw / W, ch / H));
  cam.panX = (cw - W * cam.zoom) / 2;
  cam.panY = (ch - H * cam.zoom) / 2;
  const c = CELL * cam.zoom;
  cam.panX = Math.round(cam.panX / c) * c;
  cam.panY = Math.round(cam.panY / c) * c;
}

/**
 * Open a map file's text. `session`: what the DM table kept of play on it (or null). `table` (the DM table's own parts,
 * each optional): tokens(session) the tokens to start with; cleared() play's marks were cleared; reset() the tools in
 * hand were put down; shown() the map is on the board; fit(quiet) fit it in view; opened(session) it is open.
 * Returns false (and says why) if the text isn't a map.
 */
export function openMap(text, name, session, table = {}) {
  let d;
  try {
    d = JSON.parse(text);
  } catch {
    toast('That file isn’t a map saved from the editor.');
    return false;
  }
  if (!d || typeof d !== 'object' || (!Array.isArray(d.objects) && !d.terrain)) {
    toast('That file isn’t a map saved from the editor.');
    return false;
  }
  const refused = load(d);
  if (refused) {
    toast(refused);
    return false;
  }
  V.raw = text;
  V.name = name || 'Map';
  V.loaded = true;
  emit('open', session); // wind and weather pick up the map's (or the session's) settings
  VC.ovLv = null;
  const sl = session && Number.isInteger(session.lvl) ? session.lvl : lvStartLevel();
  if (sl !== mapScene.cur && lvHas(sl)) lvSwitch(sl);
  V.fogStart = [...sceneVars.fogRev];
  buildRegions();
  resetExplore();
  V.lvs = session && session.lvs && typeof session.lvs === 'object' ? session.lvs : {};
  V.tokens = table.tokens ? table.tokens(session) : [];
  V.tpls = session && Array.isArray(session.tpls) ? session.tpls.filter((T) => T && T.sh && isFinite(T.ft)) : [];
  V.scars = [];
  SCARC.clear();
  table.cleared?.();
  goreLoad(session);
  scr.DRAG = null;
  scr.LIVE = null;
  table.reset?.();
  if (session) {
    V.open = new Set((session.open || []).filter(keepOpen));
    V.entered = new Set(session.entered || []);
    V.seen = new Set(session.seen || []);
    V.manual = new Set(session.manual || [...board.rooms.outside]);
    if (Array.isArray(session.fog)) {
      sceneVars.fogRev = new Set(session.fog);
      touchFog();
    }
    if (!session.manual || !session.manual.length) startRegions().forEach((r) => V.manual.add(r));
    if (Array.isArray(session.found)) V.found = new Set(session.found.filter((i) => mapScene.objects[i] && mapScene.objects[i].hid));
    if (Array.isArray(session.sprung)) {
      V.sprung = new Set(session.sprung.filter((i) => mapScene.objects[i] && isTrap(mapScene.objects[i])));
      V.seed = new Map(session.seeds || []);
    }
    if (typeof session.dark === 'boolean') V.dark = session.dark;
    if (typeof session.roofs === 'boolean') V.roofs = session.roofs;
    if (typeof session.grid === 'boolean') mapScene.grid.show = session.grid;
  }
  computeVisible();
  $('startCard').hidden = true;
  $('mapName').hidden = false;
  $('mapName').textContent = V.name.replace(/\.json$/i, '');
  table.shown?.();
  if (session && session.view) {
    cam.zoom = session.view.zoom;
    cam.panX = session.view.panX;
    cam.panY = session.view.panY;
    const c = CELL * cam.zoom;
    cam.panX = Math.round(cam.panX / c) * c;
    cam.panY = Math.round(cam.panY / c) * c;
  } else if (table.fit) table.fit(true);
  else fitMap();
  VC.ov = null;
  VC.tiles = new Map();
  VC.prev = null;
  rebuildAll();
  table.opened?.(session);
  return true;
}
