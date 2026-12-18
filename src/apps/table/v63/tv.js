// The DM table and the TV window talking to each other, tools, the party, the token menu, the spell and TV panels.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import { ask, emit, gather } from '../../../plugins/host.js';
import './speed.js'; // load order: this file's code runs after the one before it, as in v63
import { vs } from './vars.js';
import { openTvPage } from '../files.js';
import { RP, RS, forTv, rpTvSend, rsFwd } from '../net-link.js';
import { prefs } from '../prefs.js';
import { currentMap, lvHas, lvLabel, lvSwitch } from '../session.js';
import { $, PICS, PRUL } from './basics.js';
import { view, viewOpacity } from '../../../viewer/view.js';
import { cbPub, cbRecv, cbRender, cbSync, picSet } from './combat.js';
import { goreClean } from './monsters.js';
import { computeVisible, shown } from '../../../viewer/roofs.js';
import { buildRegions, V } from '../../../viewer/board.js';
import { draw } from '../../../viewer/frame.js';
import { rebuildAll, refreshFrames, VC, viewChanged } from '../../../viewer/tiles.js';
import { viewRect } from '../../../viewer/view.js';
import { openMap, resetExplore, saveOpts, showGridPanel, toast, wake } from './session.js';
import { SPARKS } from './sound.js';
import { addPing } from './speed.js';
import { SCARC } from './tokens-2.js';
import { freeSpots, snapTok, szNear, tokChanged, tokId, TV } from './tokens.js';
import { hideTokMenu, renderTokPanel, renderTplPanel, syncTvUI } from './tv-2.js';
import { takeFxw } from './effect-hover.js';
import { reveal, takeScene } from '../tv-scene.js';

import { touchFog } from '../../../engine/level-scene.js';
import { otherVersion } from '../../../net/patch.js';
import { PROTOCOL, validate } from '../../../net/schema.js';
import { mapScene, sceneVars } from '../../../engine/scene/index.js';
import { CELL } from '../../../stamps/art/index.js';

/* ---------- sync between the DM window and the TV window ---------- */
let midN = 0;
export function tvSend(m) {
  if (RP) return rpTvSend(m);
  // TM0.5: the TV speaks the same message schema as remote players (src/net/schema.js); a message not in it is a bug
  // the whole state never goes out as it is: rsFwd and forTv make each screen's own
  if (m.t !== 'state' && !validate(vs.ROLE === 'dm' ? 'down' : 'up', m)) {
    console.error('Table message not in the schema:', m && m.t);
    return;
  }
  m.src = vs.ROLE;
  if (vs.ROLE === 'dm' && RS && RS.on)
    try {
      rsFwd(m);
    } catch (e) {
      console.error(e);
    }
  // TM1.0.6: a counter keeps ids unique when tests pin Math.random; the Math.random call stays so the random sequence
  // (and the effects compared with v63) is unchanged
  const mid = Math.random().toString(36).slice(2) + Date.now().toString(36) + '.' + (++midN).toString(36);
  if (vs.ROLE === 'dm') m = forTv(m);
  if (!m) return;
  m.mid = mid;
  try {
    if (TV.bc) TV.bc.postMessage(m);
  } catch (e) {}
  // the TV window this page opened (about:blank inherits our origin) / the DM window that opened us; TV→DM messages carry no map data
  try {
    if (vs.ROLE === 'dm' && TV.win && !TV.win.closed) TV.win.postMessage({ tme32: 1, m }, '*');
    else if (vs.ROLE === 'tv' && window.opener && !window.opener.closed)
      window.opener.postMessage(
        {
          tme32: 1,
          m: m.t === 'hello' || m.t === 'size' || m.t === 'bye' ? m : { t: 'noop', src: vs.ROLE, mid: m.mid },
        },
        '*',
      );
  } catch (e) {}
}
export function tvRecv(m) {
  if (!m || typeof m !== 'object' || m.src === vs.ROLE || !m.mid || TV.seen.has(m.mid)) return;
  if (!validate(vs.ROLE === 'tv' ? 'down' : 'up', m)) return; // TM0.5: only messages the schema knows, checked
  TV.seen.add(m.mid);
  if (TV.seen.size > 400) TV.seen = new Set([m.mid]);
  try {
    if (vs.ROLE === 'tv') tvOnTv(m);
    else tvOnDm(m);
  } catch (e) {
    console.error(e);
  }
}
if (!RP)
  try {
    TV.bc = new BroadcastChannel('tm1-table');
    TV.bc.onmessage = (e) => tvRecv(e.data);
  } catch (e) {
    TV.bc = null;
  }
window.addEventListener('message', (e) => {
  if (!e.source || (e.source !== TV.win && e.source !== window.opener)) return;
  const d = e.data;
  if (d && d.tme32) tvRecv(d.m);
});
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
  if (vs.ROLE !== 'dm') return;
  if (!V.loaded) {
    tvSend({ t: 'nomap' });
    return;
  }
  tvSend({ t: 'map', id: TV.mapId, raw: V.raw, name: V.name });
  tvPushNow();
  tvView(true);
  liveSend();
}
vs.tvPushT = 0;
export function tvPush() {
  if (vs.ROLE !== 'dm') return;
  clearTimeout(vs.tvPushT);
  vs.tvPushT = setTimeout(tvPushNow, 25);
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
    ...gather('tvPack'), // TM0.6: wind and weather (plug-ins)
    cb: cbPub(),
    gore: V.gore,
  };
}
export function tvPushNow() {
  clearTimeout(vs.tvPushT);
  if (vs.ROLE === 'dm' && V.loaded) cbSync();
  if (vs.ROLE === 'dm' && V.loaded) tvSend({ t: 'state', s: tvSnap() });
}
vs.tvViewT = 0;
vs.tvViewAt = 0;
export function tvView(force) {
  if (vs.ROLE !== 'dm' || !V.loaded || (V.lockTv && !force)) return;
  const go = () => {
    vs.tvViewAt = performance.now();
    TV.view = viewRect();
    tvSend({ t: 'view', r: TV.view });
  };
  clearTimeout(vs.tvViewT);
  if (force || performance.now() - vs.tvViewAt > 45) go();
  else vs.tvViewT = setTimeout(go, 45);
}
vs.liveT = 0;
vs.liveAt = 0;
export function liveSend() {
  if (vs.ROLE !== 'dm') return;
  const go = () => {
    vs.liveAt = performance.now();
    tvSend({ t: 'live', ruler: vs.RULER, drag: vs.DRAG, tpl: vs.TPLP, fxd: vs.FXD });
  };
  clearTimeout(vs.liveT);
  if (performance.now() - vs.liveAt > 35) go();
  else vs.liveT = setTimeout(go, 35);
}
// TV side
export const tvSize = () => ({ w: view.clientWidth, h: view.clientHeight });
const showFound = (shown) => reveal(shown, currentMap().levels.get(mapScene.cur));
const tvHello = () => tvSend({ t: 'hello', v: PROTOCOL, size: tvSize() });
export function tvOnTv(m) {
  TV.linked = true;
  if (!RP && otherVersion(m)) {
    $('tvCard').hidden = false;
    $('tvMsg').textContent = 'The DM window is another version. Reload this page (F5).';
    return;
  }
  if (m.t === 'snap' || m.t === 'patch') {
    const s = takeScene(m);
    if (!s) return tvHello();
    m = { t: 'state', s };
  }
  if (m.t === 'pic') {
    if (m.d === null) PICS.delete(m.id);
    else picSet(m.id, m.d);
    cbRender();
    draw();
  } else if (m.t === 'prul') {
    if (m.pts) PRUL.set(m.k, { pts: m.pts, lv: m.lv });
    else PRUL.delete(m.k);
    draw();
  } else if (m.t === 'map') {
    if (m.id !== TV.mapId || !V.loaded) {
      TV.mapId = m.id;
      TV.sig = '';
      TV.openSig = '';
      tvOpenMap(m.raw, m.name);
    }
  } else if (m.t === 'fx' && m.kind === 'fin') {
    // TM1.22.0 (E): the finisher (the hit that kills the last enemy) also plays on the in-person TV, which plays no
    // other attacks; the animation code is fetched the first time one comes
    if (V.loaded) import('../../../plugins/play/index.js').then((p) => p.finTv(m));
  } else if (ask('tvMessage', m)) {
    // TM0.6: a plug-in's own message (wind, wx, wxf, wl)
  } else if (m.t === 'state') {
    if (!V.loaded || m.s.id !== TV.mapId) return tvHello();
    tvApply(m.s);
  } else if (m.t === 'view') {
    TV.view = m.r;
    if (V.loaded && !vs.tvGoing) tvFitRect(m.r);
  } else if (m.t === 'center') {
    if (TV.view) {
      TV.view = { ...TV.view, x: m.x - TV.view.w / 2, y: m.y - TV.view.h / 2 };
      if (V.loaded) tvFitRect(TV.view);
    }
  } else if (m.t === 'live') {
    vs.LIVE = m;
    draw();
  } else if (m.t === 'spark') {
    if (V.loaded) {
      SPARKS.push({
        x: m.x,
        y: m.y,
        r: m.r,
        seed: m.seed,
        t0: m.dl ? performance.now() + m.dl : null, // TM0.4.1: a sparkle's clock starts when it is first drawn
        small: m.small,
      });
      draw();
    }
  } else if (m.t === 'trap') {
    if (m.o && V.loaded && !vs.tvGoing) showFound([[m.i, m.o]]);
    if (V.loaded && mapScene.objects[m.i] && !V.anims.some((a) => a.i === m.i)) {
      V.seed.set(m.i, m.seed);
      V.anims.push({ i: m.i, t0: performance.now(), seed: m.seed, done: false });
      draw();
    }
  } else if (m.t === 'ping') {
    if (V.loaded) addPing(m.x, m.y, m.c); // TM1.25.2 (F19): in the pinger's colour
  } else if (m.t === 'nomap') {
    if (!V.loaded) {
      $('tvCard').hidden = false;
      $('tvMsg').textContent = 'The DM window is open but has no map yet. Open a map there and it appears here.';
    }
  } else if (m.t === 'dmhello') tvHello();
}
export function tvOpenMap(raw, name) {
  if (!openMap(raw, name, null)) return;
  $('tvCard').hidden = true;
  if (TV.view) tvFitRect(TV.view);
}
export function tvFitRect(r) {
  if (!r || !r.w || !r.h) return;
  const cw = view.clientWidth,
    ch = view.clientHeight;
  vs.zoom = Math.max(0.02, Math.min(cw / r.w, ch / r.h));
  vs.panX = cw / 2 - (r.x + r.w / 2) * vs.zoom;
  vs.panY = ch / 2 - (r.y + r.h / 2) * vs.zoom;
  {
    const c = CELL * vs.zoom;
    vs.panX = Math.round(vs.panX / c) * c;
    vs.panY = Math.round(vs.panY / c) * c;
  }
  viewChanged();
}
export function tvPut(S) {
  V.found = new Set(S.found || []);
  V.open = new Set(S.open || []);
  V.sprung = new Set(S.sprung || []);
  V.seed = new Map(S.seeds || []);
  V.entered = new Set(S.entered || []);
  V.seen = new Set(S.seen || []);
  V.manual = new Set(S.manual || []);
  if (Array.isArray(S.fog)) {
    sceneVars.fogRev = new Set(S.fog);
    touchFog();
  }
  V.dark = !!S.dark;
}
vs.tvGoing = false;
export function tvApply(S) {
  if (vs.tvGoing) {
    TV.pend = S;
    return;
  }
  cbRecv(S.cb || null);
  takeFxw(S.fxw); // TM1.15.0: words for effects this screen has no slot for
  V.tokens = Array.isArray(S.tokens) ? S.tokens : [];
  V.tpls = Array.isArray(S.tpls) ? S.tpls : [];
  {
    const ns = Array.isArray(S.scars) ? S.scars : [],
      ids = new Set(ns.map((x) => x.id));
    for (const k of [...SCARC.keys()]) if (!ids.has(k)) SCARC.delete(k);
    V.scars = ns;
  }
  V.gore = goreClean(S.gore);
  V.sticky = !!S.sticky;
  sceneVars.ANIM_ON = S.anim !== false;
  emit('tvApply', S); // TM0.6: wind and weather (plug-ins)
  if (S.diag) V.diag = S.diag;
  if (S.lvl !== mapScene.cur && lvHas(S.lvl)) {
    tvLevel(S);
    return;
  }
  const found = showFound(S.shown); // a secret door was drawn as part of its wall: the still picture is made again too
  if (found) buildRegions();
  const grid = !!S.grid !== !!mapScene.grid.show,
    look = !!S.look && (S.look.opacity !== sceneVars.gridLook.opacity || S.look.width !== sceneVars.gridLook.width);
  if (look) {
    sceneVars.gridLook.opacity = S.look.opacity;
    sceneVars.gridLook.width = S.look.width;
  }
  if (grid) mapScene.grid.show = !!S.grid;
  const sig = JSON.stringify([S.open, S.found, S.sprung, S.manual, S.seen, S.entered, S.fog, S.dark]),
    os = JSON.stringify(S.open);
  if (sig !== TV.sig) {
    const fade = !!TV.sig && os !== TV.openSig;
    TV.sig = sig;
    TV.openSig = os;
    const was = shown();
    tvPut(S);
    computeVisible();
    if (VC.ov) {
      if (grid || look || found) rebuildAll();
      else refreshFrames(fade, was);
    }
  } else if ((grid || look) && VC.ov) rebuildAll();
  draw();
}
export async function tvLevel(S) {
  vs.tvGoing = true;
  const rm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  viewOpacity('0');
  await new Promise((r) => setTimeout(r, rm ? 0 : 200));
  try {
    lvSwitch(S.lvl);
    showFound(S.shown);
    V.fogStart = [...sceneVars.fogRev];
    buildRegions();
    resetExplore();
    tvPut(S);
    TV.sig = JSON.stringify([S.open, S.found, S.sprung, S.manual, S.seen, S.entered, S.fog, S.dark]);
    TV.openSig = JSON.stringify(S.open);
    computeVisible();
    VC.ov = null;
    VC.tiles = new Map();
    VC.prev = null;
    if (TV.view) tvFitRect(TV.view);
    draw();
    toast(lvLabel(S.lvl), true);
    await rebuildAll();
  } catch (e) {
    console.error(e);
  } finally {
    viewOpacity('1');
    vs.tvGoing = false;
  }
  if (TV.pend) {
    const p = TV.pend;
    TV.pend = null;
    tvApply(p);
  }
}
export function tvBoot() {
  document.body.classList.add('tv');
  document.title = 'Players’ screen · Tabletop Map Viewer';
  vs.SFX_ON = false;
  emit('soundStop');
  $('startCard').hidden = true;
  if (!V.loaded) {
    $('tvCard').hidden = false;
    $('tvMsg').textContent = 'Waiting for the DM window… Open a map there and it appears here.';
  }
  tvHello();
  clearInterval(TV.hiT);
  TV.hiT = setInterval(() => {
    if (vs.ROLE === 'tv' && !V.loaded) tvHello();
  }, 2000);
}
export function becomeTv() {
  closePanels();
  hideTokMenu();
  setTool(null);
  vs.ROLE = 'tv';
  V.loaded = false;
  TV.mapId = '';
  VC.ov = null;
  VC.tiles = new Map();
  $('mapName').hidden = true;
  tvBoot();
  draw();
}
window.addEventListener('pagehide', () => {
  if (vs.ROLE === 'tv') tvSend({ t: 'bye' });
});
export function openTvWindow() {
  if (TV.win && !TV.win.closed) {
    try {
      TV.win.focus();
    } catch (e) {}
    tvSyncAll();
    return;
  }
  let w = null;
  try {
    w = window.open('', 'tm1-tv', 'width=1280,height=720');
  } catch (e) {}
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
    } catch (_) {}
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
/* ---------- tools ---------- */
export const TOOL_HINT = {
  ruler:
    'Ruler · drag to measure, or click square by square (click the last square again to finish) · right-click clears · Esc stops',
  tpl: 'Spell areas · click to place, drag to aim (Shift snaps to 45°) · hover marks to see a spell’s outline · right-click to remove it · Esc stops',
  ping: 'Ping · click a spot to flash it on the players’ screen · ping twice to move the view there · Esc stops',
  place: 'Click the map where the tokens should go · Esc cancels',
};
export function setTool(t) {
  if (vs.vTool === 'ruler' && t !== 'ruler') vs.RULER = null;
  if (t !== 'tpl') {
    vs.TPLP = null;
    vs.TPLHOV = null;
  }
  if (t !== 'place') vs.PLACE = null;
  vs.vTool = t;
  for (const [id, k] of [
    ['rulerBtn', 'ruler'],
    ['tplBtn', 'tpl'],
    ['pingBtn', 'ping'],
  ]) {
    const b = $(id);
    if (b) {
      b.classList.toggle('on', vs.vTool === k);
      b.setAttribute('aria-pressed', vs.vTool === k);
    }
  }
  $('toolPill').hidden = !vs.vTool;
  $('toolPill').textContent = vs.vTool ? TOOL_HINT[vs.vTool] : '';
  view.classList.toggle('tool', !!vs.vTool);
  if (t === 'tpl') {
    showPanel('tplPanel');
  } else if (!$('tplPanel').hidden) $('tplPanel').hidden = true;
  vs.hoverDoor = -1;
  vs.hoverTrap = -1;
  vs.hoverLink = -1;
  vs.hoverChest = -1;
  vs.hoverHid = -1;
  vs.hoverTok = null;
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
/* ---------- party (saved on this computer; also as a file) ---------- */
export const PKEY = 'party';
vs.PARTY = { name: 'My party', members: [] };
try {
  const p = JSON.parse(prefs.getItem(PKEY) || 'null');
  if (p && Array.isArray(p.members))
    vs.PARTY = {
      name: String(p.name || 'My party'),
      members: p.members
        .filter((m) => m && m.nm)
        .map((m) => ({
          id: m.id || tokId(),
          nm: String(m.nm).slice(0, 32),
          col: m.col || '#3f8f4f',
          sz: szNear(+m.sz || 1),
        })),
    };
} catch (e) {}
export const saveParty = () => {
  if (vs.ROLE === 'tv') return;
  try {
    prefs.setItem(PKEY, JSON.stringify(vs.PARTY));
  } catch (e) {}
};
export async function saveFileOut(name, text) {
  try {
    if (window.claude && typeof window.claude.use === 'function') {
      if (!saveFileOut.dl) saveFileOut.dl = await window.claude.use('downloads');
      await saveFileOut.dl.save({ filename: name, data: text });
      toast('Saved ' + name);
      return;
    }
  } catch (err) {
    const code = err && err.code;
    if (code === 'declined') {
      toast('Save cancelled');
      return;
    }
  }
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 1000);
    toast('Saved ' + name);
  } catch (e) {
    toast('Couldn’t save the file here.');
  }
}
export function loadPartyText(text) {
  let d;
  try {
    d = JSON.parse(text);
  } catch (e) {
    toast('That file isn’t a party file.');
    return;
  }
  if (!d || d.tme !== 'party' || !Array.isArray(d.members)) {
    toast('That file isn’t a party file saved from the viewer.');
    return;
  }
  vs.PARTY = {
    name: String(d.name || 'Party').slice(0, 40),
    members: d.members
      .filter((m) => m && m.nm)
      .slice(0, 20)
      .map((m) => ({
        id: tokId(),
        nm: String(m.nm).slice(0, 32),
        col: /^#[0-9a-f]{6}$/i.test(m.col) ? m.col : '#3f8f4f',
        sz: szNear(+m.sz || 1),
      })),
  };
  saveParty();
  renderTokPanel();
  toast('Party loaded: ' + vs.PARTY.name + ' (' + vs.PARTY.members.length + ')');
}
export function partyTok(m) {
  return V.tokens.find((t) => t.pid === m.id);
}
export function startPlace(list, label) {
  vs.PLACE = { list, label };
  setTool('place');
  $('toolPill').textContent = 'Click the map where ' + label + ' should go · Esc cancels';
}
export function placeAt(p) {
  if (!vs.PLACE) return;
  const L = vs.PLACE.list,
    moving = new Set(L.map((x) => x.pid && V.tokens.find((t) => t.pid === x.pid)).filter(Boolean)),
    sp = freeSpots(p.x, p.y, L.length, moving);
  L.forEach((d, j) => {
    let t = d.pid ? V.tokens.find((q) => q.pid === d.pid) : null;
    if (!t) {
      t = {
        id: tokId(),
        k: d.k,
        nm: d.nm,
        sz: d.sz,
        col: d.col || null,
        cond: [],
        hide: !!d.hide,
        lv: mapScene.cur,
        x: 0,
        y: 0,
        ...(d.pid ? { pid: d.pid } : {}),
        ...(d.hp > 0 ? { hpMax: d.hp, hp: d.hp } : {}),
      };
      if (d.mon) t.mon = d.mon;
      if (d.ch) Object.assign(t, { ch: d.ch, npc: 1 }); // TM1.17.0 (D): an NPC from Add NPC, with its own sheet
      V.tokens.push(t);
    }
    t.lv = mapScene.cur;
    const [x, y] = snapTok(sp[j][0], sp[j][1], t.sz);
    t.x = x;
    t.y = y;
  });
  const lab = vs.PLACE.label;
  setTool(null);
  tokChanged();
  if (!$('tokPanel').hidden) renderTokPanel();
  toast(lab.charAt(0).toUpperCase() + lab.slice(1) + ' placed. Drag to move; right-click for conditions.');
}
export function placeParty() {
  const M = vs.PARTY.members;
  if (!M.length) {
    toast('Add your party members first.');
    return;
  }
  const st = mapScene.objects.find((o) => o.type === 'partystart');
  const list = M.map((m) => ({ k: 'p', nm: m.nm, sz: m.sz, col: m.col, pid: m.id }));
  if (st) {
    vs.PLACE = { list, label: 'the party' };
    placeAt({ x: st.x, y: st.y });
  } else startPlace(list, 'the party');
}
// "Goblin" ×3 → Goblin 1, Goblin 2, Goblin 3 (continuing after any goblins already on the map)
export function numbered(base, n) {
  const re = new RegExp('^' + base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?: (\\d+))?$'),
    same = V.tokens.filter((t) => re.test(t.nm));
  if (n === 1 && !same.length) return [base];
  let max = 0;
  same.forEach((t) => {
    const m = t.nm.match(re);
    if (m[1]) max = Math.max(max, +m[1]);
    else {
      t.nm = base + ' 1';
      max = Math.max(max, 1);
    }
  });
  return Array.from({ length: n }, (_, j) => base + ' ' + (max + j + 1));
}
