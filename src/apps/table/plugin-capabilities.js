// @ts-check
// Builds what the DM table lends the plug-ins: eight named capabilities (the contract, with what each may change, is
// src/plugins/table-api.js; the type check compares the two). The table's shared state (cam, scr, snd, board) stops here: plug-ins read
// it through the getters below and change it only through the functions.

/**
 * @param {object} from
 * @param {typeof import('./table.js')} from.table the table's own code
 * @param {typeof import('./net-link.js')} from.link after the page knows its role
 * @param {any} from.game the game coordinator (the DM's table only)
 * @param {Partial<typeof import('./dm/host-index.js') & typeof import('../player/parts.js')>} from.remote the remote screens' code (null on the TV)
 * @param {{ prefs: any, uiScale: any, github: any, campaign: () => string, frameBeat: () => number, speedRun: any }} from.page
 * @returns {import('../../plugins/table-api.js').Capabilities}
 */
export function capabilities({ table: T, link, game, remote, page }) {
  const { cam, scr, snd, board } = T;
  const R = remote || {};
  return {
    game: {
      CB: T.CB, CONDMAP: T.CONDMAP, dispatch: game && game.dispatch,
      tokById: T.tokById, tokAt: T.tokAt, tokId: T.tokId, tokPlayers: T.tokPlayers, partySees: R.partySees || T.tokPlayers, tokChanged: T.tokChanged, tokSetHp: T.tokSetHp,
      deathOf: T.deathOf, hpShow: T.hpShow, cbChanged: T.cbChanged, cbEndCombat: T.cbEndCombat, cbInsert: T.cbInsert, startPlace: T.startPlace,
      ringTurn: (id) => void (scr.turnRing = id),
    },
    board: {
      V: T.V, VC: T.VC, TB: T.TB, OPENABLE: T.OPENABLE,
      get rooms() { return board.rooms; },
      get drag() { return scr.DRAG; },
      bldAt: T.bldAt, bldSeen: T.bldSeen, cellVisible: T.cellVisible, inRect: T.inRect, regionAt: T.regionAt,
      get held() { return scr.ptr && scr.ptr.mode === 'tok' && scr.ptr.moved ? scr.ptr.tok.id : ''; },
      wallsFor: R.wallsFor || T.wallsFor, solidFor: R.solidFor, tentOver: R.tentOver, wayOf: R.wayOf, trapsUnder: R.trapsUnder, springTrap: T.springTrap,
      showLevel: (lv) => T.vGo(lv, null, []),
      roofOn: T.roofOn, roofUp: T.roofUp, stampRoofUp: T.stampRoofUp, stampSeen: T.stampSeen, secretHid: T.secretHid, terrKey: T.terrKey,
      tilePut: T.tilePut, tileObjs: T.tileObjs, DMGC: T.DMGC, FX: T.FX, tplCells: T.tplCells, hides: T.fxHides, tplVisible: T.tplVisible, fxFire: T.fxFire,
      addScar: T.addScar, removeScar: T.removeScar, goreHit: T.goreHit, goreAsh: T.goreAsh, goreFade: T.goreFade, goreReset: T.goreReset,
    },
    camera: {
      get panX() { return cam.panX; },
      get panY() { return cam.panY; },
      get zoom() { return cam.zoom; },
      get drawTime() { return T.frameTime.avg; },
      view: /** @type {HTMLCanvasElement} */ (T.view), viewRect: T.viewRect, toWorldPt: T.toWorldPt, panning: T.panning, dmStill: T.dmStill, useTiles: T.useTiles,
      vScratch: T.vScratch, frameBeat: page.frameBeat, draw: T.draw, wantFrame: T.wantFrame, refreshFrames: T.refreshFrames,
      countMask: () => void (scr.maskN = (scr.maskN || 0) + 1),
      setZoom: T.setZoom, rpCentre: R.rpCentre, rpGlide: R.rpGlide,
      centreOn(p) {
        const b = T.view.getBoundingClientRect();
        cam.panX = b.width / 2 - p.x * cam.zoom;
        cam.panY = b.height / 2 - p.y * cam.zoom;
        T.draw();
      },
    },
    net: {
      get role() { return /** @type {'dm' | 'player' | 'tv'} */ (scr.ROLE); },
      RS: link.RS, RP: link.RP, RPS: link.RPS, TV: T.TV, rsOn: link.rsOn, dmOn: T.dmOn,
      rsTo: R.rsTo, rpSend: link.rpSend, tvSend: T.tvSend, tvPush: T.tvPush,
    },
    ui: {
      $: T.$, toast: T.toast, prefs: page.prefs, uiScale: page.uiScale, PANELS: T.PANELS,
      get tool() { return scr.vTool; },
      setTool: T.setTool, rpMode: R.rpMode, closePanels: T.closePanels, showGridPanel: T.showGridPanel, showSndPanel: T.showSndPanel,
      toggleFull: T.toggleFull, hideTokMenu: T.hideTokMenu, monCardHtml: T.monCardHtml, monCardShow: T.monCardShow, monCardHide: T.monCardHide,
      effectContext: T.fxCtx, showDeathSaves: (on) => void (scr.showDs = on), speedRun: page.speedRun,
    },
    library: {
      get srd() { return T.MONSTERS.data; },
      get srdByName() { return T.MONSTERS.names; },
      get mapId() { return scr.libId; },
      srdLoad: T.srdLoad, addMonsters: T.addMonsters, SPELLS: T.SPELLS, github: page.github, campaign: page.campaign,
      saveSession: T.saveSession, saveOpts: T.saveOpts, gameSave: T.gameSave, gameLoad: T.gameLoad, gameSnap: T.gameSnap,
      markSaved: () => void (scr.savedAt = Date.now()),
    },
    clock: { set: (seconds) => void (scr.clockS = seconds) },
    sound: {
      get on() { return snd.SFX_ON; },
      get levels() { return snd.SND; },
      get context() { return snd.SFX_CTX; },
      AMB_KINDS: T.AMB_KINDS, SND_TREE: T.SND_TREE, ambRefresh: T.ambRefresh, levelSound: T.levelSound, noiseBuf: T.noiseBuf, sfxCtx: T.sfxCtx,
      sfxKit: T.sfxKit, sfxKitTo: T.sfxKitTo, sndBus: T.sndBus, sndGain: T.sndGain, sndSync: T.sndSync, sndWave: T.sndWave, verbIR: T.verbIR, fxSound: T.fxSound, playRecorded: T.playRecorded,
    },
  };
}
