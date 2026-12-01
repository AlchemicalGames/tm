// Small maths helpers shared by every layer.

export const TAU = Math.PI * 2;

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

export const lerp = (from, to, amount) => from + (to - from) * amount;

/** Remainder that is never negative. */
export const mod = (value, divisor) => ((value % divisor) + divisor) % divisor;

export const cellIndex = (col, row, cols) => row * cols + col;
