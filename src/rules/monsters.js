// An SRD monster's Action bar from its stat block — attacks (every "plus N (dice) type
// damage" kept), area actions (breath weapons, Frightful Presence, auras) placed as areas, Recharge 5–6 and X/Day uses
// counted, Multiattack as a chain of the attacks it names (it doesn't use up the Action first), a Legendary tab (3 a
// round), and its Spellcasting read into spell slots with its own DC, attack bonus and slots. Pure functions.
import { mod, toHitOf } from './character.js';
import { rangeOf, spellSlot, STANDARD, OPPORTUNITY, READIED } from './actions.js';
import { saveRider, hitFx, raysIn } from './mon-fx.js';
import { refsOf } from './mon-refs.js';
import { headsOf } from './mon-traits.js';
import { DMG_TYPES } from './targeting.js';
import { monsterSlotId, applyMonsterSlot } from './slot-apply.js';
import { reachOfMonster } from './effects.js';
import { iconsFor } from './attack-icon.js';

const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, once: 1, twice: 2 };
const N = 'one|two|three|four|five|six|seven|eight|nine|ten';
const ABIL_I = { strength: 0, dexterity: 1, constitution: 2, intelligence: 3, wisdom: 4, charisma: 5 };
const singular = (n) => String(n).toLowerCase().replace(/\s*\(.*\)$/, '').replace(/s$/, '');

/** A monster action's area: { sh, ft, w, from } (breath cones and lines from the monster, "each creature within N ft"). */
export function monsterArea(text) {
  const all = String(text || '');
  // the shape named first wins (a metallic dragon's line before its other breath's cone)
  const at = [/(\d+)-foot cone/i, /(\d+)-foot line/i, /line(?: of \w+)? that is \d+/i].map((r) => all.search(r)).filter((i) => i >= 0);
  const t = at.length ? all.slice(Math.min(...at)) : all;
  let m;
  if ((m = /^(\d+)-foot cone/i.exec(t))) return { sh: 'cone', ft: +m[1], w: 5, from: 'self' };
  if ((m = /(\d+)-foot line that is (\d+) (?:feet|ft\.?) wide/i.exec(t)) || (m = /line(?: of \w+)? that is (\d+) (?:feet|ft\.?) long and (\d+) (?:feet|ft\.?) wide/i.exec(t))) return { sh: 'line', ft: +m[1], w: +m[2], from: 'self' };
  if ((m = /(\d+)-foot cone/i.exec(t))) return { sh: 'cone', ft: +m[1], w: 5, from: 'self' };
  if ((m = /(\d+)-foot[- ]radius/i.exec(t))) return { sh: /centered on (?:it|the \w+)|around (?:it|the \w+)/i.test(t) ? 'emanation' : 'sphere', ft: +m[1], w: 5, from: /centered on (?:it|the \w+)|radius around (?:it|the \w+)/i.test(t) ? 'self' : 'point' };
  if ((m = /(?:each|every) creature (?:of the [\w ]+?'s choice )?(?:that is )?within (\d+) (?:feet|ft\.?) of (?:the \w+|it)/i.exec(t))) return { sh: 'emanation', ft: +m[1], w: 5, from: 'self' };
  if ((m = /\b(?:each|every) (?:[\w'-]+ ){0,6}?(?:creature|humanoid|beast|enemy|giant)s?\b(?:[\w' -]*?) within (\d+) (?:feet|ft\.?)(?! of (?:the|that) (?:target|point|creature|flash))/i.exec(t))) return { sh: 'emanation', ft: +m[1], w: 5, from: 'self' };
  if ((m = /(\d+)-foot cube/i.exec(t))) return { sh: 'cube', ft: +m[1], w: 5, from: 'self' };
  return null;
}
/** Every "N (dice) type damage" in a hit: [{ dice, bonus, type }] (the bite's piercing and its fire). */
export function damageParts(text) {
  const out = [];
  const hit = String(text || '').replace(/−/g, '-');
  const from = hit.search(/Hit:/i);
  // "bludgeoning or slashing damage": the first type, the others as choices
  let types = [];
  const t = (from >= 0 ? hit.slice(from) : hit).replace(new RegExp(`\\b((?:(?:${DMG_TYPES}),? )+)or (${DMG_TYPES}) damage`, 'i'), (all, L, last) => {
    types = [...L.split(/[ ,]+/).filter(Boolean), last].map((x) => x.toLowerCase());
    return types[0] + ' damage';
  });
  out.alts = []; // "or 8 (1d10 + 3) slashing damage if used with two hands": a choice, not an extra part
  let end = 0;
  for (const m of t.matchAll(new RegExp('(\\d+)(?:\\s*\\((\\d+)d(\\d+)(?:\\s*([+-])\\s*(\\d+))?\\))?\\s*(' + DMG_TYPES + ')\\s+damage', 'gi'))) {
    const gap = t.slice(end, m.index);
    end = m.index + m[0].length;
    // also "…, 4 (1d8) … if wielded with two hands, or…" and "… in melee or 5 (1d6 + 2) … at range"
    if (out.length && (/^\s*,?\s*(?:or)?\s*$/i.test(gap) || /^\s*in melee,? or\s*$/i.test(gap) || (out.alts.length && /^\s*(?:if|while|with|when|in)\b[^.;]*,\s*or\s*$/i.test(gap)))) {
      const when = (/^\s*((?:if|while|with|when|in|at)\b[^,.;]*)/i.exec(t.slice(end)) || [0, 'otherwise'])[1].trim();
      out.alts.push({ i: out.length - 1, when, part: m[2] ? { dice: Array(+m[2]).fill(+m[3]), bonus: m[4] ? (m[4] === '-' ? -1 : 1) * +m[5] : 0, type: m[6].toLowerCase() } : { dice: [], bonus: +m[1], type: m[6].toLowerCase() } });
      continue;
    }
    // damage after a saving throw (the spider's poison, the worm's acid once swallowed) is the rider's or
    // a later effect's, never the hit's — checked before it's counted, so it isn't counted twice
    if (/saving throw|swallowed|at the start of each of|every \d+ (?:minutes|hours)/i.test(t.slice(0, m.index))) break;
    if (/^ to the (?:net|web)/i.test(t.slice(end))) break; // what cuts it loose
    // nor damage each turn written after it (the chain devil's chain, a fire elemental's burning)
    if (out.length && /^[^.]*at the (?:start|end) of each/i.test(t.slice(m.index))) break;
    out.push(m[2] ? { dice: Array(+m[2]).fill(+m[3]), bonus: m[4] ? (m[4] === '-' ? -1 : 1) * +m[5] : 0, type: m[6].toLowerCase() } : { dice: [], bonus: +m[1], type: m[6].toLowerCase() });
    if (out.length >= 4) break;
  }
  const ti = types.length ? out.findIndex((p) => p.type === types[0]) : -1;
  if (ti >= 0) for (const type of types.slice(1)) out.alts.push({ i: ti, when: 'as ' + type, part: { ...out[ti], type } });
  return out;
}
// Flat damage ("1 piercing") has no dice
const partsText = (parts) => parts.map((p) => (p.dice.length ? `${p.dice.length}d${p.dice[0]}${p.bonus ? (p.bonus > 0 ? ' + ' : ' − ') + Math.abs(p.bonus) : ''}` : String(p.bonus)) + ` ${p.type}`).join(' + ');
/** "Recharge 5–6" → 5, "Recharge 6" → 6, "Recharges after a Short or Long Rest" → 'rest', else 0. */
export function rechargeOf(name) {
  const m = /recharge (\d)(?:\s*[–-]\s*\d)?/i.exec(name || '');
  if (m) return +m[1];
  return /recharges? after a (?:short|long)/i.test(name || '') ? 'rest' : 0;
}
/** "(3/Day)" → 3, else 0. */
export const perDayOf = (name) => +((/\((\d+)\/day/i.exec(name || '') || [0, 0])[1]);

/** Multiattack's chain: [{ n (an action's name), times }] in the order the text names them, or [] when it can't tell. */
export function multiChain(text, actionNames, guess = true) {
  const t = String(text || '').split(/\.\s+(?:or|alternatively)\b/i)[0];
  const out = [];
  const names = actionNames.filter((n) => !/^multiattack/i.test(n));
  const re = (s) => new RegExp(`\\b(${N}|once|twice)\\s+(?:\\w+\\s+)?(?:attacks?\\s+)?(?:with\\s+(?:its|his|her|their)\\s+)?${s}(?:s|es)?\\b|\\b(${N})\\s+${s}(?:s|es)?\\s+attacks?|\\b${s}(?:s|es)?\\s+(once|twice)`, 'i');
  for (const n of names) {
    const s = singular(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // "Tail Stinger" is "its stinger" in the text
    const m = re(s).exec(t) || (/\s/.test(s) && !out.some((o) => singular(o.n).endsWith(s.split(' ').pop())) ? re(s.split(' ').pop()).exec(t) : null);
    if (m && !out.some((o) => o.at === m.index)) out.push({ n, times: NUM[(m[1] || m[2] || m[3]).toLowerCase()] || 1, at: m.index });
  }
  out.sort((a, b) => a.at - b.at);
  // "as many bite attacks as it has heads" (the hydra: 5 to start), "1d4 Rotting Touch attacks"
  if (!out.length) {
    for (const n of names) {
      const s = singular(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`as many ${s}s? attacks as it has heads`, 'i').test(t)) return [{ n, times: 5, heads: 1 }];
      if (new RegExp(`one ${s} attacks? for each (?:head|tentacle) it has`, 'i').test(t)) return [{ n, times: 5, heads: 1 }]; // (five, unless its words say how many)
      const d = new RegExp(`(\\d*)d(\\d+) ${s}s? attacks`, 'i').exec(t);
      if (d) return [{ n, times: 1, die: +d[2], dn: +(d[1] || 1) }];
    }
  }
  if (!out.length && guess) {
    const m = new RegExp(`makes (${N}) (\\w+ )?attacks`, 'i').exec(t);
    const first = names.find((n) => !/breath|presence|recharge/i.test(n));
    if (m && first) out.push({ n: first, times: NUM[m[1].toLowerCase()] });
  }
  return out.map(({ n, times }) => ({ n, times }));
}
/** "The dragon can use its Frightful Presence. It then makes…": the action offered first. */
export function multiFirst(text, actionNames) {
  // also "can use its Dreadful Glare and makes…", "uses Horror Nimbus if it can. It then…"
  const m = /(?:can use its|uses(?: its)?) ([^.,]+?)(?: if it can)?(?:\.\s*It then| and makes)/i.exec(String(text || ''));
  return m ? named(m[1], actionNames) : '';
}
const named = (s, names) => names.find((n) => n.toLowerCase().replace(/\s*\(.*\)$/, '') === s.toLowerCase().trim()) || '';
/** An action used after the attacks ("and, if it can, uses its Blinding Spittle", "uses Reel"). */
export function multiAfter(text, actionNames) {
  const m = /(?:,|\band)\s*(?:if it can,\s*)?uses (?:its )?([A-Z][\w ]*?)(?:,|\.|$)/.exec(String(text || ''));
  return m ? named(m[1], actionNames) : '';
}
/**
 * Multiattack's choices — "two longsword attacks or two longbow attacks", "either with its claws or its
 * glaive", "In bear form… In humanoid form…" — each a chain ([[{ n, times }]]); one entry when there's no choice.
 * Optional swaps ("in place of", "can replace", "can also") stay with the DM.
 */
export function multiOptions(text, actionNames, acts = []) {
  const mixed = mixes(String(text || ''), acts);
  if (mixed.length) return mixed;
  const spores = /uses ([A-Z][\w' ]+?) or ([A-Z][\w' ]+?), then makes an? ([\w' ]+?) attack/.exec(String(text || ''));
  if (spores) {
    const [a, b, hit] = spores.slice(1).map((s) => named(s, actionNames));
    if (a && b && hit) return [a, b].map((n) => [{ n, times: 1 }, { n: hit, times: 1 }]);
  }
  const keep = String(text || '').replace(/it can attack like an? \w+(?: or an? \w+)?/gi, '').split(/(?<=\.)\s+/).filter((s) => !/in place of|instead of|can replace|can also/i.test(s));
  const forms = keep.filter((s) => /^In \w+ form/i.test(s));
  const parts = [];
  for (const s of forms.length > 1 ? forms : [keep.join(' ')]) {
    const ei = /makes (one|two|three|four) attacks,? either with its ([\w ]+?) or its ([\w ]+?)\./i.exec(s);
    // "Or the captain makes two ranged attacks", "Alternatively, it can use Hurl Flame twice"
    const own = s.split(/(?<=\.)\s+(?:Or|Alternatively,?) (?=(?:the \w+|it) )/);
    if (own.length > 1) parts.push(...own);
    else if (ei) parts.push(`makes ${ei[1]} ${ei[2]} attacks`, `makes ${ei[1]} ${ei[3]} attacks`);
    else parts.push(...s.split(/\s*(?:,|--)?\s*\bor\s+(?=(?:one|two|three|four|five|six|uses|make)\b)/i));
  }
  const seen = new Set();
  const out = [];
  parts.splice(0, parts.length, ...parts.flatMap((p) => eitherOf(p, actionNames)));
  const last = [];
  for (const p0 of parts) {
    // "…, or makes one melee attack and uses Teleport": one of its attacks with it, after the full sets
    const and = /,? or makes one (?:melee|ranged) attack and uses ([A-Z][\w' ]*?)(?: before| after|,|\.|$)/.exec(p0);
    const p = and ? p0.slice(0, and.index) + '.' : p0;
    const kinds = parts.length > 1 ? kindChain(p, acts) : [];
    const c = kinds.length ? kinds : multiChain(p, actionNames, parts.length < 2); // a choice names its attacks: no guessing
    const k = JSON.stringify(c);
    if (c.length && !seen.has(k)) out.push(c), seen.add(k);
    const use = and && named(and[1], actionNames);
    if (use && c.length) last.push([{ n: c[0].n, times: 1 }, { n: use, times: 1 }]);
  }
  out.push(...last);
  return out.length ? out : [multiChain(text, actionNames)];
}

/**
 * "two attacks, only one of which can be a bite": that one and another attack, or the other attack each time. "two melee
 * attacks, each one with a different weapon": every pair of them.
 */
function mixes(text, acts) {
  const hits = acts.filter(([, t]) => toHitOf(t) !== null);
  const one = new RegExp(`makes (${N}) attacks, only one of which can be (?:an? |with (?:its|his|her|their) )([\\w' -]+?)(?: attack)?\\.`, 'i').exec(text);
  if (one) {
    const n = NUM[one[1].toLowerCase()];
    const it = hits.find(([x]) => singular(x) === singular(one[2]));
    const L = hits.filter((x) => x !== it).map(([x]) => x);
    return [...(it && n > 1 ? L.map((x) => [{ n: x, times: n - 1 }, { n: it[0], times: 1 }]) : []), ...L.map((x) => [{ n: x, times: n }])];
  }
  if (!/makes two melee attacks, each (?:one )?with a different weapon/i.test(text)) return [];
  const L = hits.filter(([, t]) => /melee/i.test(t)).map(([x]) => x);
  return L.flatMap((a, i) => L.slice(i + 1).map((b) => [{ n: a, times: 1 }, { n: b, times: 1 }]));
}
/** "two Claw or Spear attacks", "two melee attacks: Scepter or Unarmed Strike": the text once with each of the two. */
function eitherOf(text, names) {
  const word = (n) => singular(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?:e?s)?';
  for (const a of names) for (const b of names) {
    if (a === b) continue;
    const m = new RegExp(`\\b(${word(a)}) or (?:with )?(?:its )?(${word(b)})\\b`, 'i').exec(text);
    if (!m) continue;
    const one = (x) => (text.slice(0, m.index) + x + text.slice(m.index + m[0].length)).replace(new RegExp(`\\b(${N}) (?:melee |ranged )?attacks?(?:: | \\()(?=${x})`, 'i'), '$1 ');
    return [one(m[1]), one(m[2])];
  }
  return [text];
}
/** "three melee attacks", "two ranged attacks (with its daggers)", "three melee attacks (Bite, Constrict, Scimitar)" from its attacks. */
function kindChain(text, acts) {
  const m = new RegExp(`\\b(${N}) (melee|ranged) attacks?(?: \\(([^)]+)\\))?(:|--)?`, 'i').exec(text);
  if (!m || m[4]) return []; // (it goes on to name them)
  const names = acts.map(([n]) => n);
  if (m[3]) return m[3].split(',').map((s) => named(s, names)).filter(Boolean).map((n) => ({ n, times: 1 }));
  const kind = new RegExp(m[2] + '(?: or \\w+)?(?: weapon| spell)? attack:', 'i');
  const fits = acts.filter(([, t]) => kind.test(t) || (/ranged/i.test(m[2]) && /melee or ranged/i.test(t)));
  const its = fits.find(([n]) => new RegExp('\\b' + singular(n).replace(/[^a-z ]/g, '.') + 's?\\b', 'i').test(text)) || fits[0];
  return its ? [{ n: its[0], times: NUM[m[1].toLowerCase()] }] : [];
}
/** An action used between the attacks ("uses Reel, and makes one attack with its bite"): the chain with it in its place. */
function between(text, chain, post) {
  const at = String(text).indexOf(post);
  const next = chain.findIndex((c) => String(text).toLowerCase().lastIndexOf(singular(c.n)) > at);
  return at < 0 || next < 1 ? null : [...chain.slice(0, next), { n: post, times: 1 }, ...chain.slice(next)];
}

/** The caster's ability modifier goes on its healing, temporary hit points and Spiritual Weapon's blows: a monster has no sheet to read it from later. */
function ownMod(info, n) {
  for (const k of ['heal', 'temp', 'dmg']) if (info && info[k] && info[k].mod) info[k] = { ...info[k], bonus: (info[k].bonus || 0) + n, mod: false };
}
/** A monster's Spellcasting trait: { dc, atk, ab, lvl, slots: { 1: 4 … }, spells: [{ n, lvl, per: 'at will' | 'slot' | N (a day) }] } or null. */
export function monsterSpells(m) {
  const all = [...((m && m.tr) || []), ...((m && m.ac2) || [])].filter(([n]) => /spellcasting/i.test(n)).map((tr) => spellsIn(m, tr)); // (an action in newer books)
  if (all.length < 2) return all[0] || null;
  // innate spells beside prepared ones (a drow mage): the one with slots is its spellcasting, the others keep their own DC
  const main = all.find((x) => Object.keys(x.slots).length) || all[0];
  const more = all.filter((x) => x !== main).flatMap((x) => x.spells.map((s) => ({ ...s, dc: x.dc, atk: x.atk })));
  return { ...main, spells: [...main.spells, ...more.filter((s) => !main.spells.some((o) => o.n === s.n && o.per === s.per))] };
}
function spellsIn(m, tr) {
  const text = tr[1].replace(/\(([^)]*)\)/g, (all, x) => (/slots?$|at will/i.test(x) ? all : '')); // a spell's own remark can hold commas
  const dc = +((/spell save DC (\d+)/i.exec(tr[1]) || [0, 0])[1]); // often said in brackets
  const atk = /([+-]\d+) to hit/i.exec(tr[1]);
  const said = /spell ?casting ability is (\w+)/i.exec(text) || /spell save DC \d+ \((\w+)\)/i.exec(tr[1]) || /^(\w+), spell save DC/i.exec(text) || /-level \w+ \((\w+)\)/i.exec(tr[1]);
  // not said: the ability its DC comes from
  const from = (/innate/i.test(tr[0]) ? ['charisma', 'intelligence', 'wisdom'] : ['intelligence', 'wisdom', 'charisma']).find((k) => m.ab && 8 + (m.pb || 2) + mod(m.ab[ABIL_I[k]]) === dc);
  const ab = (said ? said[1] : from || 'intelligence').toLowerCase();
  const lvl = +((/(\d+)(?:st|nd|rd|th)-level (?:spellcaster|caster|wizard)/i.exec(text) || [0, 0])[1]);
  const abScore = (m.ab && m.ab[ABIL_I[ab] ?? 3]) || 10;
  const prof = m.pb || 2;
  const out = { dc: dc || 8 + prof + mod(abScore), atk: atk ? +atk[1] : prof + mod(abScore), ab: ab.slice(0, 3), lvl, slots: {}, spells: [], innate: /innate/i.test(tr[0]) };
  const perTrait = perDayOf(tr[0]);
  const lines = text.replace(/\s+(At will:|\d\/day(?: each)?(?:, by colou?r)?:|Cantrips?(?: \(at will\))?:|\d(?:st|nd|rd|th) level \()/gi, '\n$1').split('\n');
  const inline = /can innately cast ([a-z' ]+?)(?:,| requiring|\.)/i.exec(text);
  if (inline && !/following spells/i.test(text)) out.spells.push({ n: clean(inline[1]), lvl: -1, per: perTrait || (/at will/i.test(text) ? 'at will' : 1) }); // (a mephit's one spell: once a day)
  for (const line of lines) {
    let x = /^\s*-?\s*cantrips?\s*(?:\(at will\))?:\s*(.+)$/i.exec(line);
    if (x) {
      for (const n of x[1].split(',')) out.spells.push({ n: clean(n), lvl: 0, per: 'at will' });
      continue;
    }
    x = /^\s*-?\s*(\d)(?:st|nd|rd|th) level \((\d+) slots?\):\s*(.+)$/i.exec(line);
    if (x) {
      out.slots[+x[1]] = +x[2];
      for (const n of x[3].split(',')) out.spells.push({ n: clean(n), lvl: +x[1], per: 'slot' });
      continue;
    }
    x = /^\s*-?\s*at will:\s*(.+)$/i.exec(line);
    if (x) {
      for (const n of x[1].split(',')) out.spells.push({ n: clean(n), lvl: 0, per: 'at will' });
      continue;
    }
    // spells by colour: "red: dancing lights, mage hand; orange: also color spray", each colour with those before it
    x = /^\s*-?\s*(\d)\/day(?: each)?, by colou?r:\s*(.+)$/i.exec(line);
    if (x) {
      for (const part of x[2].split(';')) {
        const [, colour, names] = /^\s*(\w+):\s*(?:also )?(.+)$/.exec(part) || [];
        for (const n of (names || '').split(',')) out.spells.push({ n: clean(n), lvl: -1, per: +x[1], ...(colour && colour !== 'all' ? { from: colour } : {}) });
      }
      continue;
    }
    x = /^\s*-?\s*(\d)\/day(?: each)?:\s*(.+)$/i.exec(line);
    if (x) for (const n of x[2].split(',')) out.spells.push({ n: clean(n), lvl: -1, per: +x[1] });
  }
  const atWill = /can cast ([\w ,]+?) at will/i.exec(text);
  if (atWill) for (const n of atWill[1].split(/,| and /)) if (clean(n)) out.spells.push({ n: clean(n), lvl: 0, per: 'at will' });
  out.spells = out.spells.filter((s) => s.n);
  return out;
}
const clean = (n) => String(n || '').replace(/\(.*?\)/g, '').replace(/\*/g, '').replace(/\.\s*$/, '').trim().replace(/(?<!['’])\b\w/g, (c) => c.toUpperCase()).replace(/\b(And|Of|The|From|With|To)\b/g, (w) => w.toLowerCase());

/** The counters a monster's bar shows (the DM's): spell slots, recharges, X/Day, legendary actions. */
export function monsterResources(m) {
  const out = [];
  const sp = monsterSpells(m);
  if (sp) for (const L in sp.slots) out.push({ id: 'ms' + L, n: `${['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th'][L]}`, max: sp.slots[L], per: 'long', kind: '', slot: +L });
  for (const [n] of [...((m && m.ac2) || []), ...((m && m.tr) || [])]) {
    const r = rechargeOf(n);
    if (r) out.push({ id: 'rc' + idOf(n), n: n.replace(/\s*\(.*\)$/, ''), max: 1, per: r === 'rest' ? 'short' : 'turn', kind: 'rd', rc: r });
    const d = perDayOf(n);
    if (d) out.push({ id: 'pd' + idOf(n), n: n.replace(/\s*\(.*\)$/, ''), max: d, per: 'long', kind: 'rd' });
  }
  if (sp) for (const s of sp.spells) if (typeof s.per === 'number') out.push({ id: 'pd' + idOf(s.n), n: s.n, max: s.per, per: 'long', kind: 'rd', sp: 1 });
  const heads = headsOf(m);
  if (heads) out.push({ id: 'heads', n: heads.what.replace(/^./, (c) => c.toUpperCase()), max: heads.n, per: 'long', kind: 'rd' });
  if (m && m.lg && m.lg.length) out.push({ id: 'lg', n: 'Legendary', max: 3, per: 'round', kind: 'g' });
  const seen = new Set();
  return out.filter((r) => !seen.has(r.id) && seen.add(r.id));
}
export const idOf = (n) => String(n || '').toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]/g, '').slice(0, 24) || 'x';

/** The attacks a trait lets it make as a bonus action: "make a bite attack", "one stomp attack", "a melee attack" (any of them). */
function bonusAttacks(text, own) {
  const x = /\bmake (?:an?|one) ([\w' -]+?) attack\b/i.exec(text) || /\bmake (?:one|another) attack with its ([\w' -]+?)(?: against| as|[.,])/i.exec(text);
  if (!x) return [];
  const w = singular(x[1]);
  return own.filter((t) => (/^melee(?: weapon)?$/.test(w) ? !t.ranged : singular(t.n) === w));
}
/** "The lich casts a cantrip", "casts a spell from its list": those of its own, to pick from. */
function castsOwn(t, T) {
  const x = /\bcasts? (?:a|one) (cantrip|spell)\b/i.exec(t.m || '');
  if (!x || (t.refs && t.refs.length)) return;
  const own = [...T.a, ...T.b].filter((s) => s.k === 'spell' && s.mon && (!/cantrip/i.test(x[1]) || !s.cost));
  if (own.length) t.refs = own.map((s) => s.n);
}
const DOES = ['rider', 'on', 'notes', 'refs', 'picks', 'chain', 'heal', 'temp', 'vanish', 'dash', 'dis', 'info', 'parry', 'save', 'chk', 'drain', 'selfs', 'ends', 'parts'];
/** An action the table has nothing to roll or put on for: a Perception check is rolled, anything else is said in its own words when it is used. */
function inWords(m, t, bon) {
  if (!/^[mrlb]:/.test(t.id || '') || !t.m || DOES.some((k) => (Array.isArray(t[k]) ? t[k].length : t[k]))) return;
  if (/makes a Wisdom \(Perception\) check/i.test(t.m)) Object.assign(t, { chk: 'perception', bon: bon('perception') });
  else t.says = t.m.length > 280 ? t.m.slice(0, 280).replace(/\s+\S*$/, '…') : t.m;
}
/** Marks a weapon attack made with Strength (what weakens or strengthens it asks: blocks/fx.js), by its bonus to hit. */
function strong(m, t) {
  if (t.k !== 'atk' || t.ranged || !m.ab || !/weapon attack/i.test(t.m || '')) return;
  const by = (i) => mod(m.ab[i]) + (m.pb || 2) === t.hit;
  t.ab = by(1) && !by(0) ? 'dex' : 'str';
}
function actionSlot(n, text, prefix = 'm:') {
  const hit = toHitOf(text);
  const r = rangeOf(text);
  const R = hit === null ? raysIn(text) : null;
  const rider = R ? null : saveRider(text);
  const parts = R ? [] : damageParts(text);
  const area = hit === null && !R ? monsterArea(text) : null;
  const near = hit === null && !area ? /within (\d+) (?:feet|ft)/i.exec(text) : null; // a gaze, a ray, a charm
  const rc = rechargeOf(n);
  const day = perDayOf(n);
  const dmg = parts.length ? partsText(parts) : '';
  const on = hit === null ? [] : hitFx(text);
  return {
    id: prefix + n, ...(area ? { i: 'burst' } : hit === null ? { i: rider ? 'burst' : 'abil' } : iconsFor(n, r.ranged)),
    k: hit === null ? 'abil' : 'atk', n, m: text,
    r: hit === null ? [...(area ? [['Area', `${area.ft}-ft ${area.sh}`]] : []), ...(rider ? [['Save', `DC ${rider.dc} ${rider.a.toUpperCase()}`]] : []), ...(R ? [['Rays', `${R.rays} of ${R.picks.length}, rolled`]] : [])] : [['To hit', (hit >= 0 ? '+' : '') + hit], ['Damage', dmg || '—']],
    aim: area ? 'area' : hit === null ? (rider || R ? 'foe' : '') : 'foe', area, rng: area ? 0 : near && (rider || R) ? +near[1] : r.rng, lng: r.lng, ranged: r.ranged, hit, dmg, parts, rider, ...(R || {}), ...(parts.alts && parts.alts.length ? { alts: parts.alts } : {}), ...(on.length ? { on } : {}),
    ...(rc ? { cost: { ['rc' + idOf(n)]: 1 } } : day ? { cost: { ['pd' + idOf(n)]: 1 } } : {}),
    ...(area && rider ? { save: rider.a, dc: rider.dc } : {}),
  };
}

/**
 * An SRD monster's slots: { a, b, r, l (legendary), t: [] }. `srdSpells` the SRD spell list (for its spells' areas and
 * damage), `presets` the table's spell-area presets, `rules` the DM's rows (a book's spells: name → row).
 */
export function monsterSlots(m, srdSpells = [], presets = [], aslots = null, rules = null) {
  const T = { a: [], b: [], r: [], l: [], t: [] };
  // a creature with no stat block still has what everyone has
  if (!m) return { ...T, a: STANDARD.map((s) => ({ ...s })), r: [{ ...OPPORTUNITY, hit: null, dmg: '', parts: [], rng: 5, r: [] }, READIED] };
  const bon = (k) => {
    const sk = new RegExp(k + '\\s*([+-]\\d+)', 'i').exec(m.sk || '');
    if (sk) return +sk[1];
    const ab = { athletics: 0, acrobatics: 1, stealth: 1, perception: 4 }[k];
    return Math.floor(((m.ab && m.ab[ab]) || 10) / 2) - 5;
  };
  const names = (m.ac2 || []).map(([n]) => n);
  for (const [n, text] of m.ac2 || []) {
    if (/^(?:innate )?spellcasting/i.test(n)) continue; // its spells have their own slots
    if (/^multiattack/i.test(n)) {
      const opts = multiOptions(text, names, m.ac2); // "X or Y" is a choice, not both
      const pre = multiFirst(text, names);
      let post = multiAfter(text, names);
      const mid = post && between(text, opts[0], post);
      if (mid) {
        opts[0] = mid;
        post = '';
      }
      const chain = opts[0];
      const say = (c) => (c.die ? `${c.n} ×${c.dn > 1 ? c.dn : ''}d${c.die}` : c.heads ? `${c.n} ×heads (5)` : c.times > 1 ? `${c.n} ×${c.times}` : c.n);
      T.a.push({ id: 'multi', i: 'multi', k: 'abil', n: 'Multiattack', m: text, r: chain.length ? [['Attacks', (pre ? pre + ', then ' : '') + opts.map((c) => c.map(say).join(', ')).join(' or ') + (post ? ', then ' + post : '')]] : [], multi: 1, chain, free: 1, ...(pre ? { pre } : {}), ...(post ? { post } : {}), ...(opts.length > 1 ? { opts } : {}) });
      continue;
    }
    // a metallic dragon's two breaths, one slot each, sharing the recharge
    const opts = /uses one of the following breath weapons/i.test(text) ? text.split(/\n+/).slice(1).filter((x) => /^[\w ]+ Breath\./.test(x.trim())) : [];
    if (opts.length > 1) {
      opts.forEach((o, i) => {
        const b = actionSlot(n, o.trim());
        const nm = o.trim().split('.')[0];
        T.a.push(i ? { ...b, id: 'm:' + n + ': ' + nm, n: nm } : { ...b, n: nm });
      });
      continue;
    }
    // "As a bonus action, it teleports…"
    T[/^As a bonus action\b/i.test(text) ? 'b' : 'a'].push(actionSlot(n, text));
    // "can use its slam attack as a bonus action" (a clay golem's Haste)
    const more = /can use its ([\w' -]+?) attack as a bonus action/i.exec(text);
    const its = more && (m.ac2 || []).find(([x]) => singular(x) === singular(more[1]));
    if (its) T.b.push({ ...actionSlot(...its), id: 'b:' + n, n: `${its[0]} (${n.replace(/\s*\(.*\)$/, '')})` });
    // a druid's staff with shillelagh on it: its own to-hit and damage
    const sh = /\((\+\d+) to hit with shillelagh\).*?(\d+ \([^)]*\) \w+ damage) with shillelagh/i.exec(text);
    if (sh) T.a.push({ ...actionSlot(n, `Melee Weapon Attack: ${sh[1]} to hit, reach 5 ft., one target. Hit: ${sh[2]}.`), id: `m:${n}: Shillelagh`, n: n + ' (shillelagh)' });
  }
  // its spells: the DC and to-hit from its Spellcasting trait, slots counted per level, X/Day spells counted each
  const sp = monsterSpells(m);
  if (sp) {
    const byName = new Map(srdSpells.map((s) => [s.n.toLowerCase(), s]));
    const spellOf = (n) => byName.get(n.toLowerCase()) || byName.get(n.toLowerCase().replace(/^\w+['’]s /, '')); // "Evard's Black Tentacles"
    const caster = { cls: '', lvl: sp.lvl || 1, ab: { [sp.ab]: (m.ab && m.ab[ABIL_I[{ str: 'strength', dex: 'dexterity', con: 'constitution', int: 'intelligence', wis: 'wisdom', cha: 'charisma' }[sp.ab]]]) || 10 }, sc: { atk: sp.atk, dc: sp.dc, ab: sp.ab.toUpperCase() } };
    for (const s of sp.spells) {
      const srd = spellOf(s.n);
      const row = (!srd && rules && rules.get(s.n.toLowerCase())) || {}; // a book's spell has its level, time and range in its row
      const of = srd || row;
      const t = spellSlot({ n: srd ? srd.n : s.n, lvl: of.lvl ?? Math.max(0, s.lvl), time: of.time || '1 action', range: of.range || '', dur: of.dur || '' }, srd, caster, { presets, aslots, rules });
      if (!t) continue;
      ownMod(t.info, mod(caster.ab[sp.ab]));
      if (s.from) t.r = [...t.r, ['From', s.from]]; // (which of them has it)
      t.id = 's:' + s.n;
      t.mon = 1;
      if (sp.lvl) t.clvl = sp.lvl; // its cantrips scale with its spellcaster level
      t.dc = s.dc ?? sp.dc;
      t.atkBonus = s.atk ?? sp.atk;
      if (s.per === 'slot') t.cost = { ['ms' + s.lvl]: 1 };
      else if (typeof s.per === 'number') t.cost = { ['pd' + idOf(s.n)]: 1 };
      else t.cost = null;
      T[t.tab].push(t);
    }
  }
  // grapple, shove and escape roll its own Athletics (and Acrobatics); Shove is a bonus action for everyone
  const ct = (s) => (s.contest ? { bon: bon('athletics'), acr: bon('acrobatics') } : { bon: s.chk ? bon(s.chk) : undefined });
  for (const s of STANDARD) T.a.push({ ...s, ...ct(s) });
  const sh = STANDARD.find((s) => s.id === 'shove');
  T.b.push({ ...sh, ...ct(sh), id: 'shove-b', atk: 0, ann: 1 });
  for (const [n, text] of m.tr || []) {
    if (/^reckless$/i.test(n)) T.b.push({ id: 'b:' + n, i: 'abil', k: 'abil', n, m: text, r: [], selfs: ['reckless'], free: 1 });
    if (!/\b(?:as|use|uses|take|takes) a bonus action/i.test(text)) continue;
    const own = bonusAttacks(text, T.a.filter((x) => x.k === 'atk' && String(x.id).startsWith('m:')));
    if (/Disengage,? or Hide/i.test(text)) {
      if (/\bDash\b/.test(text)) T.b.push({ id: 'b:' + n, i: 'dash', k: 'abil', n: `${n}: Dash`, m: text, r: [], dash: 1 });
      T.b.push({ id: 'ne-dis', i: 'dis', k: 'abil', n: `${n}: Disengage`, m: text, r: [], dis: 1 });
      T.b.push({ id: 'ne-hide', i: 'hide', k: 'abil', n: `${n}: Hide`, m: text, r: [], chk: 'stealth', bon: bon('stealth') });
    } else if (own.length) T.b.push({ ...(own.length === 1 ? own[0] : { i: 'abil', k: 'abil', r: [['Uses', own.map((x) => x.n).join(' or ')]], refs: own.map((x) => x.n) }), id: 'b:' + n, n, m: text }); // Rampage's bite
    else if (/turns? (?:magically )?invisible[^.]*until (?:its|the \w+['’]s) concentration ends/i.test(text)) T.b.push({ id: 'b:' + n, i: 'hide', k: 'abil', n, m: text, r: [], vanish: 'stays' });
    else if (/Dash/i.test(text)) T.b.push({ id: 'b:' + n, i: 'dash', k: 'abil', n, m: text, r: [], dash: 1 });
    else T.b.push({ id: 'b:' + n, i: 'abil', k: 'abil', n, m: text, r: [] });
  }
  const melee = T.a.find((t) => t.k === 'atk' && !t.ranged);
  const reach = reachOfMonster(m);
  T.r.push({ ...OPPORTUNITY, hit: melee ? melee.hit : null, dmg: melee ? melee.dmg : '', parts: melee ? melee.parts : [], rng: reach, r: melee ? [['Uses', `${melee.n} ${melee.r[0][1]}`]] : [] });
  for (const [n, text] of m.tr || []) if (/\breaction\b/i.test(text)) T.r.push({ id: 'r:' + n, i: 'dodge', k: 'abil', n, m: text, r: [] });
  for (const [n, text] of m.rx || []) T.r.push({ ...actionSlot(n, text, 'r:'), i: 'dodge' });
  T.r.push(READIED);
  // legendary actions: 3 a round, used at the end of other creatures' turns ("Costs 2 Actions")
  for (const [n, text] of m.lg || []) {
    const cost = +((/costs (\d+) actions/i.exec(n) || [0, 1])[1]);
    const base = actionSlot(n, text, 'l:');
    // "makes a tail attack", "uses its Paralyzing Touch": that action's numbers; one of several is asked when it is used
    const own = T.a.filter((x) => String(x.id).startsWith('m:'));
    const refs = refsOf(text, own.map((x) => ({ n: x.n, atk: x.k === 'atk' })));
    const via = refs.length === 1 ? own.find((x) => x.n === refs[0]) : null;
    T.l.push({ ...(via ? { ...via, ...(via.rays ? { rays: 1, r: [['Rays', '1, rolled']] } : {}), id: 'l:' + n, n, m: text } : refs.length ? { ...base, refs, r: [['Uses', refs.join(' or ')]] } : base), cost: { lg: cost }, lgCost: cost, free: 1, r: [...(via ? via.r : base.r), ['Costs', `${cost} legendary action${cost > 1 ? 's' : ''}`]] });
  }
  // each action's slot (src/rules/slots/monster.slots.json): an edited value there wins; its animation rides along
  if (aslots)
    for (const list of ['a', 'b', 'r', 'l'])
      for (const t of T[list]) {
        if (!/^[mrl]:/.test(t.id)) continue;
        const aslot = aslots.get(monsterSlotId(m, t));
        if (!aslot) continue;
        applyMonsterSlot(t, aslot);
        if (aslot.anim) t.anim = aslot.anim;
      }
  for (const t of T.a) strong(m, t);
  for (const t of T.l) castsOwn(t, T);
  for (const t of [...T.a, ...T.b, ...T.r, ...T.l]) inWords(m, t, bon);
  // the opportunity attack is that attack, with everything it does (a grapple, poison), under its own name
  const oa = T.r.find((t) => t.id === OPPORTUNITY.id);
  if (melee && oa) Object.assign(oa, { ...melee, ...OPPORTUNITY, hit: melee.hit, dmg: melee.dmg, parts: melee.parts, rng: reach, r: oa.r });
  return T;
}
