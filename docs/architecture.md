# Architecture

One short section per feature: who owns it, the main functions, the messages it sends, its tests, and what to watch for.
**Read only the section for the job.** When a change moves a job to another file, update its section in the same commit
(a unit test checks that every path named here exists). Paths are under `src/` unless they start with `tests/` or `tools/`.

**Contents:** [Pages](#pages) · [Layers](#layers-and-old-code) · [Map document](#map-document) · [Stamps and ground](#stamps-and-ground) ·
[Drawing](#drawing-a-level) · [Table screen](#the-table-screen-tiles-and-frames) · [Preparing](#preparing-the-map-before-play) ·
[Editor](#map-editor) · [Session](#table-session-doors-rooms-levels) · [Rooms, sight and paths](#rooms-sight-and-paths) · [Fog and sight](#fog-sight-and-light) ·
[Tokens](#tokens-and-movement) · [Game state](#game-state-hp-conditions-turns) · [Combat](#combat-and-turns) · [TV](#tv) · [Remote play](#remote-play) ·
[Dice, clock, log](#dice-clock-and-log) · [Characters](#characters-and-sheets) · [Slots](#slots-blocks-and-the-rules-data) ·
[Action bar](#action-bar) · [Hits and saves](#hits-damage-saves-and-conditions) · [Monsters and NPCs](#monsters-and-npcs) ·
[Effects on screen](#effects-on-screen) · [Scenery plug-ins](#scenery-plug-ins) · [Library](#library-and-saving) ·
[Campaigns](#campaigns) · [Armoury](#armoury-and-items) · [Lab](#the-lab) · [Look and menus](#look-menus-and-tooltips) ·
[Speed test](#speed-settings-and-the-speed-test) · [Build and checks](#build-tests-and-checks)

## Pages

| Page | Entry | Notes |
|---|---|---|
| `index.html` | `apps/start/main.js` | Home: join, host, continue, campaigns |
| `editor.html` | `apps/editor/main.js` | Map editor |
| `table.html` | `apps/table/main.js` | DM table; `?lab` is the Lab's table |
| `tv.html` | `apps/tv/main.js` | The in-person TV: the viewer and the screen code, no DM table code |
| `play.html` | `apps/player/main.js` | A remote player: its own app, the viewer, and the table's moved code through one adapter |
| `lab.html`, `rules.html`, `armoury.html`, `bestiary.html`, `campaigns.html` | `apps/<name>/main.js` | Share `apps/shared/look.js` |

- `table.html` goes through `startTable()` in `apps/table/start.js`: the page's HTML goes up, then `apps/table/table.js` (the table's screen
  code, in the order v63 ran it) loads and wires itself to it. `play.html` has its own start, `apps/player/start.js`: the same page HTML and the
  same `apps/table/table.js`, but none of the DM table's own parts and no v63 (`tests/unit/tm1350.test.mjs`). `scr.ROLE` says which page it is
  (set by `apps/table/screen/role.js`).
  `tv.html` has its own start, `apps/tv/start.js`: the same page HTML, the viewer and `apps/table/screen/`, and never v63.
- **Tests:** `tests/e2e/site.test.mjs`, `tests/e2e/tm1230.test.mjs` (home), `tests/e2e/tm1240.test.mjs` (the five look-alike pages).
- **Watch for:** each page has a download budget (`tests/e2e/budgets.test.mjs`). A helper used by one more page can become its own
  chunk, and so does every lazy `import()`: the TV and the table share the viewer and screen code, so a new lazy import on either side
  can cut that shared code into one more download for both. Load a page's parts through one lazy file (`apps/tv/parts.js`). Run the
  budgets test after adding an import to anything the TV loads; `tests/unit/tm1341.test.mjs` fails if DM-only code reaches the TV.

## Layers and old code

- `tools/layers.mjs` says which folder may import from which; lint enforces it. Plug-ins reach each other only through `index.js`,
  and the table only through the capabilities in `plugins/table-api.js`:

  | Capability | What it is |
  |---|---|
  | `game` | creatures, HP, conditions, turns (changed by `game.dispatch`) |
  | `board` | the open map: rooms, roofs, what can be seen, marks, spell areas |
  | `camera` | this screen's view, and asking for a frame |
  | `net` | the other screens |
  | `ui` | panels, pop-ups, tools, settings |
  | `library` | monsters, spells, saving, the DM's library |
  | `clock`, `sound` | the game clock; sound |

  The contract (what each reads and may change) is at the top of that file; `apps/table/plugin-capabilities.js` builds them from the owners (`cam`, `scr`, `snd`, `board`), read-only
  where the contract says so. To lend something new, add it to both; `npm run types` compares them.
- The other way round, a plug-in offers the table something with `provide({ name: fn })` and the table calls `offered.name?.()`
  (`plugins/host.js`; the list is at its top: `sessionSave`, `mapGate`, `actAs`, `npcSheet`, `fxClock`).
- `plugins/` is type-checked with `tsconfig.plugins.json`, less strictly than `rules/combat/` and `game/`; each file starts with `// @ts-check`.
- **Stamp and ground art** (`stamps/art/`, `stamps/kit/`, `terrain/art/`) came from the old single-file app; everything else imports it through
  `stamps/art/index.js`. Nothing is left in load order: an art file's top level only declares, and its `register()` adds its stamps, walls
  and grounds to the shared tables; the index calls them in v63's order. The editor and the DM table have no v63 left: their
  own parts are in `apps/table/dm/` (the Creatures panel, the toolbar menus, the host for remote screens), which only `start.js` loads or
  hands in (`useCreatures`, `useBarMenus`), so a player's page never reaches them. The old `vs` object is gone: the camera is `cam`
  (`viewer/view.js`), the screen state `scr` (`apps/table/screen/state.js`), the sound `snd` (`apps/table/sound/mixer.js`), the rooms `board.rooms`.
- **Shared helpers, one of each:** `esc` (`ui/html.js`), `mod` and `signed` (`core/ability.js`, passed on by `rules/character.js`),
  `rollDie` and `seededRandom` (`core/random.js`), rolls (`rules/dice.js`), hit dice (`rules/hit-dice.js`), name look-ups (`rules/lookup.js`).
- **Tests:** `tests/unit/lint-layers.test.mjs`, `tests/unit/tm1270.test.mjs`, `tests/unit/tm1300.test.mjs`, `tests/e2e/tm1300.test.mjs`, `npm run health`.

## Map document

- **Owner:** `model/map.js` (`createMap`, `loadMap`, `saveMap`), `model/level.js`, `model/objects.js`, `model/terrain-codec.js`;
  undo in `model/history.js` (`createHistory`); whole-map edits in `model/edit.js` (`resizeMap`, `addLevel`, `setLinks`).
- **Tests:** `tests/unit/model.test.mjs`, `tests/unit/history.test.mjs`, `tests/unit/roundtrip.test.mjs` (golden: loads and saves byte for byte as v63 did).
- **Watch for:** map files must still open in v63; anything new is an addition v63 ignores. Golden files are compared byte for byte (no CRLF).

## Stamps and ground

- **Owner:** `stamps/registry.js` (one entry per stamp: art and facts; `getStamp`, `stampsWithFlag`), `terrain/registry.js` (`getTerrain`,
  `groundsBlend`), `stamps/map-catalog.js` (what the map loader needs). Art: `stamps/art/`, `stamps/kit/`, `terrain/art/`.
- **Tests:** `tests/unit/registry.test.mjs`, `tests/e2e/pictures.test.mjs` (golden pictures of every stamp and ground).
- **Watch for:** later art files adjust earlier tables, so the order of the `register()` calls in `stamps/art/index.js` matters; a new
  art file adds its `register` there. Top-level code in an art file runs before any table is filled: put anything that reads or fills
  a table in `register()`. The art's `mulberry` is a separate number stream from
  `seededRandom`: swapping it changes every picture.

## Drawing a level

- **Owner:** `engine/level-scene.js` (`showLevel`, `startLevel`, `touchGround`, `touchFog`) puts a level "on the board", the one shared scene
  `mapScene` in `engine/scene/`; `engine/static-scene.js` draws a whole level as a still; `engine/ground-tiles.js` keeps ground cached for live screens;
  `engine/mood-cache.js` keeps lighting layers; `engine/glow.js` (`glowRing`) makes glow sprites.
- **Frames:** only `engine/scheduler.js` asks the browser for a frame. Ask it with a reason; nothing draws while nothing changes.
- `engine/map-view.js` with `engine/camera.js` and `engine/tiles.js` is a camera-based view no page uses yet.
- **Scene drawing** (`engine/scene/`): ordinary modules by job: `level.js` (`mapScene`), `paper.js`, `markers.js`, `mood.js`, `terrain-edges.js`,
  `terrain-blend.js` (blend masks), `terrain-paint.js` (painting the ground, raised ground, cliffs), `tile-look.js`, `objects.js` (sprites, walls,
  grid, fog), `trap-fx.js`. Their shared settings and caches are `sceneVars` (`scene-vars.js`, every field starts there), so no file depends on load
  order. Import from a file or from `index.js` (every name; the pages hand it to tests as `scene`). They reach the art through `stamps/art/index.js`.
- **Tests:** `tests/unit/engine.test.mjs`, `tests/e2e/pictures.test.mjs`, `tests/e2e/tm1371.test.mjs`.
- **Watch for:** there is one board, so drawing another level means swapping it under the running screen. No canvas `filter`, `shadowBlur` or
  `getImageData` in per-frame code.

## The table screen (tiles and frames)

- **Owner:** the viewer core, `viewer/` (a layer between plug-ins and apps; it never imports v63): `view.js` (the camera `cam`, the three canvases,
  picture quality), `board.js` (`V`, the rooms, doors, secret doors), `roofs.js` (roofs, tents, `computeVisible`, `cellVisible`), `tiles.js` (overview,
  tiles, frames and darkness, `rebuildAll`, `refreshFrames`, `viewChanged`), `still.js` (the still picture, slid during a pan), `crisp-grid.js`
  (thin grid lines on a stretched picture), `draw-frame.js` (`drawNow`, the layer order), `frame.js` (the one `draw()`), `camera.js` (smooth wheel zoom), `tile-farm.js` and `tile-worker.js` (tiles drawn off
  the page), `fog-soft.js`; `engine/tile-base.js` (`baseSteps`: what a tile's ground picture is made of). What every table screen draws over the map
  (`drawOver` in `apps/table/screen/over.js`: scars, blood, spell areas, rulers, pings, door and link tags; the DM table hands in its tokens,
  hover badges and DM marks through hooks from `apps/table/screen/over-frame.js` and `quality.js`) and the few table parts the
  viewer calls are handed in by each app: `useOverlay` (`viewer/draw-frame.js`: the edge, the over-the-map drawing, traps done) and
  `onBoard` (`viewer/tiles.js`: saved, view moved).
- **Tests:** `tests/e2e/speed.test.mjs`, `tests/e2e/tm072.test.mjs`, `tests/e2e/tm103.test.mjs`, `tests/e2e/table-parity.test.mjs` (golden).
- **Opening:** a map or level stays black under "Loading map…" until the tiles on screen are sharp, 15 s at most (`coverUp`, `covered` in `tiles.js`), and
  `rebuildAll` asks for the level's light first (hook `levelLight`). A rebuild of a level already shown keeps its old tiles up until the new ones are there.
- **Watch for:** give a canvas back when done with it (`width = 0`, or `releaseTile`): left to the browser, thousands are cleared up at once, a pause of up to 300 ms. Never key kept pictures on objects made each frame. The graphics card is shared by every page: long bursts of drawing stall them all, even from the worker, so it draws a tile in slices with rests
  (`tile-worker.js`) and makes the level's ground textures when the level comes (`warmUp`). While it is busy a tile waits for it (`farmWaits`). Never read a big canvas
  back (`getImageData`): stamps over 384 px find their pen slips on a small copy (`ringOf`). Tiles are built in small slices while panning. The grid is baked into each tile; one shown at another scale has it laid again. The
  overview keeps a `twin` without the grid for that (`twinStep`), made last. The tile worker must draw exactly what the page draws. Force both speed paths in
  the test browser with `tm1:layers` and `tm1:tileWorker` set to `'1'`.

## Preparing the map before play

- **Owner:** `viewer/prepare.js` (the bar, every tile of the level, zoom steps while still, the memory budget), reached through the adapter
  `viewer/prep-hook.js`; the setting is in `core/prepare.js`.
- **Tests:** `tests/e2e/tm1261.test.mjs`, `tests/unit/tm1261.test.mjs`.
- **Watch for:** the bar also draws the next two zoom steps in (`zoomsIn`) and every look of a token (`tokens`): a kind of drawing the graphics card meets for the first time can stall it 200 ms. On by default everywhere except automated browsers. Prepared tiles are the table's own tiles, never a second copy.

## Map editor

- **Owner:** `apps/editor/session.js` (the open map, undo, levels, autosave), `apps/editor/files.js` (save, open, download), `apps/editor/frame.js`;
  tools by job in `apps/editor/tools/` (`place.js`, `walls.js`, `area.js`, `selection.js`, `raise.js`, `levels.js`, `library.js`, `settings.js`,
  `flyout.js`, `pointer.js`, `scene.js`, `trap-sounds.js`). The working state is `ed` (`apps/editor/tools/state.js`, every field starts there). Each file wires
  its own buttons in a `wire…()` function; `wireEditor()` (`apps/editor/tools/index.js`) runs them in a fixed order once the HTML is on the page, so no file
  depends on load order.
- **Tests:** `tests/e2e/editor-parity.test.mjs` (golden sessions), `tests/e2e/editor.test.mjs`.
- **Check map:** the rules are `rules/space/map-check.js` (`checkMap`, pure); the button, its count and the ring are `apps/editor/tools/check-button.js`, the panel `apps/editor/tools/check-panel.js`
  (loaded on first use or first save). Ignored findings are ids in `map.meta.checkIgnored`, in the map file only when there are any, never sent to players or the TV.
  The private map tool runs the same rules on map files. Tests: `tests/unit/tm1410.test.mjs`, `tests/e2e/tm1410.test.mjs`.
- **Watch for:** every edit goes through `commit` in `session.js`, or undo and autosave miss it. A tool file's top level only declares
  (data, functions, page look-ups through `$` in `apps/editor/tools/page.js`); anything that wires the page goes in its `wire…()`.

## Table session (doors, rooms, levels)

- **Owner:** `apps/table/session.js` (opening a map, switching levels), `apps/table/screen/map-session.js` (doors, rooms, chests, the camera, keeping the session),
  `levels.js` (stairs and ladders), `pointer.js` (the mouse and touch on the map), `keys.js`, `quality.js` (picture quality, pings),
  `apps/table/prefs.js` (what this browser remembers). Rooms and roofs: [Rooms, sight and paths](#rooms-sight-and-paths).
- **First visit to a level:** `firstLit(at)` (`apps/table/screen/explore.js`) lights outdoors and the room arrived in; only with no known way in, as when a map
  opens, the start rooms (Party start, else stairs). The DM's `vGo` and the remote `rsTravel` both use it.
- **Every level with one of the party on it is played,** not only the one on the DM's screen: `apps/table/dm/party-levels.js` says which those are (`partyLevels`), whether the players see something
  on any of them (`partySees`: use it for rules and the log; `tokPlayers` knows only the level on the screen) and lights a room or shut tent as soon as a party token is in it (`lightParty`, before each push).
  In a fight the level buttons move only the DM's view (`vGo(n, at, [])`).
- **Messages:** `map`, `nomap`, `view`, `center`, `goto`, `live`, `trap`, `spark`.
- **Tests:** `tests/e2e/table-parity.test.mjs` (golden sessions), `tests/e2e/table.test.mjs`, `tests/e2e/tm1410.test.mjs`.
- **Watch for:** sessions are kept per campaign (see [Campaigns](#campaigns)).

## Sound, traps and hidden things

- **Owner:** `apps/table/sound/`: `mixer.js` (the audio context, a gain bus per kind under a master, the settings and Rise and fall;
  its state is `snd`), `kit.js` (the sound kits), `effects.js` (doors, stairs, pings, spell areas, the reveal chime, traps),
  `panel.js` (the Sound panel, All sounds, ambience restarting per level). `apps/table/screen/hidden.js` (hidden objects, secret
  doors and stairs, sparkles, chest glints) and `apps/table/screen/traps.js` (springing and re-arming traps, the DM's marks, T).
  The DM table and the player's page both run them; the TV plays no sound. Ambience, weather and wildlife sounds are plug-ins
  (the `sound` capability). Everything plays into `sndBus(kind)`, never straight to the speakers (`tests/unit/tm1432` checks): spell and
  action animations, hits and misses into `combat`, dice, turns and alerts into `dice` (`plugins/play/sound.js` `blip`, `fx.js`, `engine/anim/core.js`
  `G.out`). Loudness is evened out where each sound is made (`DOOR_VOL`, `TRAP_VOL`, `LOUD`, `TRIM`). Recorded sounds: `recorded.js`
  `playRecorded(name, row, made)` (plug-ins: `sound.playRecorded`), files in `apps/table/sound/clips/`, loaded by family on first use; only CC0, listed in
  `CREDITS.md` there. To add one: the file, a line in `clips.js`, its volume in `VOL`.
- **Messages:** `trap`, `spark`.
- **Tests:** `tests/e2e/tm1351.test.mjs`, `tests/unit/tm1351.test.mjs`, `tests/e2e/tm1330.test.mjs` (the TV).
- **Watch for:** they call the screen's session (save, options, Grid panel, waking the toolbar, doors) through
  `apps/table/screen-link.js`, filled by the screen modules as they load (it keeps them out of one import ring with the screen code).

## Rooms, sight and paths

- **Owner:** `rules/space/`, pure: `rooms.js` (`buildRooms`: rooms from walls and doors, which are outdoors, what each door joins), `buildings.js` (which rooms share a roof),
  `room-at.js` (`roomAt`), `sight.js` (`seenRooms`: the rooms seen now), `path.js` (`groundOf`, `gridWith`, `findPath`), `roof-shape.js`, `edges.js`.
- **What things are** (what opens, what blocks sight): `engine/room-facts.js` (`FACTS`, `CHECK_FACTS`).
- **At the table:** `viewer/board.js` (`V`, `buildRegions`, which roofs are on), `viewer/roofs.js` (tents, `computeVisible`, `shown`), `viewer/tiles.js` (hovering a roof: `setPeek`),
  `apps/table/combat/paths.js` (`pathGrid`, `pbFor`: a drag's path), `viewer/roof-draw.js`, `viewer/what-changed.js` (`changedAreas`: which tiles a door, room or roof touches).
- **Worked out once per level:** the rooms and the ground for paths, kept by the level's list of objects. A door changes sight only in the rooms its light reaches, and only
  the tiles those touch are drawn again: take `shown()` before the change and pass it to `refreshState` or `refreshFrames`. Without it, everything is redrawn.
- **Tests:** `tests/unit/tm1320.test.mjs`, `tests/e2e/tm1320.test.mjs` (every tile against a full redraw), `tests/e2e/table-parity.test.mjs` (golden).
- **Watch for:** the TV never loads `rules/space/path.js` (`start.js` hands it to the table with `usePaths`). Saved sessions hold room numbers, so the order `buildRooms` gives them in must not change. `seenRooms` gives the same list back when nothing changed. A new thing
  that doors, rooms or roofs make a tile show must be added to `what-changed.js`.

## Fog, sight and light

- **Owner:** `engine/fog.js` (`floodReveal`), `apps/table/screen/spell-areas.js` (who sees what: `tokPlayers`, `fxHides`), `engine/scene/mood.js` (light from stamps and
  glowing ground), `plugins/play/light.js` (time of day, remote play only; set before a level's first picture. `RS.due`: remote play comes back just after the map opens).
- **Tests:** `tests/e2e/table-parity.test.mjs`, `tests/e2e/remote.test.mjs`.
- **Watch for:** what a screen may know is decided in `net/` (`docs/scene-contract.md`), not by the drawing.

## Tokens and movement

- **Owner:** `apps/table/tokens/`: `kinds.js` (sizes, kinds, colours, the condition markers, area shapes, ready-made spells,
  initials; no imports), `place.js` (making, snapping, finding, free spots, `tokChanged`, the party following the stairs),
  `draw.js` (drawing tokens and their effect badges), `death.js` (deaths by creature type, the downed heartbeat, ropes, the
  Dash trail), `ruler.js`, `effect-hover.js` (an effect badge's popup). Spell areas: `apps/table/screen/spell-cast.js` (placing,
  turning, picking, moving effects, fire on grease and web, the panel's effect line), `apps/table/screen/scars.js` (the marks they leave),
  `apps/table/screen/spell-areas.js` (shapes and cells), `apps/table/sound/effects.js` `fxSound`. Their state is on `scr`
  (`apps/table/screen/state.js`).
  `apps/table/combat/paths.js` (a drag's path), `apps/table/combat/hp.js` (the DM's HP menu, HP bar, bloodied mark, what an HP change shows),
  `apps/table/tokens/pictures.js` (`PICS`: token and monster pictures), `apps/table/move-limit.js` (how far this turn),
  `apps/table/screen/gore-marks.js` (blood splats and footprints), `apps/table/prints.js` (prints while the clock runs), `plugins/dnd/drag-warn.js` (opportunity attack warning), `plugins/dnd/bar-move.js`.
- **The way walked:** `apps/table/dm/ways.js` remembers each drop's path (`walked`) and hands every square and the feet of a move to whoever asks (`board.wayOf`; no path known: the straight line). `rules/space/way.js` counts feet
  (every second diagonal, crawling). `plugins/dnd/dm.js` `tick` looks once a token is out of the DM's hand (`board.held`), counts the feet and calls `hooks.moved(t, was, way)`: opportunity attacks, held creatures, zones and
  traps (`plugins/dnd/dm-traps.js`) all go by that one way. `forced` (pushed, dragged along) and `tp` (teleported) are marks for one move only: no feet, no opportunity attacks.
- **Speed:** `rules/speed.js` (a stat block's words, what holds still) and `plugins/dnd/speed.js` (`speedNow`, `moveLeft`), for the bar, the path's red part and the limit alike.
- **Messages:** up `move`, `drag`, `ruler`, `spell`, `spellDel`, `use`.
- **Tests:** `tests/e2e/table-parity.test.mjs`, `tests/e2e/tm1352.test.mjs`, `tests/unit/tm1352.test.mjs`, `tests/e2e/tm1353.test.mjs`, `tests/unit/tm1353.test.mjs`, `tests/e2e/tm1190.test.mjs` (deaths),
  `tests/e2e/tm1150.test.mjs` (badges), `tests/unit/tm1424.test.mjs`, `tests/e2e/tm1424.test.mjs` (ways, levels, pushes).
- **Watch for:** a token is a plain object on `V.tokens`. HP and conditions change only through the [game coordinator](#game-state-hp-conditions-turns), which tells
  the screens itself; after any other change (position, size, look) call `tokChanged()`. The token, combat and monster modules reach the screen
  code (saving, opening a map, live and TV pushes, the token menu and panels) through `apps/table/screen-link.js`. The token menu is
  `apps/table/tokens/menu.js`, the party `apps/table/tokens/party.js`.

## Game state (HP, conditions, turns)

- **Owner:** `game/`, pure: `creature.js` (HP, temporary HP, conditions), `turns.js` (the initiative queue), `transition.js` (state + command in, next
  state + result out). `apps/table/game-coordinator.js` runs them on the DM table only: it puts the changes on the live tokens and `CB` once, then
  tells saving, the network and the screen.
- **To change something:** `game.dispatch({ type, tokenId, … })` in a plug-in (`plugins/table-api.js`), `game` from `apps/table/game-link.js` in the table. Commands: `setHp`,
  `setMaxHp`, `lowerMaxHp`, `restoreMaxHp`, `applyDamage`, `applyHealing`, `addCondition`, `removeCondition`, `setExhaustion`, `setStats` (as given, no rule runs); `startCombat`, `beginTurns`,
  `setInitiative`, `insertTurn`, `nextTurn`, `syncTurns`, `endCombat`, `restoreTurns`. The result lists every change with its value before and after.
- **One-turn conditions** end with a turn, not the clock: `cte` on the token (`{ who, at }` per condition), worked out in `rules/turn-ends.js`,
  ended by `onTurn` in `plugins/dnd/dm-play.js`. `cdu` (the clock) stays as the fallback out of a fight. A slot's `till` says whose turn.
- **Messages:** every request from a player carries an id (`cid`, `apps/player/state.js rpSend`); the host drops one it has seen (`game.first`).
- **What conditions do:** `rules/condition-rules.js` (saves that fail without a roll, disadvantage on saves and checks, exhaustion's levels);
  `rollMods` (`rules/effects.js`) and `attackMods` (`rules/actions.js`) read it, `withMods` (`plugins/dnd/bar-flow.js`) counts every reason for
  advantage and disadvantage together. A save round's automatic failures are `row.auto` in `plugins/dnd/dm-play.js`.
- **Tests:** `tests/unit/tm1290.test.mjs`, `tests/e2e/tm1290.test.mjs`, `tests/unit/tm1391.test.mjs`, `tests/e2e/tm1391.test.mjs`,
  `tests/unit/tm1392.test.mjs`, `tests/e2e/tm1392.test.mjs`.
- **Watch for:** exhaustion's level is `exh` on the token (its marker is in `cond`); adding the condition again is one more level, and `exHp` is the
  maximum HP level 4 took off. A dead character's HP doesn't move until `dead` comes off. `npm run health` fails on a direct write to a token's `hp`, `hpMax`, `thp` or `cond`, or to `CB`. A new token's values go in its object
  literal. A party token with a sheet follows the character rule (unconscious at 0), anything else the creature rule (dead at 0). The `game` files load with
  the DM table: importing `rules/character.js` there costs 11 KB (use `rules/sheet-state.js`).

## Combat and turns

- **Owner:** `game/turns.js` (the rules), `apps/table/combat/turns.js` (`CB`: the live queue to read, its bar and the DM's initiative box), `apps/table/combat/saved-game.js` (save and load a game), `plugins/play/turns.js` (banners), `plugins/dnd/end-ask.js` (end combat?),
  `rules/finisher.js` (`finalBlow`).
- **Messages:** down `live` carries the queue; up `init`, `endturn`.
- **Tests:** `tests/e2e/tm08.test.mjs`, `tests/e2e/tm1220-finisher.test.mjs`, `tests/e2e/tm1253.test.mjs`, `tests/unit/tm1422.test.mjs`, `tests/e2e/tm1422.test.mjs`.
- **Initiative:** monsters add their Dexterity (`mod` on the fighter); players' own rolls carry theirs. The DM clicks a number to change it (`changeInitiative`); a lower one on the creature's own turn delays it.
- **Who has no turn:** a dead character (`out` in `nextTurn`: passed by, back when revived), a monster the DM hides again (it waits with its number), a spell's marker (`sw`).
- **Through a refresh:** the fight (`cbKept`) is in the session (`apps/table/screen/map-session.js`, written on `pagehide` too). The D&D part goes with it: `plugins/dnd/kept.js` (save rounds, attack cards, offers, holds), `plugins/dnd/bar-kept.js` (what an Action bar has in hand: on a player's page in the tab's `sessionStorage`), and the DM's undecided private rolls (`askAgain` in `plugins/play/reveal.js`). A save round is kept as plain data; one whose results do more says where that comes from in `src`, so it can be made again: give a new kind of round a `src` and a line in `workOf`. A player's page that was away asks for a verdict it missed (`act` `react` `verdict`).
- **Watch for:** hidden monsters roll but stay out of the queue and off every player's screen until seen.

## TV

- **Owner:** the TV page is `apps/tv/` (`start.js`, `screen.js`, `parts.js`, `capabilities.js`: the eight plug-in capabilities on the TV) with
  `plugins/tv.js` (wind, weather, wildlife, animated stamps). Shared with the table, in `apps/table/screen/`: `tv-link.js` (`tvSend`, the
  BroadcastChannel between two windows of one browser), `follow.js` (`tvApply`, `tvBoot`: what a following screen does with each message),
  `open-map.js`, `over.js` and the drawing they use (`state.js` holds `scr`: the role, the DM's live ruler and drag). The DM side (`tvPush`,
  "This window becomes the TV") is `apps/table/screen/tv-window.js`; the TV panel and the sidebars' buttons are `apps/table/screen/side-panels.js`,
  the tools `apps/table/screen/tools.js`, the Spell areas panel `apps/table/screen/spell-panel.js`.
  What it is sent: `apps/table/tv-feed.js` (`forTv`, on the DM table) with `net/tv-view.js`; on the TV, `apps/table/tv-scene.js` (patches, found things).
- **Messages:** `hello` up, `map`, `snap` and `patch` down, plus the small ones: `docs/scene-contract.md`.
- **Tests:** `tests/e2e/table.test.mjs`, `tests/e2e/tm08.test.mjs`, `tests/e2e/tm1330.test.mjs`, `tests/unit/tm1341.test.mjs` (no DM-only code on the TV).
- **Watch for:** in person the TV shows only the map, grid and nature: no tokens, dice, sound or initiative. Where something is hidden its map has a stand-in. A remote player's page follows with the same `apps/table/screen/` code.

## Remote play

- **Owner:** DM side `apps/table/dm/host.js` (connection, joining, what each player is sent), `host-actions.js` (the remote panel, players
  on other levels, a player's requests) and `host-gate.js` (asking to join; its panel part also holds *Let players join with just a name*, kept by `join-options.js`, off by default: the `roster` message's `nameOk` hides the choice and `host.js` turns a name-only `join` away with `end` `nameonly`); player side is its own app, `apps/player/`
  (`start.js`; `parts.js` wires the rest, layered with no import rings: `state.js` (`RPS`, `rpSend`), `status.js`, `modes.js` (toolbar modes, spell
  areas), `sounds.js`, `controls.js` (view, pointer), `connection.js` (join, reconnect), `join-card.js`, `join-look.js`, `page.js`, `messages.js`,
  `initiative.js`). It uses the table's screen code from `apps/table/table.js` and loads no v63. `apps/table/net-link.js` is where
  the table asks either side. The wire: `net/peer.js` (PeerJS), `net/patch.js` (a snapshot, then patches),
  `net/schema.js` (every message, checked), `net/scene-contract.js` (who may know what: `docs/scene-contract.md`), `net/player-view.js` (`playerObjects`,
  `playerView`, `withOwn`: the filter), `net/join-gate.js`. `apps/table/seen-by-players.js` works out what the party can see.
- **Names players may read:** a creature they can't see is "a creature" in every message, prompt and log line. The play plug-in's `toPlayers` and `toPlayer` do it on the way out (`plugins/play/names.js`, words in `rules/player-words.js`); send texts to players only through them. The scene goes through the same words in `player-view.js`. A log line keeps the players' version in `pl`.
- **Secret death saves:** the marks leave the DM's page in no message while the setting is off (`deathMarks`).
- **Changing device:** a name that is still connected elsewhere gets `twin` ("take over?") and joins again with `take`. The old device is told (`end` `elsewhere`); `RS.moved` remembers it, so one that was asleep doesn't come back as somebody new.
- **Messages:** down `welcome`, `snap`, `patch`, `roster`, `wait`, `twin`, `end`, `pic`; up `hello`, `join`, `bye`, `need`, `hb`.
- **Tests:** `tests/e2e/remote.test.mjs`, `tests/e2e/tm1200.test.mjs` (the gate), `tests/unit/net.test.mjs`, `tests/unit/tm1330.test.mjs` (privacy). Rig: `tests/helpers/remote-rig.mjs`.
- **After a drop:** the page reconnects with growing waits (1.5 s doubling to 15 s), refuses patches until the fresh snapshot the
  DM table sends on rejoining, and shows an initiative roll as not sent. Nothing is queued: a request made while down is not sent and the player is
  told (`Not sent`); the host also drops a request id it has seen. `tests/e2e/tm1350.test.mjs`; `tests/unit/tm1350.test.mjs` (no DM-only code on
  a player's page).
- **Watch for:** the DM table is the only authority. A new down message needs a `net/schema.js` entry, its audience in
  `net/scene-contract.js` and, if broadcast, forwarding in `host.js` `rsFwd`. A new token or area field stays at the table until it is in the contract.
  Monster HP, DCs, hidden things and unsprung traps never leave the DM table.

## Dice, clock and log

- **Owner:** the play plug-in. `rules/dice.js` (`cleanRequest`, `rollDice`, `forceTotal`), `rules/clock.js`, `rules/group-roll.js`, `rules/game-log.js` are the pure parts;
  `plugins/play/dm.js` is the authority that rolls; `plugins/play/stage.js` animates; `plugins/play/tray.js` is the dice bar; `plugins/play/reveal.js` is the DM's
  Show / Modify / Hide; `plugins/play/dock.js` holds every pop-up that asks for a decision.
- **Messages:** down `roll`, `log`, `reveal`, `dicepic`; up `roll`, `dicepic`.
- **Speech and emotes:** `rules/social.js` (the emotes, tidy lines, who hears what), `plugins/play/dm-talk.js` (the DM's table: sends each player
  their own lines, the log, the settings), `plugins/play/bubbles.js` (the bubbles and emotes on every screen; lazy), `plugins/play/balloon.js` (a
  bubble's outline), `plugins/play/emotes.js` (pictures and movements; `V.tokPose` hands them to `apps/table/tokens/draw.js`). The typing bar is
  `plugins/dnd/bar-social.js`. Messages: down `say`, `emote`, `talkset`; up `say`, `emote`. A player always speaks as their own creature.
- **Tests:** `tests/unit/rules.test.mjs`, `tests/e2e/tm08.test.mjs`, `tests/e2e/tm101.test.mjs`, `tests/unit/tm1253.test.mjs` (advantage on any dice).
- **Watch for:** the result is decided first, then shown. DM rolls are private until shown. `plugins/play/live.js` loads only once remote play starts.

## Characters and sheets

- **Owner:** `rules/character.js` (`cleanCharacter`, `rollRequest`, `levelUp`, live play state), `rules/features.js` (reading the sheet's feature text), `rules/gear.js` (AC),
  `library/pdf-fields.js` (the PDF's boxes), `plugins/dnd/import.js`, `plugins/dnd/sheet.js` (shown on both sides), `plugins/dnd/sheet-edit.js`, `plugins/dnd/dm-live.js`
  (play state kept between maps).
- **Two screens, one sheet:** a player's page sends what changed, never the whole state (`ch` on `chset`: `sheetChange` and `changeSheet` in `rules/sheet-merge.js`; counters as more or less, lists as on and off, coins as how many). An edited sheet goes with the copy it began from (`was`), and only the fields it changed are stored (`mergeEdit`).
- **Messages:** down `sheet`; up `char`, `chset`, `look`.
- **Tests:** `tests/unit/characters.test.mjs`, `tests/unit/features.test.mjs`, `tests/e2e/tm09.test.mjs`, `tests/e2e/tm1180b.test.mjs`.
- **Watch for:** PDFs are read in the player's own browser. Never commit a real one; tests build theirs in `tests/helpers/ddb-pdf.mjs`.

## Slots, blocks and the rules data

- A **slot** is anything the bar can show (spell, attack, feature, item, monster action), as data in `rules/slots/`. What it does is a list of **blocks**.
- **Owner:** `rules/slots.js` (`slotSet`), `rules/blocks/index.js` (`BLOCKS`, `checkAll`, `statusOf`), `rules/blocks/read.js` (`rulesOf`: blocks → what the table works from),
  `rules/blocks/fx.js` (lasting effects), `rules/blocks/choice.js` (what a caster picks, what a spell used again does), `rules/blocks/use.js` (weapons, items, pools), `rules/blocks/cls.js` with `rules/class-read.js` (who has which class or book feature, its pools, passives and bar slot) and `rules/class-act.js` (a feature's own attack, save or area: the same rules a spell's blocks give, `info.feat`), `rules/class-level.js` (values by level),
  `rules/srd/load.js` (loads each file when first needed), `rules/targeting.js` (aim, area, range), `rules/upcast.js`.
- **What a sheet has, by name:** `rules/sheet-names.js` reads the sheet's feature lines; a feature counts only when a line is its own name (or an `aka`), never when the words turn up inside another. `rules/class-read.js` and `rules/combat/features.js` ask it.
- **Companions** (a cannon, a steel defender, a wildfire spirit): a `summon` block with `own` puts one token on the map (`token.pal` = `maker id|creature name`, one at a time, hit points by the maker's level: `hpLvl`, `hpPlus`, `hpAb`; `dm-blocks.js`). Slots with `by` show while it stands and start from it (`action-bar.js` gives `pxFrom`; a player's area: `apps/table/dm/host-actions.js`). The party always sees its own companions (`apps/table/screen/spell-areas.js`, `apps/table/dm/party-levels.js`).
- **Hidden after a save:** `plugins/dnd/dm-hidden.js` asks the DM (dock card) when a hidden creature's spell, item or breath asks for a save. Tests: `tests/e2e/tm1428`, `tests/unit/tm1428`.
- **One source per thing:** the slot files say what everything is and does (edited by hand or in the Lab; nothing generates them, except the book monsters' slots from their stat
  blocks). `rules/srd/spells-data.js` and `rules/srd/library-data.js` (packed) hold only the SRD's words; `loadSpells` puts a spell's words and its slot together.
- **Shapes:** `schemas/` (slots, Armoury, monsters), checked by `tools/json-schema.mjs` here in the unit tests and for a library by `node tools/validate-content.mjs <folder>`. A new field goes in
  the schema first.
- **The DM's own books** come from the library at run time, through `plugins/dnd/dm-rules.js`; each player gets only their own rows (`rulesFor`), in `sheet`.
- **Tests:** `tests/unit/tm108.test.mjs`, `tests/unit/tm1120.test.mjs`, `tests/unit/tm1130.test.mjs`, `tests/unit/tm1140.test.mjs`, `tests/unit/tm1310.test.mjs`, `tests/unit/tm102.test.mjs`
  (no SRD slot may fail the audit). `node tools/slot-coverage.mjs` counts what acts.
- **Watch for:** some slots are still written in code (`rules/actions.js`, `rules/effects.js`, `plugins/dnd/reactions.js`). A slot change covers both kinds.

## Action bar

- **Owner:** `plugins/dnd/action-bar.js` (the bar), `plugins/dnd/bar-state.js` (`B`, `BAR`, `DM`: shared state), `plugins/dnd/bar-flow.js` (`use`: what a click does), `plugins/dnd/aim.js` (targets), `plugins/dnd/on-frame.js` (`onFrame`: marks over the map as page elements move with the camera in the same frame, never on a timer),
  `plugins/dnd/bar-more.js` (areas and the rest), `plugins/dnd/bar-mon.js` (monsters), `plugins/dnd/bar-itab.js` and `plugins/dnd/bar-items.js` (items), `plugins/dnd/bar-add.js` (the + menus), `plugins/dnd/bar-social.js` (the Social tab),
  `plugins/dnd/reactions.js`; the slots shown come from `rules/actions.js` and `rules/monsters.js`. The class section on the
  top row is `plugins/dnd/bar-class.js` (lazy) with `rules/class-levels.js` and `plugins/dnd/icons-class.js`.
- **Icons:** `plugins/dnd/icons.js` (first download), `plugins/dnd/icons-more.js` (lazy: weapons, damage types, armour weights,
  class features…), `plugins/dnd/icons-class.js` (classes and subclasses, lazy). Slot files carry `icon`; `tools/pick-icons.mjs`
  fills them from names (run with the maps repo folder to include the books file). Condition glyphs are `ui/effect-icons.js`.
  An attack's icon from its name is `rules/attack-icon.js` (body parts never a sword; `iconsFor` gives `i` from the first set and
  `ic` from the late one), a carried item's is `gearIcon` in `plugins/dnd/icons-gear.js` (with the gear drawings, loaded only where items show); the Items tab and the Armoury use both. The coin on the
  Resources header (`#dnCoin`) opens the same Coin Pouch as the Items tab.
- **Messages:** up `act`, `cat`; down `prompt`, `oa`, `cat`.
- **Tests:** `tests/unit/actions.test.mjs`, `tests/unit/tm1380.test.mjs` (every icon key exists), `tests/e2e/tm10.test.mjs`, `tests/e2e/tm102.test.mjs`,
  `tests/e2e/tm190.test.mjs`, `tests/e2e/tm1380.test.mjs`, `tests/unit/tm1381.test.mjs`, `tests/e2e/tm1381.test.mjs`, `tests/unit/tm1390.test.mjs`, `tests/e2e/tm1390.test.mjs`.
- **Watch for:** DM-only parts load through `setDmApi`, so a player never downloads them. An item only counts down when it is a consumable (`isConsumable` in `rules/blocks/use.js`: the Armoury's type decides),
  and only once it is really used (after the choice or the aim). `patch()` always starts from the live sheet state, never the actor's copy.
  A player's hit effects (burning, restrained) go up as `act` / `onhit` with the slot's id; the DM table runs them (`dm-riders.js`).

## Hits, damage, saves and conditions

- **Owner:** DM table only. `plugins/dnd/dm-verdict.js` (did it hit?), `plugins/dnd/dm-play.js` (saves, conditions, concentration), `plugins/dnd/dm-cover.js` (Take Cover: the DM's card, and moving ends it; the numbers are in `action.cover`'s slot, the markers in `rules/cover.js`; test `tm1400`),
  `plugins/dnd/creature-facts.js` (a token as the combat rules see it),
  `plugins/dnd/dm-acts.js` (casting, areas, contests), `plugins/dnd/dm-blocks.js` (summon, transform…; what may come and how many: `rules/summoning.js`, pure), `plugins/dnd/dm-over.js` (a spell is over: shapes change back, summoned creatures go or turn hostile), `plugins/dnd/dm-zones.js` (areas that stay: entering, starting or ending a turn there, being moved onto somebody), `plugins/dnd/dm-area.js` (who an area gets to: walls, shut tents, once a turn; the rules are `rules/space/area-reach.js` and `rules/combat/once.js`, pure), `plugins/dnd/dm-spot.js` (a player aims at a square they can't see into: the DM's card says who is there), `plugins/dnd/dm-land.js` (what a spell does once it hits or a save fails, areas that hold an effect, using a spell again, saves made with an action), `plugins/dnd/dm-riders.js` (monster riders, what a grapple holds and its escape DC, damage each turn or when a creature moves, an action's notes), `plugins/dnd/dm-regen.js` (Regeneration, Undead Fortitude), `plugins/dnd/dm-spells.js`
  (auras, repeat saves), `plugins/dnd/dm-death.js`; pushes in `rules/push.js` (walls, windows and closed doors stop one: `board.wallsFor` → `wallStops` in `rules/space/path.js`; furniture doesn't); `plugins/dnd/dm-split.js` (a pudding hit by a type it is immune to: the DM's Split card), `plugins/dnd/dm-spots.js` (free squares beside a token),
  `plugins/dnd/dm-cast.js` (what a cast does at once: teleports, back from the dead, pools and limits of hit points), `plugins/dnd/dm-ends.js` (Dispel Magic, the Restorations: which effects are on a target is `rules/endable.js`), `plugins/dnd/dm-counter.js` (Counterspell: a hostile spell from the DM's bar waits for the player's answer), `plugins/dnd/dm-guard.js` (what hurts whoever hits it, Arcane Ward), `rules/mon-after.js` (immune after a successful save, healing by the damage dealt, splitting); roll modifiers in `rules/effects.js`; popup words in `rules/effect-info.js`.
- **What only an area's slot says:** `area.wall` (it starts where it is clicked), `area.spreads` (it goes round corners), `area.pick` (the caster ticks who, at most this many), `area.of` (only these kinds); `roll.max` and `roll.near` for several targets; a zone's `each` and `onto`; a proxy's `when` (what moving it takes, on the area as `pw`). A creature in the area that it doesn't get to is a skipped row in the save card (`startSave`'s `out`). Test: `tm1425`.
- **When a spell ends,** everything it did goes by one id, the caster's `ccId`. What a spell puts anywhere must carry it: a condition (`concTag` → `cc`), an area (`T.cc`), another shape
  (`tf.cc`), a summoned creature (`sumCc`), damage each turn (`og[].cc`), a compulsion (`cmp.cc`), a later use (`agn`). `endConc` in `dm-play.js` clears them all. `stopConc` is its caster letting go, or time running out:
  only a *broken* concentration leaves a `stays: 'hostile'` creature behind. `concStart` gives the concentration the spell's own time; an area with no concentration gets `T.pe`. A marker's `leaves` (Haste) comes on when it wears off (`LEAVES`, `woreOff`).
  The buttons to end one are in `plugins/dnd/bar-fx.js` (`ending`); a player's go as `cond` (concentrating off) and `unform`. `shp` on a token is what players may know of its other shape (AC, speed). Aid's hit points are `aid` on the token and go with its marker.
- **Using a spell again** (`again` block, `rules/blocks/read.js`): `same` (stays on its first target, kept as `to`), `theirs` (that creature does it), `while` (only while the target has this marker), `landed` (over when the cast missed), `each` (counts areas), `sure`, `atk`, `grow`. Tests: `tm1423` (unit and browser).
- **The maths is pure,** in three steps under `rules/combat/`: readers (`rules/combat/features.js`: which features a creature has;
  `rules/combat/read.js`: defences, save and skill bonuses) → facts (`rules/combat/facts.js`: one creature now) → outcomes
  (`rules/combat/outcome.js`: hit, save, damage, concentration). The files above only gather facts and show or apply the outcome.
- **What a damage roll says of itself:** `types` and `dt` (each die's type; a bonus has `t`), `how` (`m` melee, `r` ranged, `t` thrown, `s` spell). `typedRoll` in `rules/combat/parts.js` makes them, `partsOf` reads the damage by type back; send a damage roll through it, never with only a label. A roll of only a bonus is fine when someone waits for it (`pend`, `sid`). Each type is judged by itself: the verdict `each` ("By type").
- **An open card stays true:** `keepTrue` in `dm-verdict.js` draws it again when its target changes. A save round's own damage roll gets no buttons, also after the round is closed (`owns`).
- **Offers and prompts:** what a creature may do in answer to something. `plugins/dnd/dm-offers.js` decides who is offered what (can it react, has it the slot, does it see it, is it near enough), `plugins/dnd/dm-oa.js` does so for opportunity attacks (who, which attack reaches: `rules/combat/opportunity.js`, pure), and `plugins/dnd/dm-prompts.js` keeps every open question: it withdraws one that no longer matters (`saveEnd`), sends it again after a reload and refuses a late answer before anything is paid. Every question to a player goes through it. The player's box is `plugins/dnd/reactions.js`. Tests: `tm1421`.
- **Damage that waits:** a save round's damage waits up to 20 seconds for an answer that changes it (`soaks` in `dm-play.js`, `soak` in `dm-verdict.js`). A player's spell waits for the DM when an enemy may counter it (`counteredBy` in `dm-counter.js`).
- **Readied:** the slot's id is `rd` on the sheet (`rules/sheet-state.js`): gone when used or at the next turn.
- **What ends by itself:** `fightOver` in `dm-play.js` (Dodge, Reckless and the like end with the fight), `plugins/dnd/dm-rage.js` (a rage at 0 HP, or after an idle turn: the DM is asked). `plugins/dnd/dm-death.js` has the one "dead?" card (massive damage, three failures, a spell that kills outright).
- **Who is a creature:** `plugins/dnd/creatures.js`. Scan `creatures()`, not `V.tokens`, for whoever can be hit, saved, provoked or given a condition: a spiritual weapon is only a marker.
- **Areas that wait:** a spell's area has `wait` until nobody countered it (`areasUp` in `dm-acts.js`); players don't get it and it isn't logged. Tests: `tm1420`.
- **Defences with a clause** ("from nonmagical attacks not made with silvered weapons") are in `defences.when`. They're asked about the attack's
  source, the `src` letters on a roll (`rules/combat/source.js`). `cr` on a roll is the lowest d20 that is a critical.
- **Condition immunities:** `cantHave` (`rules/combat/facts.js`), asked by `setCond` in `dm-play.js`; the token menu skips it.
- **Feats and features with their own rule:** always generic blocks, never a feat's name (book feats live in the private library). `rules/spell-mods.js` (`spellMod`, `pierce`: a caster's own spells), `plugins/dnd/bar-feats.js` (from the bar: temporary hit points for the party, a spell armed to do its most, damage dice again),
  `plugins/dnd/dm-feats.js` (around a hit: a marker on whoever was hit, the save against a poisoned blade, oil and fire). A passive that needs heavy armour or a shield has `worn` in its `buff`. A roll's `tri`, `md` and `mx` (`rules/dice.js`): the lower d20 again, 1s counted higher, every die at its most.
- **Who struck at whom this turn, and who has had a turn:** `strike`, `hasStruck`, `turnSeen` and `aboutFoe` in `plugins/dnd/bar-state.js`, kept by each screen for itself.
- **Teleports:** `jump` in `dm-cast.js` sets `tp` on the token for that one move; `dm.js` `tick` then counts no speed and asks nobody for an opportunity attack, and takes it off.
- **Messages:** down `verdict`, `hit`, `save`, `saveEnd`, `contest`, `ann`, `fx`.
- **Tests:** `tests/e2e/tm101.test.mjs`, `tests/e2e/tm106.test.mjs`, `tests/e2e/tm1101b.test.mjs`, `tests/unit/tm1101b.test.mjs`, `tests/unit/tm1280.test.mjs`,
  `tests/unit/tm1392.test.mjs`, `tests/e2e/tm1392.test.mjs`, `tests/unit/tm1401.test.mjs`, `tests/e2e/tm1401.test.mjs`, `tests/unit/tm1411.test.mjs`, `tests/e2e/tm1411.test.mjs`, `tests/unit/tm1412.test.mjs`, `tests/e2e/tm1412.test.mjs`, `tests/unit/tm1413.test.mjs`, `tests/e2e/tm1413.test.mjs`.
- **Watch for:** a new feature that changes hits, saves or damage gets an ID in `features.js`; nothing else searches sheet or stat block text for it.
  Rules help, never enforce: the DM decides, with a suggestion. A hit's damage lands when the DM confirms it, and the animation waits for it.

## Monsters and NPCs

- **Owner:** `rules/monster-list.js` (the table's list: finding a monster by name or for a token), `rules/srd/load-monsters.js` (reads the list and adds the book monsters, for the table, the Bestiary and the Rules page),
  `rules/srd/monsters-data.js` (SRD data, packed), `apps/table/monsters/` (`srd.js` the list on the table and silhouettes, `card.js` the stat card, `menu.js` linking a token, `pictures.js` the DM's own pictures), `apps/table/dm/creatures.js` (Add Creatures), `rules/monsters.js`
  and `rules/mon-fx.js` (stat block text → slots), `rules/mon-refs.js` (actions that are another action, traits the table acts on), `rules/npc-make.js` with `plugins/dnd/npc-add.js` (quick NPCs), `rules/dummy.js`, `ui/mon-list.js`, `ui/stat-block.js` (the short block),
  `apps/shared/look-stat.js` (the full one on the Bestiary and Rules pages).
- **What a slot can say:** another of its actions (`invoke` → `refs`, asked by `pickOne` in `plugins/dnd/bar-mon.js`), a save the DM picks or rays rolled at random (`choose` with `with`, `each` and `n` → `picks`, `rays`),
  a condition that ends with the grapple (`escape` → `held`), someone it controls (`compel`), and `note`s, which go to the DM's log and a toast when the action is used.
- **Traits that go with a hit** (dice added once a turn, Rampage, Relentless, an attack back, Displacement, absorbed damage, reactions beyond
  the usual one) are read by `rules/mon-traits.js` and offered by `plugins/dnd/dm-mon-hits.js`; a hydra's heads are counted by
  `plugins/dnd/dm-heads.js` (the counter `heads` in the monster's `rs`: the rest of its state starts afresh every turn). An engulfed creature is
  held inside like a swallowed one (`dm-swallow.js` `inMark`). An action with nothing to roll says its own words when used (`says`,
  `rules/monsters.js` `inWords`). Tests: `tests/unit/tm1426`, `tests/e2e/tm1426`.
- **Traits that act by themselves** are read from the stat block by `rules/mon-traits.js` (a burst at death, a body that burns, a stench or gaze at the start of a turn, sunlight, a charge) and played by `plugins/dnd/dm-mon-traits.js`
  as cards the DM can close. Traits that only change a roll have an ID in `rules/combat/features.js`.
- **A lowered hit point maximum:** `lowerMaxHp` keeps what was taken in `mxd` on the token (`mxk`: the part a long rest doesn't give back) with the marker `lifedrain`; `plugins/dnd/dm-drain.js` works out how much, from the damage that landed.
- **Swallowed:** `plugins/dnd/dm-swallow.js`, `swb` on the token (who by, and the damage that gets it out). **Failed by 5 or more:** the block `worse`. **Parry:** a tick on the hit card (`plugins/dnd/dm-verdict.js`), never taken for the DM.
- **Book monsters' slots** are made by `tools/make-book-monsters.mjs <library>` from their stat blocks; what the reader can't make of the words is put right in the library's hand.slots.json (in its monsters folder).
- **Tests:** `tests/unit/tm1397.test.mjs`, `tests/e2e/tm1397.test.mjs`, `tests/unit/tm1101b.test.mjs`, `tests/unit/tm1150.test.mjs`, `tests/unit/tm117-npc.test.mjs`, `tests/e2e/tm117.test.mjs`.
- **Watch for:** monster HP stays on the DM's screen; players get "bloodied" and damage numbers. Book monsters never enter this repo.

## Effects on screen

- **Owner:** `engine/anim/` (recipes are data in `engine/anim/recipes.js`, built from primitives in `prims-1.js` to `prims-3.js` and run by `engine/anim/engine.js`),
  `plugins/play/anim-host.js` (plays them), `plugins/play/fx.js` (when), `plugins/play/auras.js` (lasting effects), `plugins/play/warm-up.js`.
- **Tests:** `tests/unit/tm107.test.mjs`, `tests/unit/tm1101g.test.mjs` (every slot has an animation that plays), `tests/e2e/tm107.test.mjs`.
- **Watch for:** build new effects from primitives in a recipe. Same recipe, values and seed must give the same steps on every screen. Never on the TV.

## Scenery plug-ins

- **Owner:** `plugins/wind/`, `plugins/weather/`, `plugins/wildlife/`, `plugins/ambience/`, `plugins/animated/`, run by `plugins/host.js` (the hooks and layers are listed at its top),
  added in `plugins/index.js`.
- **Messages:** `wind`, `wx`, `wxf`, `wl` (the TV's animals); `wl` in the state (the DM's switch and How many).
- **Tests:** `tests/e2e/effects.test.mjs` (golden, frame by frame), `tests/unit/plugins.test.mjs`, `tests/e2e/tm071.test.mjs`,
  `tests/e2e/tm1382.test.mjs` (wildlife on players' pages).
- **Watch for:** a player's page loads them late (`plugins/host-lazy.js`). The DM's window runs the animals and the TV draws
  what it sends (`wl`). A player's page runs its own, so they go on whatever the DM's window does. Every screen draws only animals the party can see (`wlSeen`: fog and dark rooms). A player's
  Settings → Animals hides them on that screen only (`core/animals.js`); the DM's switch is Settings → World. Wind never stops while the camera moves. Which trees sway is fixed per tree and zoom
  (`plugins/wind/sway-pick.js`, drawn by `tree-crowns.js`), so the tiles can leave them out.

## Library and saving

- **Owner:** `library/store.js` (`createStore`: one interface over three places), `library/github.js`, `library/local.js` (a folder, or this browser), `library/docs-at.js` (save with a conflict check),
  `library/backup.js` and `library/zip.js`, `library/previews.js`; the dialogs are `apps/shared/library-dialogs.js`.
- **Tests:** `tests/unit/library.test.mjs`, `tests/unit/tm1160.test.mjs`, `tests/e2e/tm1160.test.mjs`. `node tools/validate-content.mjs <folder>` checks a whole library.
- **Watch for:** tokens stay in the browser: never in a map, a link or a file. Nothing is asked until the first save.

## Campaigns

- **Owner:** `rules/campaign.js` (pure: `campPaths`, `startMap`, `finishMap`, export and import), `apps/campaigns/main.js` (the page), `plugins/dnd/camp.js` (at the table),
  `apps/shared/campaign-host.js` (hosting one).
- **Tests:** `tests/unit/tm1220-campaigns.test.mjs`, `tests/e2e/tm1220-campaigns.test.mjs`.
- **Watch for:** everything that changes in play belongs to the campaign. One map at a time; another map asks first, because its progress is cleared.

## Armoury and items

- **Owner:** `rules/armoury.js` (`compile`: an entry → a normal slot), `apps/armoury/main.js` (the page), `plugins/dnd/armoury-dm.js` (at the table), `plugins/dnd/give.js`, `plugins/dnd/coin-pouch.js`.
  An item that acts on others, on a spot or calls something becomes a bar slot in `rules/item-act.js` (`itemAct`) and runs through the same flow as a spell (`bar-items.js` → `use` → `castFor`); one that helps
  whoever uses it stays in `bar-items.js` `apply`. What is worn or active and changes a score is `rules/scores.js` (`withScores`: a derived character; the sheet itself never changes, `CH` and `sendSheet` keep the raw one).
- **What a name means:** `rules/item-name.js` (`closest`), asked by the slots (`matchSlot`), the Armoury (`entryFor`) and the gear list (`itemKind`). Given and taken: `rules/item-give.js`.
- **Charges and rests:** `rules/charges.js`; the days still to wait are `dy` on the sheet. The clock's rests are carried out in `plugins/dnd/dm-rest.js` (started by `dm.js`: also in person, when `dm-play.js` hasn't loaded).
- **Thrown weapons:** `rules/thrown.js`; `th` on the sheet, only during a fight (`dm-play.js` `fightOver` clears it).
- **Messages:** down `gift`, `coins`, `sheet` (`ar`: the entries of the player's own items, used by `player-play.js`); up `coins`.
- **Tests:** `tests/unit/tm1200.test.mjs`, `tests/e2e/tm1200.test.mjs`, `tests/unit/tm117.test.mjs` (coins), `tests/unit/tm1396.test.mjs`, `tests/e2e/tm1396.test.mjs`, `tests/unit/tm1427.test.mjs`, `tests/e2e/tm1427.test.mjs`.
- **Watch for:** `charOf` on the DM's table is the character *with* its items' scores: pass `{ k: 'p', ch }` for the sheet itself. What a worn effect may ask for (`what`) is the list in `rules/blocks/fx.js`
  (`PHRASES`, `SAVE_ABOUT`); anything else is a note. A save tells the player what it is against (`ab` on `save`), never its DC.

## The Lab

- **Owner:** `apps/lab/main.js` (the page), `apps/lab/edit.js` and `apps/lab/form.js` (the slot editor and Custom abilities), `apps/table/lab-mode.js` (the real table in a frame),
  `apps/table/lab-party.js`, `plugins/dnd/bar-lab.js`, `plugins/dnd/custom.js` (custom abilities at the table).
- **Tests:** `tests/e2e/tm107-lab.test.mjs`, `tests/e2e/tm108-editor.test.mjs`, `tests/e2e/tm1110.test.mjs`.
- **Watch for:** Edit mode shows only when the library can be written to.

## Look, menus and tooltips

- **Owner:** `ui/play-look.js` (DM table and players), `ui/page-look.js` and `ui/page-bar.js` (the other pages), `ui/side-panel.js` (`sidePanel`, `sideWrap`: the one right-hand menu),
  `ui/tip.js` (tooltips from `title`, "Name (Key)"), `ui/ui-scale.js`, `ui/icons.js`, `ui/effect-icons.js`, `ui/float-win.js`; the DM's bar is `apps/table/screen/toolbar.js` and `apps/table/dm/bar-menus.js`.
- **Tests:** `tests/e2e/tm1250.test.mjs`, `tests/e2e/tm1252.test.mjs`, `tests/unit/tm104.test.mjs`.
- **Watch for:** text going into markup passes through `esc`. Sizes scale with `--ui`. `backdrop-filter` only on the home, Armoury, Bestiary and Rules pages.

## Speed settings and the Speed test

- **Owner:** `apps/table/speed-settings.js`, `apps/table/speed-test.js` (the test and Run benchmark), `viewer/frame-parts.js` (where a frame goes), `ui/fps-meter.js`, `engine/quality.js`.
- **Tests:** `tests/e2e/tm1190.test.mjs`, `tests/e2e/tm1260.test.mjs`.
- **Watch for:** work done between frames is named with `fpWork` (`frame-parts.js`); what isn't named and isn't a long task shows as the graphics card.
  The test browser draws in software, so only counts mean anything there, not times.

## Build, tests and checks

- `tools/build.mjs` builds `dist/` with esbuild (the same source always gives the same files). `TM_META=<file>` writes what is in each chunk; `TM_NOMINIFY=1` keeps names readable.
- `npm run lint` (layers, purity, style), `npm run types` (`tsconfig.json`: the JSDoc types in `rules/combat/`, `game/` and the game coordinator), `npm run health` (`tools/health.mjs`: one copy of each helper, file names and sizes, import rings, instruction file sizes; what was already
  wrong is in `tools/health-baseline.json` and only shrinks), `npm run check:public` (nothing private in this repo).
- `npm run test:quick` runs lint, health, the type check, unit tests and the build (under a minute); `npm test` adds the browser tests (`tools/e2e.mjs`, one file at a time).
- `npm run dev` (`tools/dev.mjs`): watches `src/`, the page files and the public maps, and reloads every open page after a change; a build mistake shows along the top of the page. Its files
  are in a cache folder inside node_modules, not in `dist/`. Each open page holds a connection, and a browser allows six to one address: with more pages open than that, the next one won't load.
- `.github/workflows/deploy.yml` runs on every push to `main`: the quick checks and one build, then the browser tests on that build as four jobs side by side, then the deploy. The four parts come from
  `tests/e2e-timings.json` (seconds per file; a file not in it counts as average). When one part takes much longer than the others: `node tools/e2e.mjs --learn`.
- **Tests:** `tests/unit/tm1271.test.mjs`. **Watch for:** a test waits for what it needs (`until`, `myTurn` in `tests/helpers/remote-rig.mjs`), not for a fixed time.
