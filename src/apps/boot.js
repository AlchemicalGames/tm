// What every page does first: set up logging, settings and storage, and make sure a failed save
// is always shown to the user.
import { createEmitter } from '../core/events.js';
import { createLog } from '../core/log.js';
import { createSettings } from '../core/settings.js';
import { openStorage } from '../core/storage.js';
import { APP_VERSION } from '../core/version.js';
import { setStorageStatus, showWarning } from '../ui/shell.js';
import { installTips } from '../ui/tip.js';

const SAVE_WARNING = 'Saving isn’t working in this browser, so changes may be lost when the page closes. '
  + 'Check that the browser isn’t in a private window and has free disk space.';

/** Address of another page of the app. The single-file backup build keeps every page in one file. */
/** sessionStorage: the start page's plain card asked this page ('editor' / 'table') to open with no map (TM1.0.5). */
export const FRESH_KEY = 'tm1:fresh';
/** True (once) when the start page asked `page` to open empty. */
export function takeFresh(page) {
  try {
    const asked = sessionStorage.getItem(FRESH_KEY);
    sessionStorage.removeItem(FRESH_KEY);
    return asked === page;
  } catch {
    return false;
  }
}

export function pageHref(page) {
  if (typeof __TM_SINGLE__ !== 'undefined') return page === 'index' ? '#' : '#' + page;
  return page === 'index' ? './' : `./${page}.html`;
}

async function checkStorage(storage) {
  if (!storage.persistent) return false;
  try {
    await storage.put('state', 'boot-check', APP_VERSION);
    const readBack = await storage.get('state', 'boot-check');
    return readBack === APP_VERSION;
  } catch {
    return false;
  }
}

export async function bootPage(role) {
  if (role !== 'tv' && !globalThis.__noTips) installTips(); // TM1.0.4: our own quick, readable tooltips instead of the browser's
  const log = createLog();
  const events = createEmitter();
  const reportSaveFailure = (failure) => {
    log.error('storage', `${failure.operation} failed`, failure.error);
    showWarning(SAVE_WARNING);
    events.emit('storage:error', failure);
  };
  const settings = createSettings({ onError: reportSaveFailure });
  const storage = await openStorage({ onError: reportSaveFailure });
  const saving = await checkStorage(storage) && settings.persistent;
  setStorageStatus(saving ? 'Saving works in this browser' : 'Saving is not working in this browser');
  log.info('boot', `${APP_VERSION} ${role} page ready`);
  document.body.dataset.ready = role;
  document.body.dataset.saving = saving ? 'yes' : 'no';
  // TM1.21.0 (I): icons beside the words on buttons (not the TV, which shows only the map; not the home page)
  if (!['tv', 'start', 'lab'].includes(role) && !globalThis.__noTips) setTimeout(() => import('../ui/label-icons.js').then((m) => m.labelIcons()).catch(() => {}), 1200);
  return { role, log, events, settings, storage, saving };
}
