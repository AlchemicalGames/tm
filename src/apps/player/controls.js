// A player's view and hands on the map: following their token or the DM's view, and the pointer (dragging their token,
// doors and chests within reach, ruler, ping, pinch and wheel zoom).
// drop. Every action is a request; the DM table checks it and applies it, and the page shows what the DM table sends back.
import { rpMode, rpPop } from './modes.js';
import { rpAimAt, rpCastBar, rpCastNow, rpSpellCancel, spellAtTok } from './modes.js';
import { RPS, rpSend } from './state.js';
import { showSndPanel } from '../table/sound/panel.js';
import { $, cam, chestAt, doorAt, draw, linkAt, linkTarget, PRUL, scr, setZoom, snapPan, toast, tokById, toWorldPt, V, view, viewChanged } from '../table/table.js';
import { mkEl } from '../table/tokens/kinds.js';
import { pbFor } from '../table/combat/paths.js';
import { snapC } from '../table/tokens/ruler.js';
import { snapTok, tokAt } from '../table/tokens/place.js';
import { tplAt } from '../table/screen/spell-cast.js';
import { cancelFrame, nextFrame } from '../../viewer/frame.js';
import { mapScene } from '../../engine/scene/index.js';
import { CELL } from '../../stamps/art/index.js';
// (dragging their token, doors and chests within reach, ruler, ping, pinch and wheel zoom).
export function rpCentre(first) {
  const t = RPS.tok && tokById(RPS.tok);
  if (!t) {
    toast('Your character isn\u2019t on the map right now.', true);
    return;
  }
  if (t.lv !== mapScene.cur) {
    toast('Your character is on another level.', true);
    return;
  }
  const cw = view.clientWidth,
    ch = view.clientHeight;
  if (first) cam.zoom = Math.max(0.2, Math.min(2.5, Math.min(cw, ch) / (11 * CELL)));
  cam.panX = cw / 2 - t.x * cam.zoom;
  cam.panY = ch / 2 - t.y * cam.zoom;
  const c = CELL * cam.zoom;
  cam.panX = Math.round(cam.panX / c) * c;
  cam.panY = Math.round(cam.panY / c) * c;
  RPS.centered = true;
  viewChanged();
}
// a short glide to a view rectangle (the DM's view), ending on whole squares
export function rpGlide(r) {
  if (!r || !(r.w > 0) || !(r.h > 0)) return;
  const cw = view.clientWidth,
    ch = view.clientHeight,
    z1 = Math.max(0.03, Math.min(8, Math.min(cw / r.w, ch / r.h)));
  let x1 = cw / 2 - (r.x + r.w / 2) * z1,
    y1 = ch / 2 - (r.y + r.h / 2) * z1;
  const c = CELL * z1;
  x1 = Math.round(x1 / c) * c;
  y1 = Math.round(y1 / c) * c;
  const z0 = cam.zoom,
    x0 = cam.panX,
    y0 = cam.panY,
    t0 = performance.now(),
    D = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 420;
  cancelFrame(RPS.gl);
  const step = () => {
    const t = D ? Math.min(1, (performance.now() - t0) / D) : 1,
      k = 1 - (1 - t) ** 3;
    cam.zoom = z0 + (z1 - z0) * k;
    cam.panX = x0 + (x1 - x0) * k;
    cam.panY = y0 + (y1 - y0) * k;
    viewChanged();
    if (t < 1) RPS.gl = nextFrame(step);
  };
  step();
}
export function rpPointer() {
  const pts = new Map();
  let pinch = null,
    hold = 0;
  const setHover = (p) => {
    if (RPS.mode !== 'move') {
      if (scr.hoverDoor >= 0 || scr.hoverChest >= 0 || scr.hoverLink >= 0) {
        scr.hoverDoor = scr.hoverChest = scr.hoverLink = -1;
        draw();
      }
      return;
    }
    const t = tokAt(p),
      mine = !!(t && t.id === RPS.tok),
      on = t && !mine, // your own token: what is beside it can be clicked through it
      h = on ? -1 : doorAt(p),
      hl = on || h >= 0 ? -1 : linkAt(p),
      hlt = hl >= 0 ? linkTarget(mapScene.objects[hl], p) : undefined,
      hc = on || h >= 0 || hl >= 0 ? -1 : chestAt(p);
    if (h !== scr.hoverDoor || hl !== scr.hoverLink || hlt !== scr.hoverLinkT || hc !== scr.hoverChest) {
      scr.hoverDoor = h;
      scr.hoverLink = hl;
      scr.hoverLinkT = hlt;
      scr.hoverChest = hc;
      draw();
    }
    view.classList.toggle('door', mine || h >= 0 || hl >= 0 || hc >= 0);
  };
  const use = (p) => {
    const i = doorAt(p),
      li = i >= 0 ? -1 : linkAt(p),
      ci = i >= 0 || li >= 0 ? -1 : chestAt(p),
      k = i >= 0 ? i : li >= 0 ? li : ci;
    if (k < 0) return false;
    rpSend({ t: 'use', i: k, x: p.x, y: p.y });
    return true;
  };
  view.addEventListener('pointerdown', (e) => {
    if (!V.loaded || RPS.ended) return;
    try {
      view.setPointerCapture(e.pointerId);
    } catch { /* nothing more to do */ }
    const p = toWorldPt(e);
    pts.set(e.pointerId, p);
    clearTimeout(hold);
    if (pts.size === 2) {
      if (RPS.ptr && RPS.ptr.tok) {
        RPS.drag = null;
        if (scr.LIVE) scr.LIVE = { ...scr.LIVE, drag: null };
      }
      RPS.ptr = null;
      const [a, b] = [...pts.values()];
      pinch = { d: Math.hypot(a.sx - b.sx, a.sy - b.sy) || 1, z: cam.zoom };
      return;
    }
    if (pts.size > 2) return;
    // a right-click stops Ping and Measure (the contextmenu below puts the mode back)
    if (e.button === 2 && (RPS.mode === 'ping' || RPS.mode === 'ruler')) {
      pts.delete(e.pointerId);
      return;
    }
    // with a mouse, the spell area already follows the pointer: a click casts it there, a right-click cancels
    if (RPS.mode === 'spell' && e.pointerType === 'mouse') {
      pts.delete(e.pointerId);
      if (e.button === 2) {
        rpSpellCancel();
        return;
      }
      if (e.button !== 0) return;
      if (!rpAimAt(p, !RPS.aim || !spellAtTok())) return;
      if (RPS.spell.free && !RPS.aim.put) RPS.aim.put = 1; // a wall: the next click says which way it runs
      else rpCastNow();
      return;
    }
    const t = tokAt(p),
      mine = RPS.mode === 'move' && t && t.id === RPS.tok ? t : null;
    const P = (RPS.ptr = {
      id: e.pointerId,
      sx: p.sx,
      sy: p.sy,
      px: cam.panX,
      py: cam.panY,
      moved: false,
      tok: mine,
      t0: mine ? [mine.x, mine.y] : null,
      alt: e.altKey,
      mode: RPS.mode
    });
    cancelFrame(scr.snapAnim);
    cancelFrame(RPS.gl);
    if (P.mode === 'spell') {
      {
        const S = RPS.spell.sh;
        P.aim = rpAimAt(p, !RPS.aim || !!RPS.spell.free || !(S === 'cone' || S === 'line' || S === 'emanation'));
        if (P.aim && RPS.spell.free) RPS.aim.put = 1; // the drag turns it
      }
      if (P.aim) rpPop(null);
    } else if (P.mode === 'ruler') {
      const c = snapC(p);
      P.r0 = c;
      PRUL.set('me', { pts: [c, c], lv: mapScene.cur });
      draw();
    } else if (P.mode === 'move' && !mine && e.pointerType !== 'mouse')
      hold = setTimeout(() => {
        if (RPS.ptr === P && !P.moved) {
          P.held = 1;
          rpSend({ t: 'ping', x: p.x, y: p.y });
        }
      }, 650);
  }); // tap and hold = ping
  view.addEventListener('pointermove', (e) => {
    if (!V.loaded) return;
    const p = toWorldPt(e);
    if (pts.has(e.pointerId)) pts.set(e.pointerId, p);
    if (pinch && pts.size === 2) {
      const [a, b] = [...pts.values()],
        d = Math.hypot(a.sx - b.sx, a.sy - b.sy) || 1;
      setZoom((pinch.z * d) / pinch.d, (a.sx + b.sx) / 2, (a.sy + b.sy) / 2);
      return;
    }
    const P = RPS.ptr;
    if (!P || P.id !== e.pointerId) {
      if (e.pointerType === 'mouse' && RPS.mode === 'spell' && RPS.spell && RPS.spell.sh && RPS.tok) {
        const t = tokById(RPS.tok);
        if (t && t.lv === mapScene.cur) rpAimAt(p, !RPS.aim || !spellAtTok()); // the area follows the mouse
        return;
      }
      if (e.pointerType === 'mouse') setHover(p);
      return;
    }
    const dx = p.sx - P.sx,
      dy = p.sy - P.sy;
    if (!P.moved && Math.hypot(dx, dy) > 6) {
      P.moved = true;
      clearTimeout(hold);
      if (P.mode === 'move') view.classList.add('grab');
    }
    if (!P.moved) return;
    if (P.mode === 'spell' && P.aim) {
      rpAimAt(p, false);
      return;
    }
    if (P.mode === 'ruler') {
      const c = snapC(p);
      PRUL.set('me', { pts: [P.r0, c], lv: mapScene.cur });
      const now = performance.now();
      if (now - RPS.rulAt > 90) {
        RPS.rulAt = now;
        rpSend({ t: 'ruler', pts: [P.r0, c] });
      }
      draw();
      return;
    }
    if (P.tok) {
      const t = P.tok,
        x = Math.max(0, Math.min(mapScene.cols * CELL, p.x)),
        y = Math.max(0, Math.min(mapScene.rows * CELL, p.y)),
        to = snapTok(x, y, t.sz);
      RPS.drag = { id: t.id, from: P.t0, to, path: pbFor(t, P.t0, to), mine: 1 }; // mine: drawn in this screen's theme
      scr.LIVE = { ...(scr.LIVE || {}), drag: RPS.drag };
      const now = performance.now();
      if (now - RPS.dragAt > 90) {
        RPS.dragAt = now;
        rpSend({ t: 'drag', id: t.id, x, y });
      }
      draw();
      return;
    }
    cam.panX = P.px + dx;
    cam.panY = P.py + dy;
    viewChanged();
  });
  const up = (e) => {
    pts.delete(e.pointerId);
    if (pts.size < 2) pinch = null;
    clearTimeout(hold);
    const P = RPS.ptr;
    if (!P || P.id !== e.pointerId) return;
    RPS.ptr = null;
    view.classList.remove('grab');
    const p = toWorldPt(e),
      cancel = e.type === 'pointercancel';
    if (P.mode === 'spell') {
      if (P.aim && !cancel) {
        if (RPS.spell.sh === 'emanation') {
          rpCastBar();
          return;
        }
        rpPop('cast');
      }
      return;
    }
    if (P.mode === 'ruler') {
      PRUL.delete('me');
      rpSend({ t: 'ruler', pts: null });
      draw();
      return;
    }
    if (P.mode === 'ping') {
      if (!P.moved && !cancel) rpSend({ t: 'ping', x: p.x, y: p.y });
      else if (P.moved) snapPan(true);
      return;
    }
    if (P.tok) {
      const D = RPS.drag;
      RPS.drag = null;
      if (scr.LIVE) scr.LIVE = { ...scr.LIVE, drag: null };
      if (P.moved && D && !cancel) {
        const t = P.tok;
        rpSend({ t: 'move', id: t.id, x: D.to[0], y: D.to[1] });
        t.x = D.to[0];
        t.y = D.to[1];
      }
      if (!P.moved && !cancel && !P.alt) use(p); // a door, a chest or stairs it stands beside
      draw();
      return;
    }
    if (P.moved) {
      snapPan(true);
      return;
    }
    if (cancel || P.held) return;
    if (P.alt) {
      rpSend({ t: 'ping', x: p.x, y: p.y });
      return;
    }
    use(p);
  };
  view.addEventListener('pointerup', up);
  view.addEventListener('pointercancel', up);
  view.addEventListener('pointerleave', () => {
    if (scr.hoverDoor >= 0 || scr.hoverChest >= 0 || scr.hoverLink >= 0) {
      scr.hoverDoor = scr.hoverChest = scr.hoverLink = -1;
      view.classList.remove('door');
      draw();
    }
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!$('sndPanel').hidden) showSndPanel(false);
      else if (RPS.mode === 'spell') rpSpellCancel();
      else if (RPS.mode !== 'move') rpMode('move');
    }
  });
  view.addEventListener('contextmenu', (e) => {
    if (RPS.mode === 'spell') return e.preventDefault(); // a right-click cancels the spell instead
    if (RPS.mode === 'ping' || RPS.mode === 'ruler') return (e.preventDefault(), rpMode('move'));
    // right-click one of your own lasting spells → Remove
    const T = V.loaded && RPS.tok ? tplAt(toWorldPt(e)) : null;
    if (!T || T.own !== RPS.tok) return;
    e.preventDefault();
    $('rpTplMenu')?.remove();
    const m = mkEl('div', 'rpPop');
    m.id = 'rpTplMenu';
    Object.assign(m.style, { left: e.clientX + 'px', top: e.clientY + 'px', bottom: 'auto', transform: 'translate(-50%,-110%)', width: 'auto', padding: '6px' });
    const b = mkEl('button', null, 'Remove ' + (T.nm || 'this spell'));
    b.onclick = () => {
      m.remove();
      rpSend({ t: 'spellDel', id: T.id });
    };
    m.append(b);
    document.body.append(m);
    setTimeout(() => addEventListener('pointerdown', (ev) => !m.contains(ev.target) && m.remove(), { once: true }), 0);
  });
  let vw = view.clientWidth,
    vh = view.clientHeight; // phone turned / window resized: keep the same spot in the middle
  window.addEventListener('resize', () => {
    const w = view.clientWidth,
      h = view.clientHeight;
    if (V.loaded && (w !== vw || h !== vh)) {
      cam.panX += (w - vw) / 2;
      cam.panY += (h - vh) / 2;
      const c = CELL * cam.zoom;
      cam.panX = Math.round(cam.panX / c) * c;
      cam.panY = Math.round(cam.panY / c) * c;
      viewChanged();
    }
    vw = w;
    vh = h;
  });
  view.addEventListener(
    'wheel',
    (e) => {
      if (!V.loaded) return;
      const p = toWorldPt(e);
      setZoom(cam.zoom * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), p.sx, p.sy);
    },
    { passive: false },
  );
}
