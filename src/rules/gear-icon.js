// @ts-check
// A carried item's icon from its name (the Items tab and the Armoury): ammunition, light sources and the common
// adventuring gear. Pure: icon keys only, no drawings; '' when nothing fits (the caller falls back).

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
