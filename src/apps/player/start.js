// A remote player's page (play.html#join=<code>): the players' screen of the DM's table on the player's own laptop,
// tablet or phone, with their own toolbar. It runs the viewer, the player's connection and controls (this folder) and
// the table's moved code it still borrows through table-link.js, and never the DM table's own parts (its host for
// remote screens, game coordinator, Lab, DM settings and library).
import { APP_VERSION } from '../../core/version.js';
import { fillIcons } from '../../ui/icons.js';
import { createFpsMeter } from '../../ui/fps-meter.js';
import { createUiScale } from '../../ui/ui-scale.js';
import * as camera from '../../viewer/camera.js';
import * as farm from '../../viewer/tile-farm.js';
import * as parts from '../../viewer/frame-parts.js';
import { PREP } from '../../viewer/prep-hook.js';
import { bootPage } from '../boot.js';
import { capabilities } from '../table/plugin-capabilities.js';
import { TABLE_CSS } from '../table/style.js';
import { TABLE_HTML } from '../table/template.js';

/** Start a player's page. Resolves to its modules, for tests and the console. */
export async function startPlayer() {
  document.title = 'Tabletop Map Viewer';
  // the single-file backup build carries the other pages' stylesheet inline; this page uses only its own
  if (typeof __TM_SINGLE__ !== 'undefined') for (const other of document.querySelectorAll('head style')) other.remove();
  const style = document.createElement('style');
  style.id = 'cssViewer';
  style.textContent = TABLE_CSS;
  document.head.append(style);
  document.body.insertAdjacentHTML('afterbegin', TABLE_HTML);
  fillIcons(document);
  document.documentElement.classList.add('pl'); // the new look (ui/play-look.js)

  const page = await bootPage('player');
  const [prefs, frame, link] = await Promise.all([import('../table/prefs.js'), import('../../viewer/frame.js'), import('../table/net-link.js')]);
  await prefs.loadPrefs(page.storage, false);
  // the layout needs about 1540 px across at size 1 (the bar is 900 wide and centred, the dice bar 300 at the left);
  // the phone layout has its own sizes
  const hudCap = () => (document.body.classList.contains('hudOn') && !document.body.classList.contains('hudPhone') ? innerWidth / 1540 : null);
  const uiScale = createUiScale({ read: () => prefs.prefs.getItem('ui'), save: (choice) => prefs.prefs.setItem('ui', choice), cap: hudCap, smooth: true });
  frame.setRole('player');
  // the size slider in the Tools panel, saved on this screen only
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
  // the join code from the link, set before the table code loads
  link.linkRemote({ rp: { code: joinCode() } });
  const [table, scene] = await Promise.all([import('./table-link.js'), import('../../engine/scene/index.js')]);
  // the viewer (src/viewer/) draws the map; these are the table's parts it calls
  (await import('../../viewer/link.js')).linkTable({ saved: table.saveSession, viewMoved: table.tvView, trapsDone: table.finishTraps, edge: table.edgeMask, over: table.drawOver });
  table.usePaths(await import('../../rules/space/path.js')); // the way a dragged token goes
  const remote = await import('./parts.js');
  // the effects plug-ins start once the table has loaded, before the map opens; a player's scenery loads later
  const plugins = await import('../../plugins/index.js');
  await plugins.definePlugins('player');
  const lent = capabilities({ table, link, game: null, remote, page: { uiScale, prefs: prefs.prefs, frameBeat: frame.frameBeat,
    speedRun: (onTick) => import('../table/speed-test.js').then((t) => t.runSpeedTest({ table, parts, camera }, { onTick }).then((s) => ({ s, html: t.resultHTML(s, table.V.name || 'This map') }))), // Tools → Speed test
    github: null, campaign: prefs.campaignId } }); // the DM's library is the DM table's alone
  plugins.startPlugins(lent, 'player', plugins.START_ORDER);
  const { $ } = table;
  // "Show frame rate (debug)" (tm1:fpsShow) and the frame rate (Tools → Motion, tm1:fps60) are kept in this browser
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
  // 60 frames a second by default; unticking it ("0") goes back to 30
  const fps60 = () => prefs.prefs.getItem('fps60') !== '0';
  frame.setMaxFps(fps60() ? 60 : 30);
  parts.FP.interval = 1000 / frame.getMaxFps();
  $('fps60Chk').checked = fps60();
  $('fps60Chk').onchange = (event) => {
    prefs.prefs.setItem('fps60', event.target.checked ? '1' : '0');
    frame.setMaxFps(event.target.checked ? 60 : 30);
    parts.FP.interval = 1000 / frame.getMaxFps();
  };
  // preparing the map before play (prepare.js) loads the first time a map opens with it on
  PREP.load = () => import('../../viewer/prepare.js').then((m) => m.install({ table, camera, role: 'player' }));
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

  table.syncBtns();
  table.syncGridUI();
  if (link.RP.code) await remote.rpBoot();
  else noJoinCode($);
  table.draw();
  table.wake();
  document.body.dataset.table = 'ready';
  $('mapName').title = `Tabletop Map Viewer ${APP_VERSION}`;
  const modules = { table, game: null, lent, offered: plugins.offered, session: table.session, frame, page, scene, remote, link, camera, farm, parts, plugins: plugins.runningPlugins(), fx: plugins.MODULES, art: await import('../../stamps/art/index.js') };
  globalThis.tmTableNow = modules; // the same, without waiting (for tests that poll)
  return modules;
}

/** The join code in a player's link (play.html#join=<code>), or '' if the link has none. */
function joinCode() {
  const found = /^#join=([a-z0-9]{6,40})$/i.exec(location.hash);
  return found ? found[1].toLowerCase() : '';
}

/** play.html opened without a join code: a "join the table" card with a box for the DM's link. */
function noJoinCode($) {
  document.body.classList.add('tv');
  const card = $('tvCard');
  card.hidden = false;
  card.innerHTML = `<h1>Join the table</h1><p>Ask your DM for the game link, then paste it here.</p>
<div class="row"><input id="joinIn" type="url" placeholder="Paste the link…" aria-label="Game link" style="flex:1;min-width:0;background:var(--field);color:inherit;border:1px solid var(--line);border-radius:7px;padding:7px 10px;font:inherit"><button class="primary" id="joinGo">Join</button></div>
<p id="joinBad" class="hint" hidden style="color:#ffb4a8">That doesn’t look like a game link. It ends in #join= and a code.</p>`;
  const go = () => {
    const found = /#join=([a-z0-9]{6,40})\s*$/i.exec($('joinIn').value.trim());
    $('joinBad').hidden = !!found;
    if (!found) return;
    location.hash = 'join=' + found[1].toLowerCase();
    location.reload();
  };
  $('joinGo').onclick = go;
  $('joinIn').onkeydown = (e) => {
    if (e.key === 'Enter') go();
  };
  $('joinIn').focus();
}
