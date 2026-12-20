// The DM table and the TV window talking to each other, tools, the party, the token menu, the spell and TV panels.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import { sessionLink } from '../session-link.js';
import { ask, emit, gather } from '../../../plugins/host.js';
import './speed.js'; // load order: this file's code runs after the one before it, as in v63
import { vs } from './vars.js';
import { openTvPage } from '../files.js';
import { RP, RS, forTv, rpTvSend, rsFwd } from '../net-link.js';
import { prefs } from '../prefs.js';
import { currentMap, lvHas, lvLabel, lvSwitch } from '../session.js';
import { $, PICS } from './basics.js';
import { view, viewOpacity } from '../../../viewer/view.js';
import { cbPub, cbRecv, cbRender, cbSync, picSet } from './combat.js';
import './monsters.js'; // load order, as v63 ran
import { computeVisible, shown } from '../../../viewer/roofs.js';
import { buildRegions, V } from '../../../viewer/board.js';
import { draw } from '../../../viewer/frame.js';
import { rebuildAll, refreshFrames, VC, viewChanged } from '../../../viewer/tiles.js';
import { viewRect } from '../../../viewer/view.js';
import { openMap, saveOpts, showGridPanel, wake } from './session.js';
import './speed.js'; // load order, as v63 ran
import { freeSpots, snapTok, tokChanged, tokId } from '../tokens/place.js';
import { szNear } from '../tokens/kinds.js';
import { takeFxw } from '../tokens/effect-hover.js';
import { hideTokMenu, renderTokPanel, renderTplPanel, syncTvUI } from './tv-2.js';
import { reveal, takeScene } from '../tv-scene.js';
import { touchFog } from '../../../engine/level-scene.js';
import { otherVersion } from '../../../net/patch.js';
import { PROTOCOL, validate } from '../../../net/schema.js';
import { mapScene, sceneVars } from '../../../engine/scene/index.js';
import { CELL } from '../../../stamps/art/index.js';
import { PRUL, SPARKS, addPing } from '../screen/marks.js';
import { goreClean } from '../screen/gore.js';
import { resetExplore } from '../screen/explore.js';
import { toast } from '../screen/toast.js';
import { SCARC } from '../screen/scars.js';
import { TV } from '../screen/state.js';
import { startTvLink, tvSend } from '../screen/tv-link.js';
import { followWith, tvBoot, tvFitRect, tvOnTv, tvSize } from '../screen/follow.js';

// the screens that follow this table (the TV, a player's page) put a state on the board in screen/follow.js; these are
// the parts only this page has
followWith({
  open: (raw, name) => openMap(raw, name, null),
  combat: cbRecv,
  fxWords: takeFxw,
  pic(m) {
    if (m.d === null) PICS.delete(m.id);
    else picSet(m.id, m.d);
    cbRender();
  },
  quiet: () => void (vs.SFX_ON = false),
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

// Adapter: the token and spell-area modules reach these through ../session-link.js. Remove in TM1.35.4.
Object.assign(sessionLink, { liveSend, tvPush });
