// The DM table (table.html, and the Lab's table in a frame). The TV and a remote player's page have their own apps
// (../tv/start.js, ../player/start.js).
//
// The page's HTML and CSS (moved from v63) go up first, out of sight; then the viewer code is loaded, which wires
// the page as it loads; then the map handed over by the editor (or the last session) opens and the page shows.
import { APP_VERSION } from '../../core/version.js';
import { fillIcons } from '../../ui/icons.js';
import { bootPage, takeFresh } from '../boot.js';
import * as camera from '../../viewer/camera.js';
import * as farm from '../../viewer/tile-farm.js';
import * as parts from '../../viewer/frame-parts.js';
import { createFpsMeter } from '../../ui/fps-meter.js';
import { createUiScale } from '../../ui/ui-scale.js';
import { installKeyHints } from '../../ui/tip.js';
import { TABLE_CSS } from './style.js';
import { setTheme, themeRow } from '../../ui/play-look.js';
import { TABLE_HTML } from './template.js';
import { PREP } from '../../viewer/prep-hook.js';
import { prepareOn, setPrepare } from '../../core/prepare.js';
import { capabilities } from './plugin-capabilities.js';

/** Start the DM table. Resolves to the page's modules, for tests and the console. */
export async function startTable() {
  const role = 'dm';
  document.title = 'Tabletop Map Viewer';
  // the single-file backup build carries the other pages' stylesheet inline; this page uses only its own
  if (typeof __TM_SINGLE__ !== 'undefined') for (const other of document.querySelectorAll('head style')) other.remove();
  const style = document.createElement('style');
  style.id = 'cssViewer';
  style.textContent = TABLE_CSS;
  document.head.append(style);
  document.body.insertAdjacentHTML('afterbegin', TABLE_HTML);
  fillIcons(document);
  document.documentElement.classList.add('pl'); // the new look (ui/play-look.js); the TV keeps its own

  const page = await bootPage(role);
  const [prefs, frame, link] = await Promise.all([import('./prefs.js'), import('../../viewer/frame.js'), import('./net-link.js')]);
  // the Lab's table (lab.html shows it in a frame): its own test grid and party, nothing saved (lab-mode.js)
  const lab = /[?&]lab\b/.test(location.search) ? await import('./lab-mode.js') : null;
  await prefs.loadPrefs(page.storage, !!lab);
  // the interface size on big screens (--ui, which the table's panels already zoom by): v63's rule, as the
  // editor has it. It was never set on the table pages, so on a 4K screen everything stayed small.
  // in remote play the screen layout needs about 1400 px across at size 1 (the Action bar is 740 px) (the phone layout has its own sizes)
  // the bar is 900 wide and centred, the dice bar 300 at the left: about 1540 px (the buttons went to the top)
  const hudCap = () => (document.body.classList.contains('hudOn') && !document.body.classList.contains('hudPhone') ? innerWidth / 1540 : null);
  // the DM's screen and the players' scale smoothly with the window (not the in-person TV)
  const uiScale = createUiScale({ read: () => prefs.prefs.getItem('ui'), save: (choice) => prefs.prefs.setItem('ui', choice), cap: hudCap, smooth: true });
  frame.setRole(role);
  // the size slider (Settings · Look; the players' Tools panel has the same), saved on this screen only
  const uiRow = () => {
    const r = document.getElementById('uiRange');
    if (!r) return;
    if (document.activeElement !== r) r.value = String(Math.round((uiScale.pref === 'auto' ? uiScale.auto : uiScale.f) * 100));
    document.getElementById('uiRangeV').textContent = Math.round(uiScale.f * 100) + '%';
    document.getElementById('uiAuto').classList.toggle('on', uiScale.pref === 'auto');
  };
  document.getElementById('uiRange').oninput = (e) => (uiScale.set(+e.target.value / 100), uiRow());
  document.getElementById('uiAuto').onclick = () => (uiScale.set('auto'), uiRow());
  addEventListener('resize', uiRow);
  addEventListener('tm1:ui', uiRow);
  uiRow();
  const [table, files, scene] = await Promise.all([import('./table.js'), import('./files.js'), import('../../engine/scene/index.js')]);
  const { session } = table;
  // the viewer (src/viewer/) draws the map; these are the table's parts it calls
  table.useOverlay({ edge: table.edgeMask, over: table.drawOver, trapsDone: table.finishTraps });
  table.onBoard({ saved: table.saveSession, viewMoved: table.tvView });
  table.usePaths(await import('../../rules/space/path.js')); // the way a dragged token goes
  // the DM's own panels (dm/): the Creatures panel and the toolbar's menus load on first use; a player's page has no way to them
  table.useCreatures(() => import('./dm/creatures.js'));
  table.useBarMenus(() => import('./dm/bar-menus.js'));
  // HP, conditions and turns change in one place, on the DM table only (game-coordinator.js)
  const { linkGame } = await import('./game-link.js');
  const game = linkGame((await import('./game-coordinator.js')).createCoordinator({ tokens: () => table.V.tokens, combat: table.CB, tokensChanged: table.tokChanged, turnsChanged: table.cbShow }));
  // remote screens: the DM table hosts them
  const remote = await import('./dm/host-index.js');
  // the effects plug-ins (wind, weather, wildlife, animated stamps, ambience) start once the table has loaded,
  // with the capabilities the table lends them (plugin-capabilities.js), before the map opens: where v63 loaded them
  const plugins = await import('../../plugins/index.js');
  await plugins.definePlugins(role);
  const lent = capabilities({ table, link, game, remote, page: { uiScale, prefs: prefs.prefs, frameBeat: frame.frameBeat,
    speedRun: (onTick) => import('./speed-test.js').then((t) => t.runSpeedTest({ table, parts, camera }, { onTick }).then((s) => ({ s, html: t.resultHTML(s, table.V.name || 'This map') }))),
    github: lab ? lab.readOnly(files.github) : files.github, campaign: prefs.campaignId } });
  plugins.startPlugins(lent, role, plugins.START_ORDER);
  const { scr, V, $ } = table;
  files.setCurrentMap(() => (V.loaded ? { name: V.name, id: scr.libId, text: V.raw } : null));
  // Options → "Show frame rate (debug)" (setting tm1:fpsShow, shared with the TV and the editor)
  // a second line, the slowest frame of the last 2 s split into its parts (frame-parts.js)
  const meter = createFpsMeter({ limit: frame.getMaxFps, extra: () => [[table.LAY.single ? 'one canvas' : 'layers', farm.farmStats().on ? 'tile worker' : '', camera.camMoving() ? 'camera moving' : ''].filter(Boolean).join(' · '), parts.fpLine()].filter(Boolean).join('\n') });
  const meterOn = (on) => {
    meter.show(on);
    parts.FP.on = on;
    parts.FP.interval = 1000 / (frame.getMaxFps() || 30);
  };
  frame.startFrames(() => {
    const started = performance.now();
    table.drawNow();
    meter.sample(performance.now() - started);
  });
  const fpsShown = () => prefs.prefs.getItem('fpsShow') === '1';
  meterOn(fpsShown());
  $('fpsChk').checked = fpsShown();
  $('fpsChk').onchange = (event) => {
    prefs.prefs.setItem('fpsShow', event.target.checked ? '1' : '0');
    meterOn(event.target.checked);
  };
  // at most 30 frames a second, or 60 with "Smoother motion" ticked (shared with the TV through the setting).
  // 60 is the default on every page (DM table, TV and players); unticking it ("0") goes back to 30.
  const fps60 = () => prefs.prefs.getItem('fps60') !== '0';
  frame.setMaxFps(fps60() ? 60 : 30);
  parts.FP.interval = 1000 / frame.getMaxFps();
  $('fps60Chk').checked = fps60();
  $('fps60Chk').onchange = (event) => {
    prefs.prefs.setItem('fps60', event.target.checked ? '1' : '0');
    frame.setMaxFps(event.target.checked ? 60 : 30);
    parts.FP.interval = 1000 / frame.getMaxFps();
  };
  dmTheme(prefs.prefs);
  // Settings → Speed: the tick box is here; the Speed test and the benchmark load their code at first use (the table's
  // download budget), then the click or focus that asked goes on to them
  if (!lab) {
    prepareBox($);
    let speed;
    const load = () => speed || (speed = import('./speed-settings.js').then((m) => m.speedSettings({ table, files, $, parts, camera, version: APP_VERSION })));
    for (const id of ['speedRun', 'benchRun']) $(id).onclick = () => load().then(() => $(id).click());
    $('speedMap').onfocus = () => load().then(() => $('speedMap').onfocus());
  }
  // preparing the map before play (prepare.js) loads the first time a map opens with it on
  PREP.load = () => import('../../viewer/prepare.js').then((m) => m.install({ table, camera, role }));
  globalThis.addEventListener('storage', (event) => {
    if (event.key === 'tm1:fpsShow') {
      meterOn(fpsShown());
      $('fpsChk').checked = fpsShown();
    }
    if (event.key !== 'tm1:fps60') return;
    frame.setMaxFps(fps60() ? 60 : 30);
    parts.FP.interval = 1000 / frame.getMaxFps();
    $('fps60Chk').checked = fps60();
  });

  // the order v63 started in
  if (scr.ROLE === 'dm') table.mpicLoad();
  if (scr.ROLE === 'dm') table.srdLoad(); // the TV and players fetch it when a monster is first drawn (monIcon)
  table.syncBtns();
  table.syncGridUI();
  const handoff = scr.ROLE === 'dm' ? files.takeHandoff() : null;
  const fresh = scr.ROLE === 'dm' && !handoff && takeFresh('table');
  if (lab) await lab.start(table, scene, link);
  else if (handoff) {
    table.restore(true);
    if (table.openMap(handoff.text, handoff.name)) scr.libId = handoff.id || null;
    else {
      $('startCard').hidden = false;
      $('startOpen').focus();
    }
  } else if (fresh) {
    // the start page's plain DM table card: options yes, the last map no (only Continue brings it back)
    table.restore(true);
    $('startCard').hidden = false;
    $('startOpen').focus();
  } else if (!table.restore()) {
    $('startCard').hidden = false;
    $('startOpen').focus();
  }
  if (scr.ROLE === 'dm') {
    // hold ? to see every button's key; a tap still opens Controls
    installKeyHints({
      tap: () => table.showHelp($('helpCard').hidden),
      extra: [['Fit the map', '0'], ['Full screen', 'F'], ['Reset (twice)', 'R R'], ['All sound on/off', 'S'], ['Wildlife · Wind · Weather', 'W · N · Y'],
        ['Lock the TV view', 'L'], ['Level up / down', 'PgUp · PgDn'], ['Settings', ','], ['Close a panel', 'Esc']],
    });
    table.setMarkers(table.markersDefault()); // on for the DM's own screen from the start (item 2)
    if (!lab) table.tvSend({ t: 'dmhello' });
    if (!lab) remote.rsBootDm();
  }
  table.draw();
  table.wake();
  document.body.dataset.table = 'ready';
  $('mapName').title = `Tabletop Map Viewer ${APP_VERSION}`;
  const modules = { table, game, lent, offered: plugins.offered, session, files, frame, page, scene, remote, link, camera, farm, parts, plugins: plugins.runningPlugins(), fx: plugins.MODULES, art: await import('../../stamps/art/index.js') };
  globalThis.tmTableNow = modules; // the same, without waiting (for tests that poll)
  return modules;
}

// the DM's own theme colour (Settings → Look), kept in this browser; the TV and players' screens keep theirs
function dmTheme(prefs) {
  const box = document.getElementById('dmTheme');
  const now = prefs.getItem('theme') || 'gold';
  setTheme(now);
  if (box) box.replaceChildren(themeRow(now, (k) => (setTheme(k), prefs.setItem('theme', k))));
}

/** The setting's tick box, under Smoother motion. It counts from the next map or level opened. */
function prepareBox($) {
  const after = $('fps60Chk') && $('fps60Chk').closest('label');
  if (!after || $('prepChk')) return;
  after.insertAdjacentHTML('afterend', '<label class="check" title="When a map or level opens, draw all of it first (a loading bar shows the steps), then the zoom steps around it while the camera is still. Play is smoother; opening takes longer. Off: parts are drawn as they come into view."><input type="checkbox" id="prepChk"> Prepare the map before play</label>');
  const box = $('prepChk');
  box.checked = prepareOn();
  box.onchange = () => setPrepare(box.checked);
}
