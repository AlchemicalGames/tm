// Ability scores: the one modifier sum, and how a modifier is written. Here (not in rules/) so the stat blocks in ui/ can
// use it; rules/character.js passes both on.

/** An ability score's modifier: 10 → 0, 15 → 2, 8 → -1. A missing score is the caller's to fill in (usually `|| 10`). */
export const mod = (score) => Math.floor((Number(score) - 10) / 2);

/** A number with its sign, with a real minus: 2 → "+2", -1 → "−1". */
export const signed = (n) => (n >= 0 ? '+' : '−') + Math.abs(n);
