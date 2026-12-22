// Values that grow with a class's level, as the slot files write them: "2@1,3@9,4@16". Pure.
const num = (v) => (/^\d+\/\d+$/.test(String(v)) ? String(v).split('/').reduce((a, b) => a / b) : isNaN(+v) ? v : +v);
/** A value by level: "2@1,3@9,4@16" → the last step at or under `L`; anything else as it is. */
export function atLevel(spec, L) {
  const s = String(spec ?? '');
  if (!s.includes('@')) return num(s);
  let out = '';
  for (const part of s.split(',')) {
    const [v, at] = part.split('@');
    if (L >= +at) out = v;
  }
  return num(out);
}
