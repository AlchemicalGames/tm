// TM1.15.0: describe a slot's lasting effect (a `buff` block's `has` list) in a few plain words. Small and
// separate from effect-info.js because the DM table's first download uses it (net/player-view.js sends each player
// these words for the effects on the tokens they see, so a book feature's effect never needs its book text).
import { fxOf } from './blocks/fx.js';

const list = (v) => (Array.isArray(v) ? v : []);
const AB = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
const sign = (n) => (+n >= 0 ? '+' : '−') + Math.abs(+n);

/** One line for one block of a lasting effect (advantage, bonus, defence, AC, speed, size, reroll…). */
export function sayHas(h) {
  if (!h || typeof h !== 'object') return '';
  const what = h.what ? ` (${AB[h.what] || String(h.what)})` : '';
  switch (h.b) {
    case 'advantage': {
      const on = { 'attacks by it': 'its attacks', 'attacks against it': 'attacks against it', saves: 'saves', checks: 'checks', initiative: 'initiative' }[h.on] || h.on || 'rolls';
      return `${h.dis ? 'Disadvantage' : 'Advantage'} on ${on}${what}${h.against ? ` against ${h.against.split(',')[0]}` : ''}`;
    }
    case 'bonus': {
      const amt = [h.n !== undefined && h.n !== '' && isFinite(+h.n) ? sign(h.n) : h.n ? `+${h.n}` : '', h.dice ? (String(h.dice).startsWith('-') ? `−${String(h.dice).slice(1)}` : `+${h.dice}`) : ''].filter(Boolean).join(' ');
      return `${amt || 'A bonus'} to ${h.to === 'ac' ? 'AC' : h.to || 'rolls'}${what}`;
    }
    case 'defence':
      if (h.cond) return `Can’t be ${h.cond}`;
      return `${(h.kind || 'resistance').replace(/^./, (c) => c.toUpperCase())} to ${!h.type && h.from ? 'all' : h.type && h.type !== '?' ? h.type.replace(/,(\S)/g, ', $1') : 'a damage type'} damage${h.but ? ` (${h.but})` : ''}${h.from ? ` from ${h.from}` : ''}`;
    case 'ac':
      return h.set ? `AC ${h.set}` : h.min ? `AC at least ${h.min}` : `${sign(h.bonus || 0)} AC`;
    case 'speed':
      if (h.zero) return 'Speed 0';
      if (h.max) return `Speed ${h.max} ft at most`;
      if (h.mode) return `Can ${h.mode}`;
      if (h.times) return `Speed ×${h.times}`;
      if (h.add) return `${sign(h.add)} ft speed`;
      return h.dash ? 'Extra movement' : 'Speed changes';
    case 'size':
      return h.steps > 0 ? `Grows ${h.steps} size${h.steps > 1 ? 's' : ''}` : `Shrinks ${Math.abs(h.steps || 1)} size${Math.abs(h.steps || 1) > 1 ? 's' : ''}`;
    case 'noHeal':
      return 'Can’t regain hit points';
    case 'minMax':
      return `Regains the most hit points healing can give`;
    case 'retaliate':
      return `${h.dice || h.bonus} ${h.type || ''} damage to whoever hits it${h.melee ? ' in melee' : ''}`;
    case 'reroll':
      return h.min ? `A d20 under ${h.min} counts as ${h.min}` : `Rerolls ${h.on || 'dice'} of ${h.le || 1} or lower`;
    default:
      return '';
  }
}

/** The words for a slot's lasting effect (a registered marker), or null. */
export function fxLines(c) {
  const e = fxOf(c);
  if (!e) return null;
  const out = list(e.has).map(sayHas).filter(Boolean);
  const detail = String(c).includes('.') ? String(c).split('.')[1] : '';
  return out.map((s) => (detail ? s.replace('?', detail).replace('a damage type', detail) : s));
}

/** Words the DM table sends with each state: the slot effects on the tokens players see, so a player's popup can
 *  describe any creature's effect, a book feature's too (one line each, never the slot file). */
export function fxWords(tokens, isBase) {
  const out = {};
  for (const t of list(tokens))
    for (const c of list(t && t.cond)) {
      if (out[c] || (isBase && isBase(c))) continue;
      const e = fxOf(c);
      if (!e) continue;
      out[c] = [e.n + (String(c).includes('.') ? ` (${String(c).split('.')[1]})` : ''), (fxLines(c) || []).join('. '), e.ends || ''];
    }
  return out;
}
