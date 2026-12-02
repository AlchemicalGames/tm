// Player colours (TM0.8): each remote player picks one on joining; no two players share one. It colours their ring in
// the initiative bar, their name pill and their dice, and is saved with the character (the party token's `pc`).

export const PLAYER_COLOURS = [
  ['#9b7cf0', 'Violet'], ['#5fd08a', 'Green'], ['#e0a84a', 'Amber'], ['#5fa8f0', 'Blue'], ['#f06a6a', 'Red'],
  ['#4fd0c8', 'Teal'], ['#f07cc0', 'Pink'], ['#f0954a', 'Orange'], ['#b8e05a', 'Lime'], ['#d4d0e4', 'Silver'],
];
export const DM_COLOUR = '#c99a4b';
export const ENEMY_COLOUR = '#cc3333';
export const isPlayerColour = (c) => PLAYER_COLOURS.some(([h]) => h === c);

/** The darker shade of a colour (avatar backgrounds, name pills). */
export function shade(hex, k = 0.62) {
  if (typeof hex !== 'string' || !/^#[0-9a-f]{6}$/i.test(hex)) return '#3a3222';
  const v = [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * k));
  return '#' + v.map((x) => x.toString(16).padStart(2, '0')).join('');
}

/** The first colour not in `taken`, or null if all are taken. */
export const firstFree = (taken) => (PLAYER_COLOURS.find(([h]) => !taken.includes(h)) || [null])[0];

/** "Ri", "G1", "DM": initials for an avatar. */
export function initials(name) {
  const n = String(name || '').trim();
  if (!n) return '?';
  if (n === 'DM') return 'DM';
  const digit = /\d/.exec(n);
  const words = n.split(/\s+/);
  if (digit) return (n[0] + digit[0]).toUpperCase();
  if (words.length > 1) return (words[0][0] + words[1][0]).toUpperCase();
  return n[0].toUpperCase() + (n[1] || '').toLowerCase();
}
