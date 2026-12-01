// Map files name a grid cell as "x,y". In memory a cell is an index into a typed array.

const CELL_KEY = /^(0|[1-9]\d*),(0|[1-9]\d*)$/;

/** Index of the cell named by `key`, or -1 if the key is malformed or outside the map. */
export function cellIndexFromKey(key, cols, rows) {
  const match = CELL_KEY.exec(key);
  if (!match) return -1;
  const col = +match[1];
  const row = +match[2];
  return col < cols && row < rows ? row * cols + col : -1;
}

export const cellKeyFromIndex = (index, cols) => (index % cols) + ',' + Math.floor(index / cols);
