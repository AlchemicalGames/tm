// The tile cache. The ground and stamps of a level are drawn once into square tiles and reused until the
// level, the look or the zoom changes. Least recently used tiles are dropped when the cache passes its
// memory limit, so long sessions and big maps cannot fill the memory.
import { newCanvas } from '../core/canvas.js';

export const TILE_PIXELS = 512;
const BYTES_PER_TILE = TILE_PIXELS * TILE_PIXELS * 4;

export function createTileCache({ maxBytes = 192e6 } = {}) {
  const tiles = new Map(); // key -> canvas, oldest first
  const spare = []; // canvases of dropped tiles, reused for new ones

  const keyOf = (sceneKey, scale, col, row) => `${sceneKey}@${scale}:${col},${row}`;

  function get(sceneKey, scale, col, row) {
    const key = keyOf(sceneKey, scale, col, row);
    const tile = tiles.get(key);
    if (tile) { // move to the newest end
      tiles.delete(key);
      tiles.set(key, tile);
    }
    return tile || null;
  }

  /** Build one tile: `draw(context, offsetX, offsetY)` paints the scene shifted so this tile's corner is at 0,0. */
  function build(sceneKey, scale, col, row, draw) {
    const canvas = spare.pop() || newCanvas(TILE_PIXELS, TILE_PIXELS);
    const context = canvas.getContext('2d');
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.globalAlpha = 1;
    context.globalCompositeOperation = 'source-over';
    context.clearRect(0, 0, TILE_PIXELS, TILE_PIXELS);
    draw(context, -col * TILE_PIXELS, -row * TILE_PIXELS);
    tiles.set(keyOf(sceneKey, scale, col, row), canvas);
    while (tiles.size * BYTES_PER_TILE > maxBytes && tiles.size > 1) {
      const oldest = tiles.keys().next().value;
      spare.push(tiles.get(oldest));
      tiles.delete(oldest);
    }
    while (spare.length > 8) spare.pop();
    return canvas;
  }

  /** Forget every tile that was not drawn for `sceneKey` (after an edit or a level change). */
  function keepOnly(sceneKey) {
    for (const [key, canvas] of tiles) {
      if (!key.startsWith(sceneKey + '@')) {
        tiles.delete(key);
        if (spare.length < 8) spare.push(canvas);
      }
    }
  }

  function clear() {
    tiles.clear();
    spare.length = 0;
  }

  return { get, build, keepOnly, clear, stats: () => ({ tiles: tiles.size, bytes: tiles.size * BYTES_PER_TILE }) };
}
