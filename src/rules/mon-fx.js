// TM1.10.1: the save, hit and rider text in SRD monster actions, read into effect blocks (moved out of actions.js so
// a joined player never downloads it: only monsters.js uses it). D&D 5E 2014, SRD 5.1.
import { parseDamage } from './character.js';

const ABIL = { STR: 'str', DEX: 'dex', CON: 'con', INT: 'int', WIS: 'wis', CHA: 'cha', strength: 'str', dexterity: 'dex', constitution: 'con', intelligence: 'int', wisdom: 'wis', charisma: 'cha' };
const COND_WORDS = ['prone', 'grappled', 'restrained', 'poisoned', 'paralyzed', 'stunned', 'frightened', 'charmed', 'blinded', 'deafened', 'incapacitated', 'unconscious', 'petrified'];
/** A save in an attack or feature's text ("must succeed on a DC 11 Strength saving throw or be knocked prone") →
 *  { dc, a: 'str', cond: 'prone' | '', dmg: [{ dice, bonus, type }] (damage on a failed save), half }, or null. */
export function saveRider(text) {
  const t = String(text || '').replace(/−/g, '-');
  const m = /DC\s*(\d+)\s+(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma)\s+saving throw/i.exec(t);
  if (!m) return null;
  const after = t.slice(m.index + m[0].length, m.index + m[0].length + 220);
  if (/regurgitate/i.test(after)) return null; // TM1.10.1 (S4): the swallower's own save, not the bite's
  const cond = COND_WORDS.find((w) => new RegExp('\\b' + w + '\\b', 'i').test(after)) || '';
  const dmg = [];
  // TM1.0.6 (A7): damage that comes later (once swallowed, at the start of each turn, every 10 minutes) isn't the save's
  const now = after.split(/swallowed|at the start of each|every d+ (?:minutes|hours)|while (?:poisoned|swallowed)/i)[0];
  for (const d of now.matchAll(/(\d+)\s*\(([^)]*d[^)]*)\)\s*([a-z]+)?\s*damage/gi)) dmg.push({ ...parseDamage(d[2]), type: (d[3] || '').toLowerCase() });
  const dur = /for 1 minute/i.test(after) ? 60 : /for 1 hour/i.test(after) ? 3600 : /until the end of/i.test(after) ? 6 : 0;
  const own = dur === 6 && /until the (end|start) of (?:its|the (?:creature|target)['’]s) next turn/i.exec(after);
  const till = own && `${own[1].toLowerCase()} of its next turn`; // its own turn, not the monster's
  // TM1.0.6 (C3): a condition that only comes with 0 hit points (the giant spider's poison: stable, poisoned, paralyzed)
  const at0 = /reduces the target to 0 hit points/i.test(after) ? cond : '';
  const fx = fxIn(t.slice(m.index + m[0].length, m.index + m[0].length + 500));
  const also = /\bswallowed\b/i.test(after) && cond !== 'blinded' && /blinded/i.test(after) ? { also: ['blinded'] } : {}; // TM1.10.1 (S4)
  return { dc: +m[1], a: ABIL[m[2].toLowerCase()], cond: at0 ? '' : cond, ...also, dmg, half: /half as much/i.test(after), dur, ...(till ? { ctill: till } : {}), ...(at0 ? { at0 } : {}), ...(fx.length ? { fx } : {}) };
}
const dmgOf = (s) => {
  const m = /^(\d+d\d+)(?:\s*([+-])\s*(\d+))?$/.exec(String(s).trim());
  return m ? { dice: m[1], bonus: m[3] ? (m[2] === '-' ? -1 : 1) * +m[3] : 0 } : { dice: '', bonus: +s || 0 };
};
/**
 * TM1.10.1 (S4): what a monster's hit or failed save does in its text besides damage and the save's condition, as
 * effect blocks: damage each turn, no healing, a lower hit point maximum, swallowing, a pull, lycanthropy, a kill.
 */
export function fxIn(text) {
  const t = String(text || '').replace(/−/g, '-');
  const out = [];
  for (const m of t.matchAll(/(\d+)\s*\(([^)]*)\)\s*(\w+) damage at the (start|end) of each of (its|the [\w ]+?'s) turns/gi)) {
    const before = t.slice(Math.max(0, m.index - 260), m.index);
    const tie = /swallowed/i.test(before) ? 'restrained' : /until this grapple ends/i.test(before) ? 'grappled' : /while poisoned/i.test(before) ? 'poisoned' : '';
    const own = m[5].toLowerCase() === 'its';
    out.push({ b: 'ongoing', ...dmgOf(m[2]), type: m[3].toLowerCase(), when: own ? (m[4] === 'end' ? 'end of its turn' : 'start of its turn') : "start of the attacker's turn", ...(tie ? { while: tie } : {}), ...(/douse/i.test(before) ? { ends: 'an action douses the fire' } : {}) });
  }
  if (/can['’]t regain hit points/i.test(t)) out.push({ b: 'noHeal' });
  if (/hit point maximum is reduced/i.test(t)) out.push({ b: 'maxHP', until: /long rest/i.test(t) ? 'a long rest' : '' });
  if (/\bswallowed\b/i.test(t)) out.push({ b: 'remove', how: 'swallowed' });
  const pull = /pulled (?:up to )?(\d+) (?:feet|ft\.?) (?:straight )?toward/i.exec(t);
  if (pull) out.push({ b: 'forcedMove', ft: +pull[1], dir: 'toward' });
  if (/lycanthropy/i.test(t)) out.push({ b: 'note', say: 'cursed with lycanthropy (a humanoid only)' });
  const kill = /(\d+) hit points or fewer/i.exec(t);
  if (kill && /\bdie\b/i.test(t)) out.push({ b: 'kill', below: +kill[1] });
  return out;
}
/** TM1.10.1 (S4): what a monster's hit does besides damage: grappled with its escape DC, restrained by it or a web… */
export function hitFx(text) {
  const t = String(text || '').replace(/−/g, '-');
  const from = Math.max(0, t.search(/Hit:/i));
  const save = t.search(/saving throw/i);
  const h = t.slice(from, save > from ? Math.max(from, t.lastIndexOf('.', save) + 1) : undefined);
  const out = [];
  const g = /grappled \(escape DC (\d+)\)/i.exec(h);
  if (g) {
    out.push({ b: 'condition', cond: 'grappled', escape: +g[1] });
    if (/restrained/i.test(h.slice(g.index, g.index + 220))) out.push({ b: 'condition', cond: 'restrained', escape: +g[1] });
  } else if (/restrained by (?:webbing|the web)/i.test(h)) {
    const dc = /DC (\d+) Strength(?: \(Athletics\))? check/i.exec(h);
    out.push({ b: 'condition', cond: 'restrained', ...(dc ? { escape: +dc[1] } : {}) });
  }
  if (/\bswallowed\b/i.test(h)) {
    // swallowing only what it already holds (the kraken's bite): the DM's call, as a note
    if (/grappled by/i.test(h)) return [...out, { b: 'note', say: 'swallowed if it was holding the target: blinded, restrained, total cover, its acid each turn' }];
    out.push({ b: 'condition', cond: 'blinded' }, { b: 'condition', cond: 'restrained' });
  }
  return [...out, ...fxIn(h)];
}
