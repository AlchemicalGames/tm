# Tabletop Map Editor (TM1)

A battle-map editor, DM table, players' screen and remote-player page for tabletop role-playing
games. It runs in the browser from GitHub Pages; there is nothing to install.

This repository is the TM1 rebuild. It is being built in milestones (TM0.1 to TM0.7) until it does
everything the previous app does; that release is TM1.0.0.

**Current milestone: TM0.4, DM table and TV.** The map editor (TM0.3) and the DM table are here. The
table runs a session the way the previous app's viewer did: doors, windows, curtains and chests,
dark rooms, secret doors and hidden objects, traps, roofs, cave entrances, levels and stairs, fog,
tokens for the party, monsters and NPCs, the ruler, pings, spell areas, sounds and ambience, wind,
weather and wildlife, and the players' screen on a TV or second monitor. It looks and works the same.
Remote players (joining from their own browser) come next.

## Pages

| Page | What it is | Arrives |
| --- | --- | --- |
| `index.html` | Start page: check a map file and view it | TM0.1, TM0.2 |
| `editor.html` | Map editor | TM0.3 (done) |
| `table.html` | DM table | TM0.4 (done) |
| `tv.html` | Players' screen for a TV or second monitor, driven by the DM table in the same browser | TM0.4 (done) |
| `play.html` | Remote players, on a laptop, tablet or phone | TM0.5 |

Each page loads only the code it needs.

## How it is put together

Plain JavaScript modules, no framework and no runtime dependencies. The code is in layers, and a
layer may only import from the layers listed for it in `tools/layers.mjs`; the lint step enforces it.

| Folder | Holds |
| --- | --- |
| `src/core/` | Events, store, ids, seeded random, maths, settings, IndexedDB storage, logging |
| `src/model/` | The map document: load, validate, save; undo history as patches; resizing and levels |
| `src/stamps/`, `src/terrain/` | The registry of every stamp and ground type: art plus flags |
| `src/engine/` | Camera, tile cache, frame scheduler, map view, still pictures and image export; ground tiles and the cached base picture of an editable screen |
| `src/library/` | The map library (a GitHub repo of map files), zip files, downloads |
| `src/ui/` | Shared page pieces: icons, interface size, fonts |
| `src/apps/` | One folder per page; `apps/shared/` holds dialogs more than one page uses |

Still to come: `rules`, `net` and `plugins`.

### Art and drawing moved from the previous app

The stamp art (`src/stamps/art/`, `src/stamps/kit/`), ground textures (`src/terrain/art/`) and the scene
drawing (`src/engine/scene/`) are the previous app's own code, moved file by file by a script rather
than retyped, so that every picture stays the same. Those folders keep that code's style and are only
reformatted. Import them through `src/stamps/art/index.js` and `src/engine/scene/index.js`: the index
loads the files in the order the tables depend on. New code goes around them, not into them, unless the
look is meant to change.

### The editor

The editor's page (`src/apps/editor/template.js`, `style.js`), its icons (`src/ui/icons.js`) and its
tools and panels (`src/apps/editor/v63/`) are moved from the previous app the same way, so it looks and
behaves the same. That code works on the level "on the drawing board" (the engine's scene). The
hand-written modules beside it connect it to the rest of TM1:

| File | Does |
| --- | --- |
| `session.js` | The map being edited: `commit()` writes the board back into the map and records what changed as one undo step (a small patch, `src/model/history.js`); undo, redo, levels, resize, autosave |
| `frame.js` | Frames through the one scheduler; ground tiles per canvas |
| `files.js` | Open, Save, Ctrl+S, the map library, files on the computer |
| `prefs.js` | Stars, recent stamps, interface size and the like, under `tm1:` keys |

### The DM table and the TV

The previous app's viewer is moved the same way, by a script, into `src/apps/table/v63/` (its page and
stylesheet into `template.js` and `style.js`). `tv.html` is the same page in its TV role, linked to the DM
table over a BroadcastChannel; it survives a reload. The hand-written modules around the moved code:

| File | Does |
| --- | --- |
| `session.js` | Opens a map through the TM1 model and puts one level at a time on the board for the moved code |
| `frame.js` | Frames through the one scheduler; which role the page has (DM table or TV) |
| `files.js` | The map library (the editor's settings and dialogs), the hand-over to and from the editor, the TV page |
| `prefs.js` | Options and the session under `tm1:` keys; the session's map in IndexedDB |
| `net-stub.js` | Stands in for the remote screens until TM0.5 |

Maps live in the user's own GitHub repo (normally private), read and written from the browser with a
token that stays in that browser's settings. `tests/helpers/fake-github.mjs` stands in for GitHub in tests.

Browser data lives in an IndexedDB database named `tm1` and in settings whose keys start `tm1:`.
If anything cannot be saved, the page shows a warning bar.

## Map files

Maps are JSON, in the same format as the previous app, with two additions that it ignores:
`"tm":1` and an `"ids"` line giving every object a stable id. Maps move both ways between the two
apps. `tests/golden/v63/` holds results recorded from the previous app; the tests require this
app to load each test map and save it back exactly as the previous app does, and to draw every
stamp, every ground texture and a set of whole maps to within 1% of the previous app's pictures
(`tests/golden/v63/pictures/`).

The editor has an answer key too. `tests/helpers/editor-sessions.mjs` holds scripted editing sessions
(96 acts of mouse and keyboard input covering every tool). They were played into the previous app's
editor and recorded (`tests/golden/v63/editor-sessions.json`); the tests play them into this editor
and require the same map file and the same page (tool, options, object card, levels, messages) after
every act.

So has the DM table: `tests/helpers/table-sessions.mjs` holds scripted table sessions (76 acts on
`tests/fixtures/maps/table-test.json`: doors, rooms, secrets, traps, a tent, a cave, levels, the camera,
tokens, the ruler, panels and tools), recorded from the previous app's viewer
(`tests/golden/v63/table-sessions.json`). After every act the viewer's state and the page must match.

## Working on it

```
npm ci
npx playwright install chromium   # once
npm test                          # lint, unit tests, build, browser tests
npm run serve                     # look at the built site on this computer
```

`npm run build` writes the site to `dist/` with content-hashed file names and a `version.json`
that lists every file's hash. `npm run build:single` writes the whole app as one file to
`dist-single/`.

Every push to `main` runs the same checks in GitHub Actions and deploys to GitHub Pages only if
they all pass.

## Privacy

This repository is public. It must never contain personal names, private details or access
tokens; `npm run check:public` looks for the obvious ones on every push. Maps live in a separate,
private repository.

## Credits

The interface fonts are Cinzel and IBM Plex Sans, both under the SIL Open Font License
(`src/ui/fonts/LICENSES.txt`), served from this site.

Monster statistics come from the System Reference Document 5.1 by Wizards of the
Coast, licensed CC BY 4.0. Monster icons come from game-icons.net, licensed CC BY 3.0.
