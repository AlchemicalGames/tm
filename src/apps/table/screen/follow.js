// A screen that follows the DM table: the in-person TV, a remote player's page, and a DM window made into the TV. It
// opens the map it is sent, puts each state on the board (doors, fog, found things, spell areas, marks), switches level
// when the table does, and shows the part of the map the DM chose. What only some of these screens do with a state
// (the initiative bar, token pictures, effect words, sound) comes in through followWith().
import { ask, emit } from '../../../plugins/host.js';
import { touchFog } from '../../../engine/level-scene.js';
import { mapScene, sceneVars } from '../../../engine/scene/index.js';
import { otherVersion } from '../../../net/patch.js';
import { PROTOCOL } from '../../../net/schema.js';
import { CELL } from '../../../stamps/art/index.js';
import { buildRegions, V } from '../../../viewer/board.js';
import { draw } from '../../../viewer/frame.js';
import { computeVisible, shown } from '../../../viewer/roofs.js';
import { rebuildAll, refreshFrames, VC, viewChanged } from '../../../viewer/tiles.js';
import { $, cam, view, viewOpacity } from '../../../viewer/view.js';
import { RP } from '../net-link.js';
import { currentMap, lvHas, lvLabel, lvSwitch } from '../session.js';
import { reveal, takeScene } from '../tv-scene.js';
import { resetExplore } from './explore.js';
import { goreClean } from './gore.js';
import { addPing, PRUL, SPARKS } from './marks.js';
import { SCARC } from './scars.js';
import { scr, TV } from './state.js';
import { toast } from './toast.js';
import { tvSend } from './tv-link.js';

const nothing = () => {};
const parts = { open: () => false, combat: nothing, fxWords: nothing, pic: nothing, quiet: nothing };
let going = false; // switching level: states wait (TV.pend)

/**
 * What this page does besides: open(raw, name) opens a map (true if it did); combat(cb) the initiative queue;
 * fxWords(fxw) words for book effects; pic(m) a token picture came or went; quiet() no sound on this screen.
 */
export function followWith(given) {
  Object.assign(parts, given);
}

/** The TV window was resized: tell the DM table, and show the same part of the map. True if it was refitted. */
export function tvResized() {
  tvSend({ t: 'size', size: tvSize() });
  if (V.loaded && TV.view) {
    tvFitRect(TV.view);
    return true;
  }
  return false;
}
export const tvSize = () => ({ w: view.clientWidth, h: view.clientHeight });
const showFound = (found) => reveal(found, currentMap().levels.get(mapScene.cur));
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
    parts.pic(m);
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
    // the finisher (the hit that kills the last enemy) also plays on the in-person TV, which plays no
    // other attacks; the animation code is fetched the first time one comes
    if (V.loaded) import('../../../plugins/play/index.js').then((p) => p.finTv(m));
  } else if (!RP && (m.t === 'say' || m.t === 'emote')) {
    if (V.loaded) import('../../../plugins/play/index.js').then((p) => p.talkTv(m));
  } else if (ask('tvMessage', m)) {
    // a plug-in's own message (wind, wx, wxf, wl)
  } else if (m.t === 'state') {
    if (!V.loaded || m.s.id !== TV.mapId) return tvHello();
    tvApply(m.s);
  } else if (m.t === 'view') {
    TV.view = m.r;
    if (V.loaded && !going) tvFitRect(m.r);
  } else if (m.t === 'center') {
    if (TV.view) {
      TV.view = { ...TV.view, x: m.x - TV.view.w / 2, y: m.y - TV.view.h / 2 };
      if (V.loaded) tvFitRect(TV.view);
    }
  } else if (m.t === 'live') {
    scr.LIVE = m;
    draw();
  } else if (m.t === 'spark') {
    if (V.loaded) {
      SPARKS.push({
        x: m.x,
        y: m.y,
        r: m.r,
        seed: m.seed,
        t0: m.dl ? performance.now() + m.dl : null, // a sparkle's clock starts when it is first drawn
        small: m.small,
      });
      draw();
    }
  } else if (m.t === 'trap') {
    if (m.o && V.loaded && !going) showFound([[m.i, m.o]]);
    if (V.loaded && mapScene.objects[m.i] && !V.anims.some((a) => a.i === m.i)) {
      V.seed.set(m.i, m.seed);
      V.anims.push({ i: m.i, t0: performance.now(), seed: m.seed, done: false });
      draw();
    }
  } else if (m.t === 'ping') {
    if (V.loaded) addPing(m.x, m.y, m.c); // in the pinger's colour
  } else if (m.t === 'nomap') {
    if (!V.loaded) {
      $('tvCard').hidden = false;
      $('tvMsg').textContent = 'The DM window is open but has no map yet. Open a map there and it appears here.';
    }
  } else if (m.t === 'dmhello') tvHello();
}
export function tvOpenMap(raw, name) {
  if (!parts.open(raw, name)) return;
  $('tvCard').hidden = true;
  if (TV.view) tvFitRect(TV.view);
}
export function tvFitRect(r) {
  if (!r || !r.w || !r.h) return;
  const cw = view.clientWidth,
    ch = view.clientHeight;
  cam.zoom = Math.max(0.02, Math.min(cw / r.w, ch / r.h));
  cam.panX = cw / 2 - (r.x + r.w / 2) * cam.zoom;
  cam.panY = ch / 2 - (r.y + r.h / 2) * cam.zoom;
  {
    const c = CELL * cam.zoom;
    cam.panX = Math.round(cam.panX / c) * c;
    cam.panY = Math.round(cam.panY / c) * c;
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
export function tvApply(S) {
  if (going) {
    TV.pend = S;
    return;
  }
  parts.combat(S.cb || null);
  parts.fxWords(S.fxw); // words for effects this screen has no slot for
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
  emit('tvApply', S); // wind and weather (plug-ins)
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
  going = true;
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
    going = false;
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
  parts.quiet();
  emit('soundStop');
  $('startCard').hidden = true;
  if (!V.loaded) {
    $('tvCard').hidden = false;
    $('tvMsg').textContent = 'Waiting for the DM window… Open a map there and it appears here.';
  }
  tvHello();
  clearInterval(TV.hiT);
  TV.hiT = setInterval(() => {
    if (scr.ROLE === 'tv' && !V.loaded) tvHello();
  }, 2000);
}
