// The pointer on the map: click, drag, hover and wheel for every tool (doors, tokens, the ruler, spell areas, pings).
import { climbers, linkAt, vGo } from './levels.js'; // first: as v63 ran (levels, the map session and the drawing over the map)
import { emit } from '../../../plugins/host.js';
import { cancelFrame, draw } from '../../../viewer/frame.js';
import { walked } from '../net-link.js';
import { lvPartner } from '../session.js';
import { $, panning, view, cam } from '../../../viewer/view.js';
import { camMoving } from '../../../viewer/camera.js';
import { V, secretHid } from '../../../viewer/board.js';
import { pbFor } from '../combat/paths.js';
import { goreMove } from './gore-marks.js';
import { roofAt } from '../../../viewer/roofs.js';
import { millPeek, setPeek, refreshState, viewChanged } from '../../../viewer/tiles.js';
import { chestAt, doorAt, fogRevealAt, linkTarget, saveSession, setZoom, showGridPanel, snapPan, toggleChest, toggleDoor, toggleRoom, toWorldPt, wake } from './map-session.js';
import { showSndPanel } from '../sound/panel.js';
import { blindSecretAt, hidAt, revealSecret, sparkleAt, toggleHid } from './hidden.js';
import { springTrap, trapAt } from './traps.js';
import { travelSfx } from '../sound/effects.js';
import { doPing } from './quality.js';
import { removeScar, scarAt } from './scars.js';
import { fxDrop, fxGrab, fxMovAt, fxMoveTo, fxSnap, scarHover, tplDown, tplMove, tplPick, tplUp } from './spell-cast.js';
import { clearRuler, rulerDown, rulerMove, rulerUp } from '../tokens/ruler.js';
import { onToken, snapTok, tokAt, tokChanged } from '../tokens/place.js';
import { hideTokMenu, showTokMenu } from '../tokens/menu.js';
import { renderTplPanel } from './spell-panel.js';
import { liveSend } from './tv-window.js';
import { placeAt } from '../tokens/party.js';
import { setTool } from './tools.js';
import { mapScene } from '../../../engine/scene/index.js';
import { CELL, STAMPS } from '../../../stamps/art/index.js';
import { tvResized } from './follow.js';
import { toast } from './toast.js';
import { dmOn, scr } from './state.js';

// The roof under the pointer lifts. Each lift redraws the tiles it touches, so while the camera moves it waits: a pan or
// zoom that carries the pointer over buildings lifts only the one it ends on.
let peekT = 0;
function peekAt(e) {
  clearTimeout(peekT);
  if (camMoving() || panning()) peekT = setTimeout(() => !scr.vTool && peekAt(e), 60);
  else setPeek(roofAt(toWorldPt(e)));
}
let millT = 0;
function millAt(e) {
  clearTimeout(millT);
  if (camMoving() || panning()) millT = setTimeout(() => millAt(e), 60);
  else millPeek(toWorldPt(e));
}

view.addEventListener('contextmenu', (e) => e.preventDefault());
view.addEventListener('pointerdown', (e) => {
  if (scr.ROLE === 'tv') return;
  if (!$('gridPanel').hidden) showGridPanel(false);
  if (!$('sndPanel').hidden) showSndPanel(false);
  if (!$('tokMenu').hidden) hideTokMenu();
  view.focus();
  wake();
  if (!V.loaded) return;
  const p = toWorldPt(e);
  cancelFrame(scr.snapAnim);
  clearTimeout(scr.snapZT);
  scr.ptr = {
    id: e.pointerId,
    btn: e.button,
    sx: p.sx,
    sy: p.sy,
    px: cam.panX,
    py: cam.panY,
    moved: false,
    shift: e.shiftKey,
    alt: e.altKey,
    mode: null,
  };
  view.setPointerCapture(e.pointerId);
  if (e.button !== 0 || e.altKey) return;
  if (scr.vTool === 'ruler') {
    rulerDown(p);
    scr.ptr.mode = 'ruler';
    return;
  }
  if (scr.vTool === 'tpl') {
    const F = fxMovAt(p, true);
    if (F) {
      fxGrab(scr.ptr, F, p);
      return;
    }
    if (tplDown(p)) scr.ptr.mode = 'tpl';
    else scr.ptr.mode = 'done';
    return;
  }
  if (scr.vTool === 'place') {
    scr.ptr.mode = 'place';
    return;
  }
  if (!scr.vTool) {
    const t = tokAt(p);
    if (t) {
      scr.ptr.mode = 'tok';
      scr.ptr.tok = t;
      scr.ptr.t0 = [t.x, t.y];
    } else {
      const F = fxMovAt(p, false);
      if (F) fxGrab(scr.ptr, F, p);
    }
  }
});
view.addEventListener('pointermove', (e) => {
  if (scr.ROLE === 'tv') return;
  wake();
  if (!V.loaded) return;
  const p = toWorldPt(e);
  emit('pointer', p); // wildlife is scared by the mouse
  if (scr.ptr && scr.ptr.id === e.pointerId) {
    const dx = p.sx - scr.ptr.sx,
      dy = p.sy - scr.ptr.sy;
    if (!scr.ptr.moved && Math.hypot(dx, dy) > 6) {
      scr.ptr.moved = true;
      if (!scr.ptr.mode) view.classList.add('grab');
    }
    if (scr.ptr.mode === 'ruler') {
      rulerMove(p);
      return;
    }
    if (scr.ptr.mode === 'tpl') {
      tplMove(p, e);
      return;
    }
    if (scr.ptr.mode === 'fxmv') {
      if (scr.ptr.moved) fxMoveTo(scr.ptr, p);
      return;
    }
    if (scr.ptr.mode === 'tok') {
      if (scr.ptr.moved) {
        const t = scr.ptr.tok;
        t.x = Math.max(0, Math.min(mapScene.cols * CELL, p.x));
        t.y = Math.max(0, Math.min(mapScene.rows * CELL, p.y));
        const to = snapTok(t.x, t.y, t.sz);
        scr.DRAG = { id: t.id, from: scr.ptr.t0, to, path: pbFor(t, scr.ptr.t0, to) };
        liveSend();
        draw();
      }
      return;
    }
    if (scr.ptr.mode) return;
    if (scr.ptr.moved && scr.ptr.btn !== 2) {
      cam.panX = scr.ptr.px + dx;
      cam.panY = scr.ptr.py + dy;
      viewChanged();
    }
    return;
  }
  scarHover(p);
  if (e.pointerType === 'mouse') millAt(e);
  if (scr.vTool === 'ruler') {
    rulerMove(p);
    return;
  }
  if (scr.vTool === 'tpl') {
    scr.TPLHOV = fxSnap(scr.TPLC, p);
    view.classList.toggle('door', !!fxMovAt(p, true));
    draw();
    return;
  }
  if (scr.vTool) return;
  if (e.pointerType === 'mouse') peekAt(e);
  const tk = tokAt(p),
    htok = tk ? tk.id : null,
    h = tk ? -1 : doorAt(p),
    hl = tk || h >= 0 ? -1 : linkAt(p),
    hlt = hl >= 0 ? linkTarget(mapScene.objects[hl], p) : undefined,
    hc = tk || h >= 0 || hl >= 0 ? -1 : chestAt(p),
    ht = tk || h >= 0 || hl >= 0 || hc >= 0 ? -1 : trapAt(p),
    hh = tk || h >= 0 || hl >= 0 || hc >= 0 || ht >= 0 ? -1 : hidAt(p);
  if (
    h !== scr.hoverDoor ||
    ht !== scr.hoverTrap ||
    hl !== scr.hoverLink ||
    hlt !== scr.hoverLinkT ||
    hc !== scr.hoverChest ||
    htok !== scr.hoverTok ||
    hh !== scr.hoverHid
  ) {
    scr.hoverDoor = h;
    scr.hoverTrap = ht;
    scr.hoverLink = hl;
    scr.hoverLinkT = hlt;
    scr.hoverChest = hc;
    scr.hoverTok = htok;
    scr.hoverHid = hh;
    view.classList.toggle('door', h >= 0 || ht >= 0 || hl >= 0 || hc >= 0 || hh >= 0 || !!htok);
    draw();
  }
});
export const endPtr = (e) => {
  if (scr.ROLE === 'tv') return;
  if (!scr.ptr || scr.ptr.id !== e.pointerId) return;
  const P = scr.ptr;
  scr.ptr = null;
  view.classList.remove('grab');
  const p = toWorldPt(e);
  if (P.mode === 'tok') {
    const t = P.tok,
      DP = scr.DRAG;
    scr.DRAG = null;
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
          ? DP.path.pts.concat(Array.isArray(DP.path.over) ? DP.path.over.slice(1) : []) // the part past its speed too
          : [P.t0, [sx, sy]];
      goreMove(t, pp);
      liveSend();
      walked(t, P.t0);
      tokChanged();
      return;
    }
    if (onToken(t, p) || e.type === 'pointercancel' || P.btn !== 0) return;
    // beside the token itself: a door, a chest or the stairs it stands next to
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
    if (scr.vTool === 'tpl') {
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
    if (e.pointerType === 'mouse' && !scr.vTool) peekAt(e);
    return;
  }
  if (e.type === 'pointercancel') return;
  if (P.btn === 2) {
    const t = tokAt(p);
    if (t && !scr.vTool) {
      showTokMenu(t, e.clientX, e.clientY);
      return;
    }
    if (scr.vTool === 'tpl') {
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
      setTool(null); // a right-click on nothing stops placing spell areas
      return;
    }
    if (scr.vTool === 'ruler' || scr.vTool === 'ping') {
      if (scr.vTool === 'ruler') clearRuler();
      setTool(null); // a right-click stops measuring or pinging
      return;
    }
    if (scr.vTool) return;
    toggleRoom(p);
    return;
  }
  if (P.btn !== 0) return;
  if (scr.vTool === 'ping' || P.alt) {
    doPing(p);
    return;
  }
  if (scr.vTool) return;
  if (P.shift && mapScene.fogOn) {
    fogRevealAt(p);
    return;
  }
  const i = doorAt(p);
  if (i >= 0) {
    toggleDoor(i);
    scr.hoverDoor = doorAt(p);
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
    vGo(tg, lvPartner(o, tg), climbers(o));
    return;
  }
  const ci = chestAt(p);
  if (ci >= 0) {
    toggleChest(ci);
    scr.hoverChest = chestAt(p);
    draw();
    return;
  }
  const ti = trapAt(p);
  if (ti >= 0) {
    springTrap(ti);
    return;
  }
  if (P.mode === 'tok') return;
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
  if (scr.ROLE === 'tv' || !V.loaded || scr.vTool) return;
  const t = tokAt(toWorldPt(e));
  if (t) showTokMenu(t, e.clientX, e.clientY);
});
view.addEventListener('pointerleave', () => {
  if (scr.ROLE === 'tv') return;
  if (scr.HOVT) {
    scr.HOVT = null;
    draw();
  }
  clearTimeout(peekT);
  setPeek(null);
  clearTimeout(millT);
  millPeek(null);
  if (scr.vTool === 'tpl' && scr.TPLHOV) {
    scr.TPLHOV = null;
    draw();
  }
  if (
    scr.hoverDoor >= 0 ||
    scr.hoverTrap >= 0 ||
    scr.hoverLink >= 0 ||
    scr.hoverChest >= 0 ||
    scr.hoverHid >= 0 ||
    scr.hoverTok
  ) {
    scr.hoverDoor = -1;
    scr.hoverTrap = -1;
    scr.hoverLink = -1;
    scr.hoverChest = -1;
    scr.hoverHid = -1;
    scr.hoverTok = null;
    view.classList.remove('door');
    draw();
  }
});
view.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    if (scr.ROLE === 'tv') return;
    wake();
    if (!V.loaded) return;
    const p = toWorldPt(e);
    setZoom(cam.zoom * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), p.sx, p.sy);
  },
  { passive: false },
);
window.addEventListener('resize', () => {
  if (scr.ROLE === 'tv' && tvResized()) return;
  if (V.loaded) viewChanged();
  else draw();
});
document.addEventListener('mousemove', wake, { passive: true });
