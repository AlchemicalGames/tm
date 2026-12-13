// Opening a map, the session in this browser, the grid look, the camera, doors and rooms, toolbar, levels and their tags.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import { emit, gather } from '../../../plugins/host.js';
import './sound-3.js'; // load order: this file's code runs after the one before it, as in v63
import { vs } from './vars.js';
import { lkDn, lkUp } from '../../shared/links.js';
import { buildSample } from '../../shared/sample-map.js';
import { goEditor, library } from '../files.js';
import { cancelFrame, nextFrame } from '../frame.js';
import { RP } from '../net-link.js';
import { prefs } from '../prefs.js';
import { load, lvData, lvHas, lvList, lvSwitch } from '../session.js';
import { $, CHESTS, CLICK, OPENABLE, VKEY, WINDOWS, keepOpen, view } from './basics.js';
import { gameFilePick, isGameText } from './game-2.js';
import { gameLoad } from './monsters-2.js';
import { goreLoad, goreReset } from './monsters.js';
import { computeVisible, doorShown, shelterAt } from './rooms-2.js';
import { V, buildRegions, regionAt } from './rooms.js';
import { draw } from './screen-2.js';
import { TB, VC, chestOpenNow, devPx, rebuildAll, refreshState, viewChanged } from './screen.js';
import { syncLvUI } from './session-2.js';
import { ambRefresh, showSndPanel, sndBuild, sndLoad, sndSync } from './sound-2.js';
import { toggleMarkers } from './sound-3.js';
import { SND_DEF, chestGlints, doorSfx, lvlWet, sfxKit, sndApply, sparkleAt } from './sound.js';
import { clearScars } from './tokens-2.js';
import { TV, dmOn, mapTokens, okTok, tokId } from './tokens.js';
import { openPanel, tvPush, tvSyncAll } from './tv.js';

import { floodReveal } from '../../../engine/fog.js';
import { touchFog } from '../../../engine/level-scene.js';
import { GRID_LOOK, isTrap, mapScene, sceneVars } from '../../../engine/scene/index.js';
import { CELL, STAMPS } from '../../../stamps/art/index.js';

/* ---------- Loading & session ---------- */
// rooms lit at the start: the outside, plus the room with the Party start marker (or, if the map has none, any room with stairs)
export function startRegions() {
  const out = new Set();
  if (!vs.RG) return out;
  const add = (t) =>
    mapScene.objects.forEach((o) => {
      if (o.type === t) {
        const r = regionAt(o.x, o.y);
        if (r >= 0) out.add(r);
      }
    });
  add('partystart');
  if (!out.size && !vs.RG.outside.size) {
    add('spiralstairs');
    add('stairs');
  }
  return out;
}
// a start marker left in solid rock falls back to the stairs
export function resetExplore() {
  V.found = new Set();
  V.sprung = new Set();
  V.seed = new Map();
  V.anims = [];
  V.open = new Set();
  V.seen = new Set();
  V.entered = new Set();
  V.peekB = -1;
  V.peekO = null;
  V.peekM = null;
  V.manual = new Set([...(vs.RG ? vs.RG.outside : []), ...startRegions()]);
  if (mapScene.fogOn) {
    sceneVars.fogRev = new Set(V.fogStart || []);
    touchFog();
  }
}
export function openMap(text, name, session) {
  let d;
  try {
    d = JSON.parse(text);
  } catch (e) {
    toast('That file isn’t a map saved from the editor.');
    return false;
  }
  if (!d || typeof d !== 'object' || (!Array.isArray(d.objects) && !d.terrain)) {
    toast('That file isn’t a map saved from the editor.');
    return false;
  }
  if (!load(d)) return false;
  V.raw = text;
  V.name = name || 'Map';
  V.loaded = true;
  emit('open', session); // TM0.6: wind and weather pick up the map's (or the session's) settings
  VC.ovLv = null;
  {
    const sl = session && Number.isInteger(session.lvl) ? session.lvl : lvStartLevel();
    if (sl !== mapScene.cur && lvHas(sl)) lvSwitch(sl);
  }
  V.fogStart = [...sceneVars.fogRev];
  buildRegions();
  resetExplore();
  V.lvs = session && session.lvs && typeof session.lvs === 'object' ? session.lvs : {};
  V.tokens = session && Array.isArray(session.tokens) ? session.tokens.filter(okTok) : mapTokens();
  V.tpls = session && Array.isArray(session.tpls) ? session.tpls.filter((T) => T && T.sh && isFinite(T.ft)) : [];
  clearScars();
  goreLoad(session);
  vs.RULER = null;
  vs.DRAG = null;
  vs.TPLP = null;
  vs.LIVE = null;
  if (vs.ROLE === 'dm') TV.mapId = tokId();
  if (session) {
    V.open = new Set((session.open || []).filter(keepOpen));
    V.entered = new Set(session.entered || []);
    V.seen = new Set(session.seen || []);
    V.manual = new Set(session.manual || [...vs.RG.outside]);
    if (Array.isArray(session.fog)) {
      sceneVars.fogRev = new Set(session.fog);
      touchFog();
    }
    if (!session.manual || !session.manual.length) startRegions().forEach((r) => V.manual.add(r));
    if (Array.isArray(session.found))
      V.found = new Set(session.found.filter((i) => mapScene.objects[i] && mapScene.objects[i].hid));
    if (Array.isArray(session.sprung)) {
      V.sprung = new Set(session.sprung.filter((i) => mapScene.objects[i] && isTrap(mapScene.objects[i])));
      V.seed = new Map(session.seeds || []);
    }
    if (typeof session.dark === 'boolean') V.dark = session.dark;
    if (typeof session.roofs === 'boolean') V.roofs = session.roofs;
    if (typeof session.grid === 'boolean') mapScene.grid.show = session.grid;
  }
  computeVisible();
  $('startCard').hidden = true;
  $('mapName').hidden = false;
  $('mapName').textContent = V.name.replace(/\.json$/i, '');
  syncLvUI();
  syncBtns();
  if (session && session.view) {
    vs.zoom = session.view.zoom;
    vs.panX = session.view.panX;
    vs.panY = session.view.panY;
    {
      const c = CELL * vs.zoom;
      vs.panX = Math.round(vs.panX / c) * c;
      vs.panY = Math.round(vs.panY / c) * c;
    }
  } else fit(true);
  VC.ov = null;
  VC.tiles = new Map();
  VC.prev = null;
  rebuildAll();
  saveSession(true);
  if (vs.ROLE === 'dm') tvSyncAll();
  ambRefresh();
  const nc = mapScene.objects.filter((o) => o.type === 'caveentry').length,
    nd = mapScene.objects.filter((o) => OPENABLE.has(o.type)).length,
    nw = mapScene.objects.filter((o) => WINDOWS.has(o.type)).length,
    dark = vs.RG.nR - [...V.vis].filter(Boolean).length,
    nb = vs.RG.buildings.length;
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
  return true;
}
vs.saveT = 0;
export function sessObj() {
  return {
    name: V.name,
    libId: vs.libId,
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
    view: { zoom: vs.zoom, panX: vs.panX, panY: vs.panY },
    tokens: V.tokens,
    tpls: V.tpls,
    ...gather('session'), // TM0.6: wind and weather (plug-ins)
    gore: V.gore,
  };
}
export function saveSession(withMap) {
  if (vs.ROLE === 'tv') return;
  vs.changedAt = Date.now(); // TM1.20.0 (C): "Not saved" until the next Save session
  tvPush();
  clearTimeout(vs.saveT);
  vs.saveT = setTimeout(
    () => {
      if (!V.loaded) return;
      try {
        const s = sessObj();
        s.at = Date.now(); // TM1.21.0 (K): the home page's Continue opens the newer of this and the last Save session
        prefs.setItem(VKEY, JSON.stringify(s));
        if (withMap) prefs.setItem(VKEY + '-map', V.raw);
      } catch (e) {}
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
      if (typeof o.sound === 'boolean') vs.SFX_ON = o.sound;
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
    } catch (e) {}
    syncGridUI();
    $('stickyChk').checked = V.sticky;
    $('hideUiChk').checked = V.hideUi;
    $('diagSel').value = V.diag;
    $('animChk').checked = sceneVars.ANIM_ON;
    sndSync();
    if (!skipMap && s && m && openMap(m, s.name, s)) {
      vs.libId = s.libId || null;
      return true;
    }
  } catch (e) {}
  return false;
}
export const saveOpts = () => {
  if (vs.ROLE === 'tv' && !RP) return;
  tvPush();
  try {
    prefs.setItem(
      VKEY + '-opts',
      JSON.stringify({
        sticky: V.sticky,
        hideUi: V.hideUi,
        sound: vs.SFX_ON,
        snd: vs.SND,
        anim: sceneVars.ANIM_ON,
        screens: V.screens,
        diag: V.diag,
        grid: { opacity: sceneVars.gridLook.opacity, width: sceneVars.gridLook.width },
      }),
    );
  } catch (e) {}
};
/* ---------- Grid look: per screen (localStorage), never part of the map file ---------- */
export function syncGridUI() {
  $('gDark').value = sceneVars.gridLook.opacity;
  $('gDarkV').textContent = Math.round(sceneVars.gridLook.opacity * 100) + '%';
  $('gWidth').value = sceneVars.gridLook.width;
  $('gWidthV').textContent = sceneVars.gridLook.width + 'px';
}
vs.gridT = 0;
export function setGridLook(op, w) {
  if (op !== undefined) sceneVars.gridLook.opacity = Math.round(Math.max(0.1, Math.min(1, op)) * 100) / 100;
  if (w !== undefined) sceneVars.gridLook.width = Math.max(0.5, Math.min(5, w));
  syncGridUI();
  if (!mapScene.grid.show) {
    mapScene.grid.show = true;
    syncBtns();
    saveSession();
  }
  clearTimeout(vs.gridT);
  vs.gridT = setTimeout(() => {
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
    gated(f.name, () => openMap(t, f.name) && (vs.libId = null));
  };
  r.onerror = () => toast('Couldn’t read that file.');
  r.readAsText(f);
}
/* ---------- View helpers ---------- */
/* v46: the camera always rests on whole grid cells (minis on a TV stay on their squares) */
vs.snapAnim = 0;
vs.snapZT = 0;
export function snapPan(anim) {
  cancelFrame(vs.snapAnim);
  clearTimeout(vs.snapZT);
  const c = CELL * vs.zoom,
    tx = devPx(Math.round(vs.panX / c) * c), // TM1.0.3: on whole device pixels (viewChanged keeps the camera on them)
    ty = devPx(Math.round(vs.panY / c) * c);
  if (Math.abs(tx - vs.panX) < 0.01 && Math.abs(ty - vs.panY) < 0.01) return;
  if (!anim || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    vs.panX = tx;
    vs.panY = ty;
    viewChanged();
    return;
  }
  const fx = vs.panX,
    fy = vs.panY,
    t0 = performance.now();
  const step = () => {
    const t = Math.min(1, (performance.now() - t0) / 140),
      k = 1 - (1 - t) ** 3;
    vs.panX = fx + (tx - fx) * k;
    vs.panY = fy + (ty - fy) * k;
    if (t >= 1) {
      vs.panX = tx;
      vs.panY = ty;
    }
    viewChanged();
    if (t < 1) vs.snapAnim = nextFrame(step);
    else saveSession();
  };
  vs.snapAnim = nextFrame(step);
}
/* level change: the camera stays put; only if the arrival point is off screen does it move, by whole cells */
export function vKeepInView(p) {
  const c = CELL * vs.zoom,
    cw = view.clientWidth,
    ch = view.clientHeight,
    m = Math.min(c * 1.5, cw / 3, ch / 3),
    sx = vs.panX + p.x * vs.zoom,
    sy = vs.panY + p.y * vs.zoom;
  let dx = 0,
    dy = 0;
  if (sx < m) dx = m - sx;
  else if (sx > cw - m) dx = cw - m - sx;
  if (sy < m) dy = m - sy;
  else if (sy > ch - m) dy = ch - m - sy;
  if (!dx && !dy) return false;
  vs.panX += Math.sign(dx) * Math.ceil(Math.abs(dx) / c) * c;
  vs.panY += Math.sign(dy) * Math.ceil(Math.abs(dy) / c) * c;
  snapPan();
  return true;
}
export function fit(quiet) {
  const W = mapScene.cols * CELL,
    H = mapScene.rows * CELL,
    cw = view.clientWidth,
    ch = view.clientHeight;
  vs.zoom = Math.max(0.02, Math.min(cw / W, ch / H));
  vs.panX = (cw - W * vs.zoom) / 2;
  vs.panY = (ch - H * vs.zoom) / 2;
  {
    const c = CELL * vs.zoom;
    vs.panX = Math.round(vs.panX / c) * c;
    vs.panY = Math.round(vs.panY / c) * c;
  }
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
  const wx = (sx - vs.panX) / vs.zoom,
    wy = (sy - vs.panY) / vs.zoom;
  vs.zoom = z;
  vs.panX = sx - wx * vs.zoom;
  vs.panY = sy - wy * vs.zoom;
  viewChanged();
  saveSession();
  clearTimeout(vs.snapZT);
  vs.snapZT = setTimeout(() => snapPan(true), 260);
}
export const toWorldPt = (e) => {
  const r = view.getBoundingClientRect(),
    sx = e.clientX - r.left,
    sy = e.clientY - r.top;
  return { sx, sy, x: (sx - vs.panX) / vs.zoom, y: (sy - vs.panY) / vs.zoom };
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
      hw = (d.w * o.scale * CELL * (o.len || 1)) / 2 + 8 / vs.zoom,
      hh = Math.max(CELL * 0.38, 14 / vs.zoom);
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
  const pv = V.vis ? V.vis.slice() : null;
  if (V.open.has(i)) V.open.delete(i);
  else V.open.add(i);
  doorSfx(mapScene.objects[i], V.open.has(i));
  refreshState(true);
  if (V.open.has(i)) chestGlints(pv);
  if (!toggleDoor.tip && !STAMPS[mapScene.objects[i].type].shelter) {
    toggleDoor.tip = 1;
    try {
      if (!prefs.getItem('v-rc')) {
        prefs.setItem('v-rc', '1');
        setTimeout(() => toast('Tip: right-click a room to reveal or hide it by hand (stairs, secret doors).'), 1600);
      }
    } catch (e) {}
  }
}
export function toggleRoom(p) {
  const r = regionAt(p.x, p.y);
  if (r < 0) return;
  if (V.vis[r]) {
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
  refreshState(true);
}
export function fogRevealAt(p) {
  if (!mapScene.fogOn) return;
  const n = floodReveal(p);
  if (n) {
    refreshState(false);
  }
}
/* ---------- UI ---------- */
vs.toastT = 0;
export function toast(m, tv) {
  if (vs.ROLE === 'tv' && !tv) return;
  const t = $('toast');
  t.textContent = m;
  t.classList.add('show');
  clearTimeout(vs.toastT);
  vs.toastT = setTimeout(() => t.classList.remove('show'), 3200);
}
export function syncBtns() {
  $('gridBtn').classList.toggle('on', !!mapScene.grid.show);
  $('darkBtn').classList.toggle('on', V.dark);
  $('gridBtn').setAttribute('aria-pressed', !!mapScene.grid.show);
  $('darkBtn').setAttribute('aria-pressed', V.dark);
  const rf = (V.dark || V.roofs === true) && V.roofs !== false;
  $('roofBtn').classList.toggle('on', rf);
  $('roofBtn').setAttribute('aria-pressed', rf);
}
vs.idleT = 0;
export function wake() {
  document.body.classList.remove('idle');
  clearTimeout(vs.idleT);
  if (V.hideUi && V.loaded)
    vs.idleT = setTimeout(() => {
      if (
        $('helpCard').hidden &&
        !$('gridPanel').contains(document.activeElement) &&
        !$('sndPanel').contains(document.activeElement) &&
        !openPanel() &&
        !vs.vTool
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
  $('helpCard').hidden = !on;
  if (on) {
    wake();
    // TM1.0.4: the Controls card's words load the first time it opens (they were most of the table's page)
    const card = $('helpCard');
    const ready = () => $('helpClose') && $('helpClose').focus();
    if (card.firstChild) ready();
    else
      import('../help-text.js').then(({ HELP_HTML }) => {
        if (!card.firstChild) card.innerHTML = HELP_HTML;
        $('helpClose').onclick = () => showHelp(false);
        if (!card.hidden) ready();
      });
  } else view.focus();
}
vs.resetArm = 0;
vs.resetT = 0;
export function askReset() {
  if (!V.loaded) return;
  const now = Date.now(),
    b = $('resetBtn');
  clearTimeout(vs.resetT);
  if (now - vs.resetArm < 2500) {
    vs.resetArm = 0;
    b.classList.remove('armed');
    resetExplore();
    V.lvs = {};
    V.tokens = mapTokens();
    V.tpls = [];
    clearScars();
    goreReset();
    vs.RULER = null;
    refreshState(false);
    toast(
      'All doors and windows closed, traps re-armed, spell marks and blood cleared, roofs back on, unexplored rooms dark again. Monsters back on their prepared spots; place the party again from Tokens.',
    );
  } else {
    vs.resetArm = now;
    b.classList.add('armed');
    wake();
    toast('Press R or click Reset again to close every door and window, put the roofs back and darken the rooms.');
    vs.resetT = setTimeout(() => {
      vs.resetArm = 0;
      b.classList.remove('armed');
    }, 2500);
  }
}
/* map library (shared with the editor) */
vs.libId = null;
export function openLib() {
  library.openDialog({
    current: vs.libId,
    onLocal: () => $('fileIn').click(),
    onDeleted: (id) => {
      if (id === vs.libId) vs.libId = null;
    },
    onOpen: (text, name, id) => gated(name, () => openMap(text, name) && (vs.libId = id)),
  });
}
$('openBtn').onclick = $('startOpen').onclick = () => openLib();
$('editBtn').onclick = goEditor;
$('fileIn').onchange = (e) => {
  readFile(e.target.files[0]);
  e.target.value = '';
};
$('startSample').onclick = () => gated('Sample map', () => openMap(JSON.stringify(buildSample()), 'Sample map'));
// TM1.22.0 (A): opening another map than the campaign's map in progress asks first (the dnd plug-in sets vs.mapGate)
const gated = (name, go) => (vs.mapGate ? vs.mapGate(name, go) : go());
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
  vs.SND = SND_DEF();
  vs.SFX_ON = true;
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
$('dtagChk').checked = vs.DTAG;
$('dtagChk').onchange = (e) => {
  vs.DTAG = e.target.checked;
  try {
    prefs.setItem('dtag', vs.DTAG ? '1' : '0');
  } catch (_) {}
  draw();
};
window.addEventListener('storage', (e) => {
  if (e.key === 'tm1:dtag') {
    vs.DTAG = e.newValue !== '0';
    try {
      $('dtagChk').checked = vs.DTAG;
    } catch (_) {}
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
// the overview already pictures the level on screen (terrain + stamps): the level above reuses it for its open air
export function lvPicSrc() {
  const t = VC.ov;
  if (!t || !t.base || VC.ovLv !== mapScene.cur) return null;
  return { c: t.base, sx: TB, sy: TB, sw: t.cw - 2 * TB, sh: t.ch - 2 * TB };
}
export function lvStartLevel() {
  if (mapScene.objects.some((o) => o.type === 'partystart')) return mapScene.cur;
  for (const n of lvList()) if (n !== mapScene.cur && lvData(n).objects.some((o) => o.type === 'partystart')) return n;
  return 0;
}
export const secretHid = (i) => {
  const o = mapScene.objects[i];
  return !!(o && o.hid && !V.found.has(i));
};
/* v47: stairs can lead up and down: the top half of the stamp goes up, the bottom half goes down */
export const lkOk = (t) => (t !== undefined && t !== mapScene.cur && lvHas(t) ? t : undefined);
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
      h = (Math.max(d.w, d.h) * o.scale * CELL) / 2 + 4 / vs.zoom,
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
    K.thud(0.24, 0.5, 110);
  }
}
export function toggleChest(i) {
  if (V.open.has(i)) V.open.delete(i);
  else V.open.add(i);
  chestSfx(chestOpenNow(i));
  refreshState(true);
}
