// The DM table and the players' screen (TV) are one page in two roles, as in v63.
//
// The page's HTML and CSS (moved from v63) go up first, out of sight; then the viewer code is loaded, which wires
// the page as it loads; then the map handed over by the editor (or the last session) opens and the page shows.
import { APP_VERSION } from '../../core/version.js';
import { fillIcons } from '../../ui/icons.js';
import { bootPage } from '../boot.js';
import { TABLE_CSS } from './style.js';
import { TABLE_HTML } from './template.js';

/** role: 'dm' (table.html) or 'tv' (tv.html). Resolves to the page's modules, for tests and the console. */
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
  if (role === 'tv') globalThis.tmTv = true; // the DM window reuses an open TV window instead of reloading it

  const page = await bootPage(role === 'tv' ? 'tv' : 'dm');
  const [prefs, frame] = await Promise.all([import('./prefs.js'), import('./frame.js')]);
  await prefs.loadPrefs(page.storage);
  frame.setRole(role);
  const [table, session, files, scene] = await Promise.all([
    import('./v63/index.js'), import('./session.js'), import('./files.js'), import('../../engine/scene/index.js'),
  ]);
  const { vs, V, $ } = table;
  files.setCurrentMap(() => (V.loaded ? { name: V.name, id: vs.libId, text: V.raw } : null));
  frame.startFrames(table.drawNow);
  // TM0.4.1: at most 30 frames a second, or 60 with "Smoother motion" ticked (shared with the TV through the setting)
  const fps60 = () => prefs.prefs.getItem('fps60') === '1';
  frame.setMaxFps(fps60() ? 60 : 30);
  $('fps60Chk').checked = fps60();
  $('fps60Chk').onchange = (event) => {
    prefs.prefs.setItem('fps60', event.target.checked ? '1' : '0');
    frame.setMaxFps(event.target.checked ? 60 : 30);
  };
  globalThis.addEventListener('storage', (event) => {
    if (event.key !== 'tm1:fps60') return;
    frame.setMaxFps(fps60() ? 60 : 30);
    $('fps60Chk').checked = fps60();
  });

  // the order v63 started in
  if (vs.ROLE === 'dm') table.mpicLoad();
  table.srdLoad();
  table.syncBtns();
  table.syncGridUI();
  const handoff = vs.ROLE === 'dm' ? files.takeHandoff() : null;
  if (vs.ROLE === 'tv') table.tvBoot();
  else if (handoff) {
    table.restore(true);
    if (table.openMap(handoff.text, handoff.name)) vs.libId = handoff.id || null;
    else {
      $('startCard').hidden = false;
      $('startOpen').focus();
    }
  } else if (!table.restore()) {
    $('startCard').hidden = false;
    $('startOpen').focus();
  }
  if (vs.ROLE === 'dm') {
    $('dmPill').hidden = !V.markers || V.screens === 'two';
    table.tvSend({ t: 'dmhello' });
  }
  table.draw();
  table.wake();
  document.body.dataset.table = 'ready';
  $('mapName').title = `Tabletop Map Viewer ${APP_VERSION}`;
  const modules = { table, session, files, frame, page, scene };
  globalThis.tmTableNow = modules; // the same, without waiting (for tests that poll)
  return modules;
}
