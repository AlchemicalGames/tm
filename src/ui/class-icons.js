// TM1.25.0: a player's token can show a class icon instead of initials or a picture: one per class, drawn as white
// lines inside the blue ring (24-unit paths, stroked). The join card shows them as SVG; the table draws them on canvas.

/** [key, name, path] for the twelve classes. */
export const CLASS_ICONS = [
  ['barbarian', 'Barbarian', 'M5 20L15 6M11 4c3-2 8-1 9 3-2 3-7 4-10 2M15 6l3 3'],
  ['bard', 'Bard', 'M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3zM9 18V6l10-2v11M19 15a3 3 0 1 1-3-3 3 3 0 0 1 3 3z'],
  ['cleric', 'Cleric', 'M12 3v18M6 9h12M8 21h8'],
  ['druid', 'Druid', 'M5 19C5 10 11 4 20 4c0 9-6 15-15 15zM5 19l9-9'],
  ['fighter', 'Fighter', 'M19 3h2v2L10 16l-2-2zM6 13l5 5M4 20l3-3'],
  ['monk', 'Monk', 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18zM12 3a4.5 4.5 0 0 1 0 9 4.5 4.5 0 0 0 0 9'],
  ['paladin', 'Paladin', 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM12 8v8M9 11h6'],
  ['ranger', 'Ranger', 'M6 3c8 3 8 15 0 18M6 3v18M4 12h16M17 9l3 3-3 3'],
  ['rogue', 'Rogue', 'M3 10c3-2 15-2 18 0-1 4-5 5-9 3-4 2-8 1-9-3zM8 11h2M14 11h2'],
  ['sorcerer', 'Sorcerer', 'M12 21c-4 0-7-3-6-7 1-3 4-4 3-9 4 2 7 6 7 10 1-1 1-3 1-4 2 2 2 4 2 5 0 3-3 5-7 5z'],
  ['warlock', 'Warlock', 'M2 12c3-5 7-7 10-7s7 2 10 7c-3 5-7 7-10 7s-7-2-10-7zM12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6z'],
  ['wizard', 'Wizard', 'M3 20h18M6 20l6-16 6 16M9 13h6'],
];
export const isClassIcon = (k) => CLASS_ICONS.some(([c]) => c === k);
const PATH = Object.fromEntries(CLASS_ICONS.map(([k, , d]) => [k, d]));

/** The icon as an SVG string (white lines unless the CSS says otherwise). */
export const classIconSvg = (k, size = 22) =>
  PATH[k] ? `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${PATH[k]}"/></svg>` : '';

const CACHE = new Map();
/** Draw the icon centred in a token of radius R (the canvas already translated to its centre); false if unknown. */
export function drawClassIcon(g, k, R, dead) {
  if (!PATH[k] || typeof Path2D === 'undefined') return false;
  let P = CACHE.get(k);
  if (!P) CACHE.set(k, (P = new Path2D(PATH[k])));
  const s = (R * 1.25) / 24;
  g.save();
  g.translate(-12 * s, -12 * s);
  g.scale(s, s);
  g.lineWidth = 2;
  g.lineCap = g.lineJoin = 'round';
  g.strokeStyle = dead ? '#d8d4cc' : '#fff8ea';
  g.stroke(P);
  g.restore();
  return true;
}
