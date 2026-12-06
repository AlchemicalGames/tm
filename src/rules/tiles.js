// TM1.0.7: tiles as data (tm-maps project-docs/tm1/tiles-plan.md). Every SRD spell, standard action and SRD monster
// action is a tile in src/rules/tiles/*.json: who it is (id, name, kind, when, icon), its rules (the same fields the
// bar has always worked from) and its animation. The files were made by tools/make-tiles.mjs from what the app read
// out of the SRD text, so a fresh copy changes nothing; editing a value in a file changes what the bar does.
// Values that depend on the caster (Eldritch Blast's beams by level) or on the table (its spell-area presets, rows
// from the DM's own books) are still worked out here, and win over the file. Pure functions.

/** A tile id from a name: "Hunter's Mark" → "hunters-mark". */
export const slug = (n) => String(n || '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const spellId = (n) => 'spell.' + slug(n);
/** A monster action's tile id: "goblin/m:Scimitar". */
export const monsterTileId = (m, t) => slug(m && m.n) + '/' + t.id;

/** The spell rules a tile holds (what the SRD text says, for any caster). */
export const SPELL_RULES = ['lvl', 'time', 'range', 'dur', 'conc', 'rng', 'save', 'atk', 'dmg', 'heal', 'temp', 'cond', 'up', 'scale', 'half', 'buff', 'onHit', 'smite'];
/** …and its area and aim, which the table's presets and the DM's book rows replace. */
export const SPELL_AREA = ['area', 'aim'];
/** A monster action's rules. */
export const MONSTER_RULES = ['hit', 'dmg', 'parts', 'rider', 'area', 'aim', 'rng', 'lng', 'ranged', 'alts', 'save', 'dc'];

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const copy = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

/** Put a spell tile's rules onto spellInfo()'s result. `fixedArea`: a preset or book row decides the area. */
export function applySpellTile(info, tile, { fixedArea = false } = {}) {
  // a tile file holds only SPELL_RULES and SPELL_AREA (tools/make-tiles.mjs), so every rule it has is applied
  let changed = false;
  for (const [k, v] of Object.entries((tile && tile.rules) || {}))
    if (!(fixedArea && SPELL_AREA.includes(k)) && !same(info[k], v)) {
      info[k] = copy(v);
      changed = true;
    }
  return changed;
}

/** Put a monster tile's rules onto a monster tile the bar built. Returns whether anything changed. */
export function applyMonsterTile(t, tile) {
  const R = (tile && tile.rules) || {};
  let changed = false;
  for (const k of MONSTER_RULES)
    if (k in R && !same(t[k], R[k])) {
      if (R[k] === null && t[k] === undefined) continue;
      t[k] = copy(R[k]);
      changed = true;
    }
  if (changed && t.k === 'atk' && t.hit !== null && t.hit !== undefined) {
    const extra = (t.r || []).slice(2);
    t.r = [['To hit', (t.hit >= 0 ? '+' : '') + t.hit], ['Damage', t.dmg || '—'], ...extra];
  }
  return changed;
}

/** Merge tile files in order (main → monster → books → custom): a later tile with the same id replaces an earlier one. */
export function mergeTiles(...files) {
  const out = new Map();
  for (const f of files) for (const t of (f && f.tiles) || []) if (t && t.id) out.set(t.id, t);
  return out;
}

/**
 * The merged tiles, with spell(info, name, fixedArea): applies that spell's tile to spellInfo()'s result and returns the
 * tile. rules/actions.js calls it through the set, so this file comes with the tile files (srd/load.js loadTiles) and
 * is never part of a player's first download.
 */
export function tileSet(...files) {
  const out = mergeTiles(...files);
  out.spell = (info, n, fixedArea) => {
    const t = out.get(spellId(n)) || null;
    if (t) applySpellTile(info, t, { fixedArea });
    return t;
  };
  return out;
}

const KINDS = ['attack', 'spell', 'ability', 'feat', 'trait', 'item', 'move', 'monster', 'legendary', 'lair', 'reaction', 'interaction'];
const WHEN = ['action', 'bonus', 'reaction', 'free', 'move', 'passive', 'rider', 'long', 'legendary', 'lair'];
/** Problems with a tile (an empty list when it's fine). Warnings, never blocks. */
export function checkTile(t, recipes = null) {
  const out = [];
  if (!t || typeof t !== 'object') return ['not a tile'];
  if (!t.id || typeof t.id !== 'string') out.push('no id');
  if (!t.name) out.push(`${t.id}: no name`);
  if (t.kind && !KINDS.includes(t.kind)) out.push(`${t.id}: unknown kind ${t.kind}`);
  if (t.when && !WHEN.includes(t.when)) out.push(`${t.id}: unknown timing ${t.when}`);
  if (recipes && t.anim) for (const [k, r] of Object.entries(t.anim)) if (!recipes[r]) out.push(`${t.id}: anim.${k} names a missing recipe ${r}`);
  return out;
}
