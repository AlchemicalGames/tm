// Painted ground in map files.
//
// In memory: one byte per cell. 0 means "the level's base ground"; any other value is an index
// into the level's palette of terrain keys (palette[0] is always '').
// In files (same as v63): {types:[...], rle:"i:n,i:n,..."} row by row, where i is 0 for base
// ground or 1 + the index into types. Very old files use {"x,y":"terrain"} instead; both load.
import { cellIndexFromKey } from './cells.js';

/**
 * Read painted ground from a map file. Unknown terrain keys become base ground and are counted
 * in `dropped` (key -> number of cells).
 */
export function decodeTerrain(data, cols, rows, isTerrain) {
  const cells = new Uint8Array(cols * rows);
  const palette = [''];
  const codes = new Map();
  const dropped = {};

  function paint(index, type) {
    if (typeof type !== 'string' || !isTerrain(type)) {
      const label = String(type);
      dropped[label] = (dropped[label] || 0) + 1;
      return;
    }
    let code = codes.get(type);
    if (code === undefined) {
      code = palette.length;
      palette.push(type);
      codes.set(type, code);
    }
    cells[index] = code;
  }

  if (data && typeof data === 'object' && typeof data.rle === 'string') {
    const types = Array.isArray(data.types) ? data.types : [];
    let position = 0;
    for (const token of data.rle.split(',')) {
      if (!token) continue;
      const [codeText, countText] = token.split(':');
      const code = +codeText;
      const count = countText === undefined ? 1 : +countText;
      if (!(count > 0)) continue;
      if (code > 0 && types[code - 1]) {
        for (let offset = 0; offset < count && position + offset < cells.length; offset++) {
          if (Number.isInteger(position + offset)) paint(position + offset, types[code - 1]);
        }
      }
      position += count;
    }
  } else if (data && typeof data === 'object') {
    for (const key of Object.keys(data)) {
      const index = cellIndexFromKey(key, cols, rows);
      if (index >= 0) paint(index, data[key]);
    }
  }
  return { cells, palette, dropped };
}

/** Write painted ground the way v63 does: types in the order they first appear, row by row. */
export function encodeTerrain(cells, palette) {
  const types = [];
  const fileCodes = new Map([[0, 0]]);
  const runs = [];
  let current = -1;
  let length = 0;
  const flush = () => {
    if (length) runs.push(length > 1 ? current + ':' + length : '' + current);
  };
  for (let index = 0; index < cells.length; index++) {
    const code = cells[index];
    let fileCode = fileCodes.get(code);
    if (fileCode === undefined) {
      types.push(palette[code]);
      fileCode = types.length;
      fileCodes.set(code, fileCode);
    }
    if (fileCode === current) {
      length++;
    } else {
      flush();
      current = fileCode;
      length = 1;
    }
  }
  flush();
  return { types, rle: runs.join(',') };
}

/** Terrain key at a cell, or '' for base ground. */
export const terrainAt = (level, index) => level.palette[level.terrain[index]];

/** Paint one cell; `type` '' means base ground. Grows the palette when a new terrain is used. */
export function setTerrainAt(level, index, type) {
  let code = level.palette.indexOf(type);
  if (code < 0) {
    if (level.palette.length > 255) throw new Error('A level can use at most 255 different terrains');
    code = level.palette.push(type) - 1;
  }
  level.terrain[index] = code;
}
