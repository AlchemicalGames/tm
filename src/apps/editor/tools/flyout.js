// The library flyout, tool options strip, eyedropper, fill and room walls.
//
// The map it works on is the level on the drawing board (mapScene); finished changes go through commit() in ../session.js.
import { ed } from './state.js';
import { prefs } from '../prefs.js';
import { touchTerr } from '../session.js';
import { $ } from './page.js';
import { filterLib, lazy, libTiles, noteRecent, setSub, stampLabel } from './library.js';
import { hitObj, render } from './place.js';
import { view } from './scene.js';
import { PANE_OF, setTool, thumb } from './selection.js';
import { toast } from './settings.js';
import { applyWalls, curVar, wallSegs } from './walls.js';
import { notePendingCell } from '../../../engine/ground-tiles.js';
import { mapScene } from '../../../engine/scene/index.js';
import { CELL, STAMPS, TERRAIN, tex } from '../../../stamps/art/index.js';
import { fillIcons } from '../../../ui/icons.js';

/* Library flyout: slides out when you pick a tool or move onto the tool rail, slides away when you work on the map. Pin keeps it open. */
export const Fly = (function () {
  const el = $('fly'),
    rail = $('rail');
  let pinned = false,
    t = 0;
  try {
    pinned = prefs.getItem('pin') === '1';
  } catch (e) { /* storage blocked: carry on without it */ }
  const hasPane = () => !!PANE_OF[ed.tool];
  function open(force) {
    clearTimeout(t);
    if (!force && !hasPane()) return;
    el.classList.add('open');
    $('fly').setAttribute('aria-hidden', 'false');
    document.querySelectorAll('#fly .tile:not([hidden])').forEach((x) => lazy(x));
  }
  function close(now) {
    clearTimeout(t);
    if (pinned && !now) return;
    const go = () => {
      if (
        el.contains(document.activeElement) &&
        document.activeElement.tagName === 'INPUT' &&
        document.activeElement.value
      )
        return;
      el.classList.remove('open');
      el.setAttribute('aria-hidden', 'true');
    };
    if (now) go();
    else t = setTimeout(go, 220);
  }
  function setPin(on) {
    pinned = on;
    $('pinBtn').classList.toggle('on', on);
    $('pinBtn').setAttribute('aria-pressed', on);
    try {
      prefs.setItem('pin', on ? '1' : '0');
    } catch (e) { /* storage blocked: carry on without it */ }
    if (on) open(true);
  }
  rail.addEventListener('pointerenter', () => open(false));
  el.addEventListener('pointerenter', () => clearTimeout(t));
  view.addEventListener('pointerenter', () => {
    if (!pinned) close(false);
  });
  $('pinBtn').onclick = () => setPin(!pinned);
  setPin(pinned);
  return {
    open,
    close,
    isOpen: () => el.classList.contains('open'),
    get pinned() {
      return pinned;
    },
    mapTouched() {
      if (!pinned) close(true);
    },
    sync() {
      if (pinned && hasPane()) open(true);
      else if (!hasPane()) close(true);
    },
  };
})();
// One Stamps button on the rail (it opens the kind used last); the kinds are chips at the top of the library.
// The seven kind buttons stay on the rail, out of sight, so keys 1–7 and everything else that uses them still work.
const kindBtn = (k) => document.querySelector(`#tools button[data-set="${k}"]`);
export const lastOf = {
  nature: 'tree',
  made: 'table',
  vehicle: 'cart',
  trap: 'trap',
  fx: 'torchfx',
  rule: 'partystart',
  inter: 'stairs',
};
/* current brush shown on the rail (handy while the library is tucked away) */
export function syncCur() {
  const c = $('curPrev'),
    s = c.firstChild;
  let img = '',
    title = '';
  c.classList.remove('terr');
  if (ed.tool === 'stamp' || ed.tool === 'scatter') {
    img = thumb(ed.tool === 'scatter' ? 'bush' : ed.curStamp, curVar[ed.curStamp] || 0);
    title = ed.tool === 'scatter' ? 'Scatter plants' : STAMPS[ed.curStamp].name;
  } else if (ed.tool === 'wall') {
    img = thumb(ed.curWall, curVar[ed.curWall] || 0);
    title = STAMPS[ed.curWall].name;
  } else if (ed.tool === 'paint' || ed.tool === 'fill') {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    cv.getContext('2d').drawImage(tex(ed.curTerrain), 0, 0, 256, 256, 0, 0, 64, 64);
    img = cv.toDataURL();
    title = TERRAIN[ed.curTerrain].name;
    c.classList.add('terr');
  }
  c.hidden = !img;
  s.style.backgroundImage = img ? `url(${img})` : '';
  c.title = (title ? title + ' · ' : '') + 'Click to show the library';
}
/* tool options strip */
export function syncOpts() {
  document
    .querySelectorAll('#opts .og')
    .forEach(
      (g) =>
        (g.hidden =
          !g.dataset.tools.split(' ').includes(ed.tool) ||
          !!(g.dataset.sets && !g.dataset.sets.split(' ').includes(ed.stampSet))),
    );
  document.querySelectorAll('#opts [data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === ed.tool));
  document.querySelectorAll('#opts [data-pmode]').forEach((b) => b.classList.toggle('on', b.dataset.pmode === ed.tool));
  document
    .querySelectorAll('#opts [data-wmode]')
    .forEach((b) => b.classList.toggle('on', b.dataset.wmode === ed.wallMode));
  document
    .querySelectorAll('#opts [data-bs]')
    .forEach((b) => b.classList.toggle('on', b.dataset.bs === $('brushSize').value));
  if (typeof Fly !== 'undefined') Fly.sync();
}
export function hideMenus() {
  $('ctxMenu').hidden = true;
  document.querySelectorAll('.pop').forEach((p) => (p.hidden = true));
  $('stampMore').setAttribute('aria-expanded', false);
}
/* eyedropper: picks up a stamp (with its variant, size, turn and flip), a wall, or the ground */
export function pickAt(p) {
  const o = hitObj(p);
  if (o) {
    const d = STAMPS[o.type];
    if (d.wall) {
      ed.curWall = o.type;
      curVar[o.type] = o.v || 0;
      setTool('wall');
      toast('Picked: ' + d.name);
    } else {
      ed.stampSet = setSub(o.type)[0];
      ed.curStamp = o.type;
      curVar[o.type] = o.v || 0;
      ed.ghostRot = o.rot || 0;
      ed.picked = { type: o.type, v: o.v || 0, scale: o.scale || 1, flip: !!o.flip };
      setTool('stamp');
      noteRecent(o.type, o.v || 0);
      toast(
        'Picked: ' +
          stampLabel(d, o.v) +
          ((d.nv || 3) > 1 ? ` (variant ${(o.v || 0) + 1})` : '') +
          (o.scale && o.scale !== 1 ? ` at ${(+o.scale).toFixed(2)}×` : '') +
          '. Click to place.',
      );
    }
    showInLib(o.type);
    return true;
  }
  const x = Math.floor(p.x / CELL),
    y = Math.floor(p.y / CELL);
  if (x < 0 || y < 0 || x >= mapScene.cols || y >= mapScene.rows) return false;
  const k = x + ',' + y,
    t = mapScene.terrain[k] || mapScene.bg;
  if (mapScene.elev[k]) $('elevLevel').value = String(mapScene.elev[k]);
  ed.curTerrain = t;
  setTool('paint');
  toast('Picked ground: ' + TERRAIN[t].name + (mapScene.elev[k] ? ` (raised to level ${mapScene.elev[k]})` : ''));
  return true;
}
export function showInLib(key) {
  const t = libTiles[key] && libTiles[key].tile;
  if (!t) return;
  if (t.hidden) {
    ed.curCat = 'All';
    $('catSel').value = '';
    $('stampSearch').value = '';
    filterLib();
  }
  lazy(t);
  if (Fly.isOpen()) t.scrollIntoView({ block: 'nearest' });
}
/* bucket fill: same ground, 4-way, stops at walls and doors */
export function wallEdges() {
  const H = new Set(),
    V = new Set();
  for (const o of mapScene.objects) {
    const d = STAMPS[o.type];
    if (!d || !(d.wall || d.cat === 'Walls & doors')) continue;
    const L = (d.w || 1) * (o.len || 1) * o.scale,
      r = ((Math.round(o.rot) % 180) + 180) % 180;
    if (r < 15 || r > 165) {
      const y = Math.round(o.y / CELL);
      if (Math.abs(o.y / CELL - y) > 0.3) continue;
      const x0 = Math.round((o.x - (L * CELL) / 2) / CELL),
        x1 = Math.max(x0 + 1, Math.round((o.x + (L * CELL) / 2) / CELL));
      for (let x = x0; x < x1; x++) H.add(x + ',' + y);
    } else if (Math.abs(r - 90) < 15) {
      const x = Math.round(o.x / CELL);
      if (Math.abs(o.x / CELL - x) > 0.3) continue;
      const y0 = Math.round((o.y - (L * CELL) / 2) / CELL),
        y1 = Math.max(y0 + 1, Math.round((o.y + (L * CELL) / 2) / CELL));
      for (let y = y0; y < y1; y++) V.add(x + ',' + y);
    }
  }
  return { H, V };
}
export function bucketFill(p, erase) {
  const x0 = Math.floor(p.x / CELL),
    y0 = Math.floor(p.y / CELL);
  if (x0 < 0 || y0 < 0 || x0 >= mapScene.cols || y0 >= mapScene.rows) return false;
  const T = (x, y) => mapScene.terrain[x + ',' + y] || mapScene.bg,
    from = T(x0, y0),
    to = erase ? mapScene.bg : ed.curTerrain;
  if (from === to) return false;
  const { H, V } = wallEdges(),
    seen = new Set([x0 + ',' + y0]),
    q = [[x0, y0]];
  let n = 0;
  while (q.length && n < 40000) {
    const [x, y] = q.pop();
    const k = x + ',' + y;
    if (to === mapScene.bg) delete mapScene.terrain[k];
    else mapScene.terrain[k] = to;
    notePendingCell(k, to);
    n++;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = x + dx,
        ny = y + dy,
        nk = nx + ',' + ny;
      if (nx < 0 || ny < 0 || nx >= mapScene.cols || ny >= mapScene.rows || seen.has(nk) || T(nx, ny) !== from)
        continue;
      if (
        (dx === 1 && V.has(x + 1 + ',' + y)) ||
        (dx === -1 && V.has(x + ',' + y)) ||
        (dy === 1 && H.has(x + ',' + (y + 1))) ||
        (dy === -1 && H.has(x + ',' + y))
      )
        continue;
      seen.add(nk);
      q.push([nx, ny]);
    }
  }
  touchTerr();
  toast(`Filled ${n} cell${n === 1 ? '' : 's'} with ${TERRAIN[to].name}`);
  return true;
}
/* rooms: drag a box to build four walls */
export function roomSides(a, b) {
  if (a.x === b.x || a.y === b.y) return [[a, b]];
  const c = { x: b.x, y: a.y },
    d = { x: a.x, y: b.y };
  return [
    [a, c],
    [c, b],
    [b, d],
    [d, a],
  ];
}
export const roomSegs = (a, b) => roomSides(a, b).flatMap(([s, t]) => wallSegs(s, t));
export function applyRoom(a, b, erase) {
  let n = 0;
  for (const [s, t] of roomSides(a, b)) n += applyWalls(s, t, erase);
  return n;
}

/** Wire this tool's part of the page (buttons, menus, lists); `wireEditor` in index.js calls it once. */
export function wireFlyout() {
  /* ---------- v22 UI: library flyout, tool options, eyedropper, fill, rooms, copy/paste, menus, dialogs ---------- */
  fillIcons(document);
  document.querySelectorAll('#tools button:not(#stampRail)').forEach(
    (b) =>
      (b.onclick = () => {
        if (b.dataset.set) {
          if (ed.stampSet !== b.dataset.set || !(ed.tool === 'stamp' || ed.tool === 'scatter')) {
            ed.stampSet = b.dataset.set;
            const first = lastOf[ed.stampSet];
            if (first) ed.curStamp = first;
            ed.picked = null;
          }
        }
        setTool(b.dataset.tool);
        if (PANE_OF[b.dataset.tool]) Fly.open(true);
        else Fly.close(true);
      }),
  );
  $('stampRail').onclick = () => kindBtn(ed.stampSet || 'nature').click();
  $('setChips').onclick = (e) => {
    const c = e.target.closest('[data-setchip]');
    if (c) kindBtn(c.dataset.setchip).click();
  };
  $('curPrev').onclick = () => {
    if (!PANE_OF[ed.tool]) setTool('stamp');
    Fly.open(true);
  };
  document.querySelectorAll('#opts [data-mode]').forEach((b) => (b.onclick = () => setTool(b.dataset.mode)));
  document.querySelectorAll('#opts [data-pmode]').forEach((b) => (b.onclick = () => setTool(b.dataset.pmode)));
  document.querySelectorAll('#opts [data-wmode]').forEach(
    (b) =>
      (b.onclick = () => {
        ed.wallMode = b.dataset.wmode;
        syncOpts();
      }),
  );
  document.querySelectorAll('#opts [data-bs]').forEach(
    (b) =>
      (b.onclick = () => {
        $('brushSize').value = b.dataset.bs;
        syncOpts();
        render();
      }),
  );
  $('stampMore').onclick = (e) => {
    e.stopPropagation();
    const p = $('stampMorePop'),
      on = p.hidden;
    hideMenus();
    p.hidden = !on;
    $('stampMore').setAttribute('aria-expanded', on);
  };
  $('stampMorePop').addEventListener('pointerdown', (e) => e.stopPropagation());
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.menu,.pop,.pop-wrap')) hideMenus();
  });
}
