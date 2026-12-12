// TM1.20.0 (B): the first save asks where things are saved (store.js setAskWhere). The dialog code loads only when
// it's needed, so no page's first download grows.
import { setAskWhere } from '../../library/store.js';

let styled = false;
/** Ask with this page's library (from createStore) the first time anything is saved. */
export function installAskWhere(library) {
  setAskWhere(async () => {
    const [d, css] = await Promise.all([import('./library-dialogs.js'), import('./styles.js')]);
    if (!styled && !document.getElementById('libModalCss')) {
      const style = document.createElement('style');
      style.id = 'libModalCss';
      style.textContent = css.V63_LIBRARY_CSS;
      document.head.append(style);
    }
    styled = true;
    return d.createLibraryDialogs({ library }).askWhere();
  });
}
