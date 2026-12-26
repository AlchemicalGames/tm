// @ts-check
// Ending an effect (Dispel Magic, the Restorations, Remove Curse): what an `end` block's words mean, and which of the things on a
// creature they can end. Conditions are named; "spell" is anything a spell put there; "curse" goes by the effect's name.
// Pure: the DM's table (plugins/dnd/dm-ends.js) lists what is found and ends what the DM or the player picks.
import { fxOf } from './blocks/fx.js';

const CONDS = ['blinded', 'charmed', 'deafened', 'frightened', 'grappled', 'incapacitated', 'invisible', 'paralyzed', 'petrified', 'poisoned', 'restrained', 'stunned', 'unconscious'];
const KINDS = ['spell', 'curse', 'disease', 'exhaustion', 'hit point maximum'];
/** The markers the app's own code works out (kinds.js), and the spell each comes from. */
const FROM = { blessed: 'Bless', baned: 'Bane', hasted: 'Haste', slowed: 'Slow', marked: "Hunter's Mark", hexed: 'Hex', shielded: 'Shield', sfaith: 'Shield of Faith', marmor: 'Mage Armor', outlined: 'Faerie Fire', guided: 'Guidance', resisted: 'Resistance', heated: 'Heat Metal', heroic: 'Heroism', aided: 'Aid', warded: 'Protection from Evil and Good', sanct: 'Sanctuary', bark: 'Barkskin', dward: 'Death Ward' };

/** "blinded, deafened and any diseases" → ['blinded', 'deafened', 'disease'] (words it doesn't know are left out). */
export const endWords = (what) => partsOf(what).filter((w) => CONDS.includes(w) || KINDS.includes(w));
const partsOf = (what) => String(what || '').toLowerCase().split(/\s*(?:,|\band\b|\bor\b)\s*/).map((w) => w.trim().replace(/^(any|all|one)\s+/, '').replace(/^(spell|curse|disease)s$/, '$1')).filter(Boolean);
/** Does the table know every word of this `end` block? */
export const knownEnds = (what) => partsOf(what).length > 0 && partsOf(what).length === endWords(what).length;

/**
 * @typedef {{ id: string, cond?: string[], cc?: Record<string, string>, rsv?: any, exh?: number, [field: string]: any }} Token
 * @typedef {{ n: string, cs: string[], cc?: string, lvl?: number, spell?: boolean, own?: 'shape' | 'summons' }} Ending one thing that can be ended: its name, the
 *   conditions and markers that go with it, whose concentration (an id) holds it, its spell level when that is known; `own`: the
 *   creature's other shape, or the creature itself (a spell summoned it)
 */

/**
 * What these words can end on a creature.
 * @param {Token} t @param {string[]} what from endWords
 * @param {{ tokens?: Token[], nameOf?: (c: string) => string, levelOf?: (spell: string) => number | undefined }} [ctx] tokens: to find who
 *   is concentrating; nameOf: a condition's name; levelOf: a spell's own level
 * @returns {Ending[]}
 */
export function endable(t, what, { tokens = [], nameOf = (c) => c, levelOf = () => undefined } = {}) {
  /** @type {Map<string, Ending>} */
  const spells = new Map();
  /** @type {Ending[]} */
  const out = [];
  const used = new Set();
  const conds = (t.cond || []).filter((c) => c !== 'dead' && c !== 'concentrating' && c !== 'bloodied');
  for (const c of conds) {
    const base = c.split('.')[0];
    const cc = t.cc && t.cc[c];
    const by = cc && tokens.find((x) => x.ccId === cc);
    const fe = fxOf(c);
    const kept = t.rsv && t.rsv.spell && (t.rsv.c === c || (t.rsv.also || []).includes(c));
    const sp = by ? String(by.ccSp || '') : kept ? String(t.rsv.why || '').replace(/^.*?: /, '') : FROM[base] || (fe && String(fe.by || '').startsWith('spell.') ? fe.n : '');
    const name = sp || nameOf(c);
    const cursed = /curse|\bhex/i.test(`${name} ${base === 'hexed' ? 'hex' : ''} ${(fe && fe.n) || ''}`) || (base === 'noheal' && !sp); // a mummy's rot
    const ill = /disease|contagion|rot\b/i.test(`${name} ${(fe && fe.n) || ''}`);
    if (base === 'lifedrain' && what.includes('hit point maximum')) {
      out.push({ n: 'Its lowered hit point maximum', cs: [c] });
      used.add(c);
      continue;
    }
    if (!(what.includes(base) || (sp && what.includes('spell')) || (cursed && what.includes('curse')) || (ill && what.includes('disease')))) continue;
    if (what.includes(base) && !what.includes('spell')) { // the condition itself, whatever brought it
      out.push({ n: nameOf(c), cs: [c] });
      used.add(c);
      continue;
    }
    const key = cc || name;
    const was = spells.get(key);
    const lvl = (by && by.ccL) || (sp ? levelOf(sp) : undefined);
    if (was) was.cs.push(c);
    else spells.set(key, { n: name, cs: [c], ...(cc ? { cc } : {}), ...(lvl !== undefined ? { lvl } : {}), ...(sp ? { spell: true } : {}) });
  }
  if (what.includes('spell')) {
    if (t.tf && t.tf.l) out.push({ n: t.tf.sp, cs: [], ...(t.tf.cc ? { cc: t.tf.cc } : {}), lvl: t.tf.l, spell: true, own: 'shape' });
    if (t.sum && t.suml) out.push({ n: t.sum, cs: [], ...(t.sumCc ? { cc: t.sumCc } : {}), lvl: t.suml, spell: true, own: 'summons' });
  }
  if (what.includes('exhaustion') && (t.exh || conds.includes('exhaustion')) && !used.has('exhaustion')) out.push({ n: 'One level of exhaustion', cs: ['exhaustion'] });
  return [...out, ...spells.values()];
}
