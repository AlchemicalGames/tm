// The keyboard on the DM table (a TV or a player's page only keeps F for full screen).
import { ask } from '../../../plugins/host.js';
import './pointer.js'; // load order: as v63 ran
import { cancelFrame, playerPage, draw } from '../../../viewer/frame.js';
import { $, view, cam } from '../../../viewer/view.js';
import { V } from '../../../viewer/board.js';
import { viewChanged } from '../../../viewer/tiles.js';
import { vStep } from './levels.js';
import { askReset, fit, openLib, saveSession, setGridLook, setZoom, showGridPanel, showHelp, snapPan, syncBtns, syncGridUI, toggleFull, wake } from './map-session.js';
import { setSound, showSndPanel } from '../sound/panel.js';
import { toggleMarkers } from './traps.js';
import { clearRuler } from '../tokens/ruler.js';
import { hideTokMenu } from '../tokens/menu.js';
import { PANELS, closePanels, setTool } from './tools.js';
import { liveSend, setLock } from './tv-window.js';
import { sceneVars } from '../../../engine/scene/index.js';
import { CELL } from '../../../stamps/art/index.js';
import { toast } from './toast.js';
import { scr } from './state.js';
import { snd } from '../sound/mixer.js';
window.addEventListener('keydown', (e) => {
  if (scr.ROLE === 'tv') {
    // on a remote player's page F is "Find me" (the Tools panel's key); the TV keeps F for full screen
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
    } else if (scr.vTool === 'ruler' && scr.RULER && !scr.RULER.done) {
      scr.RULER.done = scr.RULER.pts.length > 1;
      if (!scr.RULER.done) clearRuler();
      liveSend();
      draw();
    } else if (scr.vTool) setTool(null);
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
    $('roofBtn').click(); // roofs on their own (Shift+D)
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
    setSound(!snd.SFX_ON);
    toast(snd.SFX_ON ? 'Sounds on.' : 'Sounds off.');
    return;
  }
  if (ask('key', e, k)) return; // B, W, Shift+0-5, N, K, Y belong to the plug-ins
  if (k === 'm' || k === 'M') {
    setTool(scr.vTool === 'ruler' ? null : 'ruler');
    return;
  }
  if (k === 'a' || k === 'A') {
    setTool(scr.vTool === 'tpl' ? null : 'tpl');
    return;
  }
  if (k === 'p' || k === 'P') {
    setTool(scr.vTool === 'ping' ? null : 'ping');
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
    setZoom(cam.zoom * 1.2);
    return;
  }
  if (k === '-' || k === '_') {
    setZoom(cam.zoom / 1.2);
    return;
  }
  const st = CELL * cam.zoom * (e.shiftKey ? 5 : 1),
    mv = { ArrowLeft: [st, 0], ArrowRight: [-st, 0], ArrowUp: [0, st], ArrowDown: [0, -st] }[k];
  if (mv) {
    e.preventDefault();
    cancelFrame(scr.snapAnim);
    cam.panX += mv[0];
    cam.panY += mv[1];
    snapPan();
    viewChanged();
    saveSession();
  }
});
syncBtns();
syncGridUI();
wake();
