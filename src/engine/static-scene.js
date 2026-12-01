// Draws a whole level as a still picture: ground, stamps, a still frame of animated stamps, paper, mood
// lighting, fog and (for the DM) the markers of hidden things. Used for image export and by the map view.
//
// This is v63's drawScene() without the editor's live overlays; the order of the layers is the same.
import { ANIM_STILL, CELL, STAMPS } from '../stamps/art/index.js';
import {
  drawCaveMarker, drawHidMarker, drawKnownMarker, drawMood, drawObj, drawPaper, drawSceneBase,
  drawStartMarker, drawTokenLabel, drawTrapMarker, fogMask, hidOK, isTrap, mapScene, objInView, sceneVars, viewWorld,
} from './scene/index.js';
import { newCanvas } from '../core/canvas.js';
import { showLevel, startLevel } from './level-scene.js';

function clipToMap(g, scale, offsetX, offsetY) {
  g.setTransform(scale, 0, 0, scale, offsetX, offsetY);
  g.save();
  g.beginPath();
  g.rect(0, 0, mapScene.cols * CELL, mapScene.rows * CELL);
  g.clip();
}

function drawStillFrames(g, objects, pixelsPerCell) {
  sceneVars.ANIM_T = ANIM_STILL;
  for (const object of objects) drawObj(g, object, 1, pixelsPerCell);
}

/** Ground and stamps only (no paper, mood, fog or markers). Animated stamps show their still frame. */
export function drawGroundAndStamps(g, view) {
  const { scale, offsetX, offsetY } = view;
  const base = { s: scale, ox: offsetX, oy: offsetY, grid: view.grid, px: view.gridPixel ?? 1 };
  const pixelsPerCell = scale * CELL;
  const inView = viewWorld(g, scale, offsetX, offsetY);
  const animated = mapScene.objects.filter((object) => STAMPS[object.type].anim && objInView(object, inView));
  const underStamps = animated.filter((object) => STAMPS[object.type].under);
  if (underStamps.length) { // water ripples and surf sit on the water, under every stamp and under the grid
    drawSceneBase(g, base, null, 1);
    clipToMap(g, scale, offsetX, offsetY);
    drawStillFrames(g, underStamps, pixelsPerCell);
    g.restore();
    drawSceneBase(g, base, null, 2);
  } else {
    drawSceneBase(g, base, null, 0);
  }
  clipToMap(g, scale, offsetX, offsetY);
  drawStillFrames(g, animated.filter((object) => !STAMPS[object.type].under), pixelsPerCell);
  g.restore();
}

/** Paper, mood lighting, fog of war and DM markers, drawn over the ground and stamps. */
export function drawOverlays(g, view) {
  const { scale, offsetX, offsetY } = view;
  clipToMap(g, scale, offsetX, offsetY);
  drawPaper(g);
  drawMood(g, scale, offsetX, offsetY);
  g.setTransform(scale, 0, 0, scale, offsetX, offsetY);
  if (mapScene.fogOn && view.fog > 0) {
    g.globalAlpha = view.fog;
    g.imageSmoothingEnabled = true;
    g.drawImage(fogMask(), 0, 0, mapScene.cols * CELL, mapScene.rows * CELL);
    g.globalAlpha = 1;
  }
  if (view.dmMarkers) {
    for (const object of mapScene.objects) {
      if (isTrap(object)) drawTrapMarker(g, object, scale, false, false);
      else if (object.type === 'partystart') drawStartMarker(g, object, scale);
      else if (object.type === 'caveentry') drawCaveMarker(g, object, scale, false);
      else if (object.type === 'knownarea') drawKnownMarker(g, object, scale);
      else if (object.type === 'token') {
        drawObj(g, object, 1, scale * CELL);
        drawTokenLabel(g, object, scale);
      } else if (object.hid && hidOK(object)) drawHidMarker(g, object, scale, false, false);
    }
  }
  g.restore();
}

/**
 * The level on the drawing board as one still picture.
 * view = { scale, offsetX, offsetY, grid, gridPixel, fog (0 to 1), dmMarkers }
 */
export function drawStaticScene(g, view) {
  drawGroundAndStamps(g, view);
  drawOverlays(g, view);
}

/**
 * A picture of one level of a map, fitted and centred on a black canvas (image export).
 * options = { width, height, grid, fog, dmMarkers, level, look }
 */
export function renderMapImage(map, options = {}) {
  const { width = 1920, height = 1080, grid = true, fog = false, dmMarkers = false, look = {} } = options;
  showLevel(map, options.level ?? startLevel(map), look);
  const canvas = newCanvas(width, height);
  const g = canvas.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, width, height);
  const mapWidth = map.meta.cols * CELL;
  const mapHeight = map.meta.rows * CELL;
  const scale = Math.min(width / mapWidth, height / mapHeight);
  drawStaticScene(g, {
    scale, offsetX: (width - mapWidth * scale) / 2, offsetY: (height - mapHeight * scale) / 2,
    grid, gridPixel: height / 1080, fog: fog ? 1 : 0, dmMarkers,
  });
  return canvas;
}
