// The tool in hand (ruler, spell areas, ping, placing tokens) and the sidebars (tokens, spell areas, the TV).
import { $, view } from '../../../viewer/view.js';
import { draw } from '../../../viewer/frame.js';
import { showGridPanel, wake } from './map-session.js';
import { renderTokPanel, syncTvUI } from './side-panels.js';
import { renderTplPanel } from './spell-panel.js';
import { scr } from './state.js';
import { liveSend } from './tv-window.js';
import { screenLink } from '../screen-link.js';
/* ---------- tools ---------- */
export const TOOL_HINT = {
  ruler:
    'Ruler · drag to measure, or click square by square (click the last square again to finish) · right-click clears · Esc stops',
  tpl: 'Spell areas · click to place, drag to aim (Shift snaps to 45°) · hover marks to see a spell’s outline · right-click to remove it · Esc stops',
  ping: 'Ping · click a spot to flash it on the players’ screen · ping twice to move the view there · Esc stops',
  place: 'Click the map where the tokens should go · Esc cancels',
};
export function setTool(t) {
  if (scr.vTool === 'ruler' && t !== 'ruler') scr.RULER = null;
  if (t !== 'tpl') {
    scr.TPLP = null;
    scr.TPLHOV = null;
  }
  if (t !== 'place') scr.PLACE = null;
  scr.vTool = t;
  for (const [id, k] of [
    ['rulerBtn', 'ruler'],
    ['tplBtn', 'tpl'],
    ['pingBtn', 'ping'],
  ]) {
    const b = $(id);
    if (b) {
      b.classList.toggle('on', scr.vTool === k);
      b.setAttribute('aria-pressed', scr.vTool === k);
    }
  }
  $('toolPill').hidden = !scr.vTool;
  $('toolPill').textContent = scr.vTool ? TOOL_HINT[scr.vTool] : '';
  view.classList.toggle('tool', !!scr.vTool);
  if (t === 'tpl') {
    showPanel('tplPanel');
  } else if (!$('tplPanel').hidden) $('tplPanel').hidden = true;
  scr.hoverDoor = -1;
  scr.hoverTrap = -1;
  scr.hoverLink = -1;
  scr.hoverChest = -1;
  scr.hoverHid = -1;
  scr.hoverTok = null;
  liveSend();
  draw();
}
export const PANELS = ['tokPanel', 'tplPanel', 'tvPanel'];
export const openPanel = () => PANELS.some((id) => !$(id).hidden) || !$('tokMenu').hidden;
export function closePanels() {
  PANELS.forEach((id) => {
    $(id).hidden = true;
  });
  ['tokBtn', 'tvBtn'].forEach((id) => $(id).classList.remove('on'));
}
export function showPanel(id) {
  const was = !$(id).hidden;
  PANELS.forEach((p) => {
    if (p !== id) $(p).hidden = true;
  });
  ['tokBtn', 'tvBtn'].forEach((b) => $(b).classList.remove('on'));
  if (!$('gridPanel').hidden) showGridPanel(false);
  if (id === 'tplPanel') {
    renderTplPanel();
    $(id).hidden = false;
    return;
  }
  if (was) {
    $(id).hidden = true;
    return;
  }
  if (id === 'tokPanel') {
    renderTokPanel();
    $('tokBtn').classList.add('on');
  }
  if (id === 'tvPanel') {
    syncTvUI();
    $('tvBtn').classList.add('on');
  }
  $(id).hidden = false;
  wake();
}

// the code under the screen calls these through ../screen-link.js
Object.assign(screenLink, { setTool });
