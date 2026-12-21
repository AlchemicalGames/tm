// The sidebars' buttons: the Creatures panel (loaded the first time it opens), the TV panel, the tool buttons, and a map
// or party file dropped on the page.
import './tv-window.js'; // load order: as v63 ran (the TV link, tools and party first)
import './tools.js';
import '../tokens/party.js';
import { RS, rsSyncUI } from '../net-link.js';
import { $ } from '../../../viewer/view.js';
import { V } from '../../../viewer/board.js';
import { draw } from '../../../viewer/frame.js';
import { readFile, saveOpts, toggleFull } from './map-session.js';
import { mkEl, SZ_OPTS } from '../tokens/kinds.js';
import { becomeTv, openTvWindow, setLock, setScreens } from './tv-window.js';
import { loadPartyText, readSavedParty } from '../tokens/party.js';
import { setTool, showPanel } from './tools.js';
import { toast } from './toast.js';
import { TV, scr } from './state.js';
import { screenLink } from '../screen-link.js';

readSavedParty();
let CRE = null;
let creatures = null; // the Creatures panel's loader (dm/creatures.js), handed in by the DM table's start
/** The DM table's start hands in the Creatures panel; it loads the first time the panel opens. A player's page has none. */
export function useCreatures(loader) {
  creatures = loader;
}
export function renderTokPanel() {
  if (CRE) return CRE.render();
  creatures?.().then((m) => {
    CRE = m;
    if (!$('tokPanel').hidden) m.render();
  });
}
export function szSelect(v) {
  const s = mkEl('select');
  SZ_OPTS.forEach(([n, l]) => {
    const o = mkEl('option', null, l);
    o.value = n;
    if (n === v) o.selected = true;
    s.append(o);
  });
  s.setAttribute('aria-label', 'Size');
  return s;
}
export function confirmTwice(btn, msg) {
  if (btn.dataset.armed) {
    return true;
  }
  btn.dataset.armed = '1';
  const old = btn.textContent;
  btn.textContent = msg;
  btn.classList.add('armed');
  setTimeout(() => {
    if (btn.isConnected) {
      delete btn.dataset.armed;
      btn.textContent = old;
      btn.classList.remove('armed');
    }
  }, 2500);
  return false;
}
/* ---------- TV panel ---------- */
export function syncTvUI() {
  const P = $('tvPanel');
  if (!P) return;
  const open = !!(TV.win && !TV.win.closed);
  $('tvStat').textContent = TV.linked || open ? 'TV window connected' : 'No TV window yet';
  $('tvStat').classList.toggle('ok', !!(TV.linked || open));
  // One screen ("Your screen", own), Two screens (two), Shared screen (one: the old mirror)
  $('scrOwn').checked = V.screens === 'own';
  $('scrTwo').checked = V.screens === 'two';
  $('scrOne').checked = V.screens === 'one';
  for (const e of P.querySelectorAll('.tvOnly')) e.hidden = V.screens !== 'two';
  $('lockChk').checked = !!V.lockTv;
  $('tvBtn').classList.toggle('linked', !!(TV.linked || open));
  if (RS) rsSyncUI();
}
setInterval(() => {
  if (scr.ROLE === 'dm' && TV.win && TV.win.closed) {
    TV.win = null;
    TV.linked = false;
    syncTvUI();
    draw();
  }
}, 2000);
$('tokBtn').onclick = () => {
  if (!V.loaded) {
    toast('Open a map first.');
    return;
  }
  creaturesTab('mon');
}
// Add Creatures and Load Party are separate windows (the same panel, one part each)
function creaturesTab(tab) {
  if (!$('tokPanel').hidden && renderTokPanel.tab !== tab) {
    renderTokPanel.tab = tab;
    return renderTokPanel();
  }
  renderTokPanel.tab = tab;
  showPanel('tokPanel');
}
$('partyBtn').onclick = () => (V.loaded ? creaturesTab('party') : toast('Open a map first.'));;
$('rulerBtn').onclick = () => setTool(scr.vTool === 'ruler' ? null : 'ruler');
$('tplBtn').onclick = () => setTool(scr.vTool === 'tpl' ? null : 'tpl');
// closing the Spell areas panel (×, Esc or another sidebar) stops placing spell areas
new MutationObserver(() => $('tplPanel').hidden && scr.vTool === 'tpl' && setTool(null)).observe($('tplPanel'), { attributes: true, attributeFilter: ['hidden'] });
$('pingBtn').onclick = () => setTool(scr.vTool === 'ping' ? null : 'ping');
$('tvBtn').onclick = () => showPanel('tvPanel');
$('tvOpen').onclick = openTvWindow;
$('tvBecome').onclick = () => {
  if (!confirmTwice($('tvBecome'), 'Click again: this window becomes the TV')) return;
  becomeTv();
};
$('scrTwo').onchange = () => setScreens('two');
$('scrOne').onchange = () => setScreens('one');
$('scrOwn').onchange = () => {
  setScreens('own');
  if ($('rsChk') && !$('rsChk').checked) $('rsChk').click(); // your own screen: players join from theirs
};
$('lockChk').onchange = (e) => setLock(e.target.checked);
$('tvFull').onclick = toggleFull;
$('diagSel').onchange = (e) => {
  V.diag = e.target.value === 'alt' ? 'alt' : '5';
  saveOpts();
  draw();
};
$('partyIn').onchange = (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  const r = new FileReader();
  r.onload = () => loadPartyText(String(r.result));
  r.readAsText(f);
};
// drag and drop a map file
scr.dragN = 0;
window.addEventListener('dragenter', (e) => {
  if ([...(e.dataTransfer?.types || [])].includes('Files')) {
    scr.dragN++;
    $('drop').hidden = false;
  }
});
window.addEventListener('dragleave', () => {
  scr.dragN = Math.max(0, scr.dragN - 1);
  if (!scr.dragN) $('drop').hidden = true;
});
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => {
  e.preventDefault();
  scr.dragN = 0;
  $('drop').hidden = true;
  if (scr.ROLE === 'tv') return;
  const f = e.dataTransfer.files[0];
  if (f && /\.party\.json$/i.test(f.name)) {
    const r = new FileReader();
    r.onload = () => loadPartyText(String(r.result));
    r.readAsText(f);
    return;
  }
  readFile(f);
});

// the code under the screen calls these through ../screen-link.js
Object.assign(screenLink, { renderTokPanel });
