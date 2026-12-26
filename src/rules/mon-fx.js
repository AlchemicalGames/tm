// The save, hit and rider text in SRD monster actions, read into effect blocks (moved out of actions.js so
// a joined player never downloads it: only monsters.js uses it). D&D 5E 2014, SRD 5.1.
import { parseDamage } from './character.js';

const ABIL = { STR: 'str', DEX: 'dex', CON: 'con', INT: 'int', WIS: 'wis', CHA: 'cha', strength: 'str', dexterity: 'dex', constitution: 'con', intelligence: 'int', wisdom: 'wis', charisma: 'cha' };
const COND_WORDS = ['prone', 'grappled', 'restrained', 'poisoned', 'paralyzed', 'stunned', 'frightened', 'charmed', 'blinded', 'deafened', 'incapacitated', 'unconscious', 'petrified'];
/** Is a creature one of these kinds ("elf or undead", "demon")? By its name and type; a half-elf is no elf. @param {string} words @param {{ n?: string, t?: string } | null | undefined} who */
export function isKind(words, who) {
  const is = `${(who && who.n) || ''} ${(who && who.t) || ''}`.toLowerCase();
  return String(words).toLowerCase().split(/ or | and |, |;/).map((w) => w.trim().replace(/^an? /, '')).some((w) => w && new RegExp(`(?<!half[- ])\\b${w}s?\\b`).test(is));
}
/** The first condition a text names ("asleep" is unconscious), leaving out what it says something is immune to. */
function firstCond(text) {
  const t = text.replace(/(?:immune to|against)(?: being)?(?: magically)? \w+/gi, (x) => ' '.repeat(x.length)).replace(/\basleep\b/i, 'unconscious');
  const at = COND_WORDS.map((w) => [t.search(new RegExp('\\b' + w + '\\b', 'i')), w]).filter(([i]) => i >= 0).sort((a, b) => a[0] - b[0]);
  return at.length ? at[0][1] : '';
}
/** Conditions that come with the first one: "poisoned…, and paralyzed while poisoned", "While frightened this way, the target is stunned". */
function withCond(text, cond) {
  const C = COND_WORDS.join('|');
  text = text.split(/(?<=\.)\s+/).filter((s) => !/by 5 or more/i.test(s)).join(' '); // (only a bad failure: worseOf)
  const out = [];
  for (const re of [new RegExp(`\\b(?:and|is) (${C}) while ${cond}`, 'gi'), new RegExp(`while ${cond}(?: in this way| this way| by [\\w ]+?)?, (?:the|a) (?:\\w+ )?(?:target|creature) is (?:also )?(${C})`, 'gi')])
    for (const m of text.matchAll(re)) out.push(m[1].toLowerCase());
  return [...new Set(out)].filter((c) => c !== cond);
}
/** What lasts as long as a grapple: the conditions named with "until the grapple ends". */
function heldConds(text) {
  const s = text.split(/(?<=\.)\s+/).filter((x) => /until (?:the|this) grapple ends/i.test(x)).join(' ');
  return COND_WORDS.filter((w) => w !== 'grappled' && new RegExp('\\b' + w + '\\b', 'i').test(s));
}
/** What only a save failed by 5 or more does, as a `worse` block, or null: a condition with the first one ("also paralyzed while
 *  poisoned"), or in its place ("instantly petrified"). What the table has no block for is said to the DM. */
function worseOf(text, cond) {
  const m = BAD.exec(text);
  if (!m) return null;
  const s = m[0].trim();
  const t = s.replace(/\basleep\b/i, 'unconscious').replace(/while \w+/gi, '');
  const instead = /\binst(?:antly|ead)\b/i.test(s);
  const c = COND_WORDS.filter((w) => (instead || w !== cond) && new RegExp('\\b' + w + '\\b', 'i').test(t));
  const wakes = /takes damage/i.test(s);
  return { b: 'worse', with: c.length ? c.map((w) => ({ b: 'condition', cond: w, ...(wakes ? { wakes: true } : {}) })) : [{ b: 'note', say: s }], ...(instead && c.length ? { instead: true } : {}) };
}
const BAD = /[^.;]*\bby 5 or more\b[^.]*/i;
/** A text with what only a bad failure does blanked out (the same length). */
const sansBad = (text) => text.replace(new RegExp(BAD, 'gi'), (x) => ' '.repeat(x.length));
/** The save made again to shake it off: { when }, once with what a second failure brings ({ n: 1, then }), or null. */
function repeatIn(text) {
  if (/end of its next turn/i.test(text)) {
    const x = /\b(?:becoming|becomes|is|be|then) (petrified|unconscious|paralyzed)\b[^.]*\bfail/i.exec(text) || /\bon a fail(?:ure|ed save),? [^.]*?\b(petrified|unconscious|paralyzed)\b/i.exec(text);
    if (x) return { when: 'end', n: 1, then: x[1].toLowerCase(), ...(new RegExp(x[1] + ' for 24 hours', 'i').test(text) ? { tdur: 86400 } : {}) };
  }
  if (!/\brepeat(?:s|ing)?\b(?: (?:the|its))? sav/i.test(text)) return null;
  if (/repeat(?:s|ing)?\b(?: (?:the|its))? sav[^.]*\bstart of each of its turns/i.test(text)) return { when: 'start' };
  if (/each of its turns|each turn/i.test(text)) return { when: 'end' };
  return /\b(?:damage|harm)[^.]*\brepeat|\brepeat[^.]*\b(?:damage|harm)/i.test(text) ? { when: 'dmg' } : null; // (after a day, once: the DM's)
}
/** A save in an attack or feature's text ("must succeed on a DC 11 Strength saving throw or be knocked prone") →
 *  { dc, a: 'str', cond: 'prone' | '', dmg: [{ dice, bonus, type }] (damage on a failed save), half }, or null.
 *  `held`: conditions that end with the grapple whose escape DC is `esc`. */
export function saveRider(text) {
  const t = String(text || '').replace(/−/g, '-');
  const m = /DC\s*(\d+)\s+(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma)\s+sav(?:ing throw|e\b)/i.exec(t);
  if (!m) return null;
  const after = t.slice(m.index + m[0].length, m.index + m[0].length + 220);
  if (/regurgitate|spit out/i.test(after)) return null; // the swallower's own save, not the bite's
  const rest = t.slice(m.index + m[0].length, m.index + m[0].length + 500);
  const not = /target is a creature other than an? ([\w ,]+?), it must/i.exec(t.slice(0, m.index)); // a ghoul's claws and an elf
  const cond = /\bswallowed\b/i.test(after) && /restrained/i.test(after) ? 'restrained' : firstCond(sansBad(rest).slice(0, 220));
  const dmg = [];
  // damage that comes later (once swallowed, at the start of each turn, every 10 minutes) isn't the save's
  const now = after.split(/swallowed|at the start of each|every \d+ (?:minutes|hours)|while (?:poisoned|swallowed)/i)[0];
  for (const d of now.matchAll(/(\d+)\s*\(([^)]*d[^)]*)\)\s*([a-z]+)?\s*damage/gi)) if (!/^ at the (?:start|end) of each/i.test(after.slice(d.index + d[0].length))) dmg.push({ ...parseDamage(d[2]), type: (d[3] || '').toLowerCase() });
  const dur = /for 1 minute/i.test(after) ? 60 : /for 1 hour/i.test(after) ? 3600 : /until the end of/i.test(after) ? 6 : /for 1 day/i.test(after) ? 86400 : /for 10 minutes/i.test(after) ? 600 : FOE_TURN.test(after) ? 6 : 0;
  const own = dur === 6 && /until the (end|start) of (?:its|the (?:creature|target)['’]s) next turn/i.exec(after);
  const till = own ? `${own[1].toLowerCase()} of its next turn` : dur === 6 && FOE_TURN.test(after) ? 'start of your next turn' : ''; // its own turn, or the monster's
  // a condition that only comes with 0 hit points (the giant spider's poison: stable, poisoned, paralyzed)
  const at0 = /reduces the target to 0 hit points/i.test(after) ? cond : '';
  const fx = fxIn(rest, t);
  if (/^[^.]*\bor drops? to 0 hit points/i.test(rest)) fx.push({ b: 'kill', zero: true });
  if (/^[^.]*speed (?:is )?halved, no reactions/i.test(rest)) fx.push({ b: 'buff', look: 'sluggish' });
  // "the mist regains that many hit points": by the damage the hit did
  const drain = fx.some((b) => b.dealt) && /\bregains (?:that many|hit points equal)/i.test(rest);
  // what only a bad failure does, or a failure the table has no block for: said to the DM
  const bad = worseOf(rest, cond);
  if (bad) fx.push(bad);
  const or = !cond && !dmg.length && !fx.length && /^[^.]*?\bor,? (.+?)(?:\.(?:\s|$)|$)/i.exec(rest);
  if (or) fx.push({ b: 'note', say: or[1].trim() });
  // what the grapple brings with it, or what lasts as long as the grapple the hit began
  const g = /escape DC (\d+)/i.exec(t);
  const held = !g ? [] : cond === 'grappled' ? ['grappled', ...heldConds(rest)] : cond && new RegExp(cond + ' until (?:the|this) grapple ends', 'i').test(after) ? [cond] : [];
  const more = [...new Set([...(/\bswallowed\b/i.test(after) && cond !== 'blinded' && /blinded/i.test(after) ? ['blinded'] : []), ...held.filter((c) => c !== cond), ...(cond && !at0 ? withCond(rest, cond) : [])])];
  const also = more.length ? { also: more } : {};
  const rep = (cond && !at0) || fx.some((b) => b.b === 'buff') ? repeatIn(rest) : null;
  return { dc: +m[1], a: ABIL[m[2].toLowerCase()], ...(not ? { not: not[1].replace(/ or an? /, ' or ').toLowerCase() } : {}), cond: at0 ? '' : cond, ...also, dmg, half: /half as much/i.test(after), dur, ...(till ? { ctill: till } : {}), ...(at0 ? { at0 } : {}), ...(fx.length ? { fx } : {}), ...(held.length ? { esc: +g[1], held } : {}), ...(rep ? { rep } : {}), ...(drain ? { drain: { type: '', half: false } } : {}), ...(cond === 'unconscious' && !at0 && /\b(?:damage|harm)[^.]*\bwakes\b/i.test(rest) ? { wakes: 1 } : {}) };
}
// "until the troll's next turn": the monster's own turn starting ends it
const FOE_TURN = /until (?:the start of )?the (?!target|creature|end of|start of)(?:(?!until)[\w' -])+?['’]s next turn/i;
/**
 * A list of numbered rays, one of them rolled for each ("It shoots three random eye rays (d10…): 1 Charm: DC 16 Wisdom save or…"):
 * { rays: how many, picks: [{ n, rider }] }, or null. What the table can't do with a ray stays a note in its rider.
 */
export function raysIn(text) {
  const t = String(text || '');
  const many = /shoots (one|two|three) random/i.exec(t);
  if (!many) return null;
  const picks = [];
  for (const m of t.matchAll(/(?:^|\s)(\d+) ([A-Z][a-z]+): (.+?)(?=\s\d+ [A-Z][a-z]+: |$)/g)) {
    const r = saveRider(m[3]);
    if (!r) return null;
    const plain = m[3].replace(/\s*\(repeat save each turn\)/i, '').replace(/\.$/, '');
    const said = plain.replace(/, then petrified if it fails again[^.]*/i, '').replace(/; damage or a shake wakes it/i, '').replace(/ \(not constructs or undead\)/i, '');
    const all = (r.cond || r.dmg.length || r.fx) && !/\b(?:then|moved|turns to dust|dies|harmed|wakes)\b/i.test(said);
    picks.push({ n: m[2], rider: all ? r : { ...r, fx: [{ b: 'note', say: plain.replace(/^(?:the target must )?(?:make a )?DC \d+ \w+ sav(?:e|ing throw)(?: or|,)?\s*/i, '') }] } });
  }
  return picks.length > 1 ? { rays: { one: 1, two: 2, three: 3 }[many[1].toLowerCase()], picks } : null;
}
const DTYPES = ['acid', 'bludgeoning', 'cold', 'fire', 'force', 'lightning', 'necrotic', 'piercing', 'poison', 'psychic', 'radiant', 'slashing', 'thunder'];
const dmgOf = (s) => {
  const m = /^(\d+d\d+)(?:\s*([+-])\s*(\d+))?$/.exec(String(s).trim());
  return m ? { dice: m[1], bonus: m[3] ? (m[2] === '-' ? -1 : 1) * +m[3] : 0 } : { dice: '', bonus: +s || 0 };
};
/**
 * What a monster's hit or failed save does in its text besides damage and the save's condition, as
 * effect blocks: damage each turn, no healing, a lower hit point maximum, swallowing, a pull, lycanthropy, a kill.
 * `whole`: all of the action's text, for what is said after the save.
 */
export function fxIn(text, whole = text) {
  const t = String(text || '').replace(/−/g, '-');
  const out = [];
  for (const m of t.matchAll(/(\d+)\s*\(([^)]*)\)\s*(\w+) damage at the (start|end) of each of (its|the [\w ]+?'s) turns/gi)) {
    const before = t.slice(Math.max(0, m.index - 260), m.index);
    const after = t.slice(m.index + m[0].length);
    const tie = /swallowed/i.test(before) ? 'swallowed' : /until (?:the|this) grapple ends/i.test(before) || /^[^.]*until (?:the|this) grapple ends/i.test(after) ? 'grappled' : /while poisoned/i.test(before) ? 'poisoned' : '';
    const own = m[5].toLowerCase() === 'its';
    out.push({ b: 'ongoing', ...dmgOf(m[2]), type: m[3].toLowerCase(), when: own ? (m[4] === 'end' ? 'end of its turn' : 'start of its turn') : "start of the attacker's turn", ...(tie ? { while: tie } : {}), ...(/douse/i.test(before) ? { ends: 'an action douses the fire' } : {}) });
  }
  if (/can['’]t regain hit points/i.test(t)) out.push({ b: 'noHeal' });
  if (/hit point maximum (?:is reduced|drops)/i.test(t)) {
    const by = /hit point maximum (?:is reduced|drops) by (?:an amount equal to )?the (?:(\w+) )?damage/i.exec(t);
    const n = /hit point maximum (?:is reduced|drops) by \d+ \((\d+d\d+)\)/i.exec(t);
    out.push({ b: 'maxHP', ...(by ? { dealt: true, ...(DTYPES.includes(String(by[1]).toLowerCase()) ? { type: by[1].toLowerCase() } : {}) } : n ? { dice: n[1] } : {}), until: /long rest/i.test(t) ? 'a long rest' : '' });
  }
  if (/\bswallowed\b/i.test(t)) {
    const n = /takes (\d+) (?:or more damage|damage or more) (?:on|in) (?:a single|one) turn from (?:a creature )?inside/i.exec(whole);
    const dc = n && /DC (\d+) Constitution/i.exec(whole.slice(n.index));
    const ft = n && /within (\d+) (?:feet|ft)/i.exec(whole.slice(n.index));
    out.push({ b: 'remove', how: 'swallowed', ...(n && dc ? { n: +n[1], dc: +dc[1], ft: ft ? +ft[1] : 5 } : {}) });
  }
  const pull = /pulled (?:up to )?(\d+) (?:feet|ft\.?) (?:straight )?toward/i.exec(t);
  if (pull) out.push({ b: 'forcedMove', ft: +pull[1], dir: 'toward' });
  if (/lycanthropy/i.test(t)) out.push({ b: 'note', say: 'cursed with lycanthropy (a humanoid only)' });
  const kill = /(\d+) hit points or fewer/i.exec(t);
  if (kill && /\bdie\b/i.test(t)) out.push({ b: 'kill', below: +kill[1] });
  return out;
}
/** What a monster's hit does besides damage: grappled with its escape DC, restrained by it or a web… */
export function hitFx(text) {
  const t = String(text || '').replace(/−/g, '-');
  const from = Math.max(0, t.search(/Hit:/i));
  const save = t.search(/saving throw/i);
  // up to the save's own sentence; "is grappled (escape DC 15) and must succeed on…" still grapples with no save
  const held = save > from && /grappled \(escape DC \d+\) and must\b/i.exec(t.slice(from, save));
  const h = t.slice(from, held ? from + held.index + held[0].length : save > from ? Math.max(from, t.lastIndexOf('.', save) + 1) : undefined);
  const out = [];
  const g = /grappled \(escape DC (\d+)\)/i.exec(h);
  if (g) {
    out.push({ b: 'condition', cond: 'grappled', escape: +g[1] });
    if (/restrained/i.test(h.slice(g.index, g.index + 220))) out.push({ b: 'condition', cond: 'restrained', escape: +g[1] });
  } else if (/restrained by (?:webbing|the web)|target is restrained\b/i.test(h)) {
    const dc = /DC (\d+) Strength(?: \(Athletics\))? check/i.exec(h);
    out.push({ b: 'condition', cond: 'restrained', ...(dc ? { escape: +dc[1] } : {}) });
  }
  const on = new RegExp(`target is (${COND_WORDS.filter((w) => !['grappled', 'restrained'].includes(w)).join('|')}) (?:until|for)\\b`, 'i').exec(h);
  if (on) out.push({ b: 'condition', cond: on[1].toLowerCase(), ...(FOE_TURN.test(h) ? { dur: 6, till: 'start of your next turn' } : /for 1 minute/i.test(h) ? { dur: 60 } : /until the end of/i.test(h) ? { dur: 6 } : {}) });
  if (/\bswallowed\b/i.test(h)) {
    // swallowing only what it already holds (the kraken's bite): the DM's call, as a note
    if (/grappled by/i.test(h)) return [...out, { b: 'note', say: 'swallowed if it was holding the target: blinded, restrained, total cover, its acid each turn' }];
    out.push({ b: 'condition', cond: 'blinded' }, { b: 'condition', cond: 'restrained' });
  }
  return [...out, ...fxIn(h, t)];
}
