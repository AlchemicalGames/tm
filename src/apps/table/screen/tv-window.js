// The DM table and the TV window talking to each other: what the TV is sent, the view it follows, its window and lock.
import './quality.js'; // load order: as v63 ran
import { gather } from '../../../plugins/host.js';
import { openTvPage } from '../files.js';
import { $, viewRect } from '../../../viewer/view.js';
import { cbPub, cbRecv, cbRender, cbSync } from '../combat/turns.js';
import { PICS, picSet } from '../tokens/pictures.js';
import { V } from '../../../viewer/board.js';
import { lightParty } from '../net-link.js';
import { draw } from '../../../viewer/frame.js';
import { refreshFrames, VC } from '../../../viewer/tiles.js';
import { openMap, saveOpts } from './map-session.js';
import { takeFxw } from '../tokens/effect-hover.js';
import { hideTokMenu } from '../tokens/menu.js';
import { syncTvUI } from './side-panels.js';
import { PROTOCOL } from '../../../net/schema.js';
import { mapScene, sceneVars } from '../../../engine/scene/index.js';
import { toast } from './toast.js';
import { TV, scr } from './state.js';
import { startTvLink, tvSend } from './tv-link.js';
import { followWith, tvBoot, tvOnTv } from './follow.js';
import { setTool, closePanels, showPanel } from './tools.js';
import { snd } from '../sound/mixer.js';
import { screenLink } from '../screen-link.js';
followWith({
  open: (raw, name) => openMap(raw, name, null),
  combat: cbRecv,
  fxWords: takeFxw,
  pic(m) {
    if (m.d === null) PICS.delete(m.id);
    else picSet(m.id, m.d);
    cbRender();
  },
  quiet: () => void (snd.SFX_ON = false),
});
startTvLink({ onDm: tvOnDm, onTv: tvOnTv });
// DM side
export function tvOnDm(m) {
  if (m.t === 'hello') {
    if (m.v !== PROTOCOL) return void toast('The TV window is an older version: reload it (F5).');
    TV.linked = true;
    TV.size = m.size || TV.size;
    tvSyncAll();
    syncTvUI();
    draw();
  } else if (m.t === 'size') {
    TV.linked = true;
    TV.size = m.size;
    draw();
  } else if (m.t === 'bye') {
    TV.linked = false;
    syncTvUI();
    draw();
    tvSend({ t: 'dmhello' }); // is another TV window still open?
  }
}
export function tvSyncAll() {
  if (scr.ROLE !== 'dm') return;
  if (!V.loaded) {
    tvSend({ t: 'nomap' });
    return;
  }
  tvSend({ t: 'map', id: TV.mapId, raw: V.raw, name: V.name });
  tvPushNow();
  tvView(true);
  liveSend();
}
scr.tvPushT = 0;
export function tvPush() {
  if (scr.ROLE !== 'dm') return;
  clearTimeout(scr.tvPushT);
  scr.tvPushT = setTimeout(tvPushNow, 25);
}
export function tvSnap() {
  return {
    id: TV.mapId,
    lvl: mapScene.cur,
    found: [...V.found],
    open: [...V.open],
    sprung: [...V.sprung],
    seeds: [...V.seed],
    entered: [...V.entered],
    seen: [...V.seen],
    manual: [...V.manual],
    fog: mapScene.fogOn ? [...sceneVars.fogRev] : null,
    dark: V.dark,
    sticky: V.sticky,
    grid: !!mapScene.grid.show,
    look: { opacity: sceneVars.gridLook.opacity, width: sceneVars.gridLook.width },
    anim: sceneVars.ANIM_ON,
    diag: V.diag,
    tokens: V.tokens,
    tpls: V.tpls,
    scars: V.scars || [],
    ...gather('tvPack'), // wind and weather (plug-ins)
    cb: cbPub(),
    gore: V.gore,
  };
}
export function tvPushNow() {
  clearTimeout(scr.tvPushT);
  if (scr.ROLE === 'dm' && V.loaded) {
    lightParty(); // the rooms the party is in
    cbSync();
  }
  if (scr.ROLE === 'dm' && V.loaded) tvSend({ t: 'state', s: tvSnap() });
}
scr.tvViewT = 0;
scr.tvViewAt = 0;
export function tvView(force) {
  if (scr.ROLE !== 'dm' || !V.loaded || (V.lockTv && !force)) return;
  const go = () => {
    scr.tvViewAt = performance.now();
    TV.view = viewRect();
    tvSend({ t: 'view', r: TV.view });
  };
  clearTimeout(scr.tvViewT);
  if (force || performance.now() - scr.tvViewAt > 45) go();
  else scr.tvViewT = setTimeout(go, 45);
}
scr.liveT = 0;
scr.liveAt = 0;
export function liveSend() {
  if (scr.ROLE !== 'dm') return;
  const go = () => {
    scr.liveAt = performance.now();
    const D = scr.DRAG; // (the squares of its path are this table's own; the others draw its corners)
    tvSend({ t: 'live', ruler: scr.RULER, drag: D && D.path ? { ...D, path: { ...D.path, each: undefined } } : D, tpl: scr.TPLP, fxd: scr.FXD });
  };
  clearTimeout(scr.liveT);
  if (performance.now() - scr.liveAt > 35) go();
  else scr.liveT = setTimeout(go, 35);
}
// TV side
export function becomeTv() {
  closePanels();
  hideTokMenu();
  setTool(null);
  scr.ROLE = 'tv';
  V.loaded = false;
  TV.mapId = '';
  VC.ov = null;
  VC.tiles = new Map();
  $('mapName').hidden = true;
  tvBoot();
  draw();
}
export function openTvWindow() {
  if (TV.win && !TV.win.closed) {
    try {
      TV.win.focus();
    } catch {
      // storage or the file may be unavailable: carry on without it
    }
    tvSyncAll();
    return;
  }
  let w = null;
  try {
    w = window.open('', 'tm1-tv', 'width=1280,height=720');
  } catch {
    // storage or the file may be unavailable: carry on without it
  }
  if (!w) {
    toast(
      'The TV window was blocked here. Open this app’s link in a second browser window, open the viewer, and press TV button → “Use this window as the TV”.',
      true,
    );
    if ($('tvPanel').hidden) showPanel('tvPanel');
    return;
  }
  try {
    if (w.tmTv) {
      TV.win = w;
      w.focus();
      tvSyncAll();
      setScreens('two');
      return;
    }
    w.location.href = openTvPage();
    TV.win = w;
  } catch (e) {
    console.error(e);
    try {
      w.close();
    } catch {
      // storage may be unavailable: carry on without it
    }
    toast(
      'Couldn’t start a TV window here. Open this app in a second browser window and choose “Use this window as the TV”.',
    );
    return;
  }
  setScreens('two');
  toast('TV window opened. Drag it onto the TV and press F in it for full screen.');
}
export function setScreens(m) {
  V.screens = m;
  saveOpts();
  if (V.loaded && VC.ov) refreshFrames(false);
  syncTvUI();
  draw();
}
export function setLock(on) {
  V.lockTv = on;
  syncTvUI();
  if (!on) tvView(true);
  draw();
  toast(
    on ? 'TV view locked: look around freely, the TV stays put (dashed box).' : 'TV view follows this screen again.',
  );
}

// the code under the screen calls these through ../screen-link.js
Object.assign(screenLink, { liveSend, tvPush });
