# Working on TM1 (this repo is public)

- **Public repo:** never add personal names, private details, tokens, real character sheets, private maps or private rules data. Run `npm run check:public` before committing.
- **Tests:** `npm test` runs lint, 167 unit tests, the build and the browser tests (about 15–30 min; run it in the background and don't run other browser tests alongside it). `npm run test:unit` is quick. When a feature deliberately changes behaviour that a golden test (`tests/golden/v63/`) checks, update that test on purpose and say so in the commit. New features get their own tests (`tests/e2e/tm1NN.test.mjs`, `tests/unit/tm1NN.test.mjs`).
- **Layers:** core → model → stamps/terrain → rules → engine → net/library/ui → plugins → apps (`tools/layers.mjs`, enforced by lint). Plug-ins never import the table; they use `src/plugins/table-api.js` (`TABLE`) and reach other plug-ins only through their `index.js`. Only the frame scheduler may call `requestAnimationFrame`.
- **Moved code:** `v63/` folders, stamp art and scene drawing are imported only through their `index.js`. Files have an 800-line limit: `v63/screen.js` and `v63/tokens.js` are near it, so new table drawing goes in `screen-2.js` or a new file.
- **Download budgets** are enforced by `tests/e2e/budgets.test.mjs`: the DM table is at about 603.7 of 604 KB (TM1.0.8.1; there is almost no room left), a joined player about 529 of 530 KB. New DM-side code must load lazily.
- **Network:** a new DOWN message type needs an entry in `src/net/schema.js`, and if it's broadcast it must also be forwarded in `remote/host.js rsFwd`. Monster HP and DCs never reach players.
- **UI:** a new pop-up that asks someone to decide goes in the dock (`dock(el)` from `src/plugins/play/index.js`). Overlays scale with `--ui` / `uiK()`. Give buttons a `title` like "Name (Key)" for the quick tooltip. Don't use `card` as a class inside overlays.
- **Speed:** keep always-loaded parts tiny. The test browser draws in software; force the speed paths with `localStorage['tm1:layers'] = '1'` and `localStorage['tm1:tileWorker'] = '1'`.
- Keep scratch scripts outside the repo folder (ESLint checks everything in it).
