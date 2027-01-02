// @ts-check
// What the DM table lends the plug-ins: eight named capabilities, each with what it reads and what it may change. The
// plug-ins never import the table (apps layer) and never see its shared state (`vs`); the table hands these over once,
// before any plug-in starts (bindTable, called by src/plugins/host.js startPlugins()), and builds them in
// src/apps/table/plugin-capabilities.js. A plug-in that needs more adds it to the capability it belongs to, in both files.
//
// Reading is a property or a function that returns something. What is listed under "Changes" is all a plug-in may change;
// a plain property here can't be assigned to. What a plug-in offers the table goes the other way: provide() in host.js.

/**
 * @typedef {any} Token a creature or object on the board
 * @typedef {{ x: number, y: number }} Point
 * @typedef {{ x: number, y: number, w: number, h: number }} Rect
 * @typedef {any} Player a joined player, as the DM's table keeps them (host.js), or a player's own state
 */

/**
 * The creatures, hit points, conditions and turns.
 * Reads: `CB` (the initiative queue), `CONDMAP`, the tokens, `deathOf`, `tokPlayers` (may players see it?).
 * Changes: hit points, conditions and turns only by a command (`dispatch`, on the DM's table only); `tokChanged` after
 * changing anything else on a token; the queue through `cbInsert`, `cbChanged`, `cbEndCombat`; placing with `startPlace`.
 * @typedef {object} Game
 * @property {any} CB
 * @property {Record<string, any[]>} CONDMAP condition → [id, name, letters, colour]
 * @property {(command: import('../game/transition.js').Command) => import('../game/transition.js').Result} dispatch
 * @property {(id: string) => Token} tokById
 * @property {(p: any) => Token} tokAt
 * @property {() => string} tokId a new token's id
 * @property {(t: Token, x?: number, y?: number) => boolean} tokPlayers may the players see it, on the level on the screen?
 * @property {(t: Token, x?: number, y?: number) => boolean} partySees the same on whichever level it is (a level with nobody of the party on it: no)
 * @property {(...info: any[]) => void} tokChanged save, send and draw the tokens
 * @property {(t: Token, hp: number) => void} tokSetHp
 * @property {(t: Token) => any} deathOf
 * @property {(t: Token, info: any) => void} hpShow
 * @property {() => void} cbChanged
 * @property {() => void} cbEndCombat
 * @property {(entry: any) => any} cbInsert
 * @property {(list: any[], label?: string) => void} startPlace
 * @property {(id: string | undefined) => void} ringTurn the gold ring round the token whose turn it is
 */

/**
 * The open map: walls, rooms, roofs, what can be seen, marks on the ground, spell areas.
 * Reads: everything but the changes below.
 * Changes: marks (`addScar`, `removeScar`, `goreHit`, `goreAsh`, `goreFade`, `goreReset`); a spell area with `fxFire`.
 * @typedef {object} Board
 * @property {any} V the open map and what play has done to it (tokens, doors, light)
 * @property {any} VC the prepared tiles
 * @property {number} TB the margin round each tile, px
 * @property {Record<string, any>} OPENABLE
 * @property {any} rooms the map's rooms, walls and doors (null before a map is open)
 * @property {any} drag the token being dragged and its path, or null
 * @property {(o: any) => number} bldAt
 * @property {(bi: number) => boolean} bldSeen
 * @property {(x: number, y: number) => boolean} cellVisible
 * @property {(o: any, r: Rect, m?: number) => boolean} inRect
 * @property {(px: number, py: number) => number} regionAt
 * @property {string} held the token the DM has in hand right now ('' for none): it is nowhere yet
 * @property {(t: Token, sight?: boolean) => (x: number, y: number, dx: number, dy: number) => boolean} wallsFor does a wall or closed door stop its step? (sight: a look or a shot, which passes a window) On the DM table on any level, elsewhere on the open one
 * @property {(t: Token) => (x: number, y: number) => boolean} solidFor is this square solid rock, on its level? (the DM table)
 * @property {(t: { x: number, y: number, lv: number }) => number} tentOver the shut tent over this place (its number on the map), or -1 (the DM table)
 * @property {(t: Token, was: { x: number, y: number }) => { each: number[][], ft: number }} wayOf the way it walked from there: every square's middle, the start first, and the feet it cost (the DM table)
 * @property {(t: Token, each: number[][]) => { i: number, name: string }[]} trapsUnder the unsprung traps it steps on along these places (the DM table)
 * @property {(i: number) => void} springTrap spring (or re-arm) a trap on the level on the screen
 * @property {(lv: number) => Promise<void>} showLevel the DM looks at another level; nobody goes along
 * @property {(bi: number) => boolean} roofOn
 * @property {(bi: number) => boolean} roofUp
 * @property {(o: any) => boolean} stampRoofUp
 * @property {(o: any) => boolean} stampSeen
 * @property {(i: any) => boolean} secretHid
 * @property {(x: number, y: number) => string} terrKey
 * @property {any} tilePut
 * @property {any} tileObjs
 * @property {Record<string, any>} DMGC damage type → colour
 * @property {Record<string, any>} FX
 * @property {(T: any) => any} tplCells
 * @property {(x: number, y: number) => boolean} hides is this place inside a cloud or darkness that hides what is in it from the players?
 * @property {(T: any) => boolean} tplVisible
 * @property {(T: any) => any} fxFire
 * @property {(T: any) => any} addScar
 * @property {(id: any) => void} removeScar
 * @property {(t: Token, dmg: number, before: number) => void} goreHit
 * @property {(T: any) => void} goreAsh
 * @property {() => boolean} goreFade
 * @property {() => void} goreReset
 */

/**
 * This screen's view of the map, and asking for a new picture.
 * Reads: `panX`, `panY`, `zoom`, `view` (the canvas), `viewRect`, `toWorldPt`, whether it is moving.
 * Changes: `setZoom`, `centreOn`, `rpCentre`, `rpGlide` (a player's page); `draw`, `wantFrame`, `refreshFrames` ask for a frame.
 * @typedef {object} Camera
 * @property {number} panX
 * @property {number} panY
 * @property {number} zoom
 * @property {HTMLCanvasElement} view
 * @property {() => Rect} viewRect
 * @property {(e: any) => any} toWorldPt
 * @property {() => boolean} panning
 * @property {() => boolean} dmStill the DM's screen holds still (the TV shows the movement)
 * @property {() => boolean} useTiles
 * @property {(n: any, w: number, h: number) => any} vScratch
 * @property {() => number} frameBeat
 * @property {number} drawTime how long a frame has been taking, ms
 * @property {() => void} countMask a fog or mood mask was built (the Speed test counts them)
 * @property {() => void} draw
 * @property {(ms?: number) => void} wantFrame
 * @property {(fade?: any) => void} refreshFrames
 * @property {(z: number, sx?: number, sy?: number) => void} setZoom
 * @property {(p: Point) => void} centreOn
 * @property {(first?: any) => void} [rpCentre]
 * @property {(r?: any) => void} [rpGlide]
 */

/**
 * The other screens.
 * Reads: `role`, `RS` (the DM's table: joined players), `RP` and `RPS` (a player's page: its link and state), `TV`, `rsOn`, `dmOn`.
 * Changes: nothing here; `rsTo` (DM → one player), `rpSend` (player → DM), `tvSend` (DM → every screen), `tvPush` (the state again) send.
 * @typedef {object} Net
 * @property {'dm' | 'tv' | 'player'} role
 * @property {any} RS
 * @property {any} RP
 * @property {any} RPS
 * @property {any} TV
 * @property {() => boolean} rsOn
 * @property {() => boolean} dmOn
 * @property {(p: Player, m: any) => void} [rsTo]
 * @property {(m: any) => void} rpSend
 * @property {(m: any) => void} tvSend
 * @property {() => void} tvPush
 */

/**
 * The page round the map: its panels, pop-ups, tools and settings.
 * Reads: `tool`, `prefs.getItem`, `uiScale`, `effectContext` (what an effect's pop-up needs to know).
 * Changes: `setTool`, `rpMode` (a player's tool), the panels, `prefs.setItem`, `uiScale.set`, `showDeathSaves`.
 * @typedef {object} Ui
 * @property {(id: string) => any} $
 * @property {(m: string, tv?: any) => any} toast
 * @property {{ getItem(name: string): string | null, setItem(name: string, text: string): void }} prefs
 * @property {any} uiScale
 * @property {string[]} PANELS
 * @property {string | null} tool
 * @property {(t: string | null) => void} setTool
 * @property {(m: any) => any} [rpMode]
 * @property {() => void} closePanels
 * @property {(on?: boolean) => void} showGridPanel
 * @property {(on?: boolean) => void} showSndPanel
 * @property {() => void} toggleFull
 * @property {() => void} hideTokMenu
 * @property {(m: any, t?: Token, pin?: any) => string} monCardHtml
 * @property {(t: Token, cx: number, cy: number, pin?: any) => void} monCardShow
 * @property {(pinToo?: any) => void} monCardHide
 * @property {() => any} effectContext
 * @property {(on: boolean) => void} showDeathSaves the death save marks on this player's screen
 * @property {(onTick: (done: number) => void) => Promise<{ s: any, html: string }>} speedRun
 */

/**
 * Monsters, spells, and where games are kept.
 * Reads: `srd` and `srdByName` (null until `srdLoad` has run), `SPELLS`, `campaign`, `mapId`, `github` (the DM's library).
 * Changes: `addMonsters`, `saveSession`, `saveOpts`, `gameSave`, `gameLoad`, `markSaved`, and the library's own save calls.
 * @typedef {object} Library
 * @property {any} srd
 * @property {any} srdByName
 * @property {() => any} srdLoad
 * @property {(M: any) => Promise<any>} addMonsters
 * @property {any[]} SPELLS
 * @property {any} github
 * @property {() => string} campaign
 * @property {string | null} mapId
 * @property {(withMap?: any) => void} saveSession
 * @property {() => void} saveOpts
 * @property {(name?: string) => void} gameSave
 * @property {(text: string, fname?: string) => any} gameLoad
 * @property {(name?: string) => any} gameSnap
 * @property {() => void} markSaved the session was saved just now
 */

/**
 * The game clock, kept by the play plug-in. Changes: `set` (seconds; undefined when no clock runs) ages marks on the ground.
 * @typedef {object} Clock
 * @property {(seconds: number | undefined) => void} set
 */

/**
 * Sound. Reads: `on`, `levels`, `context` (null until a sound has played), the sound kits. Changes: `ambRefresh`, `sndSync`.
 * @typedef {object} Sound
 * @property {boolean} on
 * @property {any} levels
 * @property {AudioContext | null} context
 * @property {any[]} AMB_KINDS
 * @property {Record<string, any>} SND_TREE
 * @property {() => void} ambRefresh
 * @property {() => any} levelSound
 * @property {(A: any, brown?: any) => any} noiseBuf
 * @property {() => any} sfxCtx
 * @property {(vol?: any, wet?: any, cat?: any) => any} sfxKit
 * @property {(K: any) => any} sfxKitTo
 * @property {(k: string) => any} sndBus
 * @property {(k: string) => number} sndGain
 * @property {() => void} sndSync
 * @property {(k: string) => number} sndWave
 * @property {(A: any) => any} verbIR
 * @property {(T: any) => any} fxSound
 * @property {(name: string, cat: string, made: () => void, wet?: number) => void} playRecorded
 */

/** @typedef {{ game: Game, board: Board, camera: Camera, net: Net, ui: Ui, library: Library, clock: Clock, sound: Sound }} Capabilities */

// empty until the table hands them over (a page without a table, like the Armoury, may load a plug-in's helpers)
export let game = /** @type {Readonly<Game>} */ ({});
export let board = /** @type {Readonly<Board>} */ ({});
export let camera = /** @type {Readonly<Camera>} */ ({});
export let net = /** @type {Readonly<Net>} */ ({});
export let ui = /** @type {Readonly<Ui>} */ ({});
export let library = /** @type {Readonly<Library>} */ ({});
export let clock = /** @type {Readonly<Clock>} */ ({});
export let sound = /** @type {Readonly<Sound>} */ ({});

/** Called once by startPlugins(). @param {Capabilities} table */
export function bindTable(table) {
  for (const name of ['game', 'board', 'camera', 'net', 'ui', 'library', 'clock', 'sound']) if (!table[name]) throw new Error('The table did not lend the plug-ins: ' + name);
  ({ game, board, camera, net, ui, library, clock, sound } = table);
}
