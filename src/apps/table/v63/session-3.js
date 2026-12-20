// Opening a map, the session in this browser, the grid look, the camera, doors and rooms, toolbar, levels and their tags.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import { ask } from '../../../plugins/host.js';
import './session-2.js'; // load order: this file's code runs after the one before it, as in v63
import { vs } from './vars.js';
import { cancelFrame, playerPage } from '../../../viewer/frame.js';
import { $ } from './basics.js';
import { view } from '../../../viewer/view.js';
import { V } from '../../../viewer/board.js';
import { draw } from '../../../viewer/frame.js';
import { viewChanged } from '../../../viewer/tiles.js';
import { vStep } from './session-2.js';
import { askReset, fit, openLib, saveSession, setGridLook, setZoom, showGridPanel, showHelp, snapPan, syncBtns, syncGridUI, toggleFull, wake } from './session.js';
import { setSound, showSndPanel } from '../sound/panel.js';
import { toggleMarkers } from '../screen/traps.js';
import { clearRuler } from '../tokens/ruler.js';
import { hideTokMenu } from './tv-2.js';
import { PANELS, closePanels, liveSend, setLock, setTool } from './tv.js';
import { sceneVars } from '../../../engine/scene/index.js';
import { CELL } from '../../../stamps/art/index.js';
import { toast } from '../screen/toast.js';

window.addEventListener('keydown', (e) => {
  if (vs.ROLE === 'tv') {
    // TM1.0.5 (item 16): on a remote player's page F is "Find me" (the Tools panel's key); the TV keeps F for full screen
    if ((e.key === 'f' || e.key === 'F') && !playerPage()) toggleFull();
    return;
  }
  const tg = e.target.tagName;
  if (tg === 'INPUT' || tg === 'SELECT' || tg === 'TEXTAREA') return;
  wake();
  const k = e.key;
  if (k === 'Escape') {
    if (!$('tokMenu').hidden) {
      hideTokMenu();
      view.focus();
    } else if (vs.vTool === 'ruler' && vs.RULER && !vs.RULER.done) {
      vs.RULER.done = vs.RULER.pts.length > 1;
      if (!vs.RULER.done) clearRuler();
      liveSend();
      draw();
    } else if (vs.vTool) setTool(null);
    else if (PANELS.some((id) => !$(id).hidden)) closePanels();
    else if (!$('gridPanel').hidden) {
      showGridPanel(false);
      view.focus();
    } else if (!$('sndPanel').hidden) {
      showSndPanel(false);
      view.focus();
    } else if (!$('helpCard').hidden) showHelp(false);
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (k === 'h' || k === 'H' || k === '?') {
    showHelp($('helpCard').hidden);
    return;
  }
  if (k === 'o' || k === 'O') {
    openLib();
    return;
  }
  if (k === 'f' || k === 'F') {
    toggleFull();
    return;
  }
  if (!V.loaded) return;
  if (k === '0' || k === 'Home') {
    fit();
    return;
  }
  if (k === 'g' || k === 'G') {
    $('gridBtn').click();
    return;
  }
  if (k === '[') {
    setGridLook(sceneVars.gridLook.opacity - 0.1);
    toast('Grid darkness ' + Math.round(sceneVars.gridLook.opacity * 100) + '%');
    return;
  }
  if (k === ']') {
    setGridLook(sceneVars.gridLook.opacity + 0.1);
    toast('Grid darkness ' + Math.round(sceneVars.gridLook.opacity * 100) + '%');
    return;
  }
  if (k === 'D' && e.shiftKey) {
    $('roofBtn').click(); // TM1.25.1: roofs on their own (Shift+D)
    return;
  }
  if (k === 'd' || k === 'D') {
    $('darkBtn').click();
    return;
  }
  if (k === 't' || k === 'T') {
    toggleMarkers();
    return;
  }
  if (k === 's' || k === 'S') {
    setSound(!vs.SFX_ON);
    toast(vs.SFX_ON ? 'Sounds on.' : 'Sounds off.');
    return;
  }
  if (ask('key', e, k)) return; // TM0.6: B, W, Shift+0-5, N, K, Y belong to the plug-ins
  if (k === 'm' || k === 'M') {
    setTool(vs.vTool === 'ruler' ? null : 'ruler');
    return;
  }
  if (k === 'a' || k === 'A') {
    setTool(vs.vTool === 'tpl' ? null : 'tpl');
    return;
  }
  if (k === 'p' || k === 'P') {
    setTool(vs.vTool === 'ping' ? null : 'ping');
    return;
  }
  if (k === 'l' || k === 'L') {
    setLock(!V.lockTv);
    return;
  }
  if (k === 'r' || k === 'R') {
    askReset();
    return;
  }
  if (k === 'PageUp' || k === 'PageDown') {
    e.preventDefault();
    vStep(k === 'PageUp' ? 1 : -1);
    return;
  }
  if (k === '+' || k === '=') {
    setZoom(vs.zoom * 1.2);
    return;
  }
  if (k === '-' || k === '_') {
    setZoom(vs.zoom / 1.2);
    return;
  }
  const st = CELL * vs.zoom * (e.shiftKey ? 5 : 1),
    mv = { ArrowLeft: [st, 0], ArrowRight: [-st, 0], ArrowUp: [0, st], ArrowDown: [0, -st] }[k];
  if (mv) {
    e.preventDefault();
    cancelFrame(vs.snapAnim);
    vs.panX += mv[0];
    vs.panY += mv[1];
    snapPan();
    viewChanged();
    saveSession();
  }
});
syncBtns();
syncGridUI();
wake();
