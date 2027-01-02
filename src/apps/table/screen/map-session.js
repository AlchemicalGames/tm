// Opening a map and the session kept in this browser, the grid look, the camera (fit, zoom, snap), doors, rooms and
// chests, the toolbar's own buttons, and stairs and ladders between levels.
import { gather, offered } from '../../../plugins/host.js';
import './over-frame.js'; // load order: as v63 ran
import { secretHid, CHESTS, CLICK, OPENABLE, WINDOWS, regionAt, V, board } from '../../../viewer/board.js';
import { lkDn, lkUp } from '../../shared/links.js';
import { buildSample } from '../../shared/sample-map.js';
import { goEditor, library } from '../files.js';
import { cancelFrame, nextFrame, draw, playerPage } from '../../../viewer/frame.js';
import { RP, partyIn } from '../net-link.js';
import { prefs } from '../prefs.js';
import { $, view, devPx, cam } from '../../../viewer/view.js';
import { cbKept, cbRestore } from '../combat/turns.js';
import { gameFilePick, gameLoad, isGameText } from '../combat/saved-game.js';
import { goreReset } from './gore-marks.js';
import { computeVisible, doorShown, shelterAt, shown } from '../../../viewer/roofs.js';
import { chestOpenNow, rebuildAll, refreshState, VC, viewChanged } from '../../../viewer/tiles.js';
import { syncLvUI } from './levels.js';
import { ambRefresh, showSndPanel, sndBuild, sndLoad, sndSync } from '../sound/panel.js';
import { toggleMarkers } from './traps.js';
import { chestGlints, sparkleAt } from './hidden.js';
import { doorSfx } from '../sound/effects.js';
import { sfxKit } from '../sound/kit.js';
import { SND_DEF, lvlWet, sndApply, snd } from '../sound/mixer.js';
import { clearScars } from './scars.js';
import { mapTokens, okTok, tokId } from '../tokens/place.js';
import { openPanel } from './tools.js';
import { tvPush, tvSyncAll } from './tv-window.js';
import { floodReveal } from '../../../engine/fog.js';
import { GRID_LOOK, isTrap, mapScene, sceneVars } from '../../../engine/scene/index.js';
import { CELL, STAMPS } from '../../../stamps/art/index.js';
import { TV, dmOn, scr } from './state.js';
import { toast } from './toast.js';
import { resetExplore } from './explore.js';
import { lkOk } from './tags.js';
import { fitMap, openMap as openOn } from './open-map.js';
import { screenLink } from '../screen-link.js';
/** Where this screen keeps its session in the browser (a remote player's page keeps its own settings). */
export const VKEY = playerPage() ? 'remote-player' : 'viewer-session';
/* ---------- Loading & session ---------- */
// rooms lit at the start: the outside, plus the room with the Party start marker (or, if the map has none, any room with stairs)
export function openMap(text, name, session) {
  return openOn(text, name, session, {
    tokens: (s) => (s && Array.isArray(s.tokens) ? s.tokens.filter(okTok) : mapTokens()),
    cleared: () => void (scr.HOVT = null),
    reset() {
      scr.RULER = null;
      scr.TPLP = null;
      if (scr.ROLE === 'dm') TV.mapId = tokId();
    },
    shown() {
      syncLvUI();
      syncBtns();
    },
    fit,
    opened() {
      saveSession(true);
      if (scr.ROLE === 'dm') tvSyncAll();
      ambRefresh();
      const nc = mapScene.objects.filter((o) => o.type === 'caveentry').length,
        nd = mapScene.objects.filter((o) => OPENABLE.has(o.type)).length,
        nw = mapScene.objects.filter((o) => WINDOWS.has(o.type)).length,
        dark = board.rooms.nR - [...V.vis].filter(Boolean).length,
        nb = board.rooms.buildings.length;
      const nt = mapScene.objects.filter(isTrap).length;
      if (!session && nt) {
        toast(
          `${nd} doors · ${dark} dark rooms · ${nt} hidden trap trigger${nt === 1 ? '' : 's'}. Click a trap spot to spring it; press T to show where they are.`,
        );
      } else if (!session)
        toast(
          nd + nw + nc
            ? `${nc ? `${nc} cave entrance${nc === 1 ? '' : 's'} (click to enter) · ` : ''}${nd} door${nd === 1 ? '' : 's'}, ${nw} window${nw === 1 ? '' : 's'} · ${dark} dark room${dark === 1 ? '' : 's'}${nb ? ` · ${nb} roofed building${nb === 1 ? '' : 's'}` : ''}. Click a door or window to open it.`
            : 'No doors on this map. Right-click a room to hide or show it.',
        );
    },
  });
}
scr.saveT = 0;
export function sessObj() {
  return {
    name: V.name,
    libId: scr.libId,
    lvl: mapScene.cur,
    lvs: V.lvs || {},
    found: [...V.found],
    sprung: [...V.sprung],
    seeds: [...V.seed],
    open: [...V.open],
    entered: [...V.entered],
    seen: [...V.seen],
    manual: [...V.manual],
    fog: mapScene.fogOn ? [...sceneVars.fogRev] : null,
    dark: V.dark,
    roofs: V.roofs,
    grid: mapScene.grid.show,
    view: { zoom: cam.zoom, panX: cam.panX, panY: cam.panY },
    tokens: V.tokens,
    tpls: V.tpls,
    ...gather('session'), // wind and weather (plug-ins)
    gore: V.gore,
    cb: cbKept(),
  };
}
let keptAt = 0; // when the table last changed, as of the last write
/** Put it in this browser now. */
function writeSession(at = Date.now()) {
  try {
    const s = sessObj();
    s.at = keptAt = at; // the home page's Continue opens the newer of this and the last Save session
    prefs.setItem(VKEY, JSON.stringify(s));
  } catch {
    // storage or the file may be unavailable: carry on without it
  }
}
// closed or refreshed: what changed in the last moments (a turn, a save still open) is kept too
addEventListener('pagehide', () => {
  if (scr.ROLE !== 'dm' || !V.loaded || !(scr.saveT || keptAt)) return;
  clearTimeout(scr.saveT);
  writeSession(scr.saveT ? undefined : keptAt);
});
export function saveSession(withMap) {
  if (scr.ROLE === 'tv') return;
  scr.changedAt = Date.now(); // "Not saved" until the next Save session
  tvPush();
  clearTimeout(scr.saveT);
  scr.saveT = setTimeout(
    () => {
      scr.saveT = 0;
      if (!V.loaded) return;
      writeSession();
      try {
        if (withMap) prefs.setItem(VKEY + '-map', V.raw);
      } catch {
        // storage or the file may be unavailable: carry on without it
      }
    },
    withMap ? 0 : 400,
  );
}
export function restore(skipMap) {
  try {
    const s = JSON.parse(prefs.getItem(VKEY) || 'null'),
      m = prefs.getItem(VKEY + '-map');
    try {
      const o = JSON.parse(prefs.getItem(VKEY + '-opts') || '{}');
      if (typeof o.sticky === 'boolean') V.sticky = o.sticky;
      if (typeof o.hideUi === 'boolean') V.hideUi = o.hideUi;
      if (typeof o.sound === 'boolean') snd.SFX_ON = o.sound;
      sndLoad(o);
      if (typeof o.anim === 'boolean') sceneVars.ANIM_ON = o.anim;
      if (o.screens === 'two' || o.screens === 'one' || o.screens === 'own') V.screens = o.screens;
      if (o.diag === 'alt' || o.diag === '5') V.diag = o.diag;
      if (o.grid && !(+o.grid.opacity === 0.6 && +o.grid.width === 2)) {
        const op = +o.grid.opacity,
          w = +o.grid.width;
        if (op >= 0.1 && op <= 1) sceneVars.gridLook.opacity = op;
        if (w >= 0.5 && w <= 5) sceneVars.gridLook.width = w;
      }
    } catch {
      // storage or the file may be unavailable: carry on without it
    }
    syncGridUI();
    $('stickyChk').checked = V.sticky;
    $('hideUiChk').checked = V.hideUi;
    $('diagSel').value = V.diag;
    $('animChk').checked = sceneVars.ANIM_ON;
    sndSync();
    if (!skipMap && s && m && openMap(m, s.name, s)) {
      scr.libId = s.libId || null;
      cbRestore(s.cb);
      return true;
    }
  } catch {
    // storage or the file may be unavailable: carry on without it
  }
  return false;
}
export const saveOpts = () => {
  if (scr.ROLE === 'tv' && !RP) return;
  tvPush();
  try {
    prefs.setItem(
      VKEY + '-opts',
      JSON.stringify({
        sticky: V.sticky,
        hideUi: V.hideUi,
        sound: snd.SFX_ON,
        snd: snd.SND,
        anim: sceneVars.ANIM_ON,
        screens: V.screens,
        diag: V.diag,
        grid: { opacity: sceneVars.gridLook.opacity, width: sceneVars.gridLook.width },
      }),
    );
  } catch {
    // storage or the file may be unavailable: carry on without it
  }
};
/* ---------- Grid look: per screen (localStorage), never part of the map file ---------- */
export function syncGridUI() {
  $('gDark').value = sceneVars.gridLook.opacity;
  $('gDarkV').textContent = Math.round(sceneVars.gridLook.opacity * 100) + '%';
  $('gWidth').value = sceneVars.gridLook.width;
  $('gWidthV').textContent = sceneVars.gridLook.width + 'px';
}
scr.gridT = 0;
export function setGridLook(op, w) {
  if (op !== undefined) sceneVars.gridLook.opacity = Math.round(Math.max(0.1, Math.min(1, op)) * 100) / 100;
  if (w !== undefined) sceneVars.gridLook.width = Math.max(0.5, Math.min(5, w));
  syncGridUI();
  if (!mapScene.grid.show) {
    mapScene.grid.show = true;
    syncBtns();
    saveSession();
  }
  clearTimeout(scr.gridT);
  scr.gridT = setTimeout(() => {
    if (VC.ov) rebuildAll();
    saveOpts();
  }, 150);
}
export function showGridPanel(on) {
  if (on && !$('sndPanel').hidden) showSndPanel(false);
  $('gridPanel').hidden = !on;
  $('gridSetBtn').classList.toggle('on', on);
  $('gridSetBtn').setAttribute('aria-expanded', on);
  if (on) {
    wake();
    $('gDark').focus();
  }
}
export function readFile(f) {
  if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    const t = String(r.result);
    if (isGameText(t)) {
      gameLoad(t, f.name);
      return;
    }
    gated(f.name, () => openMap(t, f.name) && (scr.libId = null));
  };
  r.onerror = () => toast('Couldn’t read that file.');
  r.readAsText(f);
}
/* ---------- View helpers ---------- */
/* v46: the camera always rests on whole grid cells (minis on a TV stay on their squares) */
scr.snapAnim = 0;
scr.snapZT = 0;
export function snapPan(anim) {
  cancelFrame(scr.snapAnim);
  clearTimeout(scr.snapZT);
  const c = CELL * cam.zoom,
    tx = devPx(Math.round(cam.panX / c) * c), // on whole device pixels (viewChanged keeps the camera on them)
    ty = devPx(Math.round(cam.panY / c) * c);
  if (Math.abs(tx - cam.panX) < 0.01 && Math.abs(ty - cam.panY) < 0.01) return;
  if (!anim || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    cam.panX = tx;
    cam.panY = ty;
    viewChanged();
    return;
  }
  const fx = cam.panX,
    fy = cam.panY,
    t0 = performance.now();
  const step = () => {
    const t = Math.min(1, (performance.now() - t0) / 140),
      k = 1 - (1 - t) ** 3;
    cam.panX = fx + (tx - fx) * k;
    cam.panY = fy + (ty - fy) * k;
    if (t >= 1) {
      cam.panX = tx;
      cam.panY = ty;
    }
    viewChanged();
    if (t < 1) scr.snapAnim = nextFrame(step);
    else saveSession();
  };
  scr.snapAnim = nextFrame(step);
}
/* level change: the camera stays put; only if the arrival point is off screen does it move, by whole cells */
export function vKeepInView(p) {
  const c = CELL * cam.zoom,
    cw = view.clientWidth,
    ch = view.clientHeight,
    m = Math.min(c * 1.5, cw / 3, ch / 3),
    sx = cam.panX + p.x * cam.zoom,
    sy = cam.panY + p.y * cam.zoom;
  let dx = 0,
    dy = 0;
  if (sx < m) dx = m - sx;
  else if (sx > cw - m) dx = cw - m - sx;
  if (sy < m) dy = m - sy;
  else if (sy > ch - m) dy = ch - m - sy;
  if (!dx && !dy) return false;
  cam.panX += Math.sign(dx) * Math.ceil(Math.abs(dx) / c) * c;
  cam.panY += Math.sign(dy) * Math.ceil(Math.abs(dy) / c) * c;
  snapPan();
  return true;
}
export function fit(quiet) {
  fitMap();
  if (!quiet) {
    viewChanged();
    saveSession();
  }
}
export function setZoom(z, sx, sy) {
  z = Math.max(0.03, Math.min(8, z));
  if (sx === undefined) {
    sx = view.clientWidth / 2;
    sy = view.clientHeight / 2;
  }
  const wx = (sx - cam.panX) / cam.zoom,
    wy = (sy - cam.panY) / cam.zoom;
  cam.zoom = z;
  cam.panX = sx - wx * cam.zoom;
  cam.panY = sy - wy * cam.zoom;
  viewChanged();
  saveSession();
  clearTimeout(scr.snapZT);
  scr.snapZT = setTimeout(() => snapPan(true), 260);
}
export const toWorldPt = (e) => {
  const r = view.getBoundingClientRect(),
    sx = e.clientX - r.left,
    sy = e.clientY - r.top;
  return { sx, sy, x: (sx - cam.panX) / cam.zoom, y: (sy - cam.panY) / cam.zoom };
};
export function doorAt(p) {
  const d = doorAt0(p);
  return d >= 0 ? d : shelterAt(p);
}
export function doorAt0(p) {
  let best = -1,
    bd = 1e9;
  mapScene.objects.forEach((o, i) => {
    if (!CLICK.has(o.type) || !doorShown(i) || (secretHid(i) && !dmOn())) return;
    const d = STAMPS[o.type],
      a = (-o.rot * Math.PI) / 180,
      dx = p.x - o.x,
      dy = p.y - o.y;
    const lx = dx * Math.cos(a) - dy * Math.sin(a),
      ly = dx * Math.sin(a) + dy * Math.cos(a),
      hw = (d.w * o.scale * CELL * (o.len || 1)) / 2 + 8 / cam.zoom,
      hh = Math.max(CELL * 0.38, 14 / cam.zoom);
    if (Math.abs(lx) <= hw && Math.abs(ly) <= hh) {
      const dd = Math.abs(ly) + Math.abs(lx) * 0.2;
      if (dd < bd) {
        bd = dd;
        best = i;
      }
    }
  });
  return best;
}
export function toggleDoor(i) {
  if (secretHid(i)) {
    V.found.add(i);
    sparkleAt(mapScene.objects[i]);
    refreshState(true);
    toast('Secret door found. The players can see it now; click it again to open it.');
    return;
  }
  const pv = V.vis, // sight gives a new list when it changes
    was = shown();
  if (V.open.has(i)) V.open.delete(i);
  else V.open.add(i);
  doorSfx(mapScene.objects[i], V.open.has(i));
  refreshState(true, was);
  if (V.open.has(i)) chestGlints(pv);
  if (!toggleDoor.tip && !STAMPS[mapScene.objects[i].type].shelter) {
    toggleDoor.tip = 1;
    try {
      if (!prefs.getItem('v-rc')) {
        prefs.setItem('v-rc', '1');
        setTimeout(() => toast('Tip: right-click a room to reveal or hide it by hand (stairs, secret doors).'), 1600);
      }
    } catch {
      // storage or the file may be unavailable: carry on without it
    }
  }
}
export function toggleRoom(p) {
  const r = regionAt(p.x, p.y);
  if (r < 0) return;
  const was = shown();
  if (V.vis[r]) {
    if (V.dark && partyIn(r)) {
      toast('Somebody of the party is in there: that room stays lit.');
      return;
    }
    V.manual.delete(r);
    V.seen.delete(r);
    computeVisible();
    if (V.vis[r]) {
      toast('That area is joined to a lit room through an open door. Close the door first.');
      return;
    }
    if (!V.dark) {
      V.dark = true;
      syncBtns();
    }
  } else {
    V.manual.add(r);
  }
  refreshState(true, was);
}
export function fogRevealAt(p) {
  if (!mapScene.fogOn) return;
  const n = floodReveal(p);
  if (n) {
    refreshState(false);
  }
}
/* ---------- UI ---------- */
export function syncBtns() {
  $('gridBtn').classList.toggle('on', !!mapScene.grid.show);
  $('darkBtn').classList.toggle('on', V.dark);
  $('gridBtn').setAttribute('aria-pressed', !!mapScene.grid.show);
  $('darkBtn').setAttribute('aria-pressed', V.dark);
  const rf = (V.dark || V.roofs === true) && V.roofs !== false;
  $('roofBtn').classList.toggle('on', rf);
  $('roofBtn').setAttribute('aria-pressed', rf);
}
scr.idleT = 0;
export function wake() {
  document.body.classList.remove('idle');
  clearTimeout(scr.idleT);
  if (V.hideUi && V.loaded)
    scr.idleT = setTimeout(() => {
      if (
        $('helpCard').hidden &&
        !$('gridPanel').contains(document.activeElement) &&
        !$('sndPanel').contains(document.activeElement) &&
        !openPanel() &&
        !scr.vTool
      )
        document.body.classList.add('idle');
      draw();
    }, 2500);
}
export function toggleFull() {
  try {
    if (document.fullscreenElement) document.exitFullscreen();
    else
      document.documentElement
        .requestFullscreen()
        .catch(() => toast('Full screen was blocked here. Press F11 instead.'));
  } catch (e) {
    toast('Full screen was blocked here. Press F11 instead.');
  }
}
export function showHelp(on) {
  // Controls is a tab of Settings (toolbar.js); H opens it there, and again closes it
  dispatchEvent(new CustomEvent('tm1:controls', { detail: !!on }));
}
scr.resetArm = 0;
scr.resetT = 0;
export function askReset() {
  if (!V.loaded) return;
  const now = Date.now(),
    b = $('resetBtn');
  clearTimeout(scr.resetT);
  if (now - scr.resetArm < 2500) {
    scr.resetArm = 0;
    b.classList.remove('armed');
    resetExplore();
    V.lvs = {};
    V.tokens = mapTokens();
    V.tpls = [];
    clearScars();
    goreReset();
    scr.RULER = null;
    refreshState(false);
    toast(
      'All doors and windows closed, traps re-armed, spell marks and blood cleared, roofs back on, unexplored rooms dark again. Monsters back on their prepared spots; place the party again from Tokens.',
    );
  } else {
    scr.resetArm = now;
    b.classList.add('armed');
    wake();
    toast('Press R or click Reset again to close every door and window, put the roofs back and darken the rooms.');
    scr.resetT = setTimeout(() => {
      scr.resetArm = 0;
      b.classList.remove('armed');
    }, 2500);
  }
}
/* map library (shared with the editor) */
export function openLib() {
  library.openDialog({
    current: scr.libId,
    onLocal: () => $('fileIn').click(),
    onDeleted: (id) => {
      if (id === scr.libId) scr.libId = null;
    },
    onOpen: (text, name, id) => gated(name, () => openMap(text, name) && (scr.libId = id)),
  });
}
$('openBtn').onclick = $('startOpen').onclick = () => openLib();
$('editBtn').onclick = goEditor;
$('fileIn').onchange = (e) => {
  readFile(e.target.files[0]);
  e.target.value = '';
};
$('startSample').onclick = () => gated('Sample map', () => openMap(JSON.stringify(buildSample()), 'Sample map'));
// opening another map than the campaign's map in progress asks first (the dnd plug-in offers mapGate)
const gated = (name, go) => (offered.mapGate ? offered.mapGate(name, go) : go());
$('startGame').onclick = () => gameFilePick();
$('fitBtn').onclick = () => fit();
$('gridBtn').onclick = () => {
  mapScene.grid.show = !mapScene.grid.show;
  syncBtns();
  if (VC.ov) rebuildAll();
  saveSession();
};
$('gridSetBtn').onclick = () => showGridPanel($('gridPanel').hidden);
$('gDark').oninput = (e) => setGridLook(+e.target.value);
$('gWidth').oninput = (e) => setGridLook(undefined, +e.target.value);
$('gReset').onclick = () => setGridLook(GRID_LOOK.opacity, GRID_LOOK.width);
$('darkBtn').onclick = () => {
  V.dark = !V.dark;
  syncBtns();
  refreshState(false);
  toast(V.dark ? 'Dark rooms on.' : 'Dark rooms off: the whole map is visible.');
};
$('roofBtn').onclick = () => {
  V.roofs = !((V.dark || V.roofs === true) && V.roofs !== false);
  syncBtns();
  refreshState(false);
  saveSession();
  toast(V.roofs ? 'Roofs on: inside stays hidden until the party goes in.' : 'Roofs off on your screen: you see inside every building.');
};
$('resetBtn').onclick = askReset;
$('fsBtn').onclick = toggleFull;
$('helpBtn').onclick = () => showHelp($('helpCard').hidden);
$('stickyChk').onchange = (e) => {
  V.sticky = e.target.checked;
  if (!V.sticky) V.seen = new Set();
  saveOpts();
  if (V.loaded) refreshState(false);
};
sndBuild();
$('sndBtn').onclick = () => showSndPanel($('sndPanel').hidden);
$('sndOpen').onclick = () => showSndPanel(true);
$('sndReset').onclick = () => {
  snd.SND = SND_DEF();
  snd.SFX_ON = true;
  sndSync();
  sndApply();
  saveOpts();
  ambRefresh();
  toast('Sound settings back to defaults.');
};
$('animChk').onchange = (e) => {
  sceneVars.ANIM_ON = e.target.checked;
  saveOpts();
  draw();
};
scr.DTAG = (() => {
  try {
    return prefs.getItem('dtag') !== '0';
  } catch (e) {
    return true;
  }
})();
$('dtagChk').checked = scr.DTAG;
$('dtagChk').onchange = (e) => {
  scr.DTAG = e.target.checked;
  try {
    prefs.setItem('dtag', scr.DTAG ? '1' : '0');
  } catch {
    // storage may be unavailable: carry on without it
  }
  draw();
};
window.addEventListener('storage', (e) => {
  if (e.key === 'tm1:dtag') {
    scr.DTAG = e.newValue !== '0';
    try {
      scr.DTAG = (() => {
        try {
          return prefs.getItem('dtag') !== '0';
        } catch {
          return true;
        }
      })();
      $('dtagChk').checked = scr.DTAG;
    } catch {
      // storage may be unavailable: carry on without it
    }
    draw();
  }
});
$('trapBtn').onclick = toggleMarkers;
$('hideUiChk').onchange = (e) => {
  V.hideUi = e.target.checked;
  saveOpts();
  wake();
};
document.addEventListener('fullscreenchange', () => {
  $('fsBtn').classList.toggle('on', !!document.fullscreenElement);
});
// pointer: click doors, drag to pan, right-click rooms
/* ---------- v28: levels. Click stairs, a ladder or a trapdoor to go where it leads; the room you arrive in lights up.
   Each level keeps its own doors, lit rooms, sprung traps and fog while you're elsewhere (V.lvs, saved with the session). ---------- */
export const lkTwo = (o) => lkOk(lkUp(o)) !== undefined && lkOk(lkDn(o)) !== undefined;
export function linkTarget(o, p) {
  const u = lkOk(lkUp(o)),
    d = lkOk(lkDn(o));
  if (u !== undefined && d !== undefined) return p && p.y < o.y ? u : d;
  return u ?? d;
}
export function chestAt(p) {
  let best = -1,
    bd = 1e9;
  mapScene.objects.forEach((o, i) => {
    if (!CHESTS.has(o.type) || secretHid(i)) return;
    if (V.dark && !dmOn()) {
      const r = regionAt(o.x, o.y);
      if (r >= 0 && !(V.vis && V.vis[r])) return;
    }
    const d = STAMPS[o.type],
      h = (Math.max(d.w, d.h) * o.scale * CELL) / 2 + 4 / cam.zoom,
      dx = p.x - o.x,
      dy = p.y - o.y;
    if (Math.abs(dx) <= h && Math.abs(dy) <= h) {
      const dd = Math.hypot(dx, dy);
      if (dd < bd) {
        bd = dd;
        best = i;
      }
    }
  });
  return best;
}
export function chestSfx(open) {
  const K = sfxKit(0.7, lvlWet(), 'doors');
  if (!K) return;
  if (open) {
    K.click(0, 0.3);
    K.creak(0.05, 0.55, 130, 0.09);
  } else {
    K.creak(0, 0.25, 115, 0.06);
    K.thud(0.24, 0.28, 110);
  }
}
export function toggleChest(i) {
  const was = shown();
  if (V.open.has(i)) V.open.delete(i);
  else V.open.add(i);
  chestSfx(chestOpenNow(i));
  refreshState(true, was);
}

// the code under the screen calls these through ../screen-link.js
Object.assign(screenLink, { saveOpts, saveSession, showGridPanel, wake, toggleDoor, toWorldPt, sessObj, openMap });
