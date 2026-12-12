// TM1.21.0 (E): the add menus. Each + on an Action bar tab (and the new + on the sheet's Feats and traits) opens its
// own right sidebar that adds only what belongs there: its own title, icon, filter chips and default. Pure: the
// catalogue's entries in ({ id, n, k: kind, lv: level, w: timing, cat: weapon category, ty: Armoury type, r: rarity,
// arm, fr: slot.for }), the entries to show out.

/** The menus by the tab they belong to: a, b, r (timings), i (items), l (legendary), f (feats and traits). */
export const MENUS = {
  a: { title: 'Add actions', icon: 'bolt', when: ['action', 'free'], chips: [['attack', 'Attacks', 'swords'], ['spell', 'Spells', 'wand'], ['ability', 'Abilities', 'star']], start: { chip: 'attack', sub: 'simple melee' } },
  b: { title: 'Add bonus actions', icon: 'plus', when: ['bonus'], chips: [['spell', 'Spells', 'wand'], ['ability', 'Abilities', 'star'], ['attack', 'Attacks', 'swords']], start: { chip: 'spell', sub: 0 } },
  r: { title: 'Add reactions', icon: 'rotate', when: ['reaction'], chips: [['spell', 'Spells', 'wand'], ['ability', 'Abilities', 'star'], ['attack', 'Attacks', 'swords']], start: { chip: 'spell', sub: 0 } },
  i: { title: 'Add items', icon: 'bag', items: true, chips: [['potion', 'Potions', 'flask'], ['scroll', 'Scrolls', 'scroll'], ['ammo', 'Ammunition', 'arrow'], ['cons', 'Other consumables', 'box'], ['weapon', 'Weapons', 'swords'], ['armour', 'Armour & shields', 'shield'], ['magic', 'Magic items', 'gem'], ['gear', 'Gear', 'bag']], start: { chip: 'potion' } },
  l: { title: 'Add legendary actions', icon: 'crown', when: ['legendary'], chips: [], start: { chip: 'all' } },
  f: { title: 'Add feats and traits', icon: 'feather', feats: true, chips: [['feat', 'Feats', 'feather'], ['race', 'Racial traits', 'user'], ['class', 'Class features', 'shield']], start: { chip: 'feat' } },
};
/** The second row under a chip: spell levels, ability levels, weapon kinds. */
export const SUBS = {
  spell: [[0, 'Cantrip'], ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => [n, ['1st', '2nd', '3rd'][n - 1] || n + 'th'])],
  ability: Array.from({ length: 20 }, (_, i) => [i + 1, 'Level ' + (i + 1)]),
  attack: [['simple melee', 'Simple melee'], ['simple ranged', 'Simple ranged'], ['martial melee', 'Martial melee'], ['martial ranged', 'Martial ranged'], ['natural', 'Natural / unarmed']],
};
const ACTIONS = ['action', 'free', 'bonus', 'reaction'];

/** An Armoury item's group on the Items menu. */
export function itemCat(e) {
  const n = String(e.n || '').toLowerCase();
  if (/\bscroll\b/.test(n)) return 'scroll';
  if (/\b(arrows?|bolts?|bullets?|needles?|ammunition)\b/.test(n) && !/\b(bow|crossbow|sling|blowgun)\b/.test(n)) return 'ammo';
  if (e.ty === 'consumable' && /\b(potion|philter|elixir)\b/.test(n)) return 'potion';
  if (e.ty === 'consumable') return 'cons';
  if (e.ty === 'weapon') return 'weapon';
  if (e.ty === 'armour' || e.ty === 'shield') return 'armour';
  if (e.r) return 'magic';
  return 'gear';
}
/** A weapon attack's kind for the Attacks chip's row (anything without a weapon category is natural or unarmed). */
export const attackSub = (e) => (e.cat && SUBS.attack.some(([k]) => k === e.cat) ? e.cat : 'natural');

/** Does this entry belong on this menu at all (whatever chip is picked)? mon: the bar is a monster's. */
export function onMenu(e, tab, mon) {
  const M = MENUS[tab];
  if (!M) return false;
  if (M.items) return e.k === 'item' || !!e.arm;
  if (e.arm) return false;
  if (M.feats) return e.k === 'feat' || e.k === 'trait' || (e.fr === 'class' && !ACTIONS.includes(e.w));
  if (e.fr === 'class') return false; // class features come with the class and level
  if (tab === 'l') return e.k === 'legendary' || e.w === 'legendary';
  if (!M.when.includes(e.w)) return false;
  if (e.k === 'monster' || e.k === 'legendary') return mon;
  return ['attack', 'spell', 'ability', 'feat', 'trait', 'reaction', 'interaction'].includes(e.k);
}
/** Which chip an entry is under on this menu. */
export function chipOf(e, tab) {
  const M = MENUS[tab];
  if (M.items) return itemCat(e);
  if (M.feats) return e.fr === 'class' ? 'class' : e.k === 'trait' ? 'race' : 'feat';
  if (e.k === 'spell') return 'spell';
  if (e.k === 'attack') return 'attack';
  return 'ability'; // abilities, feats and traits with that timing, and (on a monster) its actions
}

/**
 * The entries to show. ui: { chip, sub, q, type } (type: a monster type, legendary menu only; typeOf(e) gives it).
 * A search looks through the whole menu (every chip); otherwise the chip and its row narrow it.
 */
export function menuList(entries, tab, ui, { mon = false, typeOf = () => '' } = {}) {
  const q = String(ui.q || '').trim().toLowerCase();
  return entries.filter((e) => {
    if (!onMenu(e, tab, mon)) return false;
    if (q) return (e.n + ' ' + (e.from || '') + ' ' + (e.d || '')).toLowerCase().includes(q);
    if (tab === 'l') return !ui.type || typeOf(e) === ui.type;
    if (!ui.chip || ui.chip === 'all') return true;
    const c = chipOf(e, tab);
    if (c !== ui.chip) return false;
    if (ui.sub === undefined || ui.sub === null || ui.sub === '') return true;
    if (c === 'spell') return (e.lv || 0) === +ui.sub;
    if (c === 'ability' && !MENUS[tab].items && !MENUS[tab].feats) return (e.lv || 1) <= +ui.sub; // abilities open to that level
    if (c === 'attack') return attackSub(e) === ui.sub;
    return true;
  }).sort((x, y) => x.n.localeCompare(y.n));
}
/** Where a menu opens: its chip and that chip's row. */
export function menuStart(tab) {
  const s = MENUS[tab] ? MENUS[tab].start : { chip: 'all' };
  const sub = s.sub !== undefined ? s.sub : s.chip === 'ability' ? 1 : s.chip === 'spell' ? 0 : '';
  return { chip: s.chip, sub, q: '', type: '' };
}
/** The row a chip opens on (Spells: Cantrip; Abilities: Level 1; Attacks: Simple melee). */
export const subStart = (chip) => (chip === 'spell' ? 0 : chip === 'ability' ? 1 : chip === 'attack' ? 'simple melee' : '');

/**
 * TM1.21.0 (E): a weapon item brings its attack. state: { ax, axw } (slot ids on the bar; the ones weapons added).
 * on: the weapon was added (have: the bar already has that attack) or its last one taken away. Returns the new state.
 */
export function weaponAttack(state, id, on, have = false) {
  const ax = [...((state && state.ax) || [])];
  const axw = [...((state && state.axw) || [])];
  if (on) {
    if (have || ax.includes(id)) return { ax, axw };
    return { ax: [...ax, id], axw: [...axw, id] };
  }
  if (!axw.includes(id)) return { ax, axw }; // added by hand, or there before: it stays
  return { ax: ax.filter((x) => x !== id), axw: axw.filter((x) => x !== id) };
}
