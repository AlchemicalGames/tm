// What an item does to others when it is used, as the table works it out: a save with everything that follows (Necklace of
// Fireballs, Wand of Paralysis), a creature called (a figurine), an area (an Eversmoking Bottle), healing or stabilising
// someone else. An item's blocks are lifted into a spell's shape, so the bar's aiming, the DM's save panel and the areas carry
// an item out as they do a spell. An item that only helps whoever uses it has its own way (plugins/dnd/bar-items.js). Pure functions.
import { rulesOf } from './blocks/read.js';

const list = (v) => (Array.isArray(v) ? v : []);
/** Blocks the DM's table carries out when an item is used (plugins/dnd/dm-blocks.js). */
export const CALLS = ['summon', 'illusion', 'terrain', 'zone', 'proxy', 'transform'];
const ASIDE = ['resource', 'note', 'trigger', 'choose', 'grant', 'end', 'revive', 'invisible'];
const worn = (b) => b.b === 'buff' && String(b.look || '').startsWith('wear.');

/** An item's own blocks in a spell's places: its save's damage and conditions under `fail`, the rest under `always`. */
export function lift(s) {
  const all = list(s.always).filter((b) => b && !worn(b));
  const sv = all.find((b) => b.b === 'save');
  const rest = all.filter((b) => b !== sv && !ASIDE.includes(b.b));
  if (!sv) return { roll: s.roll || {}, fail: list(s.fail), always: rest };
  const calls = rest.filter((b) => CALLS.includes(b.b) || b.self);
  return { roll: { save: sv.a, dc: sv.dc, half: !!sv.half, sure: rest.some((b) => b.b === 'damage' && b.sure) }, fail: [...rest.filter((b) => !calls.includes(b)), ...list(sv.fail)], always: calls };
}

/** What using it brings besides its rules: conditions it ends, and a creature at 0 HP made stable. */
const EASES = { poison: 'poisoned', poisoned: 'poisoned', blindness: 'blinded', deafness: 'deafened', paralysis: 'paralyzed' };
const ends = (s) => [...new Set(list(s.always).filter((b) => b && b.b === 'end').flatMap((b) => String(b.what || '').split(/\s*,\s*/)).map((x) => EASES[x] || '').filter(Boolean))];

/** Is this an item that acts on others, on a spot or by calling something? (else only on whoever uses it) */
export function actsOut(s) {
  if (!s || list(s.hit).some((b) => b && b.b === 'attack')) return false; // an attack roll: a weapon's way
  const all = list(s.always);
  return !!(s.roll && s.roll.save) || all.some((b) => b && (b.b === 'save' || CALLS.includes(b.b))) ||
    (!!s.aim && s.aim !== 'self' && all.some((b) => b && ['heal', 'revive', 'condition', 'damage', 'end'].includes(b.b)));
}

/** The item as a bar slot with a spell's rules in `info` (feat: 1: its own DC, no spell slot), or null when it only helps its user. */
export function itemAct(s) {
  if (!actsOut(s)) return null;
  const z = lift(s);
  const R = /** @type {any} */ (rulesOf({ ...s, ...z, for: 'spell', save: [], dur: '' }));
  const stays = z.always.some((b) => ['zone', 'terrain', 'illusion'].includes(b.b)); // its area stays on the map
  const info = { ...R, n: s.name, lvl: 0, up: null, scale: '', conc: false, feat: 1, dur: stays ? '' : 'Instantaneous', save: z.roll.save || '', half: !!z.roll.half, ...(z.roll.sure ? { sure: 1 } : {}),
    ...(list(s.always).some((b) => b && b.b === 'revive' && b.how === 'stabilise') ? { stable: 1 } : {}), ...(ends(s).length ? { ends: [{ what: ends(s), on: 'always' }] } : {}) };
  const held = z.fail.find((b) => b.b === 'condition' && b.escape);
  if (held) info.esc = held.escape;
  if (s.area && s.area.side) info.side = s.area.side; // 'foes': creatures of your choice
  const aim = s.aim === 'area' && !s.area ? '' : s.aim === 'self' ? '' : s.aim || '';
  return { i: 'use', k: 'item', n: s.name, ic: s.icon, m: s.does || '', r: [], item: s.id, info, aim, rng: (s.range && s.range.ft) || (aim ? 5 : 0), ...(s.area ? { area: s.area } : {}), ...(z.roll.dc ? { dc: z.roll.dc } : {}), ...(s.anim ? { anim: s.anim } : {}) };
}

/** Does the table work this block of an item out? (blocks/index.js statusOf; path like "always.1.fail.0") */
export function itemReads(s, b, path, passive) {
  const at = path.replace(/\.\d+/g, '');
  if (/\.has$/.test(at)) return passive(b) || ['grant', 'stat', 'size', 'speed', 'sense'].includes(b.b) || b.what === 'proficiency bonus';
  if (at === 'hit') return ['attack', 'rider', 'damage', 'condition', 'ongoing', 'forcedMove', 'crit'].includes(b.b) || (b.b === 'buff' && !!b.look);
  if (at === 'always.enter') return b.b === 'save' && !!(s.area && s.aim === 'area');
  if (/fail$/.test(at)) return ['damage', 'condition', 'buff', 'save.repeat', 'ongoing', 'forcedMove'].includes(b.b);
  if (at !== 'always') return false;
  if (b.b === 'resource' || b.b === 'choose' || b.b === 'toggle') return true;
  if (b.b === 'buff') return !!b.look;
  if (b.b === 'grant') return !!b.slot;
  if (b.b === 'heal' || b.b === 'tempHP' || b.b === 'invisible') return true;
  if (b.b === 'condition') return !!b.self || actsOut(s);
  if (b.b === 'revive') return b.how === 'stabilise' && actsOut(s);
  if (b.b === 'end') return actsOut(s) && ends({ always: [b] }).length === String(b.what || '').split(',').length;
  if (b.b === 'terrain') return !!b.difficult && actsOut(s);
  if (b.b === 'illusion' || b.b === 'zone') return !!(s.area && s.aim === 'area');
  if (b.b === 'summon') return !!(b.list || b.type);
  return ['save', 'damage', 'ongoing', 'forcedMove'].includes(b.b) && actsOut(s) && list(s.always).some((x) => x && x.b === 'save');
}
