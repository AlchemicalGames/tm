// TM1.15.0: the effect icons (tm1.15.0-plan.md, part A3). One small glyph for each SRD condition and for the 12 most
// common markers, drawn on a 24-unit grid as strokes (a few filled), so the same path draws on the map's canvas
// (badges over tokens) and as an inline SVG (the row above the action bar, the popups). Effects without a glyph keep
// their two letters. Always loaded (the map draws badges on every screen), so it stays small.

/** key → [path, filled?] */
export const EFFECT_ICONS = {
  // the SRD conditions
  blinded: ['M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM4 4l16 16'],
  charmed: ['M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z'],
  deafened: ['M7 9a5 5 0 0 1 10 0c0 3-3 4-3 6a3 3 0 0 1-5.5 1.6M3 3l18 18'],
  exhaustion: ['M4 6h6l-6 7h6M13 12h6l-6 7h6'],
  frightened: ['M6 20v-9a6 6 0 0 1 12 0v9l-3-2-3 2-3-2-3 2M10 10v1.5M14 10v1.5'],
  grappled: ['M9 15l6-6M8 11l-2 2a3 3 0 0 0 4.2 4.2l2-2M16 13l2-2a3 3 0 0 0-4.2-4.2l-2 2'],
  incapacitated: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M5.6 5.6l12.8 12.8'],
  invisible: ['M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1'],
  paralyzed: ['M13 2L5 13h6l-1 9 8-11h-6z'],
  petrified: ['M4 18l3-9 5-4 6 3 2 10zM7 9l5 3 6-4M12 12v6'],
  poisoned: ['M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3M7.5 15h9'],
  prone: ['M3 18h18M5 12a2 2 0 1 1 0 4 2 2 0 0 1 0-4M9 15h9l2 3'],
  restrained: ['M4 8h16M4 16h16M8 4v16M16 4v16'],
  stunned: ['M12 12a2 2 0 1 1 2 2 4 4 0 1 1-4-4 6 6 0 1 1 6 6'],
  unconscious: ['M3 11c3 3.5 6 5 9 5s6-1.5 9-5M6 14.5L4.5 17M12 16v3M18 14.5l1.5 2.5'],
  // the 12 most common markers
  concentrating: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 11.6v.8'],
  raging: ['M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 2-6 1 1 2 2 2 3 0-3 1-5 1-7z'],
  dodging: ['M3 18c4 0 4-12 9-12s5 12 9 12'],
  blessed: ['M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2'],
  baned: ['M12 4v15M6 13l6 6 6-6'],
  hexed: ['M12 3l2.6 7.4H21l-5.2 4 2 7.6L12 17.6 6.2 22l2-7.6L3 10.4h6.4z'],
  marked: ['M12 2v5M12 17v5M2 12h5M17 12h5M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10'],
  hasted: ['M4 6l6 6-6 6M12 6l6 6-6 6'],
  slowed: ['M6 3h12M6 21h12M7 3l10 18M17 3L7 21'],
  inspired: ['M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0M19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0'],
  hidden: ['M3 12c3-4 6-5 9-5s6 1 9 5M8 11a4 4 0 0 0 8 0M4 4l16 16'],
  bloodied: ['M12 3s-6 7-6 11a6 6 0 0 0 12 0c0-4-6-11-6-11z', 1],
  // the training dummy's running total (part C)
  dmgtaken: ['M14 4h6v6l-9 9-3-3 9-9M5 15l4 4M3 21l3-3'],
};

const P2D = new Map();
/** Draw effect `key`'s glyph centred on (x, y), `size` wide, in `col`. False when it has no glyph (keep the letters). */
export function drawEffectIcon(g, key, x, y, size, col) {
  const I = EFFECT_ICONS[key];
  if (!I || typeof Path2D === 'undefined') return false;
  let P = P2D.get(key);
  if (!P) P2D.set(key, (P = new Path2D(I[0])));
  const k = size / 24;
  g.save();
  g.translate(x - size / 2, y - size / 2);
  g.scale(k, k);
  g.lineCap = g.lineJoin = 'round';
  if (I[1]) {
    g.fillStyle = col;
    g.fill(P);
  } else {
    g.strokeStyle = col;
    g.lineWidth = 2.4;
    g.stroke(P);
  }
  g.restore();
  return true;
}

/** The same glyph as inline SVG (null when it has none). */
export function effectIconSvg(key, col, px = 16) {
  const I = EFFECT_ICONS[key];
  if (!I) return null;
  const paint = I[1] ? `fill="${col}" stroke="none"` : `fill="none" stroke="${col}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"`;
  return `<svg viewBox="0 0 24 24" width="${px}" height="${px}" aria-hidden="true"><path d="${I[0]}" ${paint}/></svg>`;
}

/** An effect's key without its detail ("resp.fire" → "resp"), for finding its glyph. */
export const iconKey = (c) => String(c || '').split('.')[0];
