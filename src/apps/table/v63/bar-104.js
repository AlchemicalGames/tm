// TM1.0.4: the DM table's toolbar as reviewed (tm1/ui-ux-review-2026-12-04.md, mockup 1 and 2): the Map menu (open,
// editor, load game, fit, full screen, reset), Start/End combat and Save game on the toolbar, and Settings in four
// tabs (Look, World, Sound, Speed). The buttons keep their v63 ids and handlers; this file only adds the new ones.
import { vs } from './vars.js';
import { $ } from './basics.js';
import { CB, cbEndCombat, cbStart } from '../combat/turns.js';
import { gameFilePick, gameSave } from '../combat/saved-game.js';
import { V } from '../../../viewer/board.js';
import { showGridPanel, wake } from './session.js';
import { showSndPanel } from '../sound/panel.js';
import { renderTokPanel } from './tv-2.js';
import { offered } from '../../../plugins/host.js';
import { net } from '../../../plugins/table-api.js';
import { savedText } from '../../../library/backup.js';
import { pageHref } from '../../boot.js';
import { toast } from '../screen/toast.js';

// TM1.0.8.1: the bar's five menus and the one-side-window rule: the DM's screen only, loaded at the first click or key
// (the table's download has no room). A group button clicked before then opens its menu once it's in.
if (vs.ROLE === 'dm') {
  let menus;
  const load = () => menus || (menus = import('./bar-menus.js').then((m) => m.start($, wake)));
  for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, load, { capture: true, once: true });
  for (const b of document.querySelectorAll('#bar .mapM>button')) b.onclick = () => load().then(() => b.click());
}
$('loadGameBtn').onclick = () => gameFilePick();

/* ---------- combat and save game ---------- */
const cbBtn = $('cbBtn');
export function syncCombatBtn() {
  const on = !!CB.on;
  cbBtn.setAttribute('aria-pressed', on);
  cbBtn.setAttribute('aria-label', on ? 'End combat' : 'Start combat');
  cbBtn.title = on
    ? 'End combat: the turn order goes away on every screen (I)'
    : 'Start combat: everyone rolls initiative; the turn order shows at the top of every screen (I)';
}
cbBtn.onclick = () => {
  if (!V.loaded) return toast('Open a map first.');
  if (CB.on) cbEndCombat();
  else cbStart();
  if (!$('tokPanel').hidden) renderTokPanel();
  syncCombatBtn();
};
addEventListener('tm1:combat', syncCombatBtn);
syncCombatBtn();
// Save session (the dnd plug-in offers sessionSave); a game file download when it isn't there
export const saveGameNow = () => (offered.sessionSave ? offered.sessionSave() : gameSave(V.gameName || ''));
$('saveGameBtn').onclick = saveGameNow;
// TM1.20.0 (C, D): "Saved 2 min ago" / "Not saved" (TM1.23.0 (C): in the Map menu, under the campaign, with a gold dot on the Map button); Home asks first when the session has changes
const unsavedNow = () => V.loaded && (vs.changedAt || 0) > (vs.savedAt || 0) + 1000;
function showSaved() {
  const l = $('savedLbl');
  if (!l || vs.ROLE !== 'dm') return;
  const off = unsavedNow();
  l.hidden = !V.loaded || (!off && !vs.savedAt);
  l.textContent = off ? 'Unsaved changes' : savedText(vs.savedAt); // TM1.25.0 (S1): a gold dot before it
  l.classList.toggle('unsaved', off);
  $('mapMenuBtn').classList.toggle('dirty', off);
  const c = $('campLbl'); // TM1.23.0 (C): no campaign open (dnd/index.js fills it when there is one)
  if (c && !c.dataset.camp && c.hidden) (c.className += ' none'), (c.textContent = 'No campaign: characters are kept in this browser only'), (c.hidden = false);
}
if (vs.ROLE === 'dm') setInterval(showSaved, 2000);
function goHome() {
  const RS = net.RS;
  if (RS && RS.on && net.rsTo) for (const p of RS.pl.values()) if (p.on) net.rsTo(p, { t: 'msg', m: 'The DM has paused the game' });
  setTimeout(() => (location.href = pageHref('index')), 150);
}
const homeBtn = $('homeBtn');
if (homeBtn && vs.ROLE === 'dm') homeBtn.hidden = false; // never on the TV or a player's page
if (homeBtn) homeBtn.onclick = (e) => {
  e.preventDefault(); // a link (the bar holds only its five menus as buttons); Home is decided here
  if (!unsavedNow()) return goHome();
  const box = document.createElement('div');
  box.className = 'homeAsk';
  const say = document.createElement('p');
  say.textContent = 'This session has changes that aren’t saved.';
  const save = document.createElement('button');
  save.className = 'primary';
  save.textContent = 'Save session and go home';
  const leave = document.createElement('button');
  leave.textContent = 'Go home without saving';
  const stay = document.createElement('button');
  stay.textContent = 'Cancel';
  box.append(say, save, leave, stay);
  document.body.append(box);
  save.focus();
  const close = () => box.remove();
  save.onclick = async () => {
    save.disabled = true;
    await saveGameNow();
    close();
    goHome();
  };
  leave.onclick = goHome;
  stay.onclick = close;
};
if (vs.ROLE === 'dm')
  addEventListener('keydown', (e) => {
    const tg = e.target.tagName;
    if (tg === 'INPUT' || tg === 'SELECT' || tg === 'TEXTAREA') return;
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 's' || e.key === 'S')) {
      e.preventDefault();
      saveGameNow();
    } else if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'i' || e.key === 'I')) cbBtn.click();
    else if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key === ',') $('gridSetBtn').click();
  });

/* ---------- Settings: four tabs; Sound is the v63 sound panel with the same tabs on top ---------- */
let tab = 'look';
function selectTab(t) {
  if (t !== 'snd') tab = t;
  // TM1.25.3 (Hugh): Controls is a Settings tab (it was a side window in DM options); its words load the first time
  const ctl = document.querySelector('#gridPanel [data-gs="help"]');
  if (tab === 'help' && ctl && !ctl.firstChild)
    import('../help-text.js').then(({ HELP_HTML }) => {
      if (ctl.firstChild) return;
      ctl.innerHTML = HELP_HTML;
      for (const id of ['helpTitle', 'helpClose']) $(id) && $(id).remove();
    });
  for (const s of document.querySelectorAll('#gridPanel [data-gs]')) s.hidden = s.dataset.gs !== tab;
  for (const b of document.querySelectorAll('#gridPanel [data-gt]')) {
    b.classList.toggle('on', b.dataset.gt === tab);
    b.setAttribute('aria-selected', b.dataset.gt === tab);
  }
}
let last = 'look';
for (const panel of ['gridPanel', 'sndPanel'])
  $(panel).addEventListener('click', (e) => {
    const b = e.target.closest('[data-gt]');
    if (!b) return;
    last = b.dataset.gt;
    if (last === 'snd') showSndPanel(true);
    else {
      selectTab(last);
      if ($('gridPanel').hidden) showGridPanel(true);
    }
  });
$('gridSetBtn').onclick = () => {
  if (!$('gridPanel').hidden || !$('sndPanel').hidden) {
    showGridPanel(false);
    showSndPanel(false);
  } else if (last === 'snd') showSndPanel(true);
  else {
    if (tab !== last) selectTab(last); // back from Controls opened with H
    showGridPanel(true);
  }
};
// the wind chip opens World
const chip = $('windChip');
if (chip)
  chip.addEventListener('click', () => {
    last = 'world';
    selectTab('world');
  }, true);
selectTab('look');
// H (or the Controls key of a touch screen): Settings on its Controls tab; again closes it
addEventListener('tm1:controls', () => {
  if (!$('gridPanel').hidden && tab === 'help') return showGridPanel(false);
  selectTab('help'); // H: not remembered, so the gear opens Settings where it was
  showSndPanel(false);
  showGridPanel(true);
});
$('screenMenuBtn').onclick = () => $('tvBtn').click(); // TM1.25.3: Screen settings opens the Players' screen sidebar
{
  const css = document.createElement('style');
  css.textContent = '.scrM{position:relative;display:flex}#gridPanel [data-gs="help"] .keys{grid-template-columns:1fr;gap:3px}#gridPanel [data-gs="help"] .keys kbd{margin-top:8px}#gridPanel [data-gs="help"] .row:last-child:empty{display:none}';
  document.head.append(css);
}

