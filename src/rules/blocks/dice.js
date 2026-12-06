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
 * A damage line as typed in the editor: "2d6 + 5 fire" → { dice: "2d6", bonus: 5, type: "fire" }. The type is
 * optional; null when it can't be read.
 */
export function readDamage(text) {
  const m = /^\s*((?:\d*d\d+\s*\+?\s*)*?)\s*([+-]\s*\d+)?\s*([a-z]+)?\s*$/i.exec(String(text || ''));
  if (!m) return null;
  const dice = (m[1] || '').replace(/\s+/g, '').replace(/\+$/, '');
  const list = diceList(dice);
  if (list === null) return null;
  const bonus = m[2] ? +m[2].replace(/\s+/g, '') : 0;
  if (!list.length && !bonus) return null;
  return { dice: diceText(list), bonus, type: (m[3] || '').toLowerCase() };
}
