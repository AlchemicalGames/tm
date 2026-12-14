// The DM table and the players' screen (TV) are one page in two roles, as in v63.
//
// The page's HTML and CSS (moved from v63) go up first, out of sight; then the viewer code is loaded, which wires
// the page as it loads; then the map handed over by the editor (or the last session) opens and the page shows.
import { APP_VERSION } from '../../core/version.js';
import { fillIcons } from '../../ui/icons.js';
import { bootPage, takeFresh } from '../boot.js';
import * as camera from './camera.js';
import * as farm from './tile-farm.js';
import * as parts from './frame-parts.js';
import { createFpsMeter } from '../../ui/fps-meter.js';
import { createUiScale } from '../../ui/ui-scale.js';
import { installKeyHints } from '../../ui/tip.js';
import { TABLE_CSS } from './style.js';
import { setTheme, themeRow } from '../../ui/play-look.js';
import { TABLE_HTML } from './template.js';

/**
 * role: 'dm' (table.html), 'tv' (tv.html) or 'player' (play.html, a remote player's page: the TV's page plus the
 * player's own tools, as v63's #join= page). Resolves to the page's modules, for tests and the console.
 */
export async function startTable(role) {
  document.title = 'Tabletop Map Viewer';
  // the single-file backup build carries the other pages' stylesheet inline; this page uses only its own
  if (typeof __TM_SINGLE__ !== 'undefined') for (const other of document.querySelectorAll('head style')) other.remove();
  const style = document.createElement('style');
  style.id = 'cssViewer';
  style.textContent = TABLE_CSS;
  document.head.append(style);
  document.body.insertAdjacentHTML('afterbegin', TABLE_HTML);
  fillIcons(document);
  if (role !== 'tv') document.documentElement.classList.add('pl'); // the new look (ui/play-look.js); the TV keeps its own
  if (role === 'tv') globalThis.tmTv = true; // the DM window reuses an open TV window instead of reloading it

  const page = await bootPage(role === 'dm' ? 'dm' : role);
  const [prefs, frame, link] = await Promise.all([import('./prefs.js'), import('./frame.js'), import('./net-link.js')]);
  // the Lab's table (lab.html shows it in a frame): its own test grid and party, nothing saved (lab-mode.js)
  const lab = role === 'dm' && /[?&]lab\b/.test(location.search) ? await import('./lab-mode.js') : null;
  await prefs.loadPrefs(page.storage, !!lab);
  // the interface size on big screens (--ui, which the table's panels already zoom by): v63's rule, as the
  // editor has it. It was never set on the table pages, so on a 4K screen everything stayed small.
  // in remote play the screen layout needs about 1400 px across at size 1 (the Action bar is 740 px) (the phone layout has its own sizes)
  // the bar is 900 wide and centred, the dice bar 300 at the left: about 1540 px (the buttons went to the top)
  const hudCap = () => (document.body.classList.contains('hudOn') && !document.body.classList.contains('hudPhone') ? innerWidth / 1540 : null);
  // the DM's screen and the players' scale smoothly with the window (not the in-person TV)
  const uiScale = createUiScale({ read: () => prefs.prefs.getItem('ui'), save: (choice) => prefs.prefs.setItem('ui', choice), cap: hudCap, smooth: role !== 'tv' });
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
  // a remote player's page: the join code from the link (play.html#join=<code>), set before the viewer code loads
  if (role === 'player') link.linkRemote({ rp: { code: joinCode() } });
  const [table, session, files, scene] = await Promise.all([
    import('./v63/index.js'), import('./session.js'), import('./files.js'), import('../../engine/scene/index.js'),
  ]);
  // remote screens. The DM table hosts them; play.html is a player's own screen. The TV needs neither.
  const remote = role === 'dm' ? await import('./remote/host-index.js') : role === 'player' ? await import('./remote/player-index.js') : null;
  // the effects plug-ins (wind, weather, wildlife, animated stamps, ambience) start once the table has loaded,
  // with the names the table lends them (src/plugins/table-api.js), before the map opens: where v63 loaded them
  const plugins = await import('../../plugins/index.js');
  await plugins.definePlugins(role); // a player's scenery plug-ins load later (plugins/index.js)
  plugins.startPlugins({ ...table, uiScale, prefs: prefs.prefs, RP: link.RP, RS: link.RS, RPS: link.RPS, rpSend: link.rpSend, rsOn: link.rsOn, rsWls: link.rsWls, frameBeat: frame.frameBeat, rsTo: remote && remote.rsTo, rpMode: remote && remote.rpMode, rpCentre: remote && remote.rpCentre, rpGlide: remote && remote.rpGlide,
    speedRun: (onTick) => import('./speed-test.js').then((t) => t.runSpeedTest({ table, parts, camera }, { onTick }).then((s) => ({ s, html: t.resultHTML(s, table.V.name || 'This map') }))), // Tools → Speed test on a player's page
    github: lab ? lab.readOnly(files.github) : files.github, campaign: prefs.campaignId }, role, plugins.START_ORDER); // the campaign being played
  const { vs, V, $ } = table;
  files.setCurrentMap(() => (V.loaded ? { name: V.name, id: vs.libId, text: V.raw } : null));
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
  if (role === 'dm') dmTheme(prefs.prefs);
  if (role === 'dm' && !lab) {
    speedTestButton({ table, files, $ });
    // the benchmark's code loads when it is first clicked (the TV shares this file)
    $('benchRun').onclick = () => import('./speed-test.js').then((m) => m.benchStart({ table, files, $, parts, camera, version: APP_VERSION }));
  }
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
  if (vs.ROLE === 'dm') table.mpicLoad();
  if (vs.ROLE === 'dm') table.srdLoad(); // the TV and players fetch it when a monster is first drawn (monIcon)
  table.syncBtns();
  table.syncGridUI();
  const handoff = vs.ROLE === 'dm' ? files.takeHandoff() : null;
  const fresh = vs.ROLE === 'dm' && !handoff && takeFresh('table');
  if (role === 'player') {
    if (link.RP.code) await remote.rpBoot();
    else noJoinCode($);
  } else if (vs.ROLE === 'tv') table.tvBoot();
  else if (lab) await lab.start(table, scene, link);
  else if (handoff) {
    table.restore(true);
    if (table.openMap(handoff.text, handoff.name)) vs.libId = handoff.id || null;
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
  if (vs.ROLE === 'dm') {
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
  const modules = { table, session, files, frame, page, scene, remote, link, camera, farm, parts, plugins: plugins.runningPlugins(), fx: plugins.MODULES, art: await import('../../stamps/art/index.js') };
  globalThis.tmTableNow = modules; // the same, without waiting (for tests that poll)
  return modules;
}

/** The join code in a player's link (play.html#join=<code>), or '' if the link has none. */
function joinCode() {
  const found = /^#join=([a-z0-9]{6,40})$/i.exec(location.hash);
  return found ? found[1].toLowerCase() : '';
}

/** play.html opened without a join code: TM1.0.4 — a "join the table" card with a box for the DM's link. */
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

/** Settings → Speed → "Speed test" (speed-test.js loads when it is clicked). The list offers Redcliff when the
 * DM's own maps have it, and the public maps. */
function speedTestButton({ table, files, $ }) {
  const sel = $('speedMap');
  let listed = false;
  sel.onfocus = async () => {
    if (listed) return;
    listed = true;
    const mine = await files.github.list().catch(() => []);
    const pub = await files.github.listPublic().catch(() => []);
    const red = (mine || []).filter((m) => /redcliff/i.test(m.name || ''));
    for (const m of [...red, ...pub.filter((p) => !red.some((q) => q.id === p.id))]) sel.add(new Option(m.name, m.id + '\n' + m.name));
  };
  $('speedRun').onclick = async () => {
    const btn = $('speedRun');
    btn.disabled = true;
    $('speedOut').innerHTML = '';
    try {
      const test = await import('./speed-test.js');
      if (sel.value) {
        const [id, name] = sel.value.split('\n');
        $('speedProg').textContent = 'Opening ' + name + '…';
        const doc = await files.github.load(id, name);
        table.openMap(doc.text, doc.name);
        await new Promise((done) => setTimeout(done, 1500));
      }
      if (!table.V.loaded) throw new Error('Open a map first.');
      const s = await test.runSpeedTest({ table, parts, camera }, { onTick: (f) => ($('speedProg').textContent = Math.round(f * 100) + '%') });
      $('speedOut').innerHTML = test.resultHTML(s, table.V.name || 'This map');
      $('speedProg').textContent = '';
    } catch (error) {
      $('speedProg').textContent = error.message || 'The speed test could not run.';
    } finally {
      btn.disabled = false;
    }
  };
}

// the DM's own theme colour (Settings → Look), kept in this browser; the TV and players' screens keep theirs
function dmTheme(prefs) {
  const box = document.getElementById('dmTheme');
  const now = prefs.getItem('theme') || 'gold';
  setTheme(now);
  if (box) box.replaceChildren(themeRow(now, (k) => (setTheme(k), prefs.setItem('theme', k))));
}
