// Small things the editor remembers in this browser: starred and recent stamps, whether the library is
// pinned, the interface size, the clipboard for copy and paste between maps.
//
// They are kept through core/settings.js under "tm1:" keys, apart from v63's "tme-" keys on the same web
// address. `prefs` has the getItem/setItem shape the editor code moved from v63 expects; a value that could
// not be saved is reported in the warning bar, never silently lost.
import { createSettings } from '../../core/settings.js';
import { showWarning } from '../../ui/shell.js';
import { createUiScale } from '../../ui/ui-scale.js';

export const settings = createSettings({
  onError: () => showWarning('Settings can’t be saved in this browser, so stars, recent stamps and the like won’t be remembered. '
    + 'Check that the browser isn’t in a private window.'),
});

export const prefs = {
  /** The saved value as text, or null when there is none. */
  getItem(name) {
    const value = settings.get(name, null);
    if (value === null || value === undefined) return null;
    return typeof value === 'string' ? value : JSON.stringify(value);
  },
  setItem(name, text) {
    let value = text;
    try {
      value = JSON.parse(text);
    } catch {
      // plain text such as "auto"
    }
    settings.set(name, value);
  },
};

export const uiScale = createUiScale({ read: () => prefs.getItem('ui'), save: (choice) => prefs.setItem('ui', choice) });
