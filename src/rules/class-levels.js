// @ts-check
// A character's classes as the action bar's class section shows them, read from the sheet's class text. Kept apart
// from character.js so it loads with the section (plugins/dnd/bar-class.js), not in the table's first download. Pure.
import { CLASSES } from './character.js';

const KNOWN = [...CLASSES, 'artificer'];
/**
 * "Fighter 3 (Champion) / Monk 2" → [{ k: 'fighter', n: 'Fighter', lvl: 3, sub: 'Champion' }, { k: 'monk', n: 'Monk',
 * lvl: 2, sub: '' }], highest level first. The subclass is the text in brackets after the class (the player or DM types
 * it in the sheet's class box when the PDF doesn't have it). A class with no level ("Wizard") takes `total`. An unknown
 * class keeps k = '' and its own name. No class text (a monster) → [].
 */
export function classLevels(cls, total = 0) {
  const out = [];
  for (const part of String(cls || '').split(/[/,;&+]|\band\b/i)) {
    const sub = (/\(([^)]*)\)?/.exec(part) || [])[1] || '';
    const head = part.replace(/\(.*$/, '');
    const name = (/[a-z][a-z' -]*[a-z]|[a-z]/i.exec(head) || [''])[0].trim();
    const lv = (/(\d+)/.exec(head) || [])[1];
    if (!name && !lv) continue;
    const w = name.split(/\s+/)[0].toLowerCase();
    out.push({ k: KNOWN.includes(w) ? w : '', n: name, lvl: lv ? Math.max(1, Math.min(20, +lv)) : 0, sub: sub.trim() });
  }
  if (out.length === 1 && !out[0].lvl) out[0].lvl = Math.max(1, Math.min(20, total || 1));
  return out.filter((c) => c.lvl > 0).sort((a, b) => b.lvl - a.lvl);
}
