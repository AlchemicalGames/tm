// @ts-check
// Carried gear's icons (ammunition, light sources, the common adventuring kit) and the picker by item name. Loaded
// only where items show (the Items tab, the Armoury, the Lab), so neither the bar's late icons nor a first download
// carries them; until then an item shows its plain icon.
const S = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}${extra}</svg>`;
export const GEAR_ICONS = {
  ammo: S('<path d="M5 19 19 5M5 19 11.5 3M5 19 21 12.5"/><path d="M15.5 5H19v3.5M9.3 4.5 11.5 3l1 2.4M18.6 10.6l2.4 1.9-2.5 1.1"/><path d="M3 21l2-2M2.5 18l2.5 1 1 2.5"/>'),
  stones: S('<path d="M3 17c0-2.5 2-4 4.5-4S12 14.5 12 17s-2 3-4.5 3S3 19.5 3 17zM12.5 18c0-2 2-3.5 4.5-3.5s4 1.5 4 3.5-1.8 2.5-4 2.5-4.5-.5-4.5-2.5zM8.5 9c0-2 1.5-3.5 3.5-3.5S15.5 7 15.5 9 14 11.5 12 11.5 8.5 11 8.5 9z"/>'),
  torch: S('<path d="M10.5 13h3l-.8 8h-1.4zM9.5 10h5v3h-5zM9.5 11.5h5"/><path d="M12 9c-3-1-3.5-3.5-1.5-6 .3 1.6 1.4 2.2 2 3.2.4-.8.6-1.6.4-2.6 2 1.6 2.4 4.4-.9 5.4z"/>'),
  lantern: S('<path d="M10 3h4M12 3v2M8 7h8M8.5 7l-.5 11h8l-.5-11M7 18h10M12 11c-1 1-1 2.5 0 3.5 1-1 1-2.5 0-3.5z"/>'),
  candle: S('<path d="M9 10h6v10H9zM7 20h10M12 10V8M12 7.5c-1.2-1-1.2-3 0-4.5 1.2 1.5 1.2 3.5 0 4.5z"/>'),
  rope: S('<ellipse cx="12" cy="11" rx="8" ry="5"/><ellipse cx="12" cy="11" rx="4.5" ry="2.5"/><path d="M20 11c0 4-2 7-5 9"/>'),
  crowbar: S('<path d="M6 21 16.5 5.5c1.3-2 4.5-1.5 4.5 1M6 21l-2.5-1.5"/>'),
  rations: S('<path d="M3 15c0-4 3.5-7 8.5-7S20 11 20 15v2H3z"/><path d="M7 10.5l1.5 3M11 9.5l1.5 3.5M15 10l1.5 3.5M2 20h19"/>'),
  flask: S('<path d="M10 3h4v4h-4zM10 7c-3.5 1-6 3.5-6 7a8 7 0 0 0 16 0c0-3.5-2.5-6-6-7M5 14h14"/>'),
  caltrops: S('<path d="M12 3v8M12 11l-7 5M12 11l7 5M12 11l-1.5 9M12 3l-1.5 1.5M12 3l1.5 1.5"/>'),
  bell: S('<path d="M6 17c1-2 1-4.5 1-7a5 5 0 0 1 10 0c0 2.5 0 5 1 7zM4 17h16M10 20a2 2 0 0 0 4 0M12 3v2"/>'),
  quill: S('<path d="M20 3C12 4.5 7 9.5 5 19M20 3c-1.5 6-5.5 10-11 11.5M10 10l3 1M4 21l1.5-2.5"/>'),
  scroll: S('<path d="M7 4h11a2 2 0 0 1 0 4h-2v10a2 2 0 0 1-2 2H5a2 2 0 0 1 0-4h2zM7 16h8M10 8h3M10 11h3M18 8H8"/>'),
  chest: S('<path d="M3 11h18v9H3zM3 11c0-4 4-6.5 9-6.5s9 2.5 9 6.5M3 14h18M10.5 12.5h3v3h-3z"/>'),
  clothes: S('<path d="M8 3 3 6l2 5 3-1v11h8V10l3 1 2-5-5-3c-1 2-2.5 2.5-4 2.5S9 5 8 3z"/>'),
  holy: S('<path d="M8.5 3 12 9l3.5-6"/><circle cx="12" cy="15" r="5.5"/><path d="M12 12v6M9 15h6"/>'),
  bag: S('<path d="M9.5 6.5h5L16 3H8zM9.5 6.5C5.5 9 3.5 13 4.5 17c.8 3 3 4 7.5 4s6.7-1 7.5-4c1-4-1-8-5-10.5M9 10h6"/>'),
};

/** a carried item's icon key from its name ('' when nothing fits: the caller falls back) */
/** @type {[RegExp, string][]} */
const GEAR = [
  [/\b(arrows?|bolts?|needles?)\b/, 'ammo'],
  [/\b(bullets?|sling stones?|pebbles?)\b/, 'stones'],
  [/\btorch(es)?\b/, 'torch'],
  [/\b(lanterns?|lamps?)\b/, 'lantern'],
  [/\b(candles?|incense)\b/, 'candle'],
  [/\b(rope|string|twine)\b/, 'rope'],
  [/\b(crowbar|pitons?)\b/, 'crowbar'],
  [/\b(rations?|food|bread|cheese)\b/, 'rations'],
  [/\b(oil|alchemist'?s fire|holy water|acid|vial|ink bottle|perfume|flask)\b/, 'flask'],
  [/\b(ball bearings|caltrops)\b/, 'caltrops'],
  [/\b(bell|whistle)\b/, 'bell'],
  [/\b(paper|parchment|ink pen|quill|sealing wax|ink)\b/, 'quill'],
  [/\b(scrolls?|scroll case|map case|maps?)\b/, 'scroll'],
  [/\b(chest|alms box|box|lock|strongbox)\b/, 'chest'],
  [/\b(clothes|costumes?|vestments|robes?|blanket|cloak)\b/, 'clothes'],
  [/\b(holy symbol|censer|amulet|emblem|reliquary)\b/, 'holy'],
  [/\b(pouch|sack|bag)\b/, 'bag'],
  [/\b(tools?|kit|supplies|thieves)\b/, 'tool'],
];
/** An item's icon key from its name, or ''.
 * @param {string} name
 */
export function gearIcon(name) {
  const n = String(name || '').toLowerCase().replace(/[’`]/g, "'");
  for (const [re, k] of GEAR) if (re.test(n)) return k;
  return '';
}
