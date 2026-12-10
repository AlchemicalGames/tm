// TM1.0.4: the DM table's toolbar as reviewed (tm1/ui-ux-review-2026-12-04.md, mockup 1 and 2): the Map menu (open,
// editor, load game, fit, full screen, reset), Start/End combat and Save game on the toolbar, and Settings in four
// tabs (Look, World, Sound, Speed). The buttons keep their v63 ids and handlers; this file only adds the new ones.
import { vs } from './vars.js';
import { $ } from './basics.js';
import { CB, cbEndCombat, cbStart } from './combat.js';
import { gameFilePick, gameSave } from './game-2.js';
import { V } from './rooms.js';
import { showGridPanel, toast, wake } from './session.js';
import { showSndPanel } from './sound-2.js';
import { renderTokPanel } from './tv-2.js';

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
// TM1.18.0 (D): Save session (the dnd plug-in sets vs.sessionSave); a game file download when it isn't there
export const saveGameNow = () => (vs.sessionSave ? vs.sessionSave() : gameSave(V.gameName || ''));
$('saveGameBtn').onclick = saveGameNow;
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
  else showGridPanel(true);
};
// the wind chip opens World
const chip = $('windChip');
if (chip)
  chip.addEventListener('click', () => {
    last = 'world';
    selectTab('world');
  }, true);
selectTab('look');

