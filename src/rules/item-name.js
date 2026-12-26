// Which known item a written name means: "Longsword +2", "+2 Longsword" and "Longsword, +2" are one thing, and "Potion of
// Storm Giant Strength" is that potion and no other giant's. The slots, the Armoury's entries and the gear list all ask here. Pure.

// plural to singular, loosely: "Torches" → torch, "Pouches" → pouch, "Arrows" → arrow (never "Handaxes" → handax)
const one = (w) => (w.length > 4 && /(ch|sh|ss)es$/.test(w) ? w.slice(0, -2) : w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);
/** A name's words: lower case, singular, without numbers. */
export const words = (n) => String(n || '').toLowerCase().replace(/\+\s*\d/g, ' ').replace(/[^a-z ]+/g, ' ').split(/\s+/).filter(Boolean).map(one);
/** The numbers that tell items apart: "+2", "5th" (never "(20)" or "50 feet"). */
export const marks = (n) => [...String(n || '').matchAll(/\+\s*(\d)\b(?!d)|\b(\d)(?:st|nd|rd|th)\b/gi)].map((m) => (m[1] ? '+' + m[1] : m[2]));
/** "+1" in a name ("Longsword +1", "+2 Shield") → 1. */
export const magicOf = (n) => +((/\+\s*(\d)\b(?!d)/.exec(String(n || '')) || [])[1] || 0);

/**
 * A thing a name can mean: every word of `match` (or its name) must be in the name, none of `not`.
 * What it comes in (a flask, a bag of 20) doesn't make it another thing: the first of the two stays, and so does its count.
 * `strict`: its own number has to be in the name ("Padded" is never the Padded, +1).
 */
export const known = (x, { name, match = '', not = '', magic = false, strict = false }) => ({ x, w: words(match || name), full: words(String(name || '').replace(/\((?:flask|vial|bottle|bag|\d+)\)/i, '')), no: words(not), own: marks(name), magic, strict });

/**
 * The one of these (`known`) that a name means, or null. The most words in the name wins. Between equals: the one with the
 * name's own number, then one without any; then the closest whole name; then a magic one (a "Defender Greatsword" is the
 * Defender). One with another number than the name's is never it.
 */
export function closest(rows, name) {
  const have = new Set(words(name));
  const nums = marks(name);
  let best = null;
  let top = [];
  for (const r of rows) {
    if (!r.w.length || (best && r.w.length < best.w.length) || !r.w.every((x) => have.has(x)) || r.no.some((x) => have.has(x))) continue;
    const same = r.own.some((x) => nums.includes(x));
    if (r.own.length && !same && (nums.length || r.strict)) continue;
    const there = r.full.filter((x) => have.has(x)).length;
    const score = [r.w.length, same ? 2 : r.own.length ? 0 : 1, 2 * there - r.full.length, r.magic ? 1 : 0];
    const at = score.findIndex((v, i) => v !== top[i]);
    if (!best || (at >= 0 && score[at] > top[at])) (best = r), (top = score);
  }
  return best ? best.x : null;
}
