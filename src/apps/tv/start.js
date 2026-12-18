// The in-person TV (tv.html): the laptop's second screen, which the players look at. It runs the viewer and what every
// table screen draws over the map (../table/screen/), follows the DM window in the same browser (screen/follow.js), and
// never loads the DM table's code: just the map, the grid and nature, plus spell areas, rulers, pings and sparkles.
import { APP_VERSION } from '../../core/version.js';
import { fillIcons } from '../../ui/icons.js';
import { createFpsMeter } from '../../ui/fps-meter.js';
import { createUiScale } from '../../ui/ui-scale.js';
import * as camera from '../../viewer/camera.js';
import * as farm from '../../viewer/tile-farm.js';
import * as parts from '../../viewer/frame-parts.js';
import { PREP } from '../../viewer/prep-hook.js';
import { bootPage } from '../boot.js';
import { TABLE_CSS } from '../table/style.js';
import { TABLE_HTML } from '../table/template.js';

/** Start the TV page. Resolves to its modules, for tests and the console. */
export async function startTv() {
  document.title = 'Tabletop Map Viewer';
  // the single-file backup build carries the other pages' stylesheet inline; this page uses only its own
  if (typeof __TM_SINGLE__ !== 'undefined') for (const other of document.querySelectorAll('head style')) other.remove();
  const style = document.createElement('style');
  style.id = 'cssViewer';
  style.textContent = TABLE_CSS;
  document.head.append(style);
  document.body.insertAdjacentHTML('afterbegin', TABLE_HTML);
  fillIcons(document);
  globalThis.tmTv = true; // the DM window reuses an open TV window instead of reloading it

  const page = await bootPage('tv');
  const [prefs, frame] = await Promise.all([import('../table/prefs.js'), import('../../viewer/frame.js')]);
  await prefs.loadPrefs(page.storage, false);
  const hudCap = () => (document.body.classList.contains('hudOn') && !document.body.classList.contains('hudPhone') ? innerWidth / 1540 : null);
  const uiScale = createUiScale({ read: () => prefs.prefs.getItem('ui'), save: (choice) => prefs.prefs.setItem('ui', choice), cap: hudCap, smooth: false });
  frame.setRole('tv');
  // the viewer's modules find the page's canvases as they load, so they come after the page's HTML
  const { view, board, tiles, still, drawFrame, screen, tvCapabilities } = await import('./parts.js');
  const { V } = board;
  const { $ } = view;
  screen.startScreen(prefs.prefs);
  const plugins = await import('../../plugins/tv.js');
  await plugins.defineTvPlugins();
  plugins.startPlugins(tvCapabilities({ prefs: prefs.prefs, uiScale, frameBeat: frame.frameBeat, toggleFull: screen.toggleFull }), 'tv', plugins.TV_START_ORDER);

  // Options → "Show frame rate (debug)" and "Smoother motion" are the DM's settings, shared through this browser's storage
  const meter = createFpsMeter({ limit: frame.getMaxFps, extra: () => [[drawFrame.LAY.single ? 'one canvas' : 'layers', farm.farmStats().on ? 'tile worker' : '', camera.camMoving() ? 'camera moving' : ''].filter(Boolean).join(' · '), parts.fpLine()].filter(Boolean).join('\n') });
  const meterOn = (on) => {
    meter.show(on);
    parts.FP.on = on;
    parts.FP.interval = 1000 / (frame.getMaxFps() || 30);
  };
  frame.startFrames(() => {
    const started = performance.now();
    drawFrame.drawNow();
    meter.sample(performance.now() - started);
  });
  const fpsShown = () => prefs.prefs.getItem('fpsShow') === '1';
  const fps60 = () => prefs.prefs.getItem('fps60') !== '0';
  meterOn(fpsShown());
  frame.setMaxFps(fps60() ? 60 : 30);
  parts.FP.interval = 1000 / frame.getMaxFps();
  globalThis.addEventListener('storage', (event) => {
    if (event.key === 'tm1:fpsShow') meterOn(fpsShown());
    if (event.key !== 'tm1:fps60') return;
    frame.setMaxFps(fps60() ? 60 : 30);
    parts.FP.interval = 1000 / frame.getMaxFps();
  });
  // preparing the map before play loads the first time a map opens with it on
  PREP.load = () => import('../../viewer/prepare.js').then((m) => m.install({ table: screen.prepParts({ view, board, tiles }), camera, role: 'tv' }));

  screen.boot();
  frame.draw();
  screen.wake();
  document.body.dataset.table = 'ready';
  $('mapName').title = `Tabletop Map Viewer ${APP_VERSION}`;
  const table = { ...screen.forTests(), V, view: view.view, drawNow: drawFrame.drawNow, screenPicture: drawFrame.screenPicture };
  const modules = { table, scene: screen.sceneForTests, frame, page, camera, farm, parts, still, plugins: plugins.runningPlugins(), fx: plugins.MODULES, art: await import('../../stamps/art/index.js') };
  globalThis.tmTableNow = modules; // the same, without waiting (for tests that poll)
  return modules;
}
