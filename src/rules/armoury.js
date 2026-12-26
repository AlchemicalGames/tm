// The Armoury. Weapons, armour, shields, items, consumables and magic items as simple
// entries that each become a normal slot (so the table and the Action bar need nothing new to use them). Pure functions.
//
// An entry (every field but id, name and type may be left out):
//   id     'arm.<slug>' (SRD, books) or 'my.<slug>' (yours)       name, src ('SRD', 'PHB', … 'yours'), icon, does (text)
//   type   'weapon' | 'armour' | 'shield' | 'item' | 'consumable'   rarity ('' for plain gear), price (gp; 0.1 = 1 sp),
//   guess  true when the price is ours (magic items have none in the books: shown "~400 gp")
//   text   true: "Text only" (its rules don't fit the fields; it can be given and carried, the DM handles it)
//   match  the words a sheet's name must have to be this entry (default: its name)
//   ref    an existing slot id (SRD gear and potions already slots): the entry adds its price and tab to that slot
//   weapon:  base (a weapon slot id: 'weapon.longsword'), bonus (0–3), extra { dice, type } on a hit, props (text),
//            returns (true: thrown, it comes back by itself), range { ft, long }, rider { save, dc, cond, push } after a hit
//   armour:  base (an armour key: 'padded' … 'plate'; a shield has none), bonus (magic), resist (a damage type)
//   wear:    blocks that work while it is carried (bonus to ac / save / check, defence, speed, advantage, sense)
//   use:     blocks when it is used (heal, tempHP, condition, buff, damage, save…), when ('action' | 'bonus' | 'free'),
//            aim ('self' | 'ally' | 'foe' | 'point' | 'area'), area { sh, ft, w, from }, range { ft }, uses (1: used up), charges { n, per ('dawn' |
//            'long' | 'short' | 'never'), back (text, e.g. '1d6+1'), days (a week: 7), most (this many at once) }, cast (a spell's name: a scroll or wand casts it)
// No attunement (Hugh): an item works as soon as it is carried or worn.

export const TYPES = ['weapon', 'armour', 'shield', 'item', 'consumable'];
export const TABS = [['weapon', 'Weapons'], ['armour', 'Armour'], ['item', 'Items'], ['consumable', 'Consumables'], ['magic', 'Magic items'], ['yours', 'Yours']];
export const RARITIES = ['common', 'uncommon', 'rare', 'very rare', 'legendary', 'artifact'];
export const SOURCES = ['SRD', 'PHB', 'XGtE', 'TCoE', 'SCAG', 'MotM', 'VRGtR', 'LMoP', 'yours'];
/** Guessed prices by rarity (gp): the range Claude sets magic item prices in (armoury-plan.md C). */
export const PRICE_BANDS = { common: [50, 100], uncommon: [100, 500], rare: [500, 5000], 'very rare': [5000, 50000], legendary: [50000, 500000], artifact: [500000, 5000000] };

/** SRD armour (the same numbers as gear.js ARMOUR): key → [name, kind, base AC, Dex cap (99 none), Strength, stealth disadvantage]. */
export const ARMOUR_BASE = {
  padded: ['Padded', 'light', 11, 99, 0, 1], leather: ['Leather', 'light', 11, 99, 0, 0], 'studded-leather': ['Studded leather', 'light', 12, 99, 0, 0],
  hide: ['Hide', 'medium', 12, 2, 0, 0], 'chain-shirt': ['Chain shirt', 'medium', 13, 2, 0, 0], 'scale-mail': ['Scale mail', 'medium', 14, 2, 0, 1],
  breastplate: ['Breastplate', 'medium', 14, 2, 0, 0], 'half-plate': ['Half plate', 'medium', 15, 2, 0, 1],
  'ring-mail': ['Ring mail', 'heavy', 14, 0, 0, 1], 'chain-mail': ['Chain mail', 'heavy', 16, 0, 13, 1], splint: ['Splint', 'heavy', 17, 0, 15, 1], plate: ['Plate', 'heavy', 18, 0, 15, 1],
};

const list = (v) => (Array.isArray(v) ? v : []);
export const slugOf = (s) => String(s || '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'item';

/** Which tab an entry is on: magic items (anything with a rarity) on Magic items, the rest by type. */
export function tabOf(e) {
  if (!e) return 'item';
  if (e.rarity) return 'magic';
  if (e.type === 'shield') return 'armour';
  return TYPES.includes(e.type) ? e.type : 'item';
}
export const isYours = (e) => !!e && (e.src === 'yours' || String(e.id || '').startsWith('my.'));

/** "15 gp", "5 sp", "2 cp", "~400 gp" (a guessed price), "1,500 gp", or "—". */
export function priceText(e) {
  const p = e && Number.isFinite(+e.price) ? +e.price : null;
  if (p === null || e.price === '' || e.price === undefined) return '—';
  const pre = e.guess ? '~' : '';
  if (p > 0 && p < 0.1) return pre + Math.round(p * 100) + ' cp';
  if (p > 0 && p < 1) return pre + Math.round(p * 10) + ' sp';
  return pre + Math.round(p).toLocaleString('en-GB') + ' gp';
}
/** A guessed price inside the rarity's band: `at` 0 (weakest) to 1 (strongest), rounded to a tidy number. */
export function guessPrice(rarity, at = 0.5) {
  const band = PRICE_BANDS[rarity] || PRICE_BANDS.uncommon;
  const raw = band[0] * Math.pow(band[1] / band[0], Math.max(0, Math.min(1, at)));
  const step = raw >= 10000 ? 1000 : raw >= 1000 ? 100 : raw >= 100 ? 10 : 5;
  return Math.round(raw / step) * step;
}

/** Problems with an entry (an empty list when it's fine): warnings for the editor and the data checks. */
export function checkEntry(e) {
  const out = [];
  if (!e || typeof e !== 'object') return ['not an entry'];
  if (!e.id || !/^(arm|my)\.[a-z0-9-]+$/.test(e.id)) out.push('id must be arm.<slug> or my.<slug>');
  if (!e.name) out.push('no name');
  if (!TYPES.includes(e.type)) out.push('type must be one of ' + TYPES.join(', '));
  if (e.rarity && !RARITIES.includes(e.rarity)) out.push('unknown rarity ' + e.rarity);
  if (!Number.isFinite(+e.price) || e.price === '' || e.price === undefined || +e.price < 0) out.push('no price');
  if (e.src && !SOURCES.includes(e.src)) out.push('unknown source ' + e.src);
  if (e.type === 'weapon' && !e.ref && !e.base && !e.text) out.push('a weapon needs a base weapon');
  if (e.type === 'armour' && !e.ref && !ARMOUR_BASE[e.base] && !e.text) out.push('armour needs a base armour');
  if (e.bonus !== undefined && !(Number.isInteger(+e.bonus) && +e.bonus >= 0 && +e.bonus <= 3)) out.push('bonus must be 0–3');
  if (e.extra && !/^\d*d\d+(\s*[+-]\s*\d+)?$/.test(String(e.extra.dice || ''))) out.push('extra damage needs dice like 1d6');
  if (e.charges && !(+e.charges.n > 0)) out.push('charges need a number');
  if (e.charges && ![undefined, '', 'dawn', 'long', 'short', 'never'].includes(e.charges.per)) out.push('charges come back at dawn, on a long or short rest, or never');
  if (e.area && !(e.area.sh && e.area.ft > 0)) out.push('an area needs a shape and a size');
  for (const k of ['wear', 'use']) if (e[k] !== undefined && !Array.isArray(e[k])) out.push(k + ' must be a list of blocks');
  return out;
}

/** An armour entry's row in gear.js's shape: [pattern, kind, base AC, Dex cap, Strength, stealth] (null for a shield). */
export function armourRow(e) {
  const b = ARMOUR_BASE[e && e.base];
  return b ? [null, b[1], b[2], b[3], b[4], b[5]] : null;
}

const sayDice = (x) => `${x.dice} ${x.type || ''}`.trim();

/**
 * The slot an entry becomes. `slots`: a Map (or { get }) of the SRD slots it may build on (weapon bases, ref slots).
 * Every slot keeps the entry's Armoury fields (price, guess, rarity, type, text, src) and `arm: true`.
 */
export function compile(e, slots = new Map()) {
  const get = (id) => (id && slots && slots.get ? slots.get(id) : null) || null;
  const meta = { arm: true, type: e.type, price: e.price, ...(e.guess ? { guess: true } : {}), ...(e.rarity ? { rarity: e.rarity } : {}), ...(e.text ? { text: true } : {}) };
  const own = { id: e.id, name: e.name, src: e.src || 'yours', ...(e.match ? { match: e.match } : {}), ...(e.does ? { does: e.does } : {}) };
  const ref = get(e.ref);
  if (ref) return { ...ref, ...own, ...meta, ref: e.ref, icon: e.icon || ref.icon };
  const wearFx = list(e.wear).length ? [{ b: 'buff', look: 'wear.' + e.id.replace(/^[a-z]+\./, ''), n: e.name, self: true, has: list(e.wear) }] : [];
  if (e.type === 'weapon') {
    const base = get(e.base) || {};
    const hit = list(base.hit).map((b) => (b && b.b === 'attack' ? { ...b, ...(e.bonus ? { magic: +e.bonus } : {}), ...(e.props ? { props: e.props } : {}), ...(e.returns ? { returns: true } : {}),
      ...(e.range && e.range.ft ? { rng: +e.range.ft, ...(e.range.long ? { lng: +e.range.long } : {}) } : {}) } : b));
    if (!hit.length) hit.push({ b: 'attack', kind: 'melee', ab: 'str', dice: '1d6', type: 'slashing', ...(e.bonus ? { magic: +e.bonus } : {}) });
    const r = e.rider || null;
    if (e.extra && e.extra.dice) hit.push({ b: 'rider', when: 'after a hit', dice: e.extra.dice, type: e.extra.type || '', ...(r && r.save ? { save: r.save, dc: +r.dc || 0, cond: r.cond || '' } : {}), ...(r && r.push ? { push: +r.push } : {}) });
    else if (r && (r.save || r.push)) hit.push({ b: 'rider', when: 'after a hit', ...(r.save ? { save: r.save, dc: +r.dc || 0, cond: r.cond || '' } : {}), ...(r.push ? { push: +r.push } : {}) });
    const words = [e.bonus ? `+${e.bonus} weapon` : '', e.extra && e.extra.dice ? `+${sayDice(e.extra)} on a hit` : ''].filter(Boolean).join(' · ');
    return { ...base, ...own, kind: 'attack', when: 'action', for: 'weapon', icon: e.icon || base.icon || 'sword', match: e.match || e.name, hit,
      does: e.does || [base.does, words].filter(Boolean).join(' · '), ...(wearFx.length ? { always: wearFx } : {}), ...(base.anim ? { anim: base.anim } : {}), ...meta };
  }
  if (e.type === 'armour' || e.type === 'shield') {
    const wear = [...list(e.wear), ...(e.resist ? [{ b: 'defence', kind: 'resistance', type: e.resist }] : [])];
    return { ...own, kind: 'item', when: 'passive', for: 'gear', icon: e.icon || (e.type === 'shield' ? 'shield' : 'armour'), match: e.match || e.name,
      ...(e.base ? { base: e.base } : {}), ...(e.bonus ? { bonus: +e.bonus } : {}),
      ...(wear.length ? { always: [{ b: 'buff', look: 'wear.' + e.id.replace(/^[a-z]+\./, ''), n: e.name, self: true, has: wear }] } : {}), ...meta };
  }
  // an item or a consumable
  const use = list(e.use).slice();
  if (e.cast) use.push({ b: 'note', tell: true, say: `casts ${e.cast}` });
  if (e.charges && +e.charges.n > 0) use.push({ b: 'resource', res: e.id, n: -1, max: String(+e.charges.n), per: e.charges.per === 'never' ? '' : e.charges.per || 'dawn', label: 'charges', red: true });
  // Hugh (2026-12-12): only a consumable counts down when used; any other item stays
  if (e.type === 'consumable' && !(e.charges && +e.charges.n > 0)) use.push({ b: 'resource', item: true, n: -1 });
  const hits = use.some((b) => b && b.b === 'attack'); // used by an attack roll: what follows is what a hit does
  const own2 = (b) => b.b === 'resource' || b.b === 'note';
  const always = [...wearFx, ...(hits ? use.filter(own2) : use)];
  if (!always.length || (e.text && !use.some((b) => b.b !== 'resource'))) always.push({ b: 'note', tell: true, say: e.text ? `uses ${e.name} (Text only: the DM decides what it does)` : `uses ${e.name}` });
  return { ...own, kind: 'item', when: e.when || (use.some((b) => b.b !== 'resource' && b.b !== 'note') || e.cast ? 'action' : 'passive'), for: 'item', icon: e.icon || (e.type === 'consumable' ? 'potion' : 'use'),
    ...(e.aim ? { aim: e.aim } : {}), ...(e.range && e.range.ft ? { range: { ft: +e.range.ft } } : {}),
    ...(e.charges && +e.charges.n > 0 ? { charges: { n: +e.charges.n, per: e.charges.per || 'dawn', ...(e.charges.back ? { back: e.charges.back } : {}), ...(+e.charges.days > 1 ? { days: +e.charges.days } : {}), ...(+e.charges.most > 1 ? { most: +e.charges.most } : {}) } } : {}),
    ...(e.area && e.area.sh ? { area: { w: 5, from: 'point', ...e.area } } : {}), ...(e.cast ? { cast: e.cast } : {}), ...(hits ? { hit: use.filter((b) => !own2(b)) } : {}), always, ...(e.anim ? { anim: e.anim } : { anim: { use: e.type === 'consumable' ? 'curewounds' : 'buff' } }), ...meta };
}

/** Every entry of these files as slots, in a slot file's shape ({ file, slots }), for slotSet().add(). */
export function armourySlots(entries, slots) {
  return { file: 'armoury', slots: list(entries).filter((e) => e && e.id && e.name).map((e) => compile(e, slots)) };
}

/** What gear.js needs to know what a carried thing is, and an armour's or shield's numbers. */
export function gearTable(entries) {
  const out = [];
  for (const e of list(entries)) {
    if (!e || !e.name) continue;
    const worn = e.type === 'armour' || e.type === 'shield';
    // plain SRD armour: gear.js's own table has its numbers; here so a Chain Mail is never the Chain
    if (worn && e.src === 'SRD' && !e.rarity && !+e.bonus) out.push({ n: e.name, match: e.match || '', kind: 'plain' });
    else if (!worn) out.push({ n: e.name, match: e.match || '', kind: e.type === 'weapon' ? 'weapon' : 'item', magic: !!e.rarity });
    else if (e.type === 'armour' && ARMOUR_BASE[e.base]) out.push({ n: e.name, match: e.match || '', kind: 'armour', a: armourRow(e), bonus: +e.bonus || 0, id: e.id });
    else if (e.type === 'shield') out.push({ n: e.name, match: e.match || '', kind: 'shield', bonus: 2 + (+e.bonus || 0), id: e.id });
  }
  return out;
}

/** The Armoury file's text (your entries): { file: 'armoury', v: 1, entries }. */
export const fileText = (entries) => JSON.stringify({ file: 'armoury', v: 1, entries: list(entries) }, null, 1) + '\n';
/** Entries from a file's text: a whole Armoury, one entry, or a list (null when it isn't one). */
export function readFile(text) {
  let data;
  try {
    data = JSON.parse(String(text || ''));
  } catch {
    return null;
  }
  const raw = Array.isArray(data) ? data : data && Array.isArray(data.entries) ? data.entries : data && data.id && data.name ? [data] : null;
  return raw ? raw.filter((e) => e && typeof e === 'object' && e.id && e.name) : null;
}
/** One of your own from any entry (Copy to edit): a my.<slug> id that isn't taken. */
export function copyOf(e, taken = new Set()) {
  const base = 'my.' + slugOf(e.name);
  let id = base;
  for (let i = 2; taken.has(id); i++) id = base + '-' + i;
  const { ref, ...rest } = e;
  void ref;
  return { ...JSON.parse(JSON.stringify(rest)), id, src: 'yours', ...(e.ref && !e.base ? { from: e.ref } : {}) };
}
