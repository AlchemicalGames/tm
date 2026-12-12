// TM1.22.0 (C): hosting a campaign, shared by the home page (its picker and the Your campaigns row) and the Campaigns
// page. Hosting keeps the campaign's id in tm1:campaign (the DM table keeps its characters, its own session and the
// last Save session's time under that id: apps/table/prefs.js) and its name and icon in tm1:campaign-nm (the top bar,
// the players' join screen). Carry on opens the newer of the table's own copy and the campaign's saved session; New map
// (and a campaign with no map in progress) opens the table empty, to open a map.
import { createSettings } from '../../core/settings.js';
import { FRESH_KEY, pageHref } from '../boot.js';
import { continueChoice } from '../start/continue.js';
import { clearSession, leaveQuestion, loadCampaign, saveCampaign } from '../../rules/campaign.js';

export const campSettings = createSettings({ onError: () => {} });
/** A setting that may hold JSON text (the table's prefs keep some as text). */
export function readSetting(name) {
  try {
    const v = campSettings.get(name, null);
    return typeof v === 'string' ? JSON.parse(v) : v;
  } catch {
    return null;
  }
}
/** What Continue opens for a campaign: { kind: 'table' | 'resume', name, tip } or null. */
export function carryOnOf(entry) {
  const s = readSetting('viewer-session@' + entry.id);
  const local = s && typeof s.name === 'string' ? { name: s.name.replace(/\.json$/i, ''), at: +s.at || 0 } : null;
  const saved = readSetting('session-saved@' + entry.id);
  const pick = continueChoice(local, saved);
  if (pick) return pick;
  return entry.map ? { kind: 'resume', name: entry.map, tip: 'Its last saved session' } : null;
}
const note = (key, value) => {
  try {
    sessionStorage.setItem(key, value);
  } catch {
    // the table opens as usual
  }
};
/** Host `entry` (a line of campaigns/index.json, or a campaign): 'carry' (Carry on / Continue) or 'new' (an empty table). */
export function host(entry, mode = 'carry', handoff = null) {
  campSettings.set('campaign', entry.id);
  campSettings.set('campaign-nm', { nm: entry.nm, ic: entry.ic });
  const pick = mode === 'carry' ? carryOnOf(entry) : null;
  if (handoff) note('tm1:handoff', JSON.stringify(handoff)); // a map to open (Maps tab → Play again)
  else if (!pick) note(FRESH_KEY, 'table');
  else if (pick.kind === 'resume') note('tm1:resume', '1');
  location.href = pageHref('table');
}
/**
 * New map: asks first (`ask(text)` → Promise<boolean>) when a map is in progress, which is then left: its progress (the
 * saved session and the table's own copy) is cleared; the party keeps everything. Resolves false when cancelled.
 */
export async function newMap(store, entry, ask, handoff = null) {
  const c = await loadCampaign(store, entry.id).catch(() => null);
  if (c && c.map) {
    if (!(await ask(leaveQuestion(c)))) return false;
    const now = Date.now();
    await saveCampaign(store, { ...c, map: null, maps: [...c.maps, { ...c.map, at: now, state: 'left' }] });
    await clearSession(store, entry.id);
  }
  campSettings.set('viewer-session@' + entry.id, null);
  campSettings.set('session-saved@' + entry.id, null);
  host({ ...entry, map: '' }, 'new', handoff);
  return true;
}

/** A question over the page: resolves true for the main button (Esc or Cancel: false). */
export function askBox(text, yes, no = 'Cancel') {
  return new Promise((done) => {
    const wrap = document.createElement('div');
    wrap.className = 'cpAsk';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.innerHTML = '<div class="cpAskBox"><p></p><div class="cpAskRow"><button type="button" data-n></button><button type="button" class="primary" data-y></button></div></div>';
    wrap.querySelector('p').textContent = text;
    wrap.querySelector('[data-y]').textContent = yes;
    wrap.querySelector('[data-n]').textContent = no;
    const end = (v) => {
      wrap.remove();
      removeEventListener('keydown', key);
      done(v);
    };
    const key = (e) => e.key === 'Escape' && end(false);
    addEventListener('keydown', key);
    wrap.querySelector('[data-y]').onclick = () => end(true);
    wrap.querySelector('[data-n]').onclick = () => end(false);
    document.body.append(wrap);
    wrap.querySelector('[data-y]').focus();
  });
}
export const ASK_CSS = `.cpAsk{position:fixed;inset:0;background:#0009;display:flex;align-items:center;justify-content:center;z-index:50}
.cpAskBox{background:#1e2229;border:1px solid #c99a4b;border-radius:12px;padding:16px 18px;max-width:440px;box-shadow:0 14px 40px #000a;zoom:var(--homeUi,1)}
.cpAskBox p{margin:0 0 12px;line-height:1.45}.cpAskRow{display:flex;gap:8px;justify-content:flex-end}
.cpAsk button,.cpBtn{cursor:pointer;padding:7px 13px;border-radius:8px;border:1px solid #3a404d;background:#2a2f3a;color:inherit;font:600 .88rem system-ui,sans-serif;display:inline-flex;align-items:center;gap:5px;text-decoration:none}
.cpAsk button:hover,.cpBtn:hover{border-color:#c99a4b}.cpAsk button.primary,.cpBtn.primary{background:#c99a4b;border-color:#c99a4b;color:#1a1408}`;

/** The first save's "where should your things be saved?" (the library dialogs and their styles, loaded when asked). */
export function askWhereFor(store) {
  return () => Promise.all([import('./library-dialogs.js'), import('./styles.js')]).then(([d, css]) => {
    if (!document.getElementById('cpLibCss')) document.head.append(Object.assign(document.createElement('style'), { id: 'cpLibCss', textContent: css.V63_LIBRARY_CSS + css.HOME_LIBRARY_CSS }));
    return d.createLibraryDialogs({ library: store }).askWhere();
  });
}
