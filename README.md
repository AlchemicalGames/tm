# Tabletop Map Editor (TM1)

A battle-map editor, DM table, players' TV screen and remote-player page for tabletop role-playing
games (D&D 5e, 2014 rules). It runs in the browser from GitHub Pages; there is nothing to install.

## Pages

| Page | What it is |
| --- | --- |
| `index.html` | Start page: open the editor or the DM table, or continue the last map |
| `editor.html` | Map editor |
| `table.html` | DM table: doors, rooms, fog, traps, levels, tokens, combat, rules and dice |
| `tv.html` | Players' screen for a TV or second monitor, driven by the DM table in the same browser |
| `play.html` | Remote players on a laptop, tablet or phone, joined from the DM's link |

Each page loads only the code it needs.

## How it is put together

Plain JavaScript modules, no framework and no runtime dependencies. The code is in layers, and a
layer may only import from the layers listed for it in `tools/layers.mjs`; the lint step enforces it.

| Folder | Holds |
| --- | --- |
| `src/core/` | Events, store, ids, seeded random, maths, settings, IndexedDB storage, logging |
| `src/model/` | The map document: load, validate, save; undo history as patches; resizing and levels |
| `src/stamps/`, `src/terrain/` | The registry of every stamp and ground type: art plus flags |
| `src/rules/` | D&D rules: characters, the SRD library, targeting, monsters, effects |
| `src/engine/` | Camera, tile cache, frame scheduler, map view, pictures and image export |
| `src/net/` | The message schema, snapshot then patches, what a remote player may see (`playerView()`), PeerJS |
| `src/library/` | The map library (a GitHub repo of map files), zip files, PDF fields, downloads |
| `src/ui/` | Shared page pieces: icons, interface size, tooltips, fonts |
| `src/plugins/` | Everything layered on the table: wind, weather, wildlife, animated stamps, ambience, play (turns, clock, dice, log), dnd |
| `src/apps/` | One folder per page; `apps/shared/` holds dialogs more than one page uses |

The stamp art, ground textures, scene drawing, and the editor's and table's `v63/` folders are code moved
by script from the previous single-file app, so pictures and behaviour stayed the same. Import them only
through their `index.js` (it keeps the load order). New code goes around them where it can.

Plug-ins never import the table. The table calls them through hooks in `src/plugins/host.js`, and what
it lends them is in `src/plugins/table-api.js`. A plug-in reaches another only through its `index.js`.

Maps live in the user's own GitHub repo (normally private), read and written from the browser with a
token that stays in that browser's settings. Browser data lives in the IndexedDB database `tm1` and in
settings whose keys start `tm1:`.

## Map files

Maps are JSON in the previous app's format plus `"tm":1` and an `"ids"` line giving every object a
stable id. `tests/golden/v63/` holds results recorded from the previous app (round trips, pictures,
scripted editor and table sessions, effects frame by frame); the tests check existing behaviour against
them. New features have their own tests.

## Working on it

```
npm ci
npx playwright install chromium   # once
npm test                          # lint, unit tests, build, browser tests
npm run serve                     # look at the built site on this computer
```

`npm run build` writes the site to `dist/` with content-hashed file names. `npm run build:single`
writes the whole app as one file to `dist-single/`. Every push to `main` runs the same checks in
GitHub Actions and deploys to GitHub Pages only if they all pass.

## Privacy

This repository is public. It must never contain personal names, private details or access
tokens; `npm run check:public` looks for the obvious ones on every push. Maps live in a separate,
private repository.

## Credits

The interface fonts are Cinzel and IBM Plex Sans, both under the SIL Open Font License
(`src/ui/fonts/LICENSES.txt`), served from this site.

Monster statistics come from the System Reference Document 5.1 by Wizards of the
Coast, licensed CC BY 4.0. Monster icons come from game-icons.net, licensed CC BY 3.0.
