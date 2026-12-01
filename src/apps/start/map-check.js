// The start page's map check: opens a map file the way the app will, reports what happened, and shows the
// map drawn by the TM1 engine. Loaded only when a file is chosen, so the start page itself stays small.
import { loadMap, mapSummary, saveMap, withoutTm1Additions } from '../../model/map.js';
import { mapCatalog } from '../../stamps/map-catalog.js';
import { panBy, zoomAt } from '../../engine/camera.js';
import { createMapView } from '../../engine/map-view.js';
import { createScheduler } from '../../engine/scheduler.js';
import { renderMapImage } from '../../engine/static-scene.js';
import { clear, el } from '../../ui/dom.js';

const levelLabel = (levelNumber) => (levelNumber > 0 ? '+' + levelNumber : String(levelNumber));
const countList = (counts) => Object.entries(counts).map(([name, count]) => `${name} ×${count}`).join(', ');

/** Open map text the way the app will, and describe the outcome in plain lines. */
export function describeMapFile(text) {
  const { map, report } = loadMap(text, mapCatalog);
  const summary = mapSummary(map);
  const saved = saveMap(map);
  const reopened = saveMap(loadMap(saved, mapCatalog).map);
  const lines = [
    { text: `Opened: ${summary.cols}×${summary.rows} squares, ${summary.objects.toLocaleString('en')} objects, `
      + `${summary.levels.length === 1 ? 'one level' : 'levels ' + summary.levels.map(levelLabel).join(', ')}.` },
  ];
  const droppedObjects = Object.keys(report.droppedObjects).length;
  const droppedTerrain = Object.keys(report.droppedTerrain).length;
  if (droppedObjects) lines.push({ bad: true, text: `Left out, unknown objects: ${countList(report.droppedObjects)}.` });
  if (droppedTerrain) lines.push({ bad: true, text: `Left out, unknown ground: ${countList(report.droppedTerrain)}.` });
  if (!droppedObjects && !droppedTerrain) lines.push({ text: 'Nothing was left out.' });
  if (report.resized) lines.push({ bad: true, text: 'The map size was outside 4 to 200 squares and was corrected.' });
  lines.push(withoutTm1Additions(saved) === text
    ? { text: 'Saving it gives back exactly the same file (plus the new id line).' }
    : { text: 'Saving it tidies the file: the map is the same, but the text is not identical.' });
  lines.push(reopened === saved
    ? { text: 'Opening the saved copy and saving again changes nothing.' }
    : { bad: true, text: 'Opening the saved copy and saving again changed it. This is a bug.' });
  return { ok: reopened === saved, lines, map };
}

let preview = null; // one preview at a time

/**
 * Show `map` in `holder`: drag to move, wheel to zoom, buttons for levels, roofs, DM markers and saving a picture.
 */
export function showMapPreview(holder, map, fileName) {
  if (preview) preview.destroy();
  clear(holder);
  const canvas = el('canvas', { class: 'preview-canvas', id: 'map-preview', attrs: { tabindex: '0', 'aria-label': 'Map preview. Drag to move, scroll to zoom.' } });
  const levelText = el('span', { class: 'preview-level', id: 'preview-level' });
  const scheduler = createScheduler();
  const view = createMapView({ canvas, scheduler });
  const levels = [...map.levels.keys()].sort((a, b) => a - b);
  const state = { roofs: map.meta.roofs, dmMarkers: false };

  const button = (id, text, onClick) => el('button', { id, text, attrs: { type: 'button' }, on: { click: onClick } });
  function syncLevel() {
    levelText.textContent = levels.length > 1 ? `Level ${levelLabel(view.level)}` : '';
    holder.dataset.level = String(view.level);
  }
  function stepLevel(step) {
    const next = levels[levels.indexOf(view.level) + step];
    if (next !== undefined && view.setLevel(next)) syncLevel();
  }
  const bar = el('div', { class: 'preview-bar' }, [
    button('preview-fit', 'Fit', () => view.fit(8)),
    ...(levels.length > 1 ? [button('preview-down', 'Level down', () => stepLevel(-1)), button('preview-up', 'Level up', () => stepLevel(1)), levelText] : []),
    button('preview-roofs', 'Roofs on/off', () => {
      state.roofs = !state.roofs;
      view.setLook({ roofs: state.roofs });
    }),
    button('preview-dm', 'DM markers on/off', () => {
      state.dmMarkers = !state.dmMarkers;
      view.setShow({ dmMarkers: state.dmMarkers });
    }),
    button('preview-save', 'Save picture', async () => {
      const picture = renderMapImage(map, { width: 1920, height: 1080, level: view.level, look: { roofs: state.roofs }, dmMarkers: state.dmMarkers });
      const blob = await new Promise((resolve) => picture.toBlob(resolve, 'image/png'));
      const link = el('a', { attrs: { href: URL.createObjectURL(blob), download: fileName.replace(/\.json$/i, '') + `-${map.meta.cols}x${map.meta.rows}.png` } });
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
      scheduler.requestFrame('after export'); // the export used the shared scene; draw this view again
    }),
  ]);
  holder.append(bar, canvas, el('p', { class: 'note', text: 'Drawn by the new engine. Drag to move, scroll to zoom.' }));

  let dragFrom = null;
  canvas.addEventListener('pointerdown', (event) => {
    dragFrom = { x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!dragFrom) return;
    panBy(view.camera, event.clientX - dragFrom.x, event.clientY - dragFrom.y);
    dragFrom = { x: event.clientX, y: event.clientY };
    scheduler.requestFrame('camera');
  });
  const endDrag = () => { dragFrom = null; };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    const box = canvas.getBoundingClientRect();
    zoomAt(view.camera, Math.exp(-event.deltaY * 0.0015), event.clientX - box.left, event.clientY - box.top);
    scheduler.requestFrame('camera');
  }, { passive: false });
  const onResize = () => scheduler.requestFrame('resize');
  const onVisible = () => scheduler.resume();
  window.addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', onVisible);

  const removeDone = scheduler.onFrame(() => {
    const stats = view.stats();
    holder.dataset.preview = stats.tilesMissing ? 'drawing' : 'ready';
    holder.dataset.tiles = String(stats.tilesBuilt);
  });
  view.setMap(map);
  view.fit(8);
  syncLevel();

  preview = {
    view,
    destroy() {
      removeDone();
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisible);
      view.destroy();
      scheduler.stop();
    },
  };
  return preview;
}
