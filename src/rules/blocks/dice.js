// TM1.0.8: dice as people write them. A slot's blocks keep dice as text ("2d6", "1d8+1d6"); the rules code works
// from lists of die sizes ([6, 6]). These turn one into the other, keeping the order. Pure functions.

/** [6, 6, 8] → "2d6+1d8"; [] → "". */
export function diceText(list) {
  const out = [];
  for (const d of list || []) {
    const last = out[out.length - 1];
    if (last && last[1] === d) last[0]++;
    else out.push([1, d]);
  }
  return out.map(([n, d]) => `${n}d${d}`).join('+');
}

/** "2d6+1d8" → [6, 6, 8]; "" → []. Anything that isn't dice gives null. */
export function diceList(text) {
  const s = String(text || '').replace(/\s+/g, '');
  if (!s) return [];
  const out = [];
  for (const part of s.split('+')) {
    const m = /^(\d*)d(\d+)$/i.exec(part);
    if (!m) return null;
    const n = m[1] === '' ? 1 : +m[1];
    if (n > 100 || +m[2] < 1 || +m[2] > 100) return null;
    for (let i = 0; i < n; i++) out.push(+m[2]);
  }
  return out;
}

/**
 * A damage line as typed in the editor: "2d6 + 5 fire" → { dice: "2d6", bonus: 5, type: "fire" }; "3 piercing" →
 * { dice: "", bonus: 3, type: "piercing" }. The type is optional; null when it can't be read.
 */
export function readDamage(text) {
  const m = /^(.*?)(?:\s+([a-z]+))?\s*$/i.exec(String(text || '').trim());
  const terms = m[1].replace(/\s+/g, '').replace(/-/g, '+-').split('+').filter(Boolean);
  const dice = [];
  let bonus = 0;
  for (const t of terms) {
    if (/^\d*d\d+$/i.test(t)) dice.push(t);
    else if (/^-?\d+$/.test(t)) bonus += +t;
    else return null;
  }
  const list = diceList(dice.join('+'));
  if (list === null || (!list.length && !bonus)) return null;
  return { dice: diceText(list), bonus, type: (m[2] || '').toLowerCase() };
}
