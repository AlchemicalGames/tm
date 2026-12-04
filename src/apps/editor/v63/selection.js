// Selection, the object card and switching tools.
//
// Moved from the frozen v63 editor (the code is v63's own, reformatted; see tm1/tm0.3-notes.md "How the editor was moved").
// The map it works on is the level on the drawing board (mapScene); finished changes go through commit() in ../session.js.
import './pointer.js'; // load order: this file's code runs after the one before it, as in v63
import { ed } from './vars.js';
import { caveLen } from '../../shared/links.js';
import { commit } from '../session.js';
import { AREA, areaClear } from './area.js';
import { $ } from './basics.js';
import { lastOf, syncCur, syncOpts } from './flyout.js';
import { fillTo } from './levels-ui.js';
import { fillCatSel, filterLib, setSub, showTab } from './library.js';
import { render, snapObj } from './place.js';
import { view } from './scene.js';
import { toast } from './settings.js';
import { trapSfx } from './trap-preview-2.js';
import { curVar } from './walls.js';
import { hidOK, isLink, isTrap, mapScene, sprite, trapKind } from '../../../engine/scene/index.js';
import { CELL, SECRET_DOORS, STAMPS } from '../../../stamps/art/index.js';

/* ---------- Selection actions (v22: several objects at once) ---------- */
ed.multi = new Set();
ed.picked = null;
ed.wallMode = 'line';
ed.clip = null;
export const selList = () =>
  ed.multi.size ? [...ed.multi].filter((o) => mapScene.objects.includes(o)) : ed.sel ? [ed.sel] : [];
export function setSel(o) {
  ed.sel = o || null;
  ed.multi = new Set(ed.sel ? [ed.sel] : []);
  syncSel();
}
export function toggleSel(o) {
  if (ed.multi.has(o)) {
    ed.multi.delete(o);
    ed.sel = ed.multi.size ? [...ed.multi].at(-1) : null;
  } else {
    ed.multi.add(o);
    ed.sel = o;
  }
  syncSel();
}
export function removeSel() {
  const L = selList();
  if (!L.length) return;
  mapScene.objects = mapScene.objects.filter((o) => !L.includes(o));
  setSel(null);
  commit();
  render();
  if (L.length > 1) toast(`Deleted ${L.length} objects. Undo brings them back.`);
}
export function cloneSet(L, dx, dy) {
  const out = [];
  for (const o of L) {
    if (o.type === 'partystart') continue;
    const c = { ...o, x: o.x + dx, y: o.y + dy };
    mapScene.objects.push(c);
    out.push(c);
  }
  return out;
}
export function duplicate() {
  const L = selList();
  if (!L.length) return;
  if (L.length === 1 && L[0].type === 'partystart') {
    toast('A map has only one Party start. Drag it to move it.');
    return;
  }
  const out = cloneSet(L, CELL, CELL);
  if (!out.length) return;
  ed.multi = new Set(out);
  ed.sel = out.at(-1);
  commit();
  syncSel();
  render();
}
export function reorder(front) {
  const L = selList();
  if (!L.length) return;
  const rest = mapScene.objects.filter((o) => !L.includes(o));
  mapScene.objects = front ? [...rest, ...L] : [...L, ...rest];
  commit();
  render();
}
export function rotSel(d) {
  const L = selList();
  if (!L.length) return;
  if (L.length === 1) {
    const o = L[0];
    o.rot = (((o.rot + d) % 360) + 360) % 360;
    snapObj(o);
  } else {
    let cx = 0,
      cy = 0;
    for (const o of L) {
      cx += o.x / L.length;
      cy += o.y / L.length;
    }
    cx = Math.round(cx / (CELL / 2)) * (CELL / 2);
    cy = Math.round(cy / (CELL / 2)) * (CELL / 2);
    const r = (d * Math.PI) / 180,
      c = Math.round(Math.cos(r)),
      s = Math.round(Math.sin(r));
    for (const o of L) {
      const x = o.x - cx,
        y = o.y - cy;
      o.x = cx + x * c - y * s;
      o.y = cy + x * s + y * c;
      o.rot = (((o.rot + d) % 360) + 360) % 360;
    }
  }
  commit();
  syncSel();
  render();
}
export function flipSel() {
  const L = selList();
  for (const o of L) o.flip = !o.flip;
  if (L.length) {
    commit();
    syncSel();
    render();
  }
}
$('trapPrev').onclick = () => {
  if (ed.sel && isTrap(ed.sel)) {
    ed.edAnims.push({ o: ed.sel, t0: performance.now(), seed: (Math.random() * 1e6) | 0 });
    trapSfx(trapKind(ed.sel).k);
    render();
  }
};
$('delBtn').onclick = removeSel;
$('dupBtn').onclick = duplicate;
$('toFront').onclick = () => reorder(true);
$('toBack').onclick = () => reorder(false);
$('flipBtn').onclick = flipSel;
$('rotBtn').onclick = () => rotSel(90);
$('selClose').onclick = () => {
  setSel(null);
  render();
};
$('selRot').oninput = (e) => {
  if (ed.sel) {
    ed.sel.rot = +e.target.value;
    syncSel();
    render();
  }
};
$('selRot').onchange = () => commit();
$('selScale').oninput = (e) => {
  if (ed.sel) {
    ed.sel.scale = +e.target.value;
    syncSel();
    render();
  }
};
$('selScale').onchange = () => commit();
export const lrLabel = (v) => (v <= 0 ? 'Off' : (+v).toFixed(2) + '×');
$('selLr').oninput = (e) => {
  if (ed.sel) {
    const v = +e.target.value;
    if (v === 1) delete ed.sel.lr;
    else ed.sel.lr = v;
    $('selLrV').textContent = lrLabel(v);
    render();
  }
};
$('selLr').onchange = () => commit();
export function stepVar(dir) {
  if (!ed.sel) return;
  const n = STAMPS[ed.sel.type].nv || 3;
  ed.sel.v = ((((ed.sel.v || 0) + dir) % n) + n) % n;
  caveLen(ed.sel);
  commit();
  syncSel();
  render();
}
$('varPrev').onclick = () => stepVar(-1);
$('varNext').onclick = () => stepVar(1);
export function syncSel() {
  const L = selList(),
    on = L.length > 0;
  $('selPanel').hidden = !on || ed.playerMode;
  if (!on) return;
  if (L.length > 1) {
    $('selName').textContent = L.length + ' objects selected';
    $('selOne').hidden = true;
    $('trapPrev').hidden = true;
    return;
  }
  $('selOne').hidden = false;
  const d = STAMPS[ed.sel.type];
  $('selName').textContent = d.name + (d.vn ? ' · ' + d.vn[(ed.sel.v || 0) % d.vn.length] : '');
  $('trapPrev').hidden = !d.dm || ed.sel.type === 'token';
  $('selRot').value = ed.sel.rot;
  $('selRotV').textContent = Math.round(ed.sel.rot) + '°';
  $('selScale').value = ed.sel.scale;
  $('selScaleV').textContent = (+ed.sel.scale).toFixed(2) + '×';
  $('selFlip').checked = ed.sel.flip;
  $('flipBtn').classList.toggle('on', !!ed.sel.flip);
  const lit = !!d.light;
  $('lrRow').hidden = !lit;
  if (lit) {
    const v = ed.sel.lr === undefined ? 1 : ed.sel.lr;
    $('selLr').value = v;
    $('selLrV').textContent = lrLabel(v);
  }
  const nv = d.nv || 3;
  $('varRow').hidden = nv < 2;
  $('varV').textContent = (ed.sel.v || 0) + 1 + ' / ' + nv;
  {
    const lk = isLink(ed.sel),
      sd = SECRET_DOORS.has(ed.sel.type),
      ho = !lk && !sd && hidOK(ed.sel);
    $('lnkRow').hidden = $('lnkRow2').hidden = !lk;
    $('secRow').hidden = !(lk || sd || ho);
    if (lk) fillTo(ed.sel);
    if (lk || sd || ho) $('selSecret').checked = !!ed.sel.hid;
    const tk = ed.sel.type === 'token';
    $('nameRow').hidden = !tk;
    if (tk && document.activeElement !== $('selNm')) $('selNm').value = ed.sel.nm || '';
  }
}
/* ---------- Tools & libraries (v22) ---------- */
export const HINTS = {
  select:
    'Click to select · drag on empty ground for area actions · Shift+drag box-selects · drag the round handle to turn · right-click for more',
  stamp: 'Click to place · R turns · X next variant · Alt places off the grid · I picks up a stamp under the mouse',
  paint: 'Drag to paint · right-drag erases · I picks up the ground under the mouse',
  fill: 'Click to fill an area of the same ground (stops at walls) · right-click fills with the base ground',
  erase: 'Drag to return ground to the base ground',
  cliff: 'Drag to raise ground to the chosen level · right-drag flattens it · cliffs appear where it drops',
  lower: 'Drag to lower ground one level (each stroke steps down once) · right-drag raises it one level',
  scatter: 'Drag to scatter plants and rocks that suit the ground · right-drag removes them',
  fog: 'Drag to reveal · right-drag hides · Shift+click reveals a whole room · P for Player view',
  wall: 'Drag along grid lines (45° works) · right-drag removes · doors are placed like stamps',
  pick: 'Click a stamp, wall or ground to pick it up',
};
export const RAIL_OF = { erase: 'paint', cliff: 'paint', lower: 'paint', fill: 'paint', scatter: 'stamp' };
export const PANE_OF = {
  stamp: 'stamps',
  scatter: 'stamps',
  wall: 'walls',
  paint: 'terrain',
  erase: 'terrain',
  cliff: 'terrain',
  lower: 'terrain',
  fill: 'terrain',
};
export function setTool(t) {
  if (t === 'stamp' && STAMPS[ed.curStamp]) lastOf[setSub(ed.curStamp)[0]] = ed.curStamp;
  if (typeof AREA !== 'undefined' && AREA && AREA.box && t !== ed.tool) areaClear();
  ed.tool = t;
  if (t !== 'select' && t !== 'pick') {
    setSel(null);
  }
  const rt = RAIL_OF[t] || t;
  if (t === 'scatter') ed.stampSet = 'nature';
  document
    .querySelectorAll('#tools button')
    .forEach((b) =>
      b.classList.toggle('on', b.dataset.tool === rt && (!b.dataset.set || b.dataset.set === ed.stampSet)),
    );
  // TM1.0.4: the rail's Stamps button and the library's kind chips (not counted as rail tools: class cur)
  $('stampRail').classList.toggle('cur', rt === 'stamp');
  document.querySelectorAll('#setChips [data-setchip]').forEach((c) => c.classList.toggle('cur', c.dataset.setchip === ed.stampSet));
  document.querySelectorAll('[data-stamp]').forEach((b) => {
    const on =
      (t === 'stamp' &&
        b.dataset.stamp === ed.curStamp &&
        (b.dataset.v === undefined || +b.dataset.v === (curVar[ed.curStamp] || 0))) ||
      (t === 'wall' && b.dataset.stamp === ed.curWall);
    b.classList.toggle('on', on);
    b.parentElement.classList.toggle('sel', on);
  });
  if (typeof fillCatSel === 'function' && (t === 'stamp' || t === 'scatter') && fillCatSel.set !== ed.stampSet) {
    fillCatSel.set = ed.stampSet;
    fillCatSel();
    ed.curCat = 'All';
    if (typeof filterLib === 'function' && ed.curPane === 'stamps') filterLib();
  }
  document
    .querySelectorAll('#terrainLib button[data-t]')
    .forEach((b) => b.classList.toggle('on', (t === 'paint' || t === 'fill') && b.dataset.t === ed.curTerrain));
  if (PANE_OF[t] && typeof showTab === 'function') showTab(PANE_OF[t]);
  $('hint').textContent = HINTS[t] || '';
  view.style.cursor = t === 'select' ? 'default' : t === 'pick' ? 'copy' : 'crosshair';
  if (typeof syncOpts === 'function') syncOpts();
  if (typeof syncCur === 'function') syncCur();
  render();
}
/* thumbnails are cropped to what is actually drawn, so a lever fills its tile like a tree does */
export function thumb(key, v) {
  const d = STAMPS[key],
    res = Math.max(32, Math.min(160, Math.round(150 / Math.max(d.w, d.h, 0.3)))),
    sp = sprite(key, res, v || 0);
  const W = sp.c.width,
    H = sp.c.height,
    a = document.createElement('canvas');
  a.width = W;
  a.height = H;
  const ag = a.getContext('2d', { willReadFrequently: true });
  ag.drawImage(sp.c, 0, 0);
  let x0 = W,
    y0 = H,
    x1 = -1,
    y1 = -1;
  try {
    const px = ag.getImageData(0, 0, W, H).data;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++)
        if (px[(y * W + x) * 4 + 3] > 40) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
  } catch (e) {
    x0 = 0;
    y0 = 0;
    x1 = W - 1;
    y1 = H - 1;
  }
  if (x1 < 0) {
    x0 = 0;
    y0 = 0;
    x1 = W - 1;
    y1 = H - 1;
  }
  const bw = x1 - x0 + 1,
    bh = y1 - y0 + 1,
    c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d'),
    k = Math.min(116 / bw, 116 / bh, 6);
  g.imageSmoothingQuality = 'high';
  g.drawImage(a, x0, y0, bw, bh, 64 - (bw * k) / 2, 64 - (bh * k) / 2, bw * k, bh * k);
  return c.toDataURL();
}
