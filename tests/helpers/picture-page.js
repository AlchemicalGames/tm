// Runs in the browser during the picture tests: draws with the TM1 engine and compares with v63's pictures.
import { loadMap } from '../../src/model/map.js';
import { mapCatalog } from '../../src/stamps/map-catalog.js';
import { stampKeys, getStamp, isV63Stamp, tm1StampKeys } from '../../src/stamps/registry.js';
import { CELL, tex } from '../../src/stamps/art/index.js';
import { mapScene, sprite, texFor } from '../../src/engine/scene/index.js';
import { drawGroundAndStamps, renderMapImage } from '../../src/engine/static-scene.js';
import { showLevel } from '../../src/engine/level-scene.js';
import { TILE_PIXELS, createTileCache } from '../../src/engine/tiles.js';
import { CHANNEL_TOLERANCE, GROUND_CROP, GROUNDS_PER_ROW, SPRITE_RES, applyChange, spriteCasesFor } from './picture-cases.mjs';

const loadImage = (url) => new Promise((resolve, reject) => {
  const image = new Image();
  image.onload = () => resolve(image);
  image.onerror = () => reject(new Error('could not load ' + url));
  image.src = url;
});

function pixelsOf(source, x = 0, y = 0, width = source.width, height = source.height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.drawImage(source, x, y, width, height, 0, 0, width, height);
  return g.getImageData(0, 0, width, height).data;
}

/**
 * Share of pixels that differ, out of the pixels that are not empty in both. Colours are compared as they
 * show once drawn (multiplied by their opacity): the recorded sheets went through an image file, which
 * rounds the colour of nearly see-through pixels.
 */
function shareDifferent(a, b) {
  if (a.length !== b.length) return 1;
  let differ = 0;
  let filled = 0;
  for (let i = 0; i < a.length; i += 4) {
    const alphaA = a[i + 3];
    const alphaB = b[i + 3];
    if (alphaA || alphaB) filled++;
    if (Math.abs(alphaA - alphaB) > CHANNEL_TOLERANCE
      || Math.abs(a[i] * alphaA - b[i] * alphaB) > CHANNEL_TOLERANCE * 255
      || Math.abs(a[i + 1] * alphaA - b[i + 1] * alphaB) > CHANNEL_TOLERANCE * 255
      || Math.abs(a[i + 2] * alphaA - b[i + 2] * alphaB) > CHANNEL_TOLERANCE * 255) differ++;
  }
  return filled ? differ / filled : 0;
}

/** The sprite cases TM1's registry says there should be, as "key#v~season|length" names. */
export function expectedSpriteNames() {
  const names = [];
  for (const key of stampKeys().filter(isV63Stamp)) {
    const stamp = getStamp(key);
    const cases = spriteCasesFor({ key, variants: stamp.variants, seasonal: stamp.flags.seasonal, evergreen: stamp.flags.ever, joined: stamp.flags.joined, animated: stamp.flags.anim });
    for (const c of cases) names.push(`${c.key}#${c.v}~${c.sk}|${c.jl}`);
  }
  return names;
}

/** TM1.18.1: share of filled pixels in every variant of the stamps TM1 added (they have no v63 picture). */
export function tm1SpriteFill() {
  const out = [];
  for (const key of tm1StampKeys()) {
    for (let v = 0; v < getStamp(key).variants; v++) {
      const c = sprite(key, SPRITE_RES, v).c;
      const px = pixelsOf(c);
      let filled = 0;
      for (let i = 3; i < px.length; i += 4) if (px[i] > 20) filled++;
      out.push({ name: key + '#' + v, share: filled / (px.length / 4), w: c.width, h: c.height });
    }
  }
  return out;
}

export async function compareSprites(index, sheetUrls) {
  const sheets = await Promise.all(sheetUrls.map(loadImage));
  const results = [];
  for (const entry of index) {
    const made = sprite(entry.key, SPRITE_RES, entry.v, entry.sk, entry.jl).c;
    const name = `${entry.key}#${entry.v}~${entry.sk}|${entry.jl}`;
    if (made.width !== entry.w || made.height !== entry.h) {
      results.push({ name, share: 1, size: `${made.width}x${made.height} instead of ${entry.w}x${entry.h}` });
      continue;
    }
    const share = shareDifferent(pixelsOf(sheets[entry.sheet], entry.x, entry.y, entry.w, entry.h), pixelsOf(made));
    results.push({ name, share });
  }
  return results;
}

export async function compareGrounds(index, sheetUrl) {
  const sheet = await loadImage(sheetUrl);
  return index.map((entry, position) => {
    mapScene.season = entry.season;
    const texture = entry.season === 'summer' ? tex(entry.key) : texFor(entry.key);
    mapScene.season = 'summer';
    const x = (position % GROUNDS_PER_ROW) * GROUND_CROP;
    const y = Math.floor(position / GROUNDS_PER_ROW) * GROUND_CROP;
    return { name: `${entry.key}@${entry.season}`, share: shareDifferent(pixelsOf(sheet, x, y, GROUND_CROP, GROUND_CROP), pixelsOf(texture, 0, 0, GROUND_CROP, GROUND_CROP)) };
  });
}

export async function compareMap(mapText, mapCase, size, goldenUrl) {
  const golden = await loadImage(goldenUrl);
  const { map } = loadMap(applyChange(mapText, mapCase.change), mapCatalog);
  const started = performance.now();
  const picture = renderMapImage(map, { ...size, grid: !!mapCase.grid, fog: !!mapCase.fog, dmMarkers: !!mapCase.dmMarkers, level: mapCase.level });
  return { name: mapCase.name, share: shareDifferent(pixelsOf(golden), pixelsOf(picture)), ms: Math.round(performance.now() - started) };
}

/** Tiles must add up to the same picture as one whole drawing. */
export function compareTilesWithWhole(mapText, pixelsPerCell) {
  const { map } = loadMap(mapText, mapCatalog);
  showLevel(map, 0);
  const scale = pixelsPerCell / CELL;
  const width = Math.ceil(map.meta.cols * pixelsPerCell);
  const height = Math.ceil(map.meta.rows * pixelsPerCell);
  const whole = document.createElement('canvas');
  whole.width = width;
  whole.height = height;
  drawGroundAndStamps(whole.getContext('2d'), { scale, offsetX: 0, offsetY: 0, grid: true, gridPixel: 1 });
  const mosaic = document.createElement('canvas');
  mosaic.width = width;
  mosaic.height = height;
  const cache = createTileCache();
  let count = 0;
  for (let row = 0; row * TILE_PIXELS < height; row++) {
    for (let col = 0; col * TILE_PIXELS < width; col++) {
      const tile = cache.build('test', scale, col, row, (g, offsetX, offsetY) => drawGroundAndStamps(g, { scale, offsetX, offsetY, grid: true, gridPixel: 1 }));
      mosaic.getContext('2d').drawImage(tile, col * TILE_PIXELS, row * TILE_PIXELS);
      count++;
    }
  }
  return { tiles: count, share: shareDifferent(pixelsOf(whole), pixelsOf(mosaic)) };
}
