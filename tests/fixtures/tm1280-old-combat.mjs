// The combat maths as it was in plugins/dnd/save-math.js, dm-verdict.js, dm-play.js and dm-acts.js before
// src/rules/combat/ took it over, word for word except that the character (c), the stat block (m) and the uses spent come
// in as arguments instead of from the table. tm1280.test.mjs checks the new code against it.
import { classLevel } from '../../src/rules/character.js';
import { idOf } from '../../src/rules/monsters.js';
import { fxDef } from '../../src/rules/blocks/fx.js';

const TYPES = /(acid|bludgeoning|cold|fire|force|lightning|necrotic|piercing|poison|psychic|radiant|slashing|thunder)/i;
const trait = (m, re) => ((m || {}).tr || []).find(([n]) => re.test(n)) || null;

export function hasEvasion(t, c, m) {
  if (!t || (t.cond || []).some((x) => ['incapacitated', 'paralyzed', 'stunned', 'unconscious', 'petrified'].includes(x))) return false;
  if (c) return classLevel(c, 'rogue') >= 7 || classLevel(c, 'monk') >= 7 || /\bevasion\b/i.test(c.feats || '');
  return !!trait(m, /^evasion/i);
}
export function magicResistant(c, m) {
  if (c) return /\bmagic resistance\b/i.test(c.feats || '');
  return !!trait(m, /^magic resistance/i);
}
export function legendary(m, rs) {
  const tr = trait(m, /^legendary resistance/i);
  if (!tr) return null;
  const max = +((/(\d+)\s*\/\s*day/i.exec(tr[0]) || [0, 3])[1]) || 3;
  const id = 'pd' + idOf(tr[0]);
  const used = (rs && rs[id]) || 0;
  return { id, max, left: Math.max(0, max - used) };
}
export function defOf(t, c, m) {
  const out = { res: [], imm: [], vul: [] };
  const take = (list, text) => {
    for (const x of String(text || '').matchAll(new RegExp(TYPES.source, 'gi'))) list.push(x[1].toLowerCase());
    if (/nonmagical/i.test(text || '') && !list.length) list.push('bludgeoning', 'piercing', 'slashing');
  };
  if (m) {
    take(out.res, m.re);
    take(out.imm, m.im);
    take(out.vul, m.vu);
  }
  if (c) {
    for (const part of String(c.def || '').split(/[;\n]/)) {
      if (/resist/i.test(part)) take(out.res, part);
      if (/immun/i.test(part)) take(out.imm, part);
      if (/vulnerab/i.test(part)) take(out.vul, part);
    }
  }
  const f = fxDef(t);
  for (const k of ['res', 'imm', 'vul']) out[k].push(...f[k]);
  return out;
}
function defK(d, type) {
  const ty = String(type || '').toLowerCase();
  if (!ty) return { k: 1, w: '' };
  if (d.imm.includes(ty)) return { k: 0, w: `immune to ${ty}` };
  if (d.res.includes(ty)) return { k: 0.5, w: `resists ${ty}` };
  if (d.vul.includes(ty)) return { k: 2, w: `vulnerable to ${ty}` };
  return { k: 1, w: '' };
}
function partsOf(r) {
  if (r.parts && r.parts.length) return r.parts;
  return [{ type: r.type || '', n: r.dmgTotal || 0 }];
}
export function splitParts(dmg, roll) {
  if (!roll || !Array.isArray(roll.res) || dmg.length < 2) return null;
  const out = [];
  let i = 0;
  for (const d of dmg) {
    let n = d.bonus || 0;
    for (let j = 0; j < d.dice.length; j++) n += roll.res[i++] || 0;
    out.push({ type: d.type || '', n });
  }
  return out;
}
export function rowDamage(r, t, c, m, passed) {
  let save = passed && !r.always ? (r.half ? 0.5 : 0) : 1;
  const why = [];
  if (r.half && r.a === 'dex' && hasEvasion(t, c, m) && !r.always) {
    save = passed ? 0 : 0.5;
    why.push('Evasion');
  }
  let n = 0;
  const d = defOf(t, c, m);
  for (const p of partsOf(r)) {
    const base = save === 1 ? p.n : save === 0.5 ? Math.floor(p.n / 2) : 0;
    const D = defK(d, p.type);
    if (D.w && base) why.push(D.w);
    n += Math.floor(base * D.k);
  }
  return { n, w: [...new Set(why)].join(', ') };
}
export const typeOf = (text) => ((TYPES.exec(text) || [])[1] || '').toLowerCase();
export function suggestHit(nat, total, ac, close, t) {
  if (nat === 20) return { v: 'crit', why: 'a natural 20' };
  if (nat === 1) return { v: 'miss', why: 'a natural 1' };
  if (!ac) return { v: 'hit', why: 'no AC known' };
  if (total >= ac && close && t && ['paralyzed', 'unconscious'].some((c) => (t.cond || []).includes(c))) return { v: 'crit', why: `${total} hits AC ${ac}; paralyzed or unconscious within 5 ft` };
  return total >= ac ? { v: 'hit', why: `${total} against AC ${ac}` } : { v: 'miss', why: `${total} against AC ${ac}` };
}
export function suggestDmg(type, t, c, m) {
  if (!t || !type) return { v: 'apply', why: '' };
  const d = defOf(t, c, m);
  if (d.imm.includes(type)) return { v: 'none', why: `immune to ${type}` };
  if (d.res.includes(type)) return { v: 'half', why: `resists ${type}` };
  if (d.vul.includes(type)) return { v: 'double', why: `vulnerable to ${type}` };
  return { v: 'apply', why: type };
}
export function afterReactions(x, total) {
  const n = Math.max(0, total - (x.red > 0 ? x.red : 0));
  return x.uncanny === 'yes' ? Math.floor(n / 2) : n;
}
const ABBR = { str: 'STR', dex: 'DEX', con: 'CON', int: 'INT', wis: 'WIS', cha: 'CHA' };
const ORDER = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
export function monsterSave(m, a) {
  if (!m) return 0;
  const sv = new RegExp(ABBR[a].charAt(0) + ABBR[a].slice(1).toLowerCase() + '\\s*([+-]\\d+)', 'i').exec(m.sv || '');
  if (sv) return +sv[1];
  return Math.floor(((m.ab && m.ab[ORDER.indexOf(a)]) || 10) / 2) - 5;
}
export function skOf(m, k) {
  const x = new RegExp(k + '\\s*([+-]\\d+)', 'i').exec((m && m.sk) || '');
  return x ? +x[1] : Math.floor((((m && m.ab) || [])[k === 'athletics' ? 0 : 1] || 10) / 2) - 5;
}
const HEAVY = /\b(ring mail|chain mail|splint|plate|shield)\b/i;
export const blocks = (m) => !!(m && HEAVY.test(String(m.ac || '')));
export const packTactics = (m) => (m.tr || []).some(([n]) => /^pack tactics/i.test(n));
export const concDC = (dmg, lowest) => Math.max(lowest, Math.floor(dmg / 2));
