// Small maths helpers shared by every layer.

export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

/** Parse a whole number and keep it in range; anything unreadable becomes `fallback` (v63's rule). */
export function clampInt(value, min, max, fallback) {
  const parsed = parseInt(value, 10);
  return Number.isNaN(parsed) ? fallback : clamp(parsed, min, max);
}

/** A finite number, or `fallback` when the value is missing, not a number or infinite. */
export function finiteOr(value, fallback) {
  const number = +value;
  return Number.isFinite(number) ? number : fallback;
}
