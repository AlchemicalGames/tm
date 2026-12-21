# Working on TM1 (this repo is public)

**Where things are:** `docs/architecture.md`, one section per feature (owner files, messages, tests, gotchas). Read only the section for the job, and update it when a job moves to another file.

- **Public repo:** never add personal names, private details, tokens, real character sheets, private maps or private rules data. Run `npm run check:public` before committing.
- **Tests:** `npm test` runs lint, the health check, the type check (`rules/combat/`, `game/`, `plugins/`), the unit tests, the build and the browser tests (about 15–30 min; run it in the background and don't run other browser tests alongside it). While working, use `npm run test:quick` (the same without the browser tests) and `npm run dev` (rebuilds and reloads the page on every change). Tests wait for a state (`until`, `myTurn` in `remote-rig.mjs`), never a fixed time. When a feature deliberately changes behaviour that a golden test (`tests/golden/v63/`) checks, update that test on purpose and say so in the commit. New features get their own tests (`tests/e2e/tm1NN.test.mjs`, `tests/unit/tm1NN.test.mjs`).
- **Layers:** core → model → stamps/terrain → rules → game/engine → net/library/ui → plugins → viewer → apps (`tools/layers.mjs`, enforced by lint). Plug-ins never import the table; they use the eight capabilities in `src/plugins/table-api.js` (`game`, `board`, `camera`, `net`, `ui`, `library`, `clock`, `sound`), offer the table things with `provide()`, and reach other plug-ins only through their `index.js`. Only the frame scheduler may call `requestAnimationFrame`.
- **Files:** stamp and ground art (`stamps/art`, `stamps/kit`, `terrain/art`) is imported only through `stamps/art/index.js`, which calls each art file's `register()` in v63's order (an art file's top level only declares). Scene drawing (`engine/scene`) is ordinary modules; its shared state starts in `scene-vars.js`. Files stay under 1,000 lines of code (blank lines and comments don't count; stamp and ground art is exempt); a file that must go over says why on its first line, `// Size: <why>`. New code goes in a new file named by its job.
- **Download budgets** are enforced by `tests/e2e/budgets.test.mjs` and `remote.test.mjs` (the numbers and why each was raised are in their comments). Wind, weather and wildlife load late on player pages. A new lazy file that imports part of a first-load chunk splits that chunk and costs download (see the comments in `bar-add.js`, `custom.js`, `icons-more.js`). New DM-side code must load lazily. Raise any budget yourself, without asking, and do it before pushing: CI measures a few KB more than a local run, so when a build adds code to a page, raise that page's budget with room to spare (assume it grows every release). Say so in the release notes (Hugh, 2026-12-22).
- **Network:** a new DOWN message type needs an entry in `src/net/schema.js`, and if it's broadcast it must also be forwarded in `apps/table/dm/host.js rsFwd`. Monster HP and DCs never reach players.
- **UI:** a new pop-up that asks someone to decide goes in the dock (`dock(el)` from `src/plugins/play/index.js`). Overlays scale with `--ui` / `uiK()`. Give buttons a `title` like "Name (Key)" for the quick tooltip. Don't use `card` as a class inside overlays.
- **Speed:** keep always-loaded parts tiny. The test browser draws in software; force the speed paths with `localStorage['tm1:layers'] = '1'` and `localStorage['tm1:tileWorker'] = '1'`.
- Keep scratch scripts outside the repo folder (ESLint checks everything in it).

## Rules while refactoring
Lint and `npm run health` enforce what they can. `tools/health-baseline.json` lists what was already wrong: it only shrinks.
1. New behaviour goes in a named module by its job; moving a job deletes it from its old home.
2. Refactors change no behaviour: golden tests stay as they are; a golden that changes in a refactor is a bug.
3. Pure rules: `src/rules/` and `src/game/` use no DOM, browser storage, network, plug-in capabilities or `vs`.
4. One copy of each helper: `esc` from `src/ui/html.js`, `mod` from `src/rules/character.js` (in `ui/`, from `src/core/ability.js`), dice from `src/rules/dice.js` (one die: `rollDie` in `src/core/random.js`), random from `src/core/random.js`.
5. HP, conditions and turns change only by a command to the game coordinator (`game.dispatch`), never by writing to a token or `CB`.
6. Files by job, never `name-2.js` for new files.
7. Comments say why, not when: no new `TM1.x:` tags; remove old ones in files you change, keeping any constraint they explain.
8. Adapters between v63 and a new module start with `// Adapter: <purpose>. Remove in TM1.x.`
9. No speed killers in per-frame code: no canvas `filter`, `shadowBlur` or `getImageData` (glows come from `engine/glow.js`); `backdrop-filter` only on the home page, Armoury, Bestiary and Rules (lint checks it). Run the Speed test benchmark before and after any change to drawing.
10. Remove completely: what is replaced goes with its code, settings, messages, tests and docs.
