// One place that makes drawing surfaces, so the same drawing code can run on the page or in a worker.

/** A new blank canvas. Set its width and height before drawing on it. */
export function newCanvas(width = 300, height = 150) {
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }
  return new OffscreenCanvas(width, height);
}
