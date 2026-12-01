// The camera: which part of the map a screen shows. Positions are in CSS pixels; the map itself is in
// world units (CELL per grid square). panX/panY is where the map's top-left corner sits on the screen.
import { CELL } from '../stamps/art/index.js';
import { clamp } from '../core/maths.js';

export const MIN_ZOOM = 0.05;
export const MAX_ZOOM = 8;

export function createCamera() {
  return { zoom: 1, panX: 0, panY: 0 };
}

/** Show the whole map, centred, with `margin` pixels free around it. */
export function fitMap(camera, cols, rows, viewWidth, viewHeight, margin = 0) {
  const mapWidth = cols * CELL;
  const mapHeight = rows * CELL;
  camera.zoom = clamp(Math.min((viewWidth - margin * 2) / mapWidth, (viewHeight - margin * 2) / mapHeight), MIN_ZOOM, MAX_ZOOM);
  camera.panX = (viewWidth - mapWidth * camera.zoom) / 2;
  camera.panY = (viewHeight - mapHeight * camera.zoom) / 2;
  return camera;
}

/** Zoom by `factor`, keeping the map point under screen position (screenX, screenY) where it is. */
export function zoomAt(camera, factor, screenX, screenY) {
  const zoom = clamp(camera.zoom * factor, MIN_ZOOM, MAX_ZOOM);
  const applied = zoom / camera.zoom;
  camera.panX = screenX - (screenX - camera.panX) * applied;
  camera.panY = screenY - (screenY - camera.panY) * applied;
  camera.zoom = zoom;
  return camera;
}

export function panBy(camera, dx, dy) {
  camera.panX += dx;
  camera.panY += dy;
  return camera;
}

/**
 * Rest the view on whole grid squares: the pan becomes a whole multiple of one square on screen.
 * The table and TV use this so minis standing on a flat TV stay lined up with the grid.
 */
export function restOnCells(camera) {
  const square = CELL * camera.zoom;
  camera.panX = Math.round(camera.panX / square) * square;
  camera.panY = Math.round(camera.panY / square) * square;
  return camera;
}

export const screenToWorld = (camera, screenX, screenY) => ({
  x: (screenX - camera.panX) / camera.zoom,
  y: (screenY - camera.panY) / camera.zoom,
});

export const worldToScreen = (camera, worldX, worldY) => ({
  x: worldX * camera.zoom + camera.panX,
  y: worldY * camera.zoom + camera.panY,
});
