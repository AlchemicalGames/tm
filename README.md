# Tabletop Map Editor (TM1)

A free, open-source battle-map editor and virtual tabletop for D&D 5e (2014 rules, SRD 5.1) and similar
games. Build maps, run them at the table, show them on a TV, and let remote players join from their own
devices. It runs in your web browser; there is nothing to install and no account to make.

**Free for anyone, for anything.** You may use it, copy it, change it, build on it, share it or sell
what you make with it, without asking anyone's permission. The code is public domain (see
[Licence](#licence)); a few third-party parts (fonts, SRD text, icons) keep their own licences.

## What you can do with it

| Page | What it is |
| --- | --- |
| Home (`index.html`) | Where to go, Continue the last map, and where your things are saved |
| Map editor (`editor.html`) | Paint ground, walls, water and levels, and place hundreds of stamps (furniture, trees, traps…) |
| DM table (`table.html`) | Run a session: doors, rooms, fog, traps, levels, tokens, combat, rules and dice |
| Players' TV (`tv.html`) | The map for a TV or second screen, driven by the DM table in the same browser |
| Remote players (`play.html`) | Players on a laptop, tablet or phone, joined from the DM's link |
| Bestiary (`bestiary.html`) | Every SRD monster, with its full stat block |
| Lab (`lab.html`) | Try every spell, attack and animation on a test grid, and make your own abilities |

Two ways to play:
- **In person:** the DM's laptop runs the DM table, and a TV or second screen shows only the map. Players
  use minis and real dice.
- **Remote (e.g. over Discord):** the DM shares a link from the DM table, and each player opens it on
  their own device. Players see only what they should: never the monsters' HP or the DCs.

## Getting started

1. Open the site in Chrome or Edge (Firefox and Safari work too; see below).
2. The first time, the home page asks **where your things should be saved**. Pick one (you can change it
   later with **Change** on the home page, or **Library settings** in Open map):

   | Choice | Good for | Notes |
   | --- | --- | --- |
   | **A folder on this computer** (default) | Most people | Nothing leaves your computer. Chrome and Edge only. The browser asks once after each restart before the app may use the folder again. |
   | **This browser only** | Firefox and Safari | Kept in the browser's own storage. Use **Download all** in Open map to keep a backup, and **Add files** to bring maps back. |
   | **A GitHub repo** | Using your maps on several computers | Needs a free GitHub account, a private repo and a token (see below). Every save is kept in the repo's history. |

   Your maps, characters (party), custom abilities and Lab slot edits are all saved there.
3. Open the **Map editor** and start a map, or open one of the **Public Maps**. These are ready-made
   example maps that anyone can open but nobody can change: Save makes your own copy.
4. Press **Play** in the editor (or open the **DM table**) to run the map.

The choice is kept in that browser on that computer. A different browser or computer asks again.

## Setting up your own GitHub maps repo

You only need this if you chose **A GitHub repo**.

1. **Make a repo.** On GitHub, create a new repository (any name, e.g. `my-maps`) and make it
   **Private**, so only you can see your maps. It can start empty.
2. **Make a token** that can only reach that repo: GitHub → Settings → Developer settings → Personal
   access tokens → **Fine-grained tokens** → Generate new token.
   - Repository access: **Only select repositories** → your maps repo.
   - Permissions → Repository permissions → **Contents: Read and write**. Nothing else is needed.
   - Pick an expiry date. When the token runs out, make a new one and paste it in again.
3. **Connect it.** On the home page choose **A GitHub repo** (or Open map → Library settings) and fill in
   your GitHub user name, the repo name, the branch (`main`) and the token. Press **Test connection**,
   then **Save**.
   - **Remember my token** (on by default) keeps the token in this browser. Turn it off on a shared
     computer: the token is then kept for that browser tab only, and asked for again next time.
   - The token is never put in a map, a link or a file. Anyone with the token can change that one repo,
     so don't share it.

The app writes the same layout to a GitHub repo, a folder or the browser, so you can move between them
by hand (Download all, then Add files):

```
maps/<id>.json            one file per map
maps/index.json           the list of maps
characters/<id>.json      the party
custom/custom-slots.json  your custom abilities (the Lab's Custom mode)
slots/books.slots.json    your slot edits (the Lab's Edit mode)
```

## Run your own copy

You can run your own copy of the site for free on GitHub Pages:

1. **Fork** this repository on GitHub, or clone it and push it to a repository of your own.
2. In your copy: Settings → Pages → Source: **GitHub Actions**.
3. Push to `main`. The workflow in `.github/workflows/deploy.yml` lints, tests and builds the site, then
   deploys it to `https://<your-user-name>.github.io/<repo-name>/`. If a check fails, nothing is deployed.

You can also build it and open it on your own computer (see [Working on it](#working-on-it)), or use
`npm run build:single` to get the whole app as one HTML file.

Your copy is yours: change anything, add features, use it for other games.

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
| `src/library/` | Where things are saved (`store.js`: a folder, this browser or a GitHub repo), zip files, PDF fields, downloads |
| `src/ui/` | Shared page pieces: icons, interface size, tooltips, fonts |
| `src/plugins/` | Everything layered on the table: wind, weather, wildlife, animated stamps, ambience, play (turns, clock, dice, log), dnd |
| `src/apps/` | One folder per page; `apps/shared/` holds dialogs more than one page uses |
| `maps/public/` | The public maps (read only, copied into the site by the build) |

The stamp art, ground textures, scene drawing, and the editor's and table's `v63/` folders are code moved
by script from the previous single-file app, so pictures and behaviour stayed the same. Import them only
through their `index.js` (it keeps the load order). New code goes around them where it can.

[docs/architecture.md](docs/architecture.md) says, feature by feature, which files own it, what they send and
which tests cover it.

Plug-ins never import the table. The table calls them through hooks in `src/plugins/host.js`, and what
it lends them is in `src/plugins/table-api.js`. A plug-in reaches another only through its `index.js`.

Browser data lives in the IndexedDB database `tm1` and in settings whose keys start `tm1:` (the choice of
where things are saved is `tm1:store`).

## Map files

Maps are JSON in the previous app's format plus `"tm":1` and an `"ids"` line giving every object a
stable id. `tests/golden/v63/` holds results recorded from the previous app (round trips, pictures,
scripted editor and table sessions, effects frame by frame); the tests check existing behaviour against
them. New features have their own tests.

## Working on it

```
npm ci
npx playwright install chromium   # once
npm run dev                       # the site on this computer; pages reload when the source changes
npm run test:quick                # lint, health check, type check, unit tests, build
npm test                          # the same, then the browser tests (15-30 minutes)
npm run serve                     # look at the built site on this computer
```

`npm run build` writes the site to `dist/` with content-hashed file names. `npm run build:single`
writes the whole app as one file to `dist-single/`. Every push to `main` runs the same checks in
GitHub Actions (the browser tests as four jobs side by side) and deploys to GitHub Pages only if they all pass.

## Privacy

This repository is public. It must never contain personal names, private details or access
tokens; `npm run check:public` looks for the obvious ones on every push. Your own maps live wherever
you chose to save them, never in this repository.

## Licence

The code in this repository is released into the public domain under [the Unlicense](LICENSE): anyone
may copy, change, publish, use, sell or share it, for any purpose, without asking permission. It comes
with no warranty.

Third-party parts keep their own licences:
- The interface fonts are Cinzel and IBM Plex Sans, both under the SIL Open Font License
  (`src/ui/fonts/LICENSES.txt`), served from this site.
- Monster statistics and rules text come from the System Reference Document 5.1 by Wizards of the
  Coast, licensed CC BY 4.0. If you reuse them, credit them the same way.
- Monster icons come from game-icons.net, licensed CC BY 3.0.
- PeerJS (remote play) is under the MIT licence.
- The sound files are made for this app or from CC0 recordings by Kenney, rubberduck and laleksic
  (`src/apps/table/sound/clips/CREDITS.md`).
