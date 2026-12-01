// Whole-map edits that reach beyond one cell or one object: resizing, replacing the map with another,
// adding and removing levels, and the links between levels kept on stairs and ladders.
//
// These change the map directly; the editor then calls history.commit() to make them one undo step.
import { clampInt } from '../core/maths.js';
import { CELL, MAX_SIZE, MIN_SIZE, isLevelNumber } from './constants.js';
import { createLevel } from './level.js';

function shiftCells(source, cols, rows, newCols, newRows, dx, dy) {
  const moved = new Uint8Array(newCols * newRows);
  for (let row = 0; row < rows; row++) {
    const newRow = row + dy;
    if (newRow < 0 || newRow >= newRows) continue;
    for (let col = 0; col < cols; col++) {
      const newCol = col + dx;
      if (newCol >= 0 && newCol < newCols) moved[newRow * newCols + newCol] = source[row * cols + col];
    }
  }
  return moved;
}

/**
 * Change the map's size. `anchor` is [x, y] from 0 to 1: which part of the map stays put (0.5 = grow or
 * shrink evenly on both sides). Ground, raised ground, fog and objects of every level move with it;
 * objects left outside the new edge are taken off the map.
 * Returns { changed, lost } where `lost` maps a level number to how many objects that level lost.
 */
export function resizeMap(map, cols, rows, anchor = [0.5, 0.5]) {
  const oldCols = map.meta.cols;
  const oldRows = map.meta.rows;
  const newCols = clampInt(cols, MIN_SIZE, MAX_SIZE, oldCols);
  const newRows = clampInt(rows, MIN_SIZE, MAX_SIZE, oldRows);
  const lost = new Map();
  if (newCols === oldCols && newRows === oldRows) return { changed: false, lost };
  const dx = Math.round((newCols - oldCols) * anchor[0]);
  const dy = Math.round((newRows - oldRows) * anchor[1]);
  for (const [levelNumber, level] of map.levels) {
    for (const layer of ['terrain', 'elev', 'fog']) {
      level[layer] = shiftCells(level[layer], oldCols, oldRows, newCols, newRows, dx, dy);
    }
    const kept = [];
    for (const object of level.objects) {
      const x = object.x + dx * CELL;
      const y = object.y + dy * CELL;
      if (x >= 0 && y >= 0 && x <= newCols * CELL && y <= newRows * CELL) {
        object.x = x;
        object.y = y;
        kept.push(object);
      }
    }
    lost.set(levelNumber, level.objects.length - kept.length);
    level.objects = kept;
    level.rev = (level.rev || 0) + 1;
    level.fogRev = (level.fogRev || 0) + 1;
  }
  map.meta.cols = newCols;
  map.meta.rows = newRows;
  return { changed: true, lost };
}

/** Make `map` hold the content of `source` (a freshly opened map). `map` stays the same object. */
export function replaceMap(map, source) {
  for (const key of Object.keys(map.meta)) delete map.meta[key];
  Object.assign(map.meta, source.meta);
  map.levels.clear();
  for (const [levelNumber, level] of source.levels) map.levels.set(levelNumber, level);
  return map;
}

/** Add an empty level (solid rock below the surface, open air above). Returns it, or the level already there. */
export function addLevel(map, levelNumber) {
  if (!isLevelNumber(levelNumber)) return null;
  if (!map.levels.has(levelNumber)) map.levels.set(levelNumber, createLevel(levelNumber, map.meta.cols, map.meta.rows));
  return map.levels.get(levelNumber);
}

export function removeLevel(map, levelNumber) {
  delete map.meta.levelNames[levelNumber];
  return map.levels.delete(levelNumber);
}

export const levelNumbers = (map) => [...map.levels.keys()].sort((a, b) => b - a);

// ---- links between levels (stairs, ladders, trapdoors). A link keeps `to` and, when it leads both up and
// down, `to2`. Never read `to` alone: use these.

export const hasLinkTo = (object, levelNumber) => !!object && (object.to === levelNumber || object.to2 === levelNumber);

function linkTargets(object) {
  const targets = [];
  if (object && typeof object.to === 'number') targets.push(object.to);
  if (object && typeof object.to2 === 'number' && object.to2 !== object.to) targets.push(object.to2);
  return targets;
}

/** The nearest level above `from` that the object leads to, or undefined. */
export function linkUp(object, from) {
  let best;
  for (const target of linkTargets(object)) if (target > from && (best === undefined || target < best)) best = target;
  return best;
}

/** The nearest level below `from` that the object leads to, or undefined. */
export function linkDown(object, from) {
  let best;
  for (const target of linkTargets(object)) if (target < from && (best === undefined || target > best)) best = target;
  return best;
}

/** Set where an object leads: `up` and `down` are level numbers or undefined. */
export function setLinks(object, up, down) {
  delete object.to;
  delete object.to2;
  if (up !== undefined && down !== undefined) {
    object.to = up;
    object.to2 = down;
  } else if (up !== undefined) object.to = up;
  else if (down !== undefined) object.to = down;
}
