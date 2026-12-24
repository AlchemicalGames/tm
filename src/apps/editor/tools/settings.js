// Map settings, ground swatches, toolbar buttons, toasts, the message box and image export.
//
// The map it works on is the level on the drawing board (mapScene); finished changes go through commit() in ../session.js.
import { ed } from './state.js';
import { offer } from '../files.js';
import { nextFrame } from '../frame.js';
import { prefs } from '../prefs.js';
import { canRedo, canUndo, commit, lvReset, redo, resizeMap, undo } from '../session.js';
import { PAPERS, closeDlgs, syncEmpty } from './area.js';
import { checkChanged } from './check-button.js';
import { $ } from './page.js';
import { startObj } from './party-start.js';
import { syncLvUI } from './levels.js';
import { render, setTileView } from './place.js';
import { fit, setZoom } from './pointer.js';
import { drawScene, openPlayerWindow, setFog, view } from './scene.js';
import { setTool, syncSel } from './selection.js';
import { touchFog } from '../../../engine/level-scene.js';
import { mapScene, sceneVars } from '../../../engine/scene/index.js';
import { CELL, MOODS, SOLID, STAMPS, TERRAIN, tex } from '../../../stamps/art/index.js';

export const anc = $('anchor');
export const moodSel = $('moodSel');
export const tlib = $('terrainLib');
export const bgSel = $('bgSel');
export const TGROUPS = [
  [
    'Grass & fields',
    ['grass', 'lush', 'meadow', 'patchy', 'stonygrass', 'dunegrass', 'forest', 'tilled', 'cropfield', 'wheatfield'],
  ],
  [
    'Earth & sand',
    ['dirt', 'dirtdark', 'dirtred', 'dirtgrey', 'cracked', 'stonydirt', 'mud', 'gravel', 'scree', 'sand', 'pathsand'],
  ],
  ['Water', ['shore', 'shallows', 'water', 'deepwater', 'abyss', 'sunken', 'pool', 'sludge']],
  [
    'Stone & built floors',
    ['flagstone', 'mossflag', 'dtiles', 'cobble', 'setts', 'stonepath', 'brick', 'wood', 'marble'],
  ],
  ['Underground', ['cave', 'damp', 'fungus', 'solid', 'void']],
  ['Upper floors', ['open']],
  ['Fire & lava', ['volcanic', 'basalt', 'lavacracks', 'lava']],
  ['Snow & ice', ['patchysnow', 'snow', 'ice']],
];
/* ---------- Side panel bindings ---------- */
export function syncUI() {
  $('cols').value = mapScene.cols;
  moodSel.value = mapScene.mood.type;
  $('moodStr').value = mapScene.mood.strength;
  $('moodStrV').textContent = Math.round(mapScene.mood.strength * 100) + '%';
  $('smoothChk').checked = mapScene.smooth;
  $('edgeSel').value = mapScene.smooth ? '1' : '0';
  $('shoreChk').checked = mapScene.shore;
  $('seasonSel').value = mapScene.season;
  $('edWindSel').value = String(Number.isInteger(mapScene.windMax) ? mapScene.windMax : 5);
  $('edWxSel').value = mapScene.weather === 0 ? '0' : '1';
  $('roofChk').checked = mapScene.roofs;
  $('fogChk').checked = mapScene.fogOn;
  $('paperChk').checked = mapScene.paper;
  $('grainChk').checked = mapScene.grain;
  $('coffeeChk').checked = mapScene.coffee;
  $('rows').value = mapScene.rows;
  bgSel.value = mapScene.bg;
  const G = mapScene.grid;
  {
    const v = [mapScene.grain, mapScene.paper, mapScene.coffee].join(),
      m = Object.keys(PAPERS).find((k) => PAPERS[k].join() === v);
    $('paperSel').value = m || 'custom';
  }
  $('gridShow').checked = G.show;
  $('gridStyle').value = G.style;
  $('gridBtn').classList.toggle('on', !!G.show);
  $('gridBtn').setAttribute('aria-pressed', !!G.show);
  $('roofBtn').classList.toggle('on', !!mapScene.roofs);
  $('roofBtn').setAttribute('aria-pressed', !!mapScene.roofs);
  $('undoBtn').disabled = !canUndo();
  $('redoBtn').disabled = !canRedo();
  $('countLbl').textContent =
    `${mapScene.objects.length} object${mapScene.objects.length === 1 ? '' : 's'} · ${mapScene.cols}×${mapScene.rows} cells`;
  updateExpInfo();
  syncSel();
  if (typeof syncEmpty === 'function') syncEmpty();
  if (typeof syncLvUI === 'function') syncLvUI();
  checkChanged();
}
export function updateExpInfo() {
  const [W, H] = $('expRes').value.split('x').map(Number),
    s = Math.min(W / (mapScene.cols * CELL), H / (mapScene.rows * CELL)),
    px = s * CELL;
  const fits = Math.abs(mapScene.cols * CELL * s - W) < 1 && Math.abs(mapScene.rows * CELL * s - H) < 1;
  $('expInfo').textContent =
    `${+px.toFixed(1)} px per grid cell. ` +
    (fits ? 'Map fills the frame exactly.' : 'Map is not 16:9, so the image gets black bars.');
}
export function toggleRoofs() {
  mapScene.roofs = !mapScene.roofs;
  if (ed.sel && (STAMPS[ed.sel.type].roof || STAMPS[ed.sel.type].shelter) && !mapScene.roofs) {
    ed.sel = null;
    syncSel();
  }
  commit();
  render();
  toast(mapScene.roofs ? 'Roofs shown' : 'Roofs hidden (dashed outlines show where they are)');
}
export function setPlayer(on) {
  ed.playerMode = on;
  document.body.classList.toggle('player', on);
  $('exitPlayer').hidden = !on;
  ed.sel = null;
  syncSel();
  ed.hover = null;
  if (on) toast('Player view: fog is solid and editing is off. Esc returns to editing.');
  nextFrame(() => {
    fit();
    view.focus();
  });
}
/* ---------- Export, save, open ---------- */
export function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('show'), 2600);
}
export function closeModal() {
  $('modal').classList.remove('open');
  const img = $('modalCard').querySelector('img');
  if (img) URL.revokeObjectURL(img.src);
  $('modalCard').textContent = '';
}
export function showModal(title, body, extra) {
  const c = $('modalCard');
  c.textContent = '';
  const h = document.createElement('h3');
  h.textContent = title;
  c.appendChild(h);
  if (body) c.appendChild(body);
  if (extra) {
    const p = document.createElement('p');
    p.className = 'hint';
    p.textContent = extra;
    c.appendChild(p);
  }
  const row = document.createElement('div');
  row.className = 'btnrow';
  const close = document.createElement('button');
  close.textContent = 'Close';
  close.onclick = closeModal;
  row.appendChild(close);
  c.appendChild(row);
  $('modal').classList.add('open');
  return row;
}
export function renderExport(W, H, withGrid) {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  const mw = mapScene.cols * CELL,
    mh = mapScene.rows * CELL,
    s = Math.min(W / mw, H / mh);
  drawScene(g, {
    s,
    ox: (W - mw * s) / 2,
    oy: (H - mh * s) / 2,
    grid: withGrid,
    px: H / 1080,
    fog: $('expFog').checked ? 1 : 0,
    dm: $('expTraps').checked,
  });
  return c;
}
export async function exportImage(res) {
  const [W, H] = (res || $('expRes').value).split('x').map(Number),
    fmt = $('expFmt').value,
    c = renderExport(W, H, $('expGrid').checked);
  const blob = await new Promise((r) => c.toBlob(r, fmt === 'jpg' ? 'image/jpeg' : 'image/png', 0.92));
  const name = `map-${mapScene.cols}x${mapScene.rows}-${W}x${H}.${fmt}`;
  await offer(name, blob, () => {
    const img = document.createElement('img');
    img.src = URL.createObjectURL(blob);
    img.alt = 'Exported map';
    showModal(`${name} (${W}×${H})`, img, 'Right-click the image and choose “Save image as…” to keep it.');
  });
}

/** Wire this tool's part of the page (buttons, menus, lists); `wireEditor` in index.js calls it once. */
export function wireSettings() {
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 3; i++) {
      const b = document.createElement('button');
      b.setAttribute('aria-label', ['top', 'middle', 'bottom'][j] + ' ' + ['left', 'centre', 'right'][i]);
      b.title = b.getAttribute('aria-label');
      b.onclick = () => {
        ed.anchor = [i / 2, j / 2];
        anc.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      };
      if (i === 1 && j === 1) b.classList.add('on');
      anc.appendChild(b);
    }
  $('sizePreset').onchange = (e) => {
    if (!e.target.value) return;
    const [c, r] = e.target.value.split('x');
    $('cols').value = c;
    $('rows').value = r;
  };
  $('applySize').onclick = () => {
    resizeMap($('cols').value, $('rows').value);
    $('sizePreset').value = '';
  };
  for (const k in MOODS) {
    const o = document.createElement('option');
    o.value = k;
    o.textContent = MOODS[k].name;
    moodSel.appendChild(o);
  }
  moodSel.onchange = (e) => {
    mapScene.mood.type = e.target.value;
    commit();
    render();
  };
  $('moodStr').oninput = (e) => {
    mapScene.mood.strength = +e.target.value;
    $('moodStrV').textContent = Math.round(mapScene.mood.strength * 100) + '%';
    render();
  };
  $('moodStr').onchange = () => commit();
  {
    const done = new Set();
    const groups = TGROUPS.map(([n, ks]) => [n, ks.filter((k) => TERRAIN[k])]);
    const rest = Object.keys(TERRAIN).filter((k) => !groups.some((g) => g[1].includes(k)));
    if (rest.length) groups.push(['Other', rest]);
    for (const [name, keys] of groups) {
      const gr = document.createElement('div');
      gr.className = 'tgrp';
      const h = document.createElement('div');
      h.className = 'cat';
      h.textContent = name;
      const grid = document.createElement('div');
      grid.className = 'lib';
      gr.append(h, grid);
      tlib.appendChild(gr);
      for (const key of keys) {
        if (done.has(key)) continue;
        done.add(key);
        const c = document.createElement('canvas');
        c.width = c.height = 96;
        const g = c.getContext('2d');
        g.drawImage(tex(key), 0, 0, 256, 256, 0, 0, 96, 96);
        const t = document.createElement('div');
        t.className = 'tile';
        t.dataset.words = TERRAIN[key].name + ' ' + key + ' ' + name + ' ground terrain floor';
        const b = document.createElement('button');
        b.dataset.t = key;
        b.title = TERRAIN[key].name;
        b.setAttribute('aria-label', TERRAIN[key].name);
        b.style.backgroundImage = `url(${c.toDataURL()})`;
        const nm = document.createElement('div');
        nm.className = 'tname';
        nm.textContent = TERRAIN[key].name;
        t.append(b, nm);
        b.onclick = () => {
          ed.curTerrain = key;
          setTool(ed.tool === 'fill' ? 'fill' : 'paint');
        };
        grid.appendChild(t);
      }
    }
    for (const key in TERRAIN) {
      const op = document.createElement('option');
      op.value = key;
      op.textContent = TERRAIN[key].name;
      bgSel.appendChild(op);
    }
  }
  bgSel.onchange = (e) => {
    mapScene.bg = e.target.value;
    for (const k in mapScene.terrain) if (mapScene.terrain[k] === mapScene.bg) delete mapScene.terrain[k];
    commit();
    render();
  };
  $('grainChk').onchange = (e) => {
    mapScene.grain = e.target.checked;
    commit();
    render();
  };
  $('coffeeChk').onchange = (e) => {
    mapScene.coffee = e.target.checked;
    commit();
    render();
  };
  $('paperChk').onchange = (e) => {
    mapScene.paper = e.target.checked;
    commit();
    render();
  };
  $('smoothChk').onchange = (e) => {
    mapScene.smooth = e.target.checked;
    commit();
    render();
  };
  $('shoreChk').onchange = (e) => {
    mapScene.shore = e.target.checked;
    commit();
    render();
  };
  $('edWxSel').onchange = (e) => {
    mapScene.weather = +e.target.value ? 1 : 0;
    commit();
    toast(
      mapScene.weather
        ? 'Weather on: the viewer rolls rain, snow, storms, hail and fog on this map (outdoors only).'
        : 'No weather on this map in the viewer.',
    );
  };
  $('edWindSel').onchange = (e) => {
    mapScene.windMax = +e.target.value;
    commit();
    toast(
      mapScene.windMax >= 5
        ? 'Max wind 5: the viewer can blow up to a gale on this map.'
        : mapScene.windMax === 0
          ? 'No wind on this map in the viewer.'
          : 'Max wind ' +
            mapScene.windMax +
            ': the viewer never blows harder than this here. Underground levels never get wind.',
    );
  };
  $('seasonSel').onchange = (e) => {
    mapScene.season = e.target.value;
    commit();
    render();
    toast(
      {
        spring: 'Spring: every plant fresh green, some trees in blossom',
        summer: 'Summer: plants use the variants you placed',
        autumn: 'Autumn: trees turn orange, gold and red; grass goes yellow',
        winter: 'Winter: bare branches, dead grass, snow on evergreens',
      }[mapScene.season],
    );
  };
  $('roofChk').onchange = () => toggleRoofs();
  $('animChk').checked = sceneVars.ANIM_ON;
  $('animChk').onchange = (e) => {
    sceneVars.ANIM_ON = e.target.checked;
    try {
      prefs.setItem('anim', sceneVars.ANIM_ON ? '1' : '0');
    } catch (_) { /* storage blocked: carry on without it */ }
    render();
  };
  $('fogChk').onchange = (e) => {
    setFog(e.target.checked);
    commit();
    render();
  };
  $('fogAll').onclick = () => {
    for (let x = 0; x < mapScene.cols; x++) for (let y = 0; y < mapScene.rows; y++) sceneVars.fogRev.add(x + ',' + y);
    touchFog();
    commit();
    render();
  };
  $('fogNone').onclick = () => {
    sceneVars.fogRev.clear();
    touchFog();
    if (!mapScene.fogOn) setFog(true);
    commit();
    render();
  };
  $('tileBtn').onclick = () => setTileView(!ed.tileView);
  $('playerBtn').onclick = () => setPlayer(true);
  $('exitPlayer').onclick = () => setPlayer(false);
  $('playerWin').onclick = openPlayerWindow;
  $('newCave').onclick = () => {
    lvReset();
    mapScene.bg = SOLID;
    mapScene.terrain = {};
    mapScene.elev = {};
    mapScene.objects = [startObj(mapScene.cols >> 1, mapScene.rows >> 1)];
    sceneVars.fogRev.clear();
    touchFog();
    mapScene.mood = { type: 'underground', strength: 0.8 };
    ed.sel = null;
    ed.curTerrain = 'cave';
    commit();
    setTool('paint');
    render();
    toast('Underground map started. Paint Cave floor to dig tunnels, or Dungeon tiles for cut-stone rooms.');
  };
  $('clearTerrain').onclick = () => {
    mapScene.terrain = {};
    commit();
    render();
  };
  $('clearElev').onclick = () => {
    mapScene.elev = {};
    commit();
    render();
  };
  $('newMap').onclick = () => {
    lvReset();
    mapScene.terrain = {};
    mapScene.elev = {};
    mapScene.objects = [startObj(mapScene.cols >> 1, mapScene.rows >> 1)];
    sceneVars.fogRev.clear();
    touchFog();
    ed.sel = null;
    commit();
    render();
    toast('Started a blank map. Undo brings the old one back.');
  };
  $('gridShow').onchange = (e) => {
    mapScene.grid.show = e.target.checked;
    commit();
    render();
  };
  $('gridStyle').onchange = (e) => {
    mapScene.grid.style = e.target.value;
    commit();
    render();
  };
  $('snapChk').onchange = (e) => {
    ed.snapOn = e.target.checked;
  };
  $('expRes').onchange = updateExpInfo;
  $('undoBtn').onclick = undo;
  $('redoBtn').onclick = redo;
  $('zoomIn').onclick = () => setZoom(ed.zoom * 1.25);
  $('zoomOut').onclick = () => setZoom(ed.zoom / 1.25);
  $('fitBtn').onclick = fit;
  $('modal').addEventListener('click', (e) => {
    if (e.target.id === 'modal') closeModal();
  });
  $('exportBtn').onclick = () => {
    closeDlgs();
    exportImage();
  };
}
