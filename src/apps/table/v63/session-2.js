// Opening a map, the session in this browser, the grid look, the camera, doors and rooms, toolbar, levels and their tags.
//
// Moved from the frozen v63 viewer (the code is v63's own, reformatted; see tm1/tm0.4-notes.md "How the viewer was moved").
// It draws and runs the level on the board (mapScene); the map itself is opened and its levels switched in ../session.js.
import { emit } from '../../../plugins/host.js';
import './session.js'; // load order: this file's code runs after the one before it, as in v63
import { vs } from './vars.js';
import { lkDn, lkHas, lkUp } from '../../shared/links.js';
import { cancelFrame } from '../../../viewer/frame.js';
import { lvData, lvHas, lvLabel, lvList, lvName, lvNum, lvPartner, lvSwitch } from '../session.js';
import { $ } from './basics.js';
import { keepOpen, OPENABLE, WINDOWS } from '../../../viewer/board.js';
import { view, viewOpacity } from '../../../viewer/view.js';
import { pbFor } from './game.js';
import { goreMove } from './monsters-2.js';
import { computeVisible, doorShown, roofAt } from '../../../viewer/roofs.js';
import { millPeek, setPeek } from '../../../viewer/tiles.js';
import { buildRegions, regionAt, V } from '../../../viewer/board.js';
import { draw } from '../../../viewer/frame.js';
import { busy, doorObj, rebuildAll, refreshState, VC, viewChanged } from '../../../viewer/tiles.js';
import { chestAt, doorAt, fogRevealAt, linkTarget, lkOk, resetExplore, saveSession, setZoom, showGridPanel, snapPan, toast, toggleChest, toggleDoor, toggleRoom, toWorldPt, vKeepInView, wake } from './session.js';
import { secretHid } from '../../../viewer/board.js';
import { ambRefresh, hidAt, showSndPanel } from './sound-2.js';
import { blindSecretAt, revealSecret, springTrap, toggleHid, trapAt } from './sound-3.js';
import { sparkleAt, travelSfx } from './sound.js';
import { doPing } from './speed.js';
import { removeScar, scarAt, scarHover, tplDown, tplMove, tplPick, tplUp } from './tokens-2.js';
import { fxDrop, fxGrab, fxMovAt, fxMoveTo, fxSnap } from './tokens-3.js';
import { clearRuler, dmOn, rulerDown, rulerMove, rulerUp, snapTok, tokAt, tokChanged, tokFollow, TV } from './tokens.js';
import { hideTokMenu, renderTplPanel, showTokMenu } from './tv-2.js';
import { liveSend, placeAt, setTool, tvFitRect, tvSend, tvSize } from './tv.js';

import { touchFog } from '../../../engine/level-scene.js';
import { drawObj, isLink, isSolidCell, isTrap, mapScene, sceneVars } from '../../../engine/scene/index.js';
import { CELL, STAMPS, TAU } from '../../../stamps/art/index.js';

export function linkAt(p) {
  let best = -1,
    bd = 1e9;
  mapScene.objects.forEach((o, i) => {
    if (!isLink(o) || linkTarget(o) === undefined) return;
    if (secretHid(i) && !dmOn()) return;
    if (V.dark && !dmOn()) {
      const r = regionAt(o.x, o.y);
      if (r >= 0 && !(V.vis && V.vis[r])) return;
    }
    const d = STAMPS[o.type],
      h = (Math.max(d.w, d.h) * o.scale * CELL) / 2 + 6 / vs.zoom,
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
/* v57: door & window icons. A small blue square with a door or window drawn in it, the same size as the stair tags, on every
   closed door and window the players can see (one side lit or known, not under fog). Gone while it's open, back when it's shut.
   Secret doors get none until found; the hovered door shows its click badge instead. Gear → Options → Door & window icons. */
export function doorTagSeen(o, i) {
  if (!doorShown(i)) return false;
  if (!mapScene.fogOn || dmOn()) return true;
  const a = (o.rot * Math.PI) / 180,
    nx = -Math.sin(a) * CELL * 0.5,
    ny = Math.cos(a) * CELL * 0.5;
  for (const sg of [1, -1]) {
    const x = Math.floor((o.x + nx * sg) / CELL),
      y = Math.floor((o.y + ny * sg) / CELL);
    if (sceneVars.fogRev.has(x + ',' + y)) return true;
  }
  return false;
}
export const DTAG_DOOR = 15;
export const DTAG_WIN = 28;
// v57.1: on-screen px per grid square: below DTAG_DOOR no icons, doors from DTAG_DOOR, windows too from DTAG_WIN
export function vDoorTags(g, k) {
  if (!vs.DTAG || !V.loaded) return;
  const cs = vs.zoom * CELL;
  if (cs < DTAG_DOOR) return;
  const winOK = cs >= DTAG_WIN;
  const S = Math.round(Math.max(16, Math.min(32, cs * 0.46))),
    cw = view.clientWidth,
    ch = view.clientHeight,
    INK = '#f4f8ff';
  let on = false;
  mapScene.objects.forEach((o, i) => {
    const win = WINDOWS.has(o.type);
    if (win ? !winOK : !OPENABLE.has(o.type)) return;
    if (V.open.has(i) || secretHid(i) || i === vs.hoverDoor || !doorTagSeen(o, i)) return;
    const cx = vs.panX + o.x * vs.zoom,
      cy = vs.panY + o.y * vs.zoom,
      bx = cx - S / 2,
      by = cy - S / 2;
    if (bx + S < 0 || by + S < 0 || bx > cw || by > ch) return;
    if (!on) {
      on = true;
      g.save();
      g.setTransform(k, 0, 0, k, 0, 0);
      g.lineJoin = 'round';
      g.lineCap = 'round';
    }
    g.fillStyle = 'rgba(36,96,200,.93)';
    g.strokeStyle = '#b9d3ff';
    g.lineWidth = Math.max(1.4, S * 0.07);
    g.beginPath();
    g.roundRect(bx, by, S, S, S * 0.3);
    g.fill();
    g.stroke();
    g.strokeStyle = INK;
    g.fillStyle = INK;
    g.lineWidth = Math.max(1.6, S * 0.09);
    if (win) {
      const w = S * 0.27;
      g.beginPath();
      g.rect(cx - w, cy - w, w * 2, w * 2);
      g.moveTo(cx, cy - w);
      g.lineTo(cx, cy + w);
      g.moveTo(cx - w, cy);
      g.lineTo(cx + w, cy);
      g.stroke();
    } else {
      const w = S * 0.2,
        t = cy - S * 0.3,
        b = cy + S * 0.3;
      g.beginPath();
      g.moveTo(cx - w, b);
      g.lineTo(cx - w, t + w);
      g.arc(cx, t + w, w, Math.PI, 0);
      g.lineTo(cx + w, b);
      g.stroke();
      g.beginPath();
      g.moveTo(cx - w * 1.6, b);
      g.lineTo(cx + w * 1.6, b);
      g.stroke();
      g.beginPath();
      g.arc(cx + w * 0.45, cy + S * 0.06, Math.max(1.2, S * 0.045), 0, TAU);
      g.fill();
    }
  });
  if (on) g.restore();
}
/* v29: always-on level tags (▲+1 / ▼−1) on connectors players can see, so they know where they can go up or down. */
export function linkShown(o) {
  const x = Math.floor(o.x / CELL),
    y = Math.floor(o.y / CELL);
  if (mapScene.fogOn && !dmOn() && !sceneVars.fogRev.has(x + ',' + y)) return false;
  if (isSolidCell(x, y)) return false;
  if (V.dark && !dmOn() && vs.RG) {
    const r = regionAt(o.x, o.y);
    if (r >= 0 && !(V.vis && V.vis[r])) return false;
  }
  return true;
}
export function vLinkTags(g, k) {
  if (!mapScene.objects.some(isLink)) return;
  const cs = vs.zoom * CELL;
  if (cs < 7) return;
  const S = Math.round(Math.max(16, Math.min(32, cs * 0.46))),
    cw = view.clientWidth,
    ch = view.clientHeight,
    GR = '#62656c',
    UP = '#9fd27a',
    DN = '#e6b45a';
  g.save();
  g.setTransform(k, 0, 0, k, 0, 0);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const arrow = (ax, ay, up, col) => {
    const a = S * 0.24;
    g.strokeStyle = col;
    g.lineWidth = Math.max(2.2, S * 0.13);
    g.beginPath();
    if (up) {
      g.moveTo(ax - a, ay + a * 0.5);
      g.lineTo(ax, ay - a * 0.5);
      g.lineTo(ax + a, ay + a * 0.5);
    } else {
      g.moveTo(ax - a, ay - a * 0.5);
      g.lineTo(ax, ay + a * 0.5);
      g.lineTo(ax + a, ay - a * 0.5);
    }
    g.stroke();
  };
  mapScene.objects.forEach((o, i) => {
    if (!isLink(o) || secretHid(i) || !linkShown(o)) return;
    const u = lkOk(lkUp(o)),
      dn = lkOk(lkDn(o));
    if (u === undefined && dn === undefined) return;
    const two = u !== undefined && dn !== undefined,
      hov = i === vs.hoverLink;
    if (hov && !two) return;
    const d = STAMPS[o.type],
      sx = vs.panX + o.x * vs.zoom,
      sy = vs.panY + o.y * vs.zoom,
      hw = d.w * o.scale * cs * 0.5,
      hh = d.h * o.scale * cs * 0.5,
      H = two ? S * 1.7 : S;
    const bx = sx + hw - S * 0.6,
      by = sy - hh - S * 0.45;
    if (bx + S < 0 || by + H < 0 || bx > cw || by > ch) return;
    g.fillStyle = 'rgba(22,24,30,.9)';
    g.strokeStyle = two ? '#c99a4b' : u !== undefined ? UP : DN;
    g.lineWidth = Math.max(1.4, S * 0.07);
    g.beginPath();
    g.roundRect(bx, by, S, H, S * 0.3);
    g.fill();
    g.stroke();
    if (!two) {
      arrow(bx + S / 2, by + S / 2, u !== undefined, u !== undefined ? UP : DN);
      return;
    }
    const act = hov ? vs.hoverLinkT : undefined;
    arrow(bx + S / 2, by + S * 0.5, true, act !== undefined && act !== u ? GR : UP);
    arrow(bx + S / 2, by + H - S * 0.5, false, act !== undefined && act !== dn ? GR : DN);
  });
  g.restore();
}
/* v30: DM mode shows unfound secret stairs as a faint ghost with a dashed ring (click to reveal). */
export function vSecretMarks(g, s) {
  mapScene.objects.forEach((o, i) => {
    if (!isLink(o) || !secretHid(i)) return;
    const d = STAMPS[o.type],
      r = Math.max(d.w, d.h) * o.scale * CELL * 0.6;
    drawObj(g, o, 0.45, s * CELL);
    g.save();
    g.strokeStyle = 'rgba(190,150,255,.95)';
    g.lineWidth = 2 / s;
    g.setLineDash([6 / s, 5 / s]);
    g.beginPath();
    g.arc(o.x, o.y, r, 0, TAU);
    g.stroke();
    g.restore();
  });
  mapScene.objects.forEach((o, i) => {
    if (!OPENABLE.has(o.type) || !secretHid(i)) return;
    const d = STAMPS[o.type],
      w = d.w * o.scale * CELL * (o.len || 1);
    drawObj(g, doorObj(o, i), 0.5, s * CELL);
    g.save();
    g.translate(o.x, o.y);
    g.rotate((o.rot * Math.PI) / 180);
    g.strokeStyle = 'rgba(190,150,255,.95)';
    g.lineWidth = 2 / s;
    g.setLineDash([6 / s, 5 / s]);
    g.strokeRect(-w / 2 - 3 / s, -CELL * 0.2, w + 6 / s, CELL * 0.4);
    g.restore();
  });
}
export function linkBadge(g, x, y, k, label) {
  g.save();
  g.setTransform(k, 0, 0, k, 0, 0);
  x /= k;
  y /= k;
  g.font = '600 13px "IBM Plex Sans",system-ui,sans-serif';
  const W = g.measureText(label).width + 24,
    H = 30;
  let bx = x - W / 2,
    by = y - H - 30;
  if (by < 6) by = y + 30;
  bx = Math.max(6, Math.min(view.clientWidth - W - 6, bx));
  g.fillStyle = 'rgba(22,24,30,.94)';
  g.strokeStyle = '#c99a4b';
  g.lineWidth = 1.2;
  g.beginPath();
  g.roundRect(bx, by, W, H, 8);
  g.fill();
  g.stroke();
  g.fillStyle = '#f3dcab';
  g.textBaseline = 'middle';
  g.fillText(label, bx + 12, by + H / 2 + 0.5);
  g.restore();
}
export const vLvGet = () => ({
  found: [...V.found],
  open: [...V.open],
  entered: [...V.entered],
  seen: [...V.seen],
  manual: [...V.manual],
  sprung: [...V.sprung],
  seeds: [...V.seed],
  fog: mapScene.fogOn ? [...sceneVars.fogRev] : null,
});
export function vLvPut(s) {
  if (Array.isArray(s.found)) V.found = new Set(s.found.filter((i) => mapScene.objects[i] && mapScene.objects[i].hid));
  V.open = new Set((s.open || []).filter(keepOpen));
  V.entered = new Set(s.entered || []);
  V.seen = new Set(s.seen || []);
  if (Array.isArray(s.manual)) V.manual = new Set(s.manual);
  if (Array.isArray(s.fog)) {
    sceneVars.fogRev = new Set(s.fog);
    touchFog();
  }
  if (Array.isArray(s.sprung)) {
    V.sprung = new Set(s.sprung.filter((i) => mapScene.objects[i] && isTrap(mapScene.objects[i])));
    V.seed = new Map(s.seeds || []);
  }
}
export function syncLvUI() {
  const L = lvList(),
    many = L.length > 1;
  $('lvPill').hidden = true;
  if (!many) return;
  $('lvLbl').textContent = lvName(mapScene.cur) + ' (' + lvNum(mapScene.cur) + ')';
  const i = L.indexOf(mapScene.cur);
  $('lvUpBtn').disabled = i <= 0;
  $('lvDnBtn').disabled = i >= L.length - 1;
}
vs.vGoing = false;
export async function vGo(n, at) {
  if (vs.vGoing || !V.loaded || n === mapScene.cur || !lvHas(n)) return;
  vs.vGoing = true;
  const fromLv = mapScene.cur;
  const keep = V.lvs || {};
  keep[mapScene.cur] = vLvGet();
  const rm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  viewOpacity('0');
  busy(true);
  await new Promise((r) => setTimeout(r, rm ? 0 : 210));
  try {
    lvSwitch(n);
    V.fogStart = [...sceneVars.fogRev];
    buildRegions();
    resetExplore();
    V.lvs = keep;
    if (keep[n]) vLvPut(keep[n]);
    delete keep[n];
    if (at && at.hid) {
      const fi = mapScene.objects.indexOf(at);
      if (fi >= 0) V.found.add(fi);
    }
    if (at) {
      const r = regionAt(at.x, at.y);
      if (r >= 0) V.manual.add(r);
      V.camMv = vKeepInView(at);
      tokFollow(fromLv, at);
    }
    vs.hoverDoor = -1;
    vs.hoverTrap = -1;
    vs.hoverLink = -1;
    vs.hoverChest = -1;
    vs.hoverHid = -1;
    vs.hoverTok = null;
    vs.RULER = null;
    view.classList.remove('door');
    computeVisible();
    VC.ov = null;
    VC.tiles = new Map();
    VC.prev = null;
    syncLvUI();
    draw();
    await rebuildAll();
  } catch (e) {
    console.error(e);
  } finally {
    viewOpacity('1');
    vs.vGoing = false;
  }
  saveSession();
  toast(lvLabel(n) + (V.camMv ? ' · view moved to show where you arrived' : ''));
  V.camMv = false;
  ambRefresh();
}
export function vStep(d) {
  if (!V.loaded) return;
  const L = lvList(),
    j = L.indexOf(mapScene.cur) - d;
  if (L.length < 2) return;
  if (j >= 0 && j < L.length) {
    const t = L[j],
      back = ((lvData(t) || {}).objects || []).find((o) => isLink(o) && lkHas(o, mapScene.cur));
    vGo(t, back ? { x: back.x, y: back.y } : null);
  } else toast(d > 0 ? 'This is the top level.' : 'This is the bottom level.');
}
$('lvUpBtn').onclick = () => vStep(1);
$('lvDnBtn').onclick = () => vStep(-1);
vs.ptr = null;
view.addEventListener('contextmenu', (e) => e.preventDefault());
view.addEventListener('pointerdown', (e) => {
  if (vs.ROLE === 'tv') return;
  if (!$('gridPanel').hidden) showGridPanel(false);
  if (!$('sndPanel').hidden) showSndPanel(false);
  if (!$('tokMenu').hidden) hideTokMenu();
  view.focus();
  wake();
  if (!V.loaded) return;
  const p = toWorldPt(e);
  cancelFrame(vs.snapAnim);
  clearTimeout(vs.snapZT);
  vs.ptr = {
    id: e.pointerId,
    btn: e.button,
    sx: p.sx,
    sy: p.sy,
    px: vs.panX,
    py: vs.panY,
    moved: false,
    shift: e.shiftKey,
    alt: e.altKey,
    mode: null,
  };
  view.setPointerCapture(e.pointerId);
  if (e.button !== 0 || e.altKey) return;
  if (vs.vTool === 'ruler') {
    rulerDown(p);
    vs.ptr.mode = 'ruler';
    return;
  }
  if (vs.vTool === 'tpl') {
    const F = fxMovAt(p, true);
    if (F) {
      fxGrab(vs.ptr, F, p);
      return;
    }
    if (tplDown(p)) vs.ptr.mode = 'tpl';
    else vs.ptr.mode = 'done';
    return;
  }
  if (vs.vTool === 'place') {
    vs.ptr.mode = 'place';
    return;
  }
  if (!vs.vTool) {
    const t = tokAt(p);
    if (t) {
      vs.ptr.mode = 'tok';
      vs.ptr.tok = t;
      vs.ptr.t0 = [t.x, t.y];
    } else {
      const F = fxMovAt(p, false);
      if (F) fxGrab(vs.ptr, F, p);
    }
  }
});
view.addEventListener('pointermove', (e) => {
  if (vs.ROLE === 'tv') return;
  wake();
  if (!V.loaded) return;
  const p = toWorldPt(e);
  emit('pointer', p); // TM0.6: wildlife is scared by the mouse
  if (vs.ptr && vs.ptr.id === e.pointerId) {
    const dx = p.sx - vs.ptr.sx,
      dy = p.sy - vs.ptr.sy;
    if (!vs.ptr.moved && Math.hypot(dx, dy) > 6) {
      vs.ptr.moved = true;
      if (!vs.ptr.mode) view.classList.add('grab');
    }
    if (vs.ptr.mode === 'ruler') {
      rulerMove(p);
      return;
    }
    if (vs.ptr.mode === 'tpl') {
      tplMove(p, e);
      return;
    }
    if (vs.ptr.mode === 'fxmv') {
      if (vs.ptr.moved) fxMoveTo(vs.ptr, p);
      return;
    }
    if (vs.ptr.mode === 'tok') {
      if (vs.ptr.moved) {
        const t = vs.ptr.tok;
        t.x = Math.max(0, Math.min(mapScene.cols * CELL, p.x));
        t.y = Math.max(0, Math.min(mapScene.rows * CELL, p.y));
        const to = snapTok(t.x, t.y, t.sz);
        vs.DRAG = { id: t.id, from: vs.ptr.t0, to, path: pbFor(t, vs.ptr.t0, to) };
        liveSend();
        draw();
      }
      return;
    }
    if (vs.ptr.mode) return;
    if (vs.ptr.moved && vs.ptr.btn !== 2) {
      vs.panX = vs.ptr.px + dx;
      vs.panY = vs.ptr.py + dy;
      viewChanged();
    }
    return;
  }
  scarHover(p);
  if (e.pointerType === 'mouse') millPeek(p);
  if (vs.vTool === 'ruler') {
    rulerMove(p);
    return;
  }
  if (vs.vTool === 'tpl') {
    vs.TPLHOV = fxSnap(vs.TPLC, p);
    view.classList.toggle('door', !!fxMovAt(p, true));
    draw();
    return;
  }
  if (vs.vTool) return;
  if (e.pointerType === 'mouse') setPeek(roofAt(p));
  const tk = tokAt(p),
    htok = tk ? tk.id : null,
    h = tk ? -1 : doorAt(p),
    hl = tk || h >= 0 ? -1 : linkAt(p),
    hlt = hl >= 0 ? linkTarget(mapScene.objects[hl], p) : undefined,
    hc = tk || h >= 0 || hl >= 0 ? -1 : chestAt(p),
    ht = tk || h >= 0 || hl >= 0 || hc >= 0 ? -1 : trapAt(p),
    hh = tk || h >= 0 || hl >= 0 || hc >= 0 || ht >= 0 ? -1 : hidAt(p);
  if (
    h !== vs.hoverDoor ||
    ht !== vs.hoverTrap ||
    hl !== vs.hoverLink ||
    hlt !== vs.hoverLinkT ||
    hc !== vs.hoverChest ||
    htok !== vs.hoverTok ||
    hh !== vs.hoverHid
  ) {
    vs.hoverDoor = h;
    vs.hoverTrap = ht;
    vs.hoverLink = hl;
    vs.hoverLinkT = hlt;
    vs.hoverChest = hc;
    vs.hoverTok = htok;
    vs.hoverHid = hh;
    view.classList.toggle('door', h >= 0 || ht >= 0 || hl >= 0 || hc >= 0 || hh >= 0 || !!htok);
    draw();
  }
});
export const endPtr = (e) => {
  if (vs.ROLE === 'tv') return;
  if (!vs.ptr || vs.ptr.id !== e.pointerId) return;
  const P = vs.ptr;
  vs.ptr = null;
  view.classList.remove('grab');
  const p = toWorldPt(e);
  if (P.mode === 'tok') {
    const t = P.tok,
      DP = vs.DRAG;
    vs.DRAG = null;
    if (P.moved) {
      const [sx, sy] = snapTok(t.x, t.y, t.sz);
      t.x = sx;
      t.y = sy;
      const pp =
        DP &&
        DP.path &&
        Array.isArray(DP.path.pts) &&
        DP.path.pts.length > 1 &&
        !/no clear path/.test(DP.path.txt || '')
          ? DP.path.pts.concat(Array.isArray(DP.path.over) ? DP.path.over.slice(1) : []) // TM0.9.1: the part past its speed too
          : [P.t0, [sx, sy]];
      goreMove(t, pp);
      liveSend();
      tokChanged();
    }
    return;
  }
  if (P.mode === 'ruler') {
    if (e.type !== 'pointercancel') rulerUp(p, P.moved);
    return;
  }
  if (P.mode === 'tpl') {
    tplUp();
    return;
  }
  if (P.mode === 'fxmv') {
    if (P.moved) {
      fxDrop(P, e.type === 'pointercancel');
      return;
    }
    if (e.type === 'pointercancel') return;
    if (vs.vTool === 'tpl') {
      if (tplDown(p)) tplUp();
      return;
    }
  }
  if (P.mode === 'place') {
    if (!P.moved && e.type !== 'pointercancel') placeAt(p);
    return;
  }
  if (P.mode === 'done') return;
  if (P.moved) {
    snapPan(true);
    saveSession();
    if (e.pointerType === 'mouse' && !vs.vTool) setPeek(roofAt(p));
    return;
  }
  if (e.type === 'pointercancel') return;
  if (P.btn === 2) {
    const t = tokAt(p);
    if (t && !vs.vTool) {
      showTokMenu(t, e.clientX, e.clientY);
      return;
    }
    if (vs.vTool === 'tpl') {
      const T = tplPick(p);
      if (T) {
        V.tpls = V.tpls.filter((x) => x !== T);
        tokChanged();
        renderTplPanel();
        toast(
          (V.scars || []).some((S) => S.id === T.id)
            ? 'Spell area removed. Its marks on the ground stay: right-click them to clear them too.'
            : 'Spell area removed.',
        );
        return;
      }
      const S = scarAt(p);
      if (S) {
        removeScar(S.id);
        tokChanged();
        renderTplPanel();
        toast('Ground marks removed.');
        return;
      }
      setTool(null); // TM1.25.1: a right-click on nothing stops placing spell areas
      return;
    }
    if (vs.vTool === 'ruler' || vs.vTool === 'ping') {
      if (vs.vTool === 'ruler') clearRuler();
      setTool(null); // TM1.25.1: a right-click stops measuring or pinging
      return;
    }
    if (vs.vTool) return;
    toggleRoom(p);
    return;
  }
  if (P.btn !== 0) return;
  if (vs.vTool === 'ping' || P.alt) {
    doPing(p);
    return;
  }
  if (vs.vTool) return;
  if (P.shift && mapScene.fogOn) {
    fogRevealAt(p);
    return;
  }
  const i = doorAt(p);
  if (i >= 0) {
    toggleDoor(i);
    vs.hoverDoor = doorAt(p);
    draw();
    return;
  }
  const li = linkAt(p);
  if (li >= 0) {
    const o = mapScene.objects[li];
    if (secretHid(li)) {
      V.found.add(li);
      sparkleAt(o);
      refreshState(true);
      toast('Secret ' + STAMPS[o.type].name.toLowerCase() + ' found. Players can see it now.');
      return;
    }
    const tg = linkTarget(o, p);
    if (tg === undefined) return;
    travelSfx({ ...o, to: tg }, tg > mapScene.cur);
    vGo(tg, lvPartner(o, tg));
    return;
  }
  const ci = chestAt(p);
  if (ci >= 0) {
    toggleChest(ci);
    vs.hoverChest = chestAt(p);
    draw();
    return;
  }
  const ti = trapAt(p);
  if (ti >= 0) {
    springTrap(ti);
    return;
  }
  const hi = hidAt(p, true);
  if (hi >= 0) {
    toggleHid(hi);
    return;
  }
  if (!dmOn()) {
    const si = blindSecretAt(p);
    if (si >= 0) revealSecret(si);
  }
};
view.addEventListener('pointerup', endPtr);
view.addEventListener('pointercancel', endPtr);
view.addEventListener('dblclick', (e) => {
  if (vs.ROLE === 'tv' || !V.loaded || vs.vTool) return;
  const t = tokAt(toWorldPt(e));
  if (t) showTokMenu(t, e.clientX, e.clientY);
});
view.addEventListener('pointerleave', () => {
  if (vs.ROLE === 'tv') return;
  if (vs.HOVT) {
    vs.HOVT = null;
    draw();
  }
  setPeek(null);
  millPeek(null);
  if (vs.vTool === 'tpl' && vs.TPLHOV) {
    vs.TPLHOV = null;
    draw();
  }
  if (
    vs.hoverDoor >= 0 ||
    vs.hoverTrap >= 0 ||
    vs.hoverLink >= 0 ||
    vs.hoverChest >= 0 ||
    vs.hoverHid >= 0 ||
    vs.hoverTok
  ) {
    vs.hoverDoor = -1;
    vs.hoverTrap = -1;
    vs.hoverLink = -1;
    vs.hoverChest = -1;
    vs.hoverHid = -1;
    vs.hoverTok = null;
    view.classList.remove('door');
    draw();
  }
});
view.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    if (vs.ROLE === 'tv') return;
    wake();
    if (!V.loaded) return;
    const p = toWorldPt(e);
    setZoom(vs.zoom * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), p.sx, p.sy);
  },
  { passive: false },
);
window.addEventListener('resize', () => {
  if (vs.ROLE === 'tv') {
    tvSend({ t: 'size', size: tvSize() });
    if (V.loaded && TV.view) {
      tvFitRect(TV.view);
      return;
    }
  }
  if (V.loaded) viewChanged();
  else draw();
});
document.addEventListener('mousemove', wake, { passive: true });
