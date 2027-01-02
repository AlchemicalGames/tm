// @ts-check
// What the in-person TV lends its plug-ins (wind, weather, wildlife, animated stamps): the same eight capabilities as the
// DM table (src/plugins/table-api.js, built for the table in ../table/plugin-capabilities.js), filled from the viewer and
// the screen's own parts. What only the DM table does (turns, hit points, spell areas cast, the library, sound) is here
// as something that does nothing: the plug-ins don't ask for it on the TV.
import { frameTime } from '../../viewer/draw-frame.js';
import { bldAt, bldSeen, board, OPENABLE, regionAt, roofOn, roofUp, secretHid, stampRoofUp, stampSeen, V } from '../../viewer/board.js';
import { cellVisible } from '../../viewer/roofs.js';
import { tileObjs, tilePut, wantFrame } from '../../viewer/still.js';
import { draw } from '../../viewer/frame.js';
import { inRect, refreshFrames, TB, useTiles, VC } from '../../viewer/tiles.js';
import { $, cam, panning, view, viewRect, vScratch } from '../../viewer/view.js';
import { levelSound, SND_TREE, terrKey } from '../table/screen/level-sound.js';
import { DMGC, FX, fxHides, tokById, tokPlayers, tplCells, tplVisible } from '../table/screen/spell-areas.js';
import { dmOn, dmStill, scr, TV } from '../table/screen/state.js';
import { toast } from '../table/screen/toast.js';
import { tvSend } from '../table/screen/tv-link.js';

const nothing = () => {};

/**
 * @param {{ prefs: any, uiScale: any, frameBeat: () => number, toggleFull: () => void }} page
 * @returns {import('../../plugins/table-api.js').Capabilities}
 */
export function tvCapabilities(page) {
  let masks = 0; // what the Speed test counts on the DM table; nothing reads it here
  const toWorldPt = (e) => {
    const r = view.getBoundingClientRect(),
      sx = e.clientX - r.left,
      sy = e.clientY - r.top;
    return { x: (sx - cam.panX) / cam.zoom, y: (sy - cam.panY) / cam.zoom, sx, sy };
  };
  return {
    game: {
      CB: { on: false, list: [] }, CONDMAP: {}, dispatch: undefined,
      tokById, tokAt: nothing, tokId: () => '', tokPlayers, partySees: tokPlayers, tokChanged: nothing, tokSetHp: nothing,
      deathOf: nothing, hpShow: nothing, cbChanged: nothing, cbEndCombat: nothing, cbInsert: nothing, startPlace: nothing,
      ringTurn: nothing,
    },
    board: {
      V, VC, TB, OPENABLE,
      get rooms() { return board.rooms; },
      get drag() { return scr.DRAG; },
      bldAt, bldSeen, cellVisible, inRect, regionAt, wallsFor: () => () => false, held: '', solidFor: () => () => false, tentOver: () => -1, wayOf: () => ({ each: [], ft: 0 }), trapsUnder: () => [], springTrap: nothing, showLevel: async () => {}, roofOn, roofUp, stampRoofUp, stampSeen, secretHid, terrKey,
      tilePut, tileObjs, DMGC, FX, tplCells, hides: fxHides, tplVisible, fxFire: nothing,
      addScar: nothing, removeScar: nothing, goreHit: nothing, goreAsh: nothing, goreFade: () => false, goreReset: nothing,
    },
    camera: {
      get panX() { return cam.panX; },
      get panY() { return cam.panY; },
      get zoom() { return cam.zoom; },
      get drawTime() { return frameTime.avg; },
      view: /** @type {HTMLCanvasElement} */ (view), viewRect, toWorldPt, panning, dmStill, useTiles, vScratch, frameBeat: page.frameBeat, draw, wantFrame, refreshFrames,
      countMask: () => void masks++,
      setZoom: nothing, rpCentre: undefined, rpGlide: undefined,
      centreOn(p) {
        const b = view.getBoundingClientRect();
        cam.panX = b.width / 2 - p.x * cam.zoom;
        cam.panY = b.height / 2 - p.y * cam.zoom;
        draw();
      },
    },
    net: {
      get role() { return /** @type {'dm' | 'tv' | 'player'} */ (scr.ROLE); },
      RS: null, RP: null, RPS: null, TV, rsOn: () => false, dmOn,
      rsTo: undefined, rpSend: nothing, tvSend, tvPush: nothing,
    },
    ui: {
      $, toast, prefs: page.prefs, uiScale: page.uiScale, PANELS: [],
      get tool() { return null; },
      setTool: nothing, rpMode: undefined, closePanels: nothing, showGridPanel: nothing, showSndPanel: nothing,
      toggleFull: page.toggleFull, hideTokMenu: nothing, monCardHtml: () => '', monCardShow: nothing, monCardHide: nothing,
      effectContext: undefined, showDeathSaves: nothing, speedRun: undefined,
    },
    library: {
      get srd() { return []; },
      get srdByName() { return new Map(); },
      get mapId() { return null; },
      srdLoad: () => Promise.resolve(), addMonsters: () => Promise.resolve(), SPELLS: [], github: null, campaign: () => '',
      saveSession: nothing, saveOpts: nothing, gameSave: nothing, gameLoad: nothing, gameSnap: () => null,
      markSaved: nothing,
    },
    clock: { set: (seconds) => void (scr.clockS = seconds) },
    sound: {
      get on() { return false; }, // the in-person TV never plays sound
      get levels() { return {}; },
      get context() { return null; },
      AMB_KINDS: [], SND_TREE, ambRefresh: nothing, levelSound, noiseBuf: nothing, sfxCtx: nothing,
      sfxKit: nothing, sfxKitTo: nothing, sndBus: nothing, sndGain: () => 0, sndSync: nothing, sndWave: () => 1, verbIR: nothing, fxSound: nothing, playRecorded: nothing,
    },
  };
}
