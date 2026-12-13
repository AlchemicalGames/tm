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
  const words = n.replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().split(/\s+/); // TM1.25.3: no brackets
  if (digit) return (n[0] + digit[0]).toUpperCase();
  if (words.length > 1) return (words[0][0] + words[1][0]).toUpperCase();
  return n[0].toUpperCase() + (n[1] || '').toLowerCase();
}

/** TM0.8.2: patterns a player can pick for their dice, besides their colour (several players may share one). */
export const DICE_PATTERNS = [
  ['plain', 'Plain'], ['gem', 'Gem'], ['marble', 'Marble'], ['stripes', 'Stripes'],
  ['dots', 'Dots'], ['checks', 'Checks'], ['stars', 'Stars'], ['flames', 'Flames'],
];
export const isDicePattern = (p) => DICE_PATTERNS.some(([k]) => k === p);

/** The number's colour on a die: dark on light colours, white on dark ones (WCAG relative luminance). */
export function inkOn(hex) {
  if (typeof hex !== 'string' || !/^#[0-9a-f]{6}$/i.test(hex)) return '#ffffff';
  const lin = (i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const L = 0.2126 * lin(1) + 0.7152 * lin(3) + 0.0722 * lin(5);
  // contrast with white vs with near-black (#1a1408)
  return (1.05 / (L + 0.05)) >= ((L + 0.05) / 0.0573) ? '#ffffff' : '#1a1408';
}
