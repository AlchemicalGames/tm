// Mouse and keyboard on the map: every tool's press, drag and release, zoom, and the shortcuts.
//
// The map it works on is the level on the drawing board (mapScene); finished changes go through commit() in ../session.js.
import { ed } from './state.js';
import { showCheck } from './check-button.js';
import { quickSave } from '../files.js';
import { caveLen } from '../../shared/links.js';
import { clearOtherPartyStarts, commit, redo, undo } from '../session.js';
import {
  AREA,
  areaCancel,
  areaClear,
  areaDo,
  areaFollow,
  areaFromPts,
  areaPlace,
  areaShow,
  closeDlgs,
  copySel,
  openDlg,
  pasteClip,
  showCtx,
  showDlg,
  showMap,
} from './area.js';
import { $ } from './page.js';
import { Fly, applyRoom, bucketFill, hideMenus, pickAt } from './flyout.js';
import { lvPlaceTip, lvStep } from './levels.js';
import { libTiles, noteRecent } from './library.js';
import {
  handlePos,
  hitObj,
  hugWall,
  inObj,
  jitter,
  paintAt,
  render,
  roofUnder,
  scatterAt,
  setTileView,
  snapObj,
  toWorld,
} from './place.js';
import { elevAt, elevStep } from './raise.js';
import { fogAt, setFog, view } from './scene.js';
import { floodReveal } from '../../../engine/fog.js';
import {
  cloneSet,
  duplicate,
  flipSel,
  removeSel,
  rotSel,
  selList,
  setSel,
  setTool,
  stepVar,
  syncSel,
  toggleSel,
} from './selection.js';
import { closeModal, setPlayer, toast, toggleRoofs } from './settings.js';
import { applyWalls, curVar, gridPt } from './walls.js';
import { isLink, mapScene, visibleObjects } from '../../../engine/scene/index.js';
import { CELL, STAMPS } from '../../../stamps/art/index.js';

export function setZoom(z, sx, sy) {
  z = Math.max(0.1, Math.min(8, z));
  if (sx === undefined) {
    sx = view.clientWidth / 2;
    sy = view.clientHeight / 2;
  }
  const wx = (sx - ed.panX) / ed.zoom,
    wy = (sy - ed.panY) / ed.zoom;
  ed.zoom = z;
  ed.panX = sx - wx * ed.zoom;
  ed.panY = sy - wy * ed.zoom;
  render();
}
export function fit() {
  const W = mapScene.cols * CELL,
    H = mapScene.rows * CELL,
    cw = view.clientWidth,
    ch = view.clientHeight;
  ed.zoom = Math.max(0.1, Math.min((cw - 48) / W, (ch - 48) / H));
  ed.panX = (cw - W * ed.zoom) / 2;
  ed.panY = (ch - H * ed.zoom) / 2;
  render();
}

/** Wire this tool's part of the page (buttons, menus, lists); `wireEditor` in index.js calls it once. */
export function wirePointer() {
  /* ---------- Pointer & keyboard ---------- */
  view.addEventListener('contextmenu', (e) => e.preventDefault());
  view.addEventListener('pointerdown', (e) => {
    hideMenus();
    if (typeof Fly !== 'undefined') Fly.mapTouched();
    view.focus();
    view.setPointerCapture(e.pointerId);
    const p = toWorld(e);
    const rightWorks = ['paint', 'wall', 'cliff', 'lower', 'fog', 'scatter', 'erase', 'fill'].includes(ed.tool);
    if (!ed.playerMode && AREA && AREA.f && !ed.spaceDown && e.button !== 1) {
      if (e.button === 2) areaCancel();
      else {
        areaFollow(p);
        areaPlace(e.shiftKey);
      }
      return;
    }
    if (AREA && AREA.box && !AREA.f) areaClear();
    if (ed.playerMode || e.button === 1 || ed.spaceDown || (e.button === 2 && !rightWorks)) {
      ed.drag = { mode: 'pan', sx: e.clientX, sy: e.clientY, px: ed.panX, py: ed.panY, rb: e.button === 2, p };
      return;
    }
    if (ed.tool === 'select') {
      if (ed.sel && ed.multi.size <= 1) {
        const h = handlePos(ed.sel);
        if (Math.hypot((h.x - p.x) * ed.zoom, (h.y - p.y) * ed.zoom) < 10) {
          ed.drag = { mode: 'rotate' };
          return;
        }
      }
      const o = hitObj(p) || (ed.peek && inObj(ed.peek, p.x, p.y) ? ed.peek : null);
      if (e.shiftKey) {
        if (o) {
          toggleSel(o);
          ed.drag = null;
        } else ed.drag = { mode: 'box', a: p, b: p };
        render();
        return;
      }
      if (o && ed.multi.size > 1 && ed.multi.has(o)) {
        let L = selList();
        if (e.altKey) {
          L = cloneSet(L, 0, 0);
          ed.multi = new Set(L);
          ed.sel = L.at(-1);
        }
        ed.drag = { mode: 'gmove', start: p, orig: L.map((q) => [q, q.x, q.y]) };
      } else if (o) {
        if (e.altKey) {
          const c = { ...o };
          mapScene.objects.push(c);
          setSel(c);
        } else setSel(o);
        ed.drag = { mode: 'move', dx: p.x - ed.sel.x, dy: p.y - ed.sel.y };
      } else {
        setSel(null);
        ed.drag = { mode: 'area', a: p, b: p, sx: e.clientX, sy: e.clientY };
      }
      ed.peek = roofUnder(p);
      syncSel();
      render();
    } else if (ed.tool === 'pick') {
      pickAt(p);
    } else if (ed.tool === 'stamp') {
      const d = STAMPS[ed.curStamp],
        pk = ed.picked && ed.picked.type === ed.curStamp;
      const o = {
        type: ed.curStamp,
        x: p.x,
        y: p.y,
        rot: !pk && d.nat && $('randRotChk').checked ? Math.round(Math.random() * 360) : ed.ghostRot,
        scale: pk ? ed.picked.scale : 1,
        flip: pk ? ed.picked.flip : false,
        v: pk ? ed.picked.v : !d.dm && $('randVarChk').checked ? (Math.random() * d.nv) | 0 : curVar[ed.curStamp] || 0,
      };
      const g = { ...o, rot: ed.ghostRot };
      snapObj(g, p.alt);
      o.x = g.x;
      o.y = g.y;
      if (p.alt || !hugWall(o)) jitter(o);
      if (o.type === 'partystart') {
        const old = mapScene.objects.filter((q) => q.type === 'partystart');
        if (old.length) {
          mapScene.objects = mapScene.objects.filter((q) => q.type !== 'partystart');
          toast('Party start moved here. A map has only one.');
        }
      }
      if (o.type === 'partystart') clearOtherPartyStarts();
      caveLen(o);
      mapScene.objects.push(o);
      noteRecent(ed.curStamp, o.v);
      commit();
      render();
      if (isLink(o)) lvPlaceTip(o);
    } else if (ed.tool === 'scatter') {
      ed.drag = { mode: 'scatter', erase: e.button === 2, seen: new Set() };
      if (scatterAt(p, ed.drag)) ed.drag.changed = true;
      render();
    } else if (ed.tool === 'cliff') {
      ed.drag = { mode: 'elev', erase: e.button === 2 };
      if (elevAt(p, ed.drag.erase)) render();
    } else if (ed.tool === 'lower') {
      ed.drag = { mode: 'elev', step: e.button === 2 ? 1 : -1, seen: new Set() };
      if (elevStep(p, ed.drag)) render();
    } else if (ed.tool === 'wall') {
      const gp = gridPt(p);
      ed.drag = { mode: 'wall', a: gp, b: gp, erase: e.button === 2, room: ed.wallMode === 'room' };
      render();
    } else if (ed.tool === 'fog') {
      if (!mapScene.fogOn) {
        setFog(true);
        toast('Fog of war is on. Everything starts hidden; reveal as the party explores.');
      }
      if (e.shiftKey && e.button !== 2) {
        const n = floodReveal(p);
        if (n) commit();
        render();
        return;
      }
      ed.drag = { mode: 'fog', hide: e.button === 2 };
      fogAt(p, ed.drag.hide);
      render();
    } else if (ed.tool === 'fill') {
      if (bucketFill(p, e.button === 2)) commit();
      render();
    } else {
      ed.drag = { mode: 'paint', erase: ed.tool === 'erase' || e.button === 2 };
      if (paintAt(p, ed.drag.erase)) render();
    }
  });
  view.addEventListener('pointermove', (e) => {
    const p = toWorld(e);
    ed.hover = p;
    if (AREA && AREA.f) areaFollow(p);
    if (!ed.drag || ed.drag.mode !== 'pan') ed.peek = roofUnder(p);
    const cx = Math.floor(p.x / CELL),
      cy = Math.floor(p.y / CELL);
    $('cellLbl').textContent =
      cx >= 0 && cy >= 0 && cx < mapScene.cols && cy < mapScene.rows ? `Cell ${cx + 1}, ${cy + 1}` : '';
    if (ed.drag) {
      if (ed.drag.mode === 'pan') {
        ed.panX = ed.drag.px + e.clientX - ed.drag.sx;
        ed.panY = ed.drag.py + e.clientY - ed.drag.sy;
        if (Math.hypot(e.clientX - ed.drag.sx, e.clientY - ed.drag.sy) > 4) ed.drag.pm = true;
      } else if (ed.drag.mode === 'move' && ed.sel) {
        ed.sel.x = p.x - ed.drag.dx;
        ed.sel.y = p.y - ed.drag.dy;
        snapObj(ed.sel, e.altKey);
        if (!e.altKey) hugWall(ed.sel);
        ed.drag.moved = true;
      } else if (ed.drag.mode === 'gmove') {
        let dx = p.x - ed.drag.start.x,
          dy = p.y - ed.drag.start.y;
        if (ed.snapOn && !e.altKey) {
          dx = Math.round(dx / (CELL / 2)) * (CELL / 2);
          dy = Math.round(dy / (CELL / 2)) * (CELL / 2);
        }
        for (const [o, x, y] of ed.drag.orig) {
          o.x = x + dx;
          o.y = y + dy;
        }
        ed.drag.moved = true;
      } else if (ed.drag.mode === 'box') {
        ed.drag.b = p;
      } else if (ed.drag.mode === 'area') {
        ed.drag.b = p;
        if (Math.hypot(e.clientX - ed.drag.sx, e.clientY - ed.drag.sy) > 4) ed.drag.moved = true;
      } else if (ed.drag.mode === 'scatter') {
        if (scatterAt(p, ed.drag)) ed.drag.changed = true;
      } else if (ed.drag.mode === 'rotate' && ed.sel) {
        let a = (Math.atan2(p.y - ed.sel.y, p.x - ed.sel.x) * 180) / Math.PI + 90;
        if (!e.shiftKey) a = Math.round(a / 15) * 15;
        ed.sel.rot = ((Math.round(a) % 360) + 360) % 360;
        ed.drag.moved = true;
        syncSel();
      } else if (ed.drag.mode === 'paint') {
        if (paintAt(p, ed.drag.erase)) ed.drag.changed = true;
      } else if (ed.drag.mode === 'elev') {
        if (ed.drag.step) elevStep(p, ed.drag);
        else elevAt(p, ed.drag.erase);
      } else if (ed.drag.mode === 'fog') {
        fogAt(p, ed.drag.hide);
      } else if (ed.drag.mode === 'wall') {
        ed.drag.b = gridPt(p);
      }
    }
    render();
  });
  view.addEventListener('pointerup', (e) => {
    const dr = ed.drag;
    ed.drag = null;
    if (!dr) {
      render();
      return;
    }
    if (dr.mode === 'wall') {
      if (dr.room ? applyRoom(dr.a, dr.b, dr.erase) : applyWalls(dr.a, dr.b, dr.erase)) commit();
      render();
      return;
    }
    if (dr.mode === 'area') {
      if (dr.moved) {
        AREA.box = areaFromPts(dr.a, dr.b);
        areaShow();
      }
      render();
      return;
    }
    if (dr.mode === 'box') {
      const x0 = Math.min(dr.a.x, dr.b.x),
        x1 = Math.max(dr.a.x, dr.b.x),
        y0 = Math.min(dr.a.y, dr.b.y),
        y1 = Math.max(dr.a.y, dr.b.y);
      for (const o of visibleObjects())
        if (o.x >= x0 && o.x <= x1 && o.y >= y0 && o.y <= y1 && !ed.multi.has(o)) {
          ed.multi.add(o);
          ed.sel = o;
        }
      syncSel();
      render();
      if (ed.multi.size > 1)
        toast(ed.multi.size + ' objects selected · drag one to move them all, Del deletes, Ctrl+C copies');
      return;
    }
    if (dr.mode === 'pan' && dr.rb && !dr.pm && (ed.tool === 'select' || ed.tool === 'pick' || ed.tool === 'stamp')) {
      const o = hitObj(dr.p);
      if (o) {
        if (!ed.multi.has(o)) setSel(o);
        if (ed.tool !== 'select') (setTool('select'), setSel(o));
        showCtx(e.clientX, e.clientY);
      }
      render();
      return;
    }
    if (
      dr.moved ||
      dr.mode === 'paint' ||
      dr.mode === 'elev' ||
      dr.mode === 'fog' ||
      (dr.mode === 'scatter' && dr.changed)
    )
      commit();
    render();
  });
  view.addEventListener('pointerleave', () => {
    ed.hover = null;
    ed.peek = null;
    $('cellLbl').textContent = '';
    render();
  });
  view.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const p = toWorld(e);
      setZoom(ed.zoom * Math.exp(-e.deltaY * 0.0015), p.sx, p.sy);
    },
    { passive: false },
  );
  window.addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'select' || tag === 'textarea') return;
    if ($('modal').classList.contains('open')) {
      if (e.key === 'Escape') closeModal();
      return;
    }
    if (openDlg()) {
      if (e.key === 'Escape') closeDlgs();
      return;
    }
    const k = e.key.toLowerCase(),
      mod = e.ctrlKey || e.metaKey;
    if (AREA && AREA.box && !ed.playerMode) {
      if (k === 'escape') {
        e.preventDefault();
        AREA.f ? areaCancel() : areaClear();
        return;
      }
      if (AREA.f && mod) {
        e.preventDefault();
        if (k === 'z') areaCancel();
        return;
      } // no undo/save/copy halfway through a move
      if (!AREA.f && (k === 'delete' || k === 'backspace')) {
        e.preventDefault();
        areaDo('delObj');
        return;
      }
      if (!AREA.f && mod && (k === 'z' || k === 'y')) areaClear();
    }
    if (ed.playerMode && !mod) {
      if (k === 'escape' || k === 'p') setPlayer(false);
      else if (k === 'h' && e.shiftKey) toggleRoofs();
      else if (k === 'g') {
        mapScene.grid.show = !mapScene.grid.show;
        commit();
        render();
      } else if (k === '0') fit();
      return;
    }
    if (mod && k === 'z') {
      e.preventDefault();
      e.shiftKey ? redo() : undo();
      return;
    }
    if (mod && k === 'y') {
      e.preventDefault();
      redo();
      return;
    }
    if (mod && k === 'd') {
      e.preventDefault();
      duplicate();
      return;
    }
    if (mod && k === 's') {
      e.preventDefault();
      quickSave();
      return;
    }
    if (mod && k === 'o') {
      e.preventDefault();
      $('openBtn').click();
      return;
    }
    if (mod && k === 'c') {
      if (selList().length) {
        e.preventDefault();
        copySel();
      }
      return;
    }
    if (mod && k === 'x') {
      if (selList().length) {
        e.preventDefault();
        copySel();
        removeSel();
      }
      return;
    }
    if (mod && k === 'v') {
      e.preventDefault();
      pasteClip();
      return;
    }
    if (mod && k === 'a') {
      e.preventDefault();
      setTool('select');
      ed.multi = new Set(visibleObjects());
      ed.sel = [...ed.multi].at(-1) || null;
      syncSel();
      render();
      toast(ed.multi.size + ' objects selected');
      return;
    }
    if (mod || (e.altKey && k !== 'alt')) return;
    if (k === ' ') {
      ed.spaceDown = true;
      e.preventDefault();
      return;
    }
    if (k === 'escape') {
      if (!$('ctxMenu').hidden || document.querySelector('.pop:not([hidden])')) {
        hideMenus();
        return;
      }
      if (!$('checkPanel').hidden) {
        showCheck(false);
        return;
      }
      if (!$('mapPanel').hidden) {
        showMap(false);
        return;
      }
      if (Fly.isOpen() && !Fly.pinned) {
        Fly.close(true);
        return;
      }
      setSel(null);
      render();
      return;
    }
    if (k === '?' || (k === 'h' && !e.shiftKey)) {
      showDlg('helpDlg');
      return;
    }
    if (k === 'h' && e.shiftKey) {
      toggleRoofs();
      return;
    }
    const SETKEY = { 1: 'nature', 2: 'made', 3: 'vehicle', 4: 'trap', 5: 'fx', 6: 'rule', 7: 'inter', n: 'nature' };
    if (SETKEY[k]) {
      document.querySelector(`#tools button[data-set="${SETKEY[k]}"]`).click();
      Fly.close(true);
      return;
    }
    if (k === 'v') setTool('select');
    else if (k === 's') setTool('stamp');
    else if (k === 'b') setTool('paint');
    else if (k === 'e') setTool('erase');
    else if (k === 'w') setTool('wall');
    else if (k === 'c') setTool(e.shiftKey ? 'lower' : 'cliff');
    else if (k === 'k') setTool('fill');
    else if (k === 'u') setTool('scatter');
    else if (k === 'f' && e.shiftKey) flipSel();
    else if (k === 'f') setTool('fog');
    else if (k === 'i') {
      if (ed.hover) pickAt(ed.hover);
      else setTool('pick');
    } else if (k === 't') setTileView(!ed.tileView);
    else if (k === 'p') setPlayer(true);
    else if (k === '/') {
      e.preventDefault();
      Fly.open(true);
      $('stampSearch').focus();
      $('stampSearch').select();
    } else if (k === 'g') {
      mapScene.grid.show = !mapScene.grid.show;
      commit();
      render();
    } else if (k === 'pageup' || k === 'pagedown') {
      e.preventDefault();
      lvStep(k === 'pageup' ? 1 : -1);
    } else if (k === '0') fit();
    else if (k === '+' || k === '=') setZoom(ed.zoom * 1.25);
    else if (k === '-' || k === '_') setZoom(ed.zoom / 1.25);
    else if (k === 'r') {
      const d = e.shiftKey ? -90 : 90;
      if (selList().length && ed.tool === 'select') rotSel(d);
      else {
        ed.ghostRot = (((ed.ghostRot + d) % 360) + 360) % 360;
        render();
      }
    } else if (k === 'x') {
      if (ed.sel && ed.multi.size <= 1) stepVar(e.shiftKey ? -1 : 1);
      else if (ed.tool === 'stamp' && libTiles[ed.curStamp]) libTiles[ed.curStamp].step(e.shiftKey ? -1 : 1);
      else if (ed.tool === 'wall' && libTiles[ed.curWall]) libTiles[ed.curWall].step(e.shiftKey ? -1 : 1);
    } else if ((k === 'delete' || k === 'backspace') && selList().length) {
      e.preventDefault();
      removeSel();
    } else if ((k === '[' || k === ']') && selList().length) {
      for (const o of selList()) o.scale = Math.max(0.25, Math.min(4, +(o.scale + (k === ']' ? 0.1 : -0.1)).toFixed(2)));
      commit();
      syncSel();
      render();
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.key === ' ') ed.spaceDown = false;
  });
}
