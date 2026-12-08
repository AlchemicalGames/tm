// TM1.0.8: slots for rows of rules data from the DM's own books (private: they live only in the DM's maps repo, never
// in this app). A book spell becomes a spell slot with effect blocks, worked out once from its row exactly as the table
// always read it; a book feature (feat, subclass feature, race trait) keeps its words and its roll. rowOf() gives the
// row the bar has always used back, carrying the slot itself (`row.slot`), whose blocks win for a spell. This code holds
// no book data. Pure functions.
import { spellInfo } from '../targeting.js';
import { fromRules } from './convert.js';
import { slug, SPELL_RULES, SPELL_AREA } from '../slot-apply.js';
import { rollSay } from './row.js';

export { rowOf } from './row.js';

const WHEN = { A: 'action', B: 'bonus', R: 'reaction', P: 'passive', F: 'free', H: 'free', M: 'long' };
const whenOf = (time) => {
  const t = String(time || '');
  if (WHEN[t]) return WHEN[t];
  if (/bonus/i.test(t)) return 'bonus';
  if (/reaction/i.test(t)) return 'reaction';
  if (/^1 action/i.test(t)) return 'action';
  return 'long';
};
const KIND = { Subclass: 'ability', 'Class feature': 'ability', Feat: 'feat', Race: 'trait', Metamagic: 'ability' };

/** A roll as the rows write it ("save:WIS", "atk:m", "-") → a slot's roll, or null. */
function rollOf(s) {
  const t = String(s || '');
  const sv = /^save:([A-Z]{3})$/.exec(t);
  if (sv) return { save: sv[1].toLowerCase() };
  const at = /^atk(?::([mr]))?$/.exec(t);
  if (at) return { attack: at[1] || 'any' };
  return null;
}
/** One book row as a slot. */
export function fromBookRow(row) {
  const who = { name: row.n, src: row.book };
  if (row.lvl !== undefined) {
    const info = spellInfo({ n: row.n, lvl: row.lvl }, null, row, [], null);
    const rules = {};
    for (const k of [...SPELL_RULES, ...SPELL_AREA]) rules[k] = info[k] === undefined ? null : info[k];
    // TM1.10.1 (S13): a levelled spell's save for damage takes half on a success unless its row says it doesn't
    if (row.lvl > 0 && rules.save && rules.dmg && !/no damage|takes? none|unaffected on a success/i.test(`${row.effect || ''} ${row.does || ''}`)) rules.half = true;
    const s = fromRules({ id: 'spell.' + slug(row.n), ...who, kind: 'spell', when: whenOf(row.time), level: row.lvl, conc: !!info.conc, rules });
    return { ...s, target: row.target, does: row.does, ...(row.check ? { check: 1 } : {}), book: { area: row.area, roll: row.roll, effect: row.effect, scale: row.scale } };
  }
  const R = rollOf(row.roll);
  return {
    id: 'book.' + slug(row.n), ...who, kind: KIND[row.type] || 'ability', when: whenOf(row.time), group: row.type, from: row.from, for: 'feature',
    cast: row.time, target: row.target, ...(R ? { roll: R } : {}), ...(R && rollSay(R) === row.roll ? {} : { rollSay: row.roll }),
    cost: row.cost, does: row.does, ...(row.check ? { check: 1 } : {}),
  };
}

