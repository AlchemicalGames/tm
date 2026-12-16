// Hit dice. Apart from rules/dice.js so the TV, which shares the table's token code but rolls nothing, doesn't load that.
import { rollDie } from '../core/random.js';

/** Hit points rolled from hit dice ("2d6", "19d12+133"): at least 1; 0 when the text isn't hit dice. */
export function rollHitDice(hd, random = Math.random) {
  const m = /^(\d+)d(\d+)([+-]\d+)?$/.exec(String(hd || '').replace(/\s+/g, ''));
  if (!m) return 0;
  let sum = +(m[3] || 0);
  for (let i = 0; i < +m[1]; i++) sum += rollDie(+m[2], random);
  return Math.max(1, sum);
}
