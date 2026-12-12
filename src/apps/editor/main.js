// The map editor page.
//
// The page's HTML and CSS (moved from v63) go up first; then the editor logic is loaded, which wires the
// page as it loads; then the session starts with the autosaved map and the first frame is drawn.
import { APP_VERSION } from '../../core/version.js';
import { fillIcons } from '../../ui/icons.js';
import { bootPage, takeFresh } from '../boot.js';
import { EDITOR_CSS } from './style.js';
import { EDITOR_HTML } from './template.js';

const WELCOME_AFTER_MS = 400;

async function startEditor() {
  document.title = 'Tabletop Map Editor';
  // the single-file backup build carries the other pages' stylesheet inline; the editor uses only its own
  if (typeof __TM_SINGLE__ !== 'undefined') for (const other of document.querySelectorAll('head style')) other.remove();
  const style = document.createElement('style');
  style.id = 'cssEditor';
  style.textContent = EDITOR_CSS;
  document.head.append(style);
  document.body.insertAdjacentHTML('afterbegin', EDITOR_HTML);
  fillIcons(document);

  document.querySelector('.brand').title = `Tabletop Map Editor ${APP_VERSION}`;

  const page = await bootPage('editor');
  const [{ prefs }, { sceneVars }] = await Promise.all([import('./prefs.js'), import('../../engine/scene/index.js')]);
  sceneVars.ANIM_ON = prefs.getItem('anim') !== '0'; // "Animate steam and smoke", remembered per browser
  const [editor, session, files, frame] = await Promise.all([
    import('./v63/index.js'), import('./session.js'), import('./files.js'), import('./frame.js'),
  ]);
  const fresh = takeFresh('editor'); // TM1.0.5
  await session.startSession({ storage: page.storage, fresh });

  // the order v63 started in
  editor.syncUI();
  editor.setTool('select');
  editor.filterLib();
  editor.syncOpts();
  files.wireFiles();
  editor.syncLvUI();
  if (fresh) {
    files.forgetLibCur();
    editor.showStartDlg();
  } else if (!prefs.getItem('welcomed')) setTimeout(() => editor.showDlg('welcome'), WELCOME_AFTER_MS);
  new ResizeObserver(() => editor.render()).observe(editor.$('stage'));
  frame.startFrames();
  // TM0.7.1: "Show frame rate (debug)" under This screen (setting tm1:fpsShow, shared with the table and the TV)
  const { createFpsMeter } = await import('../../ui/fps-meter.js');
  const meter = createFpsMeter({ extra: () => (frame.groundBusy() ? 'ground still drawing' : '') });
  frame.setFrameMeter(meter);
  const fpsShown = () => prefs.getItem('fpsShow') === '1';
  meter.show(fpsShown());
  editor.$('fpsChk').checked = fpsShown();
  editor.$('fpsChk').onchange = (event) => {
    prefs.setItem('fpsShow', event.target.checked ? '1' : '0');
    meter.show(event.target.checked);
  };
  globalThis.addEventListener('storage', (event) => {
    if (event.key !== 'tm1:fpsShow') return;
    meter.show(fpsShown());
    editor.$('fpsChk').checked = fpsShown();
  });
  // TM1.0.4: hold ? to see every button's key (a tap still opens Shortcuts and help)
  const { installKeyHints } = await import('../../ui/tip.js');
  installKeyHints({
    tap: () => editor.$('helpBtn').click(),
    active: () => !document.querySelector('.dlg:not([hidden]),#modal:not([hidden])') && !document.body.classList.contains('player'),
    extra: [['Turn', 'R'], ['Next variant', 'X'], ['Place off the grid', 'Alt'], ['Pick up what’s under the mouse', 'I'], ['Delete', 'Del'], ['Undo · redo', 'Ctrl+Z · Ctrl+Y'],
      ['Search the library', '/'], ['Level up · down', 'PgUp · PgDn'], ['Copy · paste', 'Ctrl+C · Ctrl+V']],
  });
  frame.nextFrame(editor.fit);
  document.body.dataset.editor = 'ready';
  return { editor, session, files, frame, preview: () => import('./preview.js') }; // TM1.23.0: tools/make-previews.mjs
}

// For the browser tests and for looking around in the console; nothing in the app reads it.
globalThis.tmEditor = startEditor();
