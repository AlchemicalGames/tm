// Picture quality: how many canvas pixels are drawn per CSS pixel. Every canvas asks this one function.

export const QUALITY_SETTINGS = ['auto', 'full', '75', '50'];

/**
 * setting: 'auto' (the screen's own ratio, capped at 2), 'full' (the screen's ratio), '75' or '50' (percent of it).
 */
export function pixelRatio(setting = 'auto', deviceRatio = globalThis.devicePixelRatio || 1) {
  if (setting === 'full') return deviceRatio;
  if (setting === '75') return deviceRatio * 0.75;
  if (setting === '50') return deviceRatio * 0.5;
  return Math.min(deviceRatio, 2);
}
