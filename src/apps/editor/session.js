// The editing session: the map being edited, its undo history, its levels and its autosave.
//
// The editor's tools (moved from v63) work on the level on the drawing board, as they did on v63's `state`.
// This module is the seam between them and the TM1 map model:
//   commit()   writes the board back into the map and records what changed as one undo step
//   undo/redo  apply a recorded step to the map and put the level it belongs to back on the board
//   levels     are separate objects in the map; switching level saves the board and shows another one
// v63 kept a JSON copy of the whole map per undo step and swapped levels through one global; neither is copied.
import { saveBoard, showLevel, startLevel, touchGround } from '../../engine/level-scene.js';
import { pendingCells } from '../../engine/ground-tiles.js';
import { LVPIC, isLink, mapScene } from '../../engine/scene/index.js';
import { CELL, LEVEL_MAX, LEVEL_MIN, isLevelNumber } from '../../model/constants.js';
import { addLevel, levelNumbers, removeLevel, replaceMap, resizeMap as resizeMapCells } from '../../model/edit.js';
import { createHistory } from '../../model/history.js';
import { createMap, loadMap, saveMap } from '../../model/map.js';
import { mapCatalog } from '../../stamps/map-catalog.js';
import { resetGround } from './frame.js';
import { lkDn, lkHas, lkSet, lkUp, partnerOf } from '../shared/links.js';
import { buildSample } from '../shared/sample-map.js';
import {
  DOWNOF, UPOF, closeModal, ed, edBusy, fit, lvDefName, lvLabel, lvNum, oneStart, render, showModal, syncLvUI,
  syncSel, syncUI, toast, view,
} from './tools/index.js';

const AUTOSAVE_KEY = 'autosave';
const HANDOFF_KEY = 'tm1:handoff'; // sessionStorage: { name, id, text } from the DM table's Edit button
const AUTOSAVE_EVERY_MS = 1000;
const NOT_UNDOABLE = ['editorLevel']; // which level is on screen is not part of a map's undo history

let map = createMap();
let history = createHistory(map, { ignoreMeta: NOT_UNDOABLE });
let settledLevel = 0; // the level on the board when the last step was recorded
let storage = null;
let autosaveTimer = 0;
let lastAutosave = 0;
let edits = 0; // TM1.20.0 (C): steps since the map opened (the "Saved … ago" / "Not saved" status)
export const editsNow = () => edits;

export const LV_MIN = LEVEL_MIN;
export const LV_MAX = LEVEL_MAX;
export const lvOk = isLevelNumber;
export const lvHas = (levelNumber) => map.levels.has(levelNumber);
export const lvList = () => levelNumbers(map);
export const lvNames = () => map.meta.levelNames;
/** A level of the map (not necessarily the one on the board), or null. */
export const lvData = (levelNumber) => map.levels.get(levelNumber) || null;
export const currentMap = () => map;
export const canUndo = () => history.canUndo();
export const canRedo = () => history.canRedo();
/** How many undo steps are kept and roughly how many bytes they take (for tests and the notes). */
export const historyStats = () => history.stats();
/** The ground on the board changed (the name is v63's). */
export const touchTerr = touchGround;

// ---- autosave: the map is written to this browser's storage at most once a second, off the drawing path

function writeAutosave() {
  autosaveTimer = 0;
  lastAutosave = Date.now();
  if (!storage) return;
  let text;
  try {
    text = saveMap(map);
  } catch {
    return;
  }
  // a failed save is reported by the storage layer (the warning bar); nothing more to do here
  storage.put('maps', AUTOSAVE_KEY, { text, saved: lastAutosave }).catch(() => {});
}

export function scheduleAutosave() {
  if (autosaveTimer) return;
  autosaveTimer = setTimeout(writeAutosave, Math.max(0, AUTOSAVE_EVERY_MS - (Date.now() - lastAutosave)));
}

/** Save now (the page is being hidden or left). */
export function flushAutosave() {
  if (!autosaveTimer) return;
  clearTimeout(autosaveTimer);
  writeAutosave();
}

// ---- the board

function showBoard(levelNumber) {
  map.meta.editorLevel = levelNumber;
  pendingCells.clear();
  resetGround();
  showLevel(map, levelNumber);
  settledLevel = levelNumber;
  ed.sel = null;
  ed.multi = new Set();
  ed.peek = null;
}

/** The map with everything on the board written into it. */
export function wholeMap() {
  saveBoard(map);
  return map;
}

/** The map as file text, with everything on the board included. */
export function mapJson() {
  saveBoard(map);
  map.meta.editorLevel = mapScene.cur;
  return saveMap(map);
}

/** Record what changed since the last step as one undo step (v63's commit). */
export function commit() {
  if (oneStart() && ed.sel && !mapScene.objects.includes(ed.sel)) {
    ed.sel = null;
    syncSel();
  }
  saveBoard(map);
  map.meta.editorLevel = mapScene.cur;
  const entry = history.commit({ level: mapScene.cur, from: settledLevel });
  settledLevel = mapScene.cur;
  if (!entry) return;
  edits++;
  scheduleAutosave();
  syncUI();
}

/** Throw away changes made since the last step (a cancelled area move). */
export function revertBoard() {
  saveBoard(map);
  history.discard();
  showBoard(mapScene.cur);
}

function stepHistory(side) {
  if (side ? !history.canRedo() : !history.canUndo()) return;
  saveBoard(map);
  history.discard(); // anything half-done (a slider still being dragged) is dropped, as in v63
  const entry = side ? history.redo() : history.undo();
  const wanted = side ? entry.tag.level : entry.tag.from;
  showBoard(map.levels.has(wanted) ? wanted : map.levels.has(mapScene.cur) ? mapScene.cur : 0);
  edits++;
  scheduleAutosave();
  syncUI();
  render();
}
export const undo = () => stepHistory(0);
export const redo = () => stepHistory(1);

// ---- opening and replacing the map

/**
 * Open a map from file text; it becomes one undo step, so Undo brings the old map back (as in v63).
 * Returns the loader's report (what was left out). Throws MapFileError if the text is not a map.
 */
export function openMapText(text) {
  const { map: opened, report } = loadMap(text, mapCatalog);
  saveBoard(map);
  replaceMap(map, opened);
  LVPIC.clear();
  ed.edFirst = true;
  showBoard(startLevel(map));
  commit();
  fit();
  return report;
}

/** Change the map's size (v63's resizeMap); uses the anchor chosen in Map settings. */
export function resizeMap(cols, rows) {
  saveBoard(map);
  const here = mapScene.cur;
  const { changed, lost } = resizeMapCells(map, cols, rows, ed.anchor);
  if (!changed) return;
  LVPIC.clear();
  showBoard(here);
  commit();
  fit();
  const gone = lost.get(here) || 0;
  toast(`Map is now ${map.meta.cols}×${map.meta.rows} cells`
    + (gone ? ` · ${gone} object${gone > 1 ? 's' : ''} outside the new edge removed (Undo restores them)` : ''));
}

// ---- levels

/** A map has one Party start: placing it on this level takes it off every other level. */
export function clearOtherPartyStarts() {
  for (const [levelNumber, level] of map.levels) {
    if (levelNumber !== mapScene.cur) level.objects = level.objects.filter((object) => object.type !== 'partystart');
  }
}

/** Put another level on the board, creating it if needed. Nothing is recorded or redrawn; see edGo. */
export function lvSwitch(levelNumber) {
  if (!lvOk(levelNumber) || levelNumber === mapScene.cur) return;
  saveBoard(map);
  addLevel(map, levelNumber);
  const from = settledLevel;
  showBoard(levelNumber);
  settledLevel = from;
}

/** Where stairs `object` come out on level `levelNumber`: the linked stairs there, or the nearest, or the same spot. */
export const lvPartner = (object, levelNumber) => partnerOf(map, object, levelNumber);

/** Go to another level of the map; `at` (a map position) is brought to the middle of the screen. */
export function edGo(levelNumber, at) {
  if (!lvHas(levelNumber) || levelNumber === mapScene.cur) return;
  edBusy(true);
  const was = mapScene.cur;
  commit(); // anything unfinished on this level becomes its own step
  showBoard(levelNumber);
  syncSel();
  scheduleAutosave();
  if (at) {
    ed.panX = view.clientWidth / 2 - at.x * ed.zoom;
    ed.panY = view.clientHeight / 2 - at.y * ed.zoom;
  }
  syncLvUI();
  syncUI();
  render();
  toast(lvLabel(levelNumber) + (levelNumber > was ? ' (up)' : ' (down)'));
}

/** Add a level above (direction 1) or below (-1) the map's top or bottom level, and go there. */
export function lvAdd(direction) {
  const levels = lvList();
  const levelNumber = direction > 0 ? levels[0] + 1 : levels.at(-1) - 1;
  if (!lvOk(levelNumber)) {
    toast('Maps go from level −5 to +5.');
    return;
  }
  addLevel(map, levelNumber);
  commit();
  edGo(levelNumber);
  toast(levelNumber < 0
    ? lvLabel(levelNumber) + ' added. It starts as solid rock: paint floors to dig rooms, and put stairs or a ladder where it joins the level above.'
    : lvLabel(levelNumber) + ' added. Outside the building is open air (the level below shows through). Paint floors and draw walls over the rooms below.');
}

/** A new map starts on the surface with no other levels (the callers then clear the surface itself). */
export function lvReset() {
  saveBoard(map);
  if (mapScene.cur !== 0 && map.levels.has(0)) {
    const from = settledLevel;
    showBoard(0);
    settledLevel = from; // so Undo returns to the level the user was on
  }
  for (const levelNumber of lvList()) if (levelNumber !== 0) removeLevel(map, levelNumber);
  map.meta.levelNames = {};
  delete map.meta.checkIgnored;
  LVPIC.clear();
  setTimeout(syncLvUI, 0);
}

/** The level's own dialog: rename it, or delete it if it is the top or bottom level. */
export function lvDialog(levelNumber) {
  const box = document.createElement('div');
  box.id = 'lvDlg';
  const label = document.createElement('label');
  label.textContent = 'Name';
  label.htmlFor = 'lvNameIn';
  const input = document.createElement('input');
  input.id = 'lvNameIn';
  input.maxLength = 40;
  input.value = map.meta.levelNames[levelNumber] || '';
  input.placeholder = lvDefName(levelNumber);
  input.onchange = () => {
    const name = input.value.trim();
    if (name) map.meta.levelNames[levelNumber] = name;
    else delete map.meta.levelNames[levelNumber];
    commit();
    syncLvUI();
  };
  input.onkeydown = (event) => {
    if (event.key === 'Enter') {
      input.onchange();
      closeModal();
    }
  };
  box.append(label, input);
  const levels = lvList();
  const isEnd = levelNumber !== 0 && (levelNumber === levels[0] || levelNumber === levels.at(-1));
  const row = showModal(lvLabel(levelNumber), box, levelNumber === 0
    ? 'Level 0 is the surface. Add levels with “+ up” and “+ down”.'
    : isEnd ? 'Deleting removes everything on this level (Undo brings it back).' : 'Only the top or bottom level can be deleted.');
  if (isEnd) {
    const remove = document.createElement('button');
    remove.className = 'danger';
    remove.textContent = 'Delete this level';
    let armed = false;
    remove.onclick = () => {
      if (!armed) {
        armed = true;
        remove.textContent = 'Click again to delete';
        return;
      }
      closeModal();
      const from = settledLevel;
      if (mapScene.cur === levelNumber) lvSwitch(levelNumber > 0 ? levelNumber - 1 : levelNumber + 1);
      else saveBoard(map);
      removeLevel(map, levelNumber);
      LVPIC.delete(levelNumber);
      LVPIC.delete(levelNumber + 1);
      showBoard(mapScene.cur); // the picture of the level below may have changed
      settledLevel = from; // so Undo returns to the level that was deleted, if the user was on it
      commit();
      syncLvUI();
      syncUI();
      render();
      toast('Level ' + lvNum(levelNumber) + ' deleted. Undo brings it back.');
    };
    row.prepend(remove);
  }
  setTimeout(() => input.focus(), 30);
}

/**
 * Make stairs `object` lead to level `target`, creating the level and the matching stairs there if needed.
 * Returns { t, made, added, pt } for the message, or null.
 */
export function lvLink(object, target) {
  if (!lvOk(target) || target === mapScene.cur) return null;
  const here = mapScene.cur;
  const up = target > here;
  lkSet(object, up ? target : lkUp(object), up ? lkDn(object) : target);
  const made = !lvHas(target);
  const level = addLevel(map, target);
  const partnerType = (target < here ? UPOF : DOWNOF)[object.type] || object.type;
  const near = level.objects.filter((other) => isLink(other) && Math.hypot(other.x - object.x, other.y - object.y) < CELL * 1.5);
  if (!near.length) {
    level.objects.push({ type: partnerType, x: object.x, y: object.y, rot: object.rot, scale: object.scale, flip: object.flip,
      v: partnerType === object.type ? object.v : 0, to: here });
  } else {
    for (const other of near) {
      if (lkHas(other, here)) continue;
      const otherUp = lkUp(other, target);
      const otherDown = lkDn(other, target);
      if (up) {
        if (otherDown === undefined) lkSet(other, otherUp, here);
      } else if (otherUp === undefined) lkSet(other, here, otherDown);
    }
  }
  return { t: target, made, added: !near.length, pt: partnerType };
}

// ---- starting up

/** TM1.0.5: an empty grass map with only the party start, behind the New / Open prompt. */
const blankMap = () => ({
  cols: 32, rows: 18, bg: 'grass', terrain: {}, elev: {}, grid: { show: true, style: 'lines' },
  objects: [{ type: 'partystart', x: Math.round(16.5 * CELL), y: Math.round(9.5 * CELL), rot: 0, scale: 1, flip: false }],
});

/**
 * Start the session: the map autosaved in this browser, or the sample map on a first visit.
 * Resolves to true when an autosaved map was restored.
 */
export async function startSession({ storage: pageStorage, fresh = false }) {
  storage = pageStorage;
  let saved = null;
  try {
    if (!fresh) saved = await storage.get('maps', AUTOSAVE_KEY); // TM1.0.5: the start page's plain card opens empty
  } catch {
    // reported by the storage layer; start from the sample map
  }
  let opened = null;
  // the DM table's Edit button hands its map over (as the editor's Play hands it to the table)
  let handoff = null;
  try {
    handoff = JSON.parse(sessionStorage.getItem(HANDOFF_KEY) || 'null');
    sessionStorage.removeItem(HANDOFF_KEY);
  } catch {
    // open the autosaved map
  }
  if (handoff && typeof handoff.text === 'string') {
    try {
      opened = loadMap(handoff.text, mapCatalog).map;
    } catch {
      // fall back to the autosave
    }
  }
  if (!opened && saved && typeof saved.text === 'string') {
    try {
      opened = loadMap(saved.text, mapCatalog).map;
    } catch {
      // the autosave is unreadable: start from the sample map
    }
  }
  if (fresh) opened = null; // a handoff is never waiting here, but never let it slip in either
  map = opened || loadMap(JSON.stringify(fresh ? blankMap() : buildSample()), mapCatalog).map;
  history = createHistory(map, { ignoreMeta: NOT_UNDOABLE });
  ed.edFirst = true;
  showBoard(startLevel(map));
  if (handoff && opened) scheduleAutosave(); // the handed-over map is the one to come back to
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flushAutosave();
  });
  globalThis.addEventListener('pagehide', flushAutosave);
  return !!opened;
}
