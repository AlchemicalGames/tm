// Text on the map (DM marker labels, the old token stamp) is drawn with the computer's own fonts, so it
// looks slightly different on every machine. For the picture tests, every canvas draws text in one font
// shipped with the tests (tests/fonts/DejaVuSans.ttf, free licence), both when v63's pictures are
// recorded and when TM1 is compared, so the tests pass the same way on any computer.

export const FONT_URL_PATH = '/test-fonts/DejaVuSans.ttf';

/** Browser code (as text, to run with page.evaluate) that loads the font and makes every canvas use it. */
export const USE_FIXED_FONT = `(async () => {
  const face = new FontFace('TMTestSans', 'url(${FONT_URL_PATH})');
  await face.load();
  document.fonts.add(face);
  for (const proto of [CanvasRenderingContext2D.prototype, globalThis.OffscreenCanvasRenderingContext2D && OffscreenCanvasRenderingContext2D.prototype]) {
    if (!proto) continue;
    const font = Object.getOwnPropertyDescriptor(proto, 'font');
    Object.defineProperty(proto, 'font', {
      configurable: true,
      get() { return font.get.call(this); },
      set(value) { font.set.call(this, String(value).replace(/(\\d+(?:\\.\\d+)?px)\\s.*$/, '$1 TMTestSans')); },
    });
  }
  return true;
})()`;
