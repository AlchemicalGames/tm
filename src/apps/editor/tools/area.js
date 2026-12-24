// The area box (delete, move, copy), multi-select, copy and paste, the right-click menu, dialogs and the empty-map prompt.
//
// The map it works on is the level on the drawing board (mapScene); finished changes go through commit() in ../session.js.
import { ed } from './state.js';
import { showCheck } from './check-button.js';
import { nextFrame } from '../frame.js';
import { prefs, uiScale } from '../prefs.js';
import { commit, resizeMap, revertBoard, touchTerr } from '../session.js';
import { $ } from './page.js';
import { Fly, hideMenus, pickAt } from './flyout.js';
import { render } from './place.js';
import { fit } from './pointer.js';
import { view } from './scene.js';
import { duplicate, flipSel, removeSel, reorder, rotSel, selList, setSel, setTool, syncSel } from './selection.js';
import { syncUI, toast, toggleRoofs, updateExpInfo } from './settings.js';
import { pixelRatio } from '../../../engine/quality.js';
import { drawObj, mapScene, pat } from '../../../engine/scene/index.js';
import { CELL, SOLID, STAMPS } from '../../../stamps/art/index.js';
import { fillIcons, iconSvg } from '../../../ui/icons.js';

/* overlay: every selected object, and the selection box */
/* ---------- v45: area box. Select tool, drag on empty ground → the top bar asks what to do with it ---------- */
export const AREA = { box: null, f: null };
export const AREA_STRUCT = new Set(['door', 'doubledoor', 'irondoor', 'archway', 'portcullis', 'farmgate']);
export const areaStruct = (o) => {
  const d = STAMPS[o.type];
  return !!(d && (d.wall || d.cat === 'Walls & doors' || AREA_STRUCT.has(o.type)));
};
export function areaFromPts(a, b) {
  const fx = (v) => Math.floor(v / CELL);
  let x0 = Math.min(fx(a.x), fx(b.x)),
    x1 = Math.max(fx(a.x), fx(b.x)),
    y0 = Math.min(fx(a.y), fx(b.y)),
    y1 = Math.max(fx(a.y), fx(b.y));
  x0 = Math.max(0, x0);
  y0 = Math.max(0, y0);
  x1 = Math.min(mapScene.cols - 1, x1);
  y1 = Math.min(mapScene.rows - 1, y1);
  return x0 > x1 || y0 > y1 ? null : { x0, y0, x1, y1 };
}
// objects whose centre is in the box (edges included, so the walls around a boxed room come along with "All")
export function areaObjs(b, all) {
  const X0 = b.x0 * CELL - 1,
    X1 = (b.x1 + 1) * CELL + 1,
    Y0 = b.y0 * CELL - 1,
    Y1 = (b.y1 + 1) * CELL + 1;
  return mapScene.objects.filter((o) => o.x >= X0 && o.x <= X1 && o.y >= Y0 && o.y <= Y1 && (all || !areaStruct(o)));
}
export function areaCells(b) {
  const out = [];
  for (let y = b.y0; y <= b.y1; y++)
    for (let x = b.x0; x <= b.x1; x++) {
      const k = x + ',' + y;
      out.push({ dx: x - b.x0, dy: y - b.y0, t: mapScene.terrain[k], e: mapScene.elev[k] });
    }
  return out;
}
export function areaWipe(b) {
  for (let y = b.y0; y <= b.y1; y++)
    for (let x = b.x0; x <= b.x1; x++) {
      const k = x + ',' + y;
      delete mapScene.terrain[k];
      delete mapScene.elev[k];
    }
}
export const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
export function areaShow() {
  const h = document.querySelector('header'),
    bar = $('areaBar');
  if (!h || !bar) return;
  const on = !!(AREA && AREA.box);
  h.classList.toggle('area', on);
  bar.hidden = !on;
  if (!on) return;
  const b = AREA.box,
    f = AREA.f,
    w = b.x1 - b.x0 + 1,
    hh = b.y1 - b.y0 + 1;
  $('areaActs').hidden = !!f;
  $('areaActs').style.display = f ? 'none' : 'contents';
  $('areaTip').hidden = !f;
  if (f) {
    const what = f.all ? 'everything' : plural(f.items.length, 'object');
    $('areaInfo').textContent = (f.kind === 'mov' ? 'Moving ' : 'Copying ') + what;
    $('areaTip').textContent =
      'Click to place' +
      (f.kind === 'cop' ? ' · Shift+click places and keeps copying' : '') +
      ' · Esc or right-click cancels';
    $('areaCancel').title = 'Cancel (Esc)';
    return;
  }
  const all = areaObjs(b, true),
    n = all.filter((o) => !areaStruct(o)).length,
    ws = all.length - n;
  $('areaInfo').textContent =
    `Area ${w}×${hh} · ${plural(n, 'object')}` +
    (ws ? ` · ${ws} wall${ws === 1 ? '' : 's'}/door${ws === 1 ? '' : 's'}` : '');
}
export function areaFollow(p) {
  const f = AREA && AREA.f;
  if (!f || !p) return;
  const b = AREA.box,
    w = b.x1 - b.x0 + 1,
    h = b.y1 - b.y0 + 1;
  const dx = Math.floor(p.x / CELL) - Math.floor((w - 1) / 2) - b.x0,
    dy = Math.floor(p.y / CELL) - Math.floor((h - 1) / 2) - b.y0;
  if (dx === f.dx && dy === f.dy) return;
  f.dx = dx;
  f.dy = dy;
  for (const it of f.items) {
    it.o.x = it.x + dx * CELL;
    it.o.y = it.y + dy * CELL;
  }
}
export function areaDo(act) {
  const b = AREA && AREA.box;
  if (!b || AREA.f) return;
  const kind = act.slice(0, 3),
    all = act.endsWith('All');
  const objs = areaObjs(b, all);
  if (!all && !objs.length) {
    toast('There are no objects in the box. Use “All” to include ground and walls.');
    return;
  }
  if (kind === 'del') {
    mapScene.objects = mapScene.objects.filter((o) => !objs.includes(o));
    if (all) areaWipe(b);
    setSel(null);
    AREA.box = null;
    areaShow();
    commit();
    render();
    toast(
      all
        ? 'Cleared the box (objects, walls and ground). Ctrl+Z brings it back.'
        : `Deleted ${plural(objs.length, 'object')}. Ctrl+Z brings ${objs.length === 1 ? 'it' : 'them'} back.`,
    );
    return;
  }
  const cells = all ? areaCells(b) : null;
  let items = objs;
  if (kind === 'cop') {
    items = objs.filter((o) => o.type !== 'partystart').map((o) => ({ ...o }));
    if (!items.length && !all) {
      toast('The Party start can’t be copied (a map has only one).');
      return;
    }
  } else {
    mapScene.objects = mapScene.objects.filter((o) => !objs.includes(o));
    if (all) areaWipe(b);
  }
  setSel(null);
  AREA.f = { kind, all, cells, items: items.map((o) => ({ o, x: o.x, y: o.y })), dx: 0, dy: 0 };
  if (kind === 'mov' && all) touchTerr();
  areaShow();
  if (ed.hover) areaFollow(ed.hover);
  view.focus && view.focus({ preventScroll: true });
  render();
}
export function areaPlace(keep) {
  const f = AREA.f,
    b = AREA.box;
  if (!f) return;
  const DX = f.dx,
    DY = f.dy,
    W = mapScene.cols * CELL,
    H = mapScene.rows * CELL,
    out = [];
  let lost = 0;
  if (f.cells) {
    for (const c of f.cells) {
      const x = b.x0 + c.dx + DX,
        y = b.y0 + c.dy + DY;
      if (x < 0 || y < 0 || x >= mapScene.cols || y >= mapScene.rows) continue;
      const k = x + ',' + y;
      if (c.t) mapScene.terrain[k] = c.t;
      else delete mapScene.terrain[k];
      if (c.e) mapScene.elev[k] = c.e;
      else delete mapScene.elev[k];
    }
    touchTerr();
  }
  for (const it of f.items) {
    const o = f.kind === 'cop' ? { ...it.o } : it.o;
    if (o.x < 0 || o.y < 0 || o.x > W || o.y > H) {
      lost++;
      continue;
    }
    mapScene.objects.push(o);
    out.push(o);
  }
  const again = keep && f.kind === 'cop';
  if (!again) {
    AREA.f = null;
    AREA.box = null;
    areaShow();
    ed.multi = new Set(out);
    ed.sel = out.at(-1) || null;
  }
  commit();
  syncSel();
  render();
  if (lost) toast(`${plural(lost, 'object')} landed off the map and ${lost === 1 ? 'was' : 'were'} left out.`);
  else if (again) toast('Placed a copy. Click again for another, Esc to stop.');
}
export function areaCancel() {
  const f = AREA && AREA.f;
  if (!f) return;
  AREA.f = null;
  AREA.box = null;
  if (f.kind === 'mov') {
    revertBoard();
    syncUI();
  }
  areaShow();
  render();
}
export function areaClear() {
  if (!AREA || !AREA.box) return;
  if (AREA.f) areaCancel();
  else {
    AREA.box = null;
    areaShow();
    render();
  }
}
export function drawAreaUI(g) {
  if (!AREA || ed.playerMode) return;
  const dg = ed.drag && ed.drag.mode === 'area' && ed.drag.moved ? areaFromPts(ed.drag.a, ed.drag.b) : null,
    b = AREA.box || dg;
  if (!b) return;
  const dpr = pixelRatio('full'),
    s = ed.zoom * dpr,
    px = dpr / s,
    f = AREA.f,
    DX = f ? f.dx : 0,
    DY = f ? f.dy : 0,
    w = (b.x1 - b.x0 + 1) * CELL,
    h = (b.y1 - b.y0 + 1) * CELL,
    x = (b.x0 + DX) * CELL,
    y = (b.y0 + DY) * CELL;
  g.save();
  g.setTransform(s, 0, 0, s, ed.panX * dpr, ed.panY * dpr);
  if (f) {
    if (f.kind === 'mov') {
      g.setLineDash([4 * px, 4 * px]);
      g.strokeStyle = 'rgba(232,182,95,.55)';
      g.lineWidth = 1.2 * px;
      g.strokeRect(b.x0 * CELL, b.y0 * CELL, w, h);
    }
    if (f.cells) {
      for (const c of f.cells) {
        const cx = b.x0 + c.dx + DX,
          cy = b.y0 + c.dy + DY;
        if (cx < 0 || cy < 0 || cx >= mapScene.cols || cy >= mapScene.rows) continue;
        g.fillStyle = pat(g, c.t || mapScene.bg);
        g.fillRect(cx * CELL, cy * CELL, CELL, CELL);
        if (c.e) {
          g.fillStyle = 'rgba(255,240,200,' + 0.08 * c.e + ')';
          g.fillRect(cx * CELL, cy * CELL, CELL, CELL);
        }
      }
    }
    const ppc = s * CELL;
    for (const it of f.items) {
      try {
        drawObj(g, it.o, f.kind === 'cop' ? 0.85 : 1, ppc);
      } catch (e) { /* a stamp that can't draw is left out of the preview */ }
    }
  }
  g.fillStyle = f ? 'rgba(201,154,75,.06)' : 'rgba(201,154,75,.14)';
  g.fillRect(x, y, w, h);
  g.setLineDash(f || dg ? [] : [7 * px, 4 * px]);
  g.strokeStyle = '#e8b65f';
  g.lineWidth = 2 * px;
  g.strokeRect(x, y, w, h);
  g.restore();
}
export function drawMultiUI(g) {
  const L = selList(),
    s = ed.zoom * pixelRatio('full');
  if (L.length < 2 && !(ed.drag && ed.drag.mode === 'box')) return;
  g.save();
  g.setTransform(s, 0, 0, s, ed.panX * pixelRatio('full'), ed.panY * pixelRatio('full'));
  if (L.length > 1)
    for (const o of L) {
      const d = STAMPS[o.type],
        w = d.w * o.scale * CELL * (o.len || 1),
        h = d.h * o.scale * CELL;
      g.save();
      g.translate(o.x, o.y);
      g.rotate((o.rot * Math.PI) / 180);
      g.strokeStyle = '#e8b65f';
      g.lineWidth = (1.5 / s) * pixelRatio('full');
      g.setLineDash([5 / s, 4 / s]);
      g.strokeRect(-w / 2, -h / 2, w, h);
      g.restore();
    }
  if (ed.drag && ed.drag.mode === 'box') {
    const a = ed.drag.a,
      b = ed.drag.b;
    g.fillStyle = 'rgba(201,154,75,.12)';
    g.strokeStyle = '#e8b65f';
    g.lineWidth = (1.2 / s) * pixelRatio('full');
    g.setLineDash([]);
    g.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
    g.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
  }
  g.restore();
}
/* copy and paste (also between maps: the clipboard is kept in this browser) */
export function copySel() {
  const L = selList().filter((o) => o.type !== 'partystart');
  if (!L.length) return;
  let cx = 0,
    cy = 0;
  for (const o of L) {
    cx += o.x / L.length;
    cy += o.y / L.length;
  }
  ed.clip = { items: L.map((o) => ({ ...o, x: o.x - cx, y: o.y - cy })) };
  try {
    prefs.setItem('clip', JSON.stringify(ed.clip));
  } catch (e) { /* storage blocked: carry on without it */ }
  toast(`Copied ${L.length} object${L.length === 1 ? '' : 's'}. Ctrl+V pastes at the mouse.`);
}
export function pasteClip() {
  if (!ed.clip) {
    try {
      ed.clip = JSON.parse(prefs.getItem('clip') || 'null');
    } catch (e) { /* storage blocked: carry on without it */ }
  }
  if (!ed.clip || !ed.clip.items || !ed.clip.items.length) {
    toast('Nothing copied yet. Select something and press Ctrl+C.');
    return;
  }
  const at = ed.hover || { x: (mapScene.cols * CELL) / 2, y: (mapScene.rows * CELL) / 2 },
    cx = Math.round(at.x / CELL) * CELL,
    cy = Math.round(at.y / CELL) * CELL,
    out = [];
  for (const it of ed.clip.items) {
    if (!STAMPS[it.type]) continue;
    const o = { ...it, x: it.x + cx, y: it.y + cy };
    mapScene.objects.push(o);
    out.push(o);
  }
  setTool('select');
  ed.multi = new Set(out);
  ed.sel = out.at(-1) || null;
  commit();
  syncSel();
  render();
  toast(`Pasted ${out.length} object${out.length === 1 ? '' : 's'}`);
}
/* right-click menu on objects */
export function showCtx(x, y) {
  const m = $('ctxMenu'),
    L = selList(),
    one = L.length === 1;
  m.textContent = '';
  const add = (icon, label, key, fn) => {
    const b = document.createElement('button');
    b.setAttribute('role', 'menuitem');
    b.innerHTML = iconSvg(icon, 15);
    b.append(label);
    if (key) {
      const k = document.createElement('kbd');
      k.textContent = key;
      b.appendChild(k);
    }
    b.onclick = () => {
      hideMenus();
      fn();
    };
    m.appendChild(b);
  };
  const hr = () => m.appendChild(document.createElement('hr'));
  if (one) add('pick', 'Pick up (place more)', 'I', () => pickAt({ x: ed.sel.x, y: ed.sel.y }));
  add('copy', 'Duplicate', 'Ctrl+D', duplicate);
  add('copy', 'Copy', 'Ctrl+C', copySel);
  hr();
  add('rotate', 'Turn 90°', 'R', () => rotSel(90));
  add('flip', 'Flip', 'Shift+F', flipSel);
  add('front', 'Bring to front', '', () => reorder(true));
  add('back', 'Send to back', '', () => reorder(false));
  hr();
  add('trash', L.length > 1 ? `Delete ${L.length} objects` : 'Delete', 'Del', removeSel);
  m.hidden = false;
  const f = uiScale.f || 1,
    r = m.getBoundingClientRect();
  m.style.left = Math.min(x, innerWidth - r.width - 8) / f + 'px';
  m.style.top = Math.min(y, innerHeight - r.height - 8) / f + 'px';
  m.querySelector('button').focus();
}
/* dialogs */
export const openDlg = () => [...document.querySelectorAll('.dlg')].some((d) => !d.hidden);
export function showDlg(id) {
  closeDlgs();
  const d = $(id);
  d.hidden = false;
  fillIcons(d);
  const f = d.querySelector('.primary') || d.querySelector('button');
  if (f) f.focus();
}
export function closeDlgs() {
  document.querySelectorAll('.dlg').forEach((d) => {
    if (!d.hidden && d.id === 'welcome')
      try {
        prefs.setItem('welcomed', '1');
      } catch (e) { /* storage blocked: carry on without it */ }
    d.hidden = true;
  });
  view.focus();
}
/** The New map dialog as an ordinary New (the toolbar) or as the empty start's New / Open prompt. */
function newDlgMode(start) {
  $('newT').textContent = start ? 'Start a map' : 'New map';
  $('newOpenMap').hidden = !start;
  $('newDlg').querySelector('[data-new="blank"]').hidden = start;
  $('newHint').hidden = start;
  $('newRecent').hidden = true;
  if (start) dispatchEvent(new Event('tm1:startdlg')); // files.js fills in the last 5 maps
}
export function showStartDlg() {
  newDlgMode(true);
  showDlg('newDlg');
}
/* map settings drawer */
export function showMap(on) {
  if (on) showCheck(false);
  $('mapPanel').hidden = !on;
  $('mapBtn').classList.toggle('on', on);
  $('mapBtn').setAttribute('aria-expanded', on);
  if (on) {
    fillIcons($('mapPanel'));
    $('bgSel').focus();
  }
}
export const PAPERS = { clean: [false, false, false], parch: [true, true, false], old: [true, true, true] };
/* empty state on a blank map */
export function syncEmpty() {
  const blank =
    !Object.keys(mapScene.terrain).length &&
    !Object.keys(mapScene.elev).length &&
    mapScene.objects.every((o) => o.type === 'partystart') &&
    mapScene.bg !== SOLID;
  $('emptyState').hidden = !blank || ed.playerMode || openDlg();
}

/** Wire this tool's part of the page (buttons, menus, lists); `wireEditor` in index.js calls it once. */
export function wireArea() {
  document
    .querySelectorAll('#areaBar [data-area]')
    .forEach((bt) => bt.addEventListener('click', () => areaDo(bt.dataset.area)));
  {
    const c = $('areaCancel');
    if (c)
      c.addEventListener('click', () => {
        AREA.f ? areaCancel() : areaClear();
      });
  }
  document.querySelectorAll('.dlg').forEach((d) => {
    d.addEventListener('pointerdown', (e) => {
      if (e.target === d) closeDlgs();
    });
    d.querySelectorAll('[data-close]').forEach((b) => (b.onclick = closeDlgs));
  });
  $('helpBtn').onclick = () => showDlg('helpDlg');
  $('tourBtn').onclick = () => showDlg('welcome');
  $('exportTop').onclick = () => {
    updateExpInfo();
    showDlg('expDlg');
  };
  $('newBtn').onclick = () => {
    newDlgMode(false);
    showDlg('newDlg');
  };
  $('newOpenMap').onclick = () => {
    closeDlgs();
    $('openBtn').click();
  };
  document.querySelectorAll('[data-new]').forEach(
    (b) =>
      (b.onclick = () => {
        const k = b.dataset.new,
          sz = $('newSize').value;
        closeDlgs();
        if (sz) {
          const [c, r] = sz.split('x');
          resizeMap(c, r);
        }
        if (k === 'under') $('newCave').click();
        else {
          if (k === 'outdoor') mapScene.bg = 'grass';
          $('newMap').click();
        }
        $('newSize').value = '';
        fit();
      }),
  );
  $('mapBtn').onclick = () => showMap($('mapPanel').hidden);
  $('mapClose').onclick = () => showMap(false);
  $('edgeSel').onchange = (e) => {
    mapScene.smooth = e.target.value === '1';
    $('smoothChk').checked = mapScene.smooth;
    commit();
    render();
  };
  $('paperSel').onchange = (e) => {
    const v = PAPERS[e.target.value];
    if (!v) return;
    [mapScene.grain, mapScene.paper, mapScene.coffee] = v;
    commit();
    render();
  };
  /* header toggles */
  $('gridBtn').onclick = () => {
    mapScene.grid.show = !mapScene.grid.show;
    commit();
    render();
  };
  $('roofBtn').onclick = () => toggleRoofs();
  document.querySelectorAll('[data-es]').forEach(
    (b) =>
      (b.onclick = () => {
        setTool(b.dataset.es);
        Fly.open(true);
        $('emptyState').hidden = true;
      }),
  );
  $('esCave').onclick = () => $('newCave').click();
  /* interface size choice (this screen only) */
  $('uiSel').value = uiScale.pref;
  $('uiSel').onchange = (e) => {
    uiScale.set(e.target.value);
    nextFrame(() => {
      render();
    });
  };
}
