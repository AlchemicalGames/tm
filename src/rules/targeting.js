// TM1.0.2 (items 8, 10, 19, 23): what every spell and ability needs to be used — target or area, area shape and size and
// where it starts, range, how many targets (and whether one creature can take several), duration and concentration,
// casting time, attack roll or save, damage (with its flat bonus), healing, temporary HP, a condition that lands without
// a save, and how it grows with level or slot. Read, in this order, from: the private rules data (the DM's books, loaded
// by the DM’s table from the private maps repo, never shipped with the app), the table's own spell-area presets (by name),
// and the SRD 5.1 text. Pure functions; nothing here blocks anything (rules help, never enforce).
import { parseDamage, mod } from './character.js';
import { diceText } from './blocks/dice.js';

export const DMG_TYPES = 'acid|bludgeoning|cold|fire|force|lightning|necrotic|piercing|poison|psychic|radiant|slashing|thunder';
const TYPE_RE = new RegExp('(' + DMG_TYPES + ')', 'i');
export const COND_WORDS = ['prone', 'grappled', 'restrained', 'poisoned', 'paralyzed', 'stunned', 'frightened', 'charmed', 'blinded', 'deafened', 'incapacitated', 'unconscious', 'petrified', 'invisible'];
const ABIL = { STR: 'str', DEX: 'dex', CON: 'con', INT: 'int', WIS: 'wis', CHA: 'cha', strength: 'str', dexterity: 'dex', constitution: 'con', intelligence: 'int', wisdom: 'wis', charisma: 'cha' };
const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 };

/** Feet from a range text: "Touch" 5, "Self" 0, "60 feet" 60, "1 mile" 5280. */
export function rangeFt(r) {
  const t = String(r || '').toLowerCase();
  if (/touch/.test(t)) return 5;
  if (/^self/.test(t)) return 0;
  const m = /(\d+)\s*(feet|ft|foot)/.exec(t);
  if (m) return +m[1];
  const mi = /(\d+)\s*mile/.exec(t);
  return mi ? +mi[1] * 5280 : 0;
}

// a light the spell sheds is not its area ("sheds bright light in a 20-foot radius")
const noLight = (t) => String(t || '').replace(/(?:sheds?|shed|emits?|giving off|gives off|fills?|creates?)?\s*(?:bright|dim)?\s*light in an? \d+-foot[- ]radius(?: and dim light for an additional \d+ feet)?/gi, ' ').replace(/(?:bright|dim) light (?:in|out to) (?:a|an)? ?\d+-foot[- ]radius/gi, ' ');

/**
 * A spell's area from its text: { sh: sphere|cone|cube|line|cylinder|emanation|square, ft, w, from: 'self' | 'point',
 * wall } or null. TM1.0.2: walls, "within N feet of a point", "to a distance of N feet", "N feet long and N feet wide";
 * a light the spell sheds is ignored.
 */
export function areaOf(spell, selfRange = false) {
  const name = String((spell && spell.n) || '');
  const t = noLight((spell && spell.text) || '');
  const self = selfRange || /^self/i.test(String((spell && spell.range) || ''));
  let m;
  if (/\bwall\b|\bbarrier\b/i.test(name)) {
    const P = /(ten|\w+) (\d+)-foot(?:-by-\d+-foot|-square)? panels/i.exec(t);
    m = /up to (\d+) feet long/i.exec(t) || /(\d+) feet long/i.exec(t);
    const len = P ? (NUM[P[1].toLowerCase()] || 10) * +P[2] : m ? +m[1] : 100;
    const w = /(\d+) feet thick/i.exec(t) || /(\d+) feet wide/i.exec(t);
    return { sh: 'line', ft: Math.min(300, len), w: Math.max(5, Math.min(60, w ? Math.round(+w[1] / 5) * 5 || 5 : 5)), from: 'point', wall: 1 };
  }
  if ((m = /(\d+)-foot-wide, (\d+)-foot-long line/i.exec(t))) return { sh: 'line', ft: +m[2], w: +m[1], from: 'self' };
  if ((m = /(\d+) feet in radius/i.exec(t) || /to a radius of (\d+) feet/i.exec(t))) return { sh: 'cylinder', ft: +m[1], w: 5, from: 'point' };
  if (!/^forcecage$/i.test(name) && (m = /up to (\d+) feet on a side/i.exec(t))) return { sh: 'cube', ft: +m[1], w: 5, from: 'point' };
  m = /(\d+)-foot[- ]radius sphere/i.exec(t) || /sphere with a (\d+)-foot radius/i.exec(t) || /(\d+)-foot[- ]radius/i.exec(t);
  if (m && /cylinder/i.test(t.slice(m.index, m.index + 60))) return { sh: 'cylinder', ft: +m[1], w: 5, from: 'point' };
  if (m && /centered on you|around you|from you|on yourself/i.test(t.slice(Math.max(0, m.index - 80), m.index + 80))) return { sh: 'emanation', ft: +m[1], w: 5, from: 'self' };
  if (m) return { sh: 'sphere', ft: +m[1], w: 5, from: 'point' };
  if ((m = /(\d+)-foot cone/i.exec(t))) return { sh: 'cone', ft: +m[1], w: 5, from: 'self' };
  if ((m = /(\d+)-foot cube/i.exec(t))) return { sh: 'cube', ft: +m[1], w: 5, from: self || /originating from you|cube from you/i.test(t) ? 'self' : 'point' };
  if ((m = /line (\d+) feet long and (\d+) feet wide/i.exec(t) || /(\d+) feet long and (\d+) feet wide/i.exec(t))) return { sh: 'line', ft: +m[1], w: Math.min(60, +m[2]), from: self ? 'self' : 'point' };
  if ((m = /(\d+)-foot square/i.exec(t))) return { sh: 'square', ft: +m[1], w: 5, from: 'point' };
  if ((m = /within (\d+) feet of a point/i.exec(t))) return { sh: 'sphere', ft: +m[1], w: 5, from: 'point' };
  if ((m = /to a distance of (\d+) feet/i.exec(t))) return { sh: 'emanation', ft: +m[1], w: 5, from: 'self' };
  if (self && (m = /each (?:creature|\w+) (?:of your choice )?(?:that you can see )?within (\d+) feet of you/i.exec(t))) return { sh: 'emanation', ft: +m[1], w: 5, from: 'self' };
  // "each creature of your choice that you can hear within range": the range around you
  const rng = rangeFt(spell && spell.range);
  if (rng && (/each (?:hostile )?creature of your choice (?:that you can [\w ]+? )?within range/i.test(t) || /choose any number of creatures you can see within range/i.test(t)) && !/up to \w+ creatures/i.test(t)) return { sh: 'emanation', ft: rng, w: 5, from: 'self' };
  return null;
}

/** An area from the private rules data: "sphere 20", "cone 15 caster", "line 30x5 caster", "emanation 10", "wall 60". */
export function areaFromRow(s) {
  const m = /^(sphere|cone|cube|line|cylinder|emanation|square|wall|pillars)\s+(\d+)(?:x(\d+))?\s*(caster)?/i.exec(String(s || '').trim());
  if (!m) return null;
  const sh = m[1].toLowerCase();
  const ft = +m[2];
  if (sh === 'wall') return { sh: 'line', ft, w: 5, from: 'point', wall: 1 };
  if (sh === 'pillars') return { sh: 'cylinder', ft, w: 5, from: 'point' };
  const from = sh === 'cone' || sh === 'emanation' || m[4] ? 'self' : 'point';
  return { sh, ft, w: m[3] ? +m[3] : 5, from };
}

/** The table's spell-area preset with this name ([name, shape, ft, w, damage type, lasting effect]), or null. */
export function presetOf(name, presets = []) {
  const k = (x) => String(x || '').toLowerCase().replace(/^\w+'s /, ''); // TM1.10.1: "Evard's Black Tentacles" is the SRD's "Black Tentacles"
  const p = (presets || []).find((s) => k(s[0]) === k(name));
  return p ? { sh: p[1], ft: p[2], w: p[3] || 5, dmg: p[4], fx: p[5] || null, from: p[1] === 'cone' || p[1] === 'line' || p[1] === 'emanation' ? 'self' : 'point' } : null;
}

/** "ranged spell attack" / "melee spell attack" in the text → 'r' | 'm' | ''. */
export const attackOf = (text) => (/ranged spell attack/i.test(text || '') ? 'r' : /melee spell attack/i.test(text || '') ? 'm' : '');
/** A save the text asks for → 'dex' … or ''. */
export function saveFromText(text) {
  const m = /(?:must|can|to) (?:succeed on|make) an? (strength|dexterity|constitution|intelligence|wisdom|charisma) saving throw/i.exec(text || '') ||
    /(strength|dexterity|constitution|intelligence|wisdom|charisma) saving throw (?:or|against your spell)/i.exec(text || '');
  return m ? ABIL[m[1].toLowerCase()] : '';
}
/** The main damage in a text: { dice: [sides], bonus, type, n } ("1d4 + 1 force damage" keeps the +1), or null. */
export function damageOf(text) {
  const t = String(text || '').replace(/−/g, '-');
  const m = new RegExp('(\\d+)d(\\d+)(?:\\s*\\+\\s*(\\d+))?\\s+(' + DMG_TYPES + ')\\s+damage', 'i').exec(t);
  if (!m) return null;
  return { n: +m[1], dice: Array(Math.min(40, +m[1])).fill(+m[2]), bonus: +(m[3] || 0), type: m[4].toLowerCase() };
}
/** Healing in a text: { dice, bonus, mod: 1 when the spellcasting modifier adds, flat } or null. */
export function healOf(text) {
  const t = String(text || '');
  let m = /regains? (?:a number of )?hit points equal to (\d+)d(\d+)(\s*\+\s*your spellcasting ability modifier)?/i.exec(t);
  if (m) return { dice: Array(+m[1]).fill(+m[2]), bonus: 0, mod: m[3] ? 1 : 0 };
  m = /regains? (\d+) hit points/i.exec(t) || /restores? (\d+) hit points/i.exec(t);
  if (m) return { dice: [], bonus: +m[1], mod: 0 };
  m = /restore up to (\d+) hit points/i.exec(t);
  if (m) return { dice: [], bonus: +m[1], mod: 0, pool: 1 };
  return null;
}
/** Temporary hit points a text gives: { dice, bonus, mod } or null ("1d4 + 4 temporary hit points"). */
export function tempOf(text) {
  const t = String(text || '');
  let m = /(\d+)d(\d+)(?:\s*\+\s*(\d+))? temporary hit points/i.exec(t);
  if (m) return { dice: Array(+m[1]).fill(+m[2]), bonus: +(m[3] || 0), mod: 0 };
  m = /(\d+) temporary hit points/i.exec(t) || /(\d+) temp HP/i.exec(t);
  if (m) return { dice: [], bonus: +m[1], mod: 0 };
  if (/temporary hit points equal to your spellcasting ability modifier/i.test(t)) return { dice: [], bonus: 0, mod: 1 };
  return null;
}

// conditions a spell gives with no save (the audit's #28)
export const NOSAVE_COND = { invisibility: 'invisible', 'greater invisibility': 'invisible', sleep: 'unconscious', 'color spray': 'blinded', 'power word stun': 'stunned', 'power word kill': 'dead' };
// buffs that change rolls or AC (item 13): the marker they put on the creature
export const BUFFS = { bless: 'blessed', bane: 'baned', "hunter's mark": 'marked', hex: 'hexed', 'shield of faith': 'sfaith', 'mage armor': 'marmor', haste: 'hasted', slow: 'slowed', 'faerie fire': 'outlined', shield: 'shielded', heroism: 'heroic', sanctuary: 'sanct', aid: 'aided', 'protection from evil and good': 'warded', barkskin: 'bark', 'death ward': 'dward', guidance: 'guided', resistance: 'resisted' };
// spells a creature can be the willing target of, or that help it (aim 'ally'); some can target anyone ('any')
const ALLY = /^(beacon of hope|goodberry|jump|longstrider|magic weapon|revivify|raise dead|spare the dying|tongues|aid|heroism|death ward|freedom of movement|protection from energy|protection from poison|warding bond|water breathing|water walk|see invisibility|darkvision|enhance ability|barkskin|stoneskin|resistance|guidance|true seeing|foresight|holy aura|mass healing word|prayer of healing|healing word|cure wounds|lesser restoration|greater restoration|remove curse)$/i;
const POINT = /^(animal messenger|arcane lock|arcane sword|faithful hound|find traps|floating disk|gate|gentle repose|giant insect|guardian of faith|light|message|passwall|rope trick|spiritual weapon|conjure animals|conjure woodland beings|conjure elemental|conjure minor elementals|conjure fey|conjure celestial|unseen servant|secret chest|arcane eye|create food and water|dancing lights|mage hand|knock|mending|magic mouth|alarm|glyph of warding|animate objects|animate dead|create undead|find steed|find familiar|prestidigitation|thaumaturgy)$/i;
const SELF = /^(dimension door|dispel evil and good|flame blade|shillelagh|vampiric touch|teleport|find traps)$/i;
const ANY = /^(enlarge\/reduce|polymorph|true polymorph|levitate|dispel magic|remove curse|greater restoration|lesser restoration|feather fall|fly|invisibility|teleport|dimension door|plane shift|banishment|gaseous form|blink)$/i;

/** Several targets: { n, again: the same creature can be picked more than once } or null. */
export function multiOf(name, text, lvl, charLevel = 1) {
  const n = String(name || '').toLowerCase();
  const t = String(text || '');
  if (n === 'magic missile') return { n: 3, again: 1 };
  if (n === 'scorching ray') return { n: 3, again: 1 };
  if (n === 'eldritch blast') return { n: charLevel >= 17 ? 4 : charLevel >= 11 ? 3 : charLevel >= 5 ? 2 : 1, again: 1 };
  if (n === 'chain lightning') return { n: 4, again: 0 };
  if (n === 'mass healing word' || n === 'prayer of healing' || n === 'mass cure wounds') return { n: 6, again: 0 };
  let m = /up to (\w+) (?:willing |falling |other )?creatures/i.exec(t);
  if (m && NUM[m[1].toLowerCase()]) return { n: NUM[m[1].toLowerCase()], again: 0 };
  m = /(\w+) (?:glowing darts|rays|beams)/i.exec(t);
  if (m && NUM[m[1].toLowerCase()]) return { n: NUM[m[1].toLowerCase()], again: 1 };
  if (/any number of (?:willing )?creatures/i.test(t)) return { n: 12, again: 0 };
  void lvl;
  return null;
}

/** "At Higher Levels": { dice (per slot level above), per: what grows: 'dmg' | 'heal' | 'targets' | 'darts', from } or null. */
export function upcastOf(higher, lvl) {
  const h = String(higher || '');
  if (!h) return null;
  // TM1.0.6 (C11): "the damage … increases by 2d6, and … by 1d6, for each slot level above 6th" (Wall of Ice) counts the first
  let m = /increases? by (\d+)d(\d+)(?:,[^.]*?,)? for (?:each|every) (two )?(?:slot )?levels? (?:above|of higher)/i.exec(h);
  if (m) return { dice: Array(+m[1]).fill(+m[2]), per: /heal|hit points/i.test(h) && !/damage/i.test(h) ? 'heal' : 'dmg', from: lvl, every: m[3] ? 2 : 1 };
  if (/one more (?:dart|ray)|one additional (?:dart|ray)|(?:dart|ray) for each/i.test(h)) return { dice: [], per: 'darts', from: lvl };
  if (/(?:one|an) additional [\w-]+ for each slot level|(?:one|an) additional (?:creature|target)/i.test(h)) return { dice: [], per: 'targets', from: lvl };
  m = /(\d+) additional temporary hit points for each slot level above/i.exec(h); // TM1.0.6 (C11): False Life
  if (m) return { dice: [], add: +m[1], per: 'temp', from: lvl };
  m = /(\d+) for each slot level above/i.exec(h);
  if (m) return { dice: [], add: +m[1], per: /hit points/i.test(h) ? 'hp' : 'dmg', from: lvl };
  // anything else a higher slot changes (duration, size, number of creatures): the DM reads it on the hover card
  return /slot of \d+(?:st|nd|rd|th) level or higher|higher-level spell slot/i.test(h) ? { dice: [], per: 'other', from: lvl, text: h.slice(0, 200) } : null;
}
/** Cantrip damage dice multiplier at a character level (2014: ×2 at 5th, ×3 at 11th, ×4 at 17th). */
export const cantripTier = (level) => (level >= 17 ? 4 : level >= 11 ? 3 : level >= 5 ? 2 : 1);

/** How to aim from the text: 'area' | '' (self) | 'ally' | 'any' | 'point' | 'foe'. */
export function aimFromText(name, text, range, area, heal) {
  const n = String(name || '').toLowerCase();
  const t = String(text || '');
  if (area) return 'area';
  if (SELF.test(n) && !/^find traps$/i.test(n)) return '';
  if (/^self/i.test(range || '')) return '';
  if (ALLY.test(n)) return 'ally';
  if (POINT.test(n)) return 'point';
  if (heal || BUFFS[n] && !['bane', "hunter's mark", 'hex', 'slow', 'faerie fire'].includes(n)) return 'ally';
  if (ANY.test(n)) return 'any';
  if (/willing creature|a creature you touch (?:gains|has|can|regains|is)|(?:creature|target) (?:you touch )?(?:gains?|has) (?:a \+|advantage|resistance|temporary hit points)|bonus to (?:its )?ac|can'?t be reduced|immune to|ends? (?:one|the) (?:disease|condition|curse)/i.test(t) && !saveFromText(t)) return 'ally';
  if (/(?:appears?|summon|conjure|create|you choose) (?:in|at) (?:an )?unoccupied space|a point (?:you choose )?within range|an object|a door|a lock|you create|you summon|spectral|floating/i.test(t) && !attackOf(t) && !saveFromText(t) && !damageOf(t)) return 'point';
  return 'foe';
}
/** How to aim from a rules row's target: 'one' | 'ally' | 'allies:3' | 'several:5' | 'area' | 'aura' | 'self' | 'point' | 'summon' | 'weapon'. */
export function aimFromRow(target, effect) {
  const t = String(target || '');
  if (t === 'area' || t === 'aura') return 'area';
  if (t === 'self' || t === 'weapon' || t === '-' || t === 'varies') return '';
  if (t === 'point' || t === 'summon') return 'point';
  if (/^ally|^allies/.test(t) || /^heals?\b/i.test(effect || '')) return 'ally';
  return 'foe';
}

/**
 * The targeting details of a spell (item 10): every field the Action bar's hover card shows and its click follows.
 * `sheet` is the row from the character's sheet ({ n, lvl, time, range, dur, save, notes }), `srd` the SRD spell (or
 * null), `row` the private rules row (or null), `presets` the table's spell-area presets, `c` the character.
 */
export function spellInfo(sheet, srd, row, presets = [], c = null) {
  const name = String((sheet && sheet.n) || (srd && srd.n) || (row && row.n) || '');
  const text = String((srd && srd.text) || '');
  const lvl = +((sheet && sheet.lvl) ?? (srd && srd.lvl) ?? (row && row.lvl) ?? 0) || 0;
  const range = (srd && srd.range) || (row && row.range) || (sheet && sheet.range) || '';
  const time = (srd && srd.time) || (row && row.time) || (sheet && sheet.time) || '';
  const dur = (srd && srd.dur) || (row && row.dur) || (sheet && sheet.dur) || '';
  const conc = !!((srd && srd.conc) || (row && row.conc) || /concentration/i.test(dur));
  const charLevel = (c && c.lvl) || 1;
  const pre = presetOf(name, presets);
  const n0 = name.toLowerCase();
  const srdArea = srd ? areaOf(srd) : null;
  let area = null;
  if (row && row.area) area = areaFromRow(row.area);
  if (!area && pre && !POINT.test(n0)) area = srdArea && srdArea.wall ? srdArea : { sh: pre.sh, ft: pre.ft, w: pre.w, from: srdArea && srdArea.sh === pre.sh ? srdArea.from : pre.from };
  if (!area && srdArea && !POINT.test(n0) && n0 !== 'teleport' && n0 !== 'find traps') area = srdArea;
  const sheetSave = ABIL[(/^(STR|DEX|CON|INT|WIS|CHA)/i.exec(String((sheet && sheet.save) || '')) || [''])[0].toUpperCase()] || '';
  const rowRoll = String((row && row.roll) || '');
  let save = (srd && srd.save ? ABIL[srd.save] || ABIL[String(srd.save).toUpperCase()] : '') || saveFromText(text) || (/^save:/i.test(rowRoll) ? ABIL[rowRoll.slice(5, 8).toUpperCase()] : '') || sheetSave;
  let atk = (srd && srd.atk ? (/ranged/i.test(srd.atk) ? 'r' : /melee/i.test(srd.atk) ? 'm' : 'r') : '') || attackOf(text) ||
    (/^atk:r/.test(rowRoll) ? 'r' : /^atk:m/.test(rowRoll) ? 'm' : /^atk/.test(rowRoll) ? 'r' : '') ||
    (/^[+-]?\d+$/.test(String((sheet && sheet.save) || '').trim()) ? 'r' : '');
  const effect = String((row && row.effect) || '');
  let dmg = damageOf(text) || (row ? damageFromRow(effect) : null);
  let heal = healOf(text) || (row && /^heals?\s/i.test(effect) ? healFromRow(effect) : null);
  const temp = tempOf(text) || (row ? tempOf(effect) : null);
  const n = name.toLowerCase();
  // hand-checked spells whose wording a reader gets wrong
  if (n === 'magic missile') { atk = ''; save = ''; dmg = { n: 1, dice: [4], bonus: 1, type: 'force' }; }
  if (n === 'heal') heal = { dice: [], bonus: 70, mod: 0 };
  if (n === 'mass heal') heal = { dice: [], bonus: 700, mod: 0, pool: 1 };
  if (n === 'regenerate') heal = { dice: [8, 8, 8, 8], bonus: 15, mod: 0 };
  if (n === 'aid') heal = null;
  if (n === 'vampiric touch') atk = 'm';
  if (n === 'spiritual weapon') { atk = 'm'; dmg = { n: 1, dice: [8], bonus: 0, type: 'force' }; } // TM1.0.5: + the spellcasting modifier on the bar
  if (n === 'hunter\'s mark' || n === 'hex' || n === 'divine favor' || n === 'branding smite') dmg = null;
  if (row && row.target === 'weapon') dmg = null; // a smite adds to the next hit (item 19 step 5)
  let aim = row && !srd ? aimFromRow(row.target, effect) : aimFromText(name, text, range, area, heal);
  if (area && aim !== 'area' && !(row && row.target === 'weapon')) aim = 'area';
  // a self-range spell with an attack (Booming Blade, Green-Flame Blade: "Self (5-foot radius)") still hits a creature next to you
  if (!area && aim === '' && /^self\s*\(/i.test(range) && (atk || (save && dmg)) && !(row && row.target === 'weapon')) aim = 'foe';
  // a smite or "your next hit" spell: armed now, its dice go on the next weapon hit (item 19 step 5)
  const smite = (row && row.target === 'weapon') || n === 'branding smite' ? weaponRider(n, text, effect) : null;
  // "+1d6 necrotic on your hits" while it lasts (Hex, Spirit Shroud, Crusader's Mantle, Elemental Weapon…): added to the caster's hits
  const onHit = /on (?:your|allies'|their)? ?(?:weapon )?hits|next melee hit|once a turn|on hits/i.test(effect) && dmg ? { dice: dmg.dice, type: dmg.type } : n === 'hex' || n === "hunter's mark" ? { dice: [6], type: n === 'hex' ? 'necrotic' : '' } : n === 'divine favor' ? { dice: [4], type: 'radiant' } : null;
  if (onHit && row) dmg = null;
  if (aim === 'area' && heal && !area) aim = 'ally';
  const multi = area ? null : row && /^(allies|several):(\d+)/.exec(row.target || '') ? { n: +/:(\d+)/.exec(row.target)[1], again: 0 } : multiOf(name, text, lvl, charLevel);
  const cond = (n === 'hold monster' ? 'paralyzed' : '') || NOSAVE_COND[n] || (save ? condAfter(text, save) || condFromRow(effect) : '');
  const rng = rangeFt(range) || (/^self/i.test(range) ? 0 : 5);
  const up = srd ? upcastOf(srd.higher, lvl) : row && row.scale === 'u' ? { dice: dmg ? dmg.dice.slice(0, 1) : heal ? heal.dice.slice(0, 1) : [], per: heal ? 'heal' : dmg ? 'dmg' : 'targets', from: lvl, guess: 1 } : null;
  const scale = lvl === 0 && (dmg || n === 'eldritch blast') && (/increases by|when you reach 5th level|more than one beam/i.test(text) || (row && row.scale === 'c') || n === 'eldritch blast') ? 'c' : '';
  return {
    n: name, lvl, time, range, dur, conc, rng, aim, area, multi, save, atk, dmg, heal, temp, cond, up, scale, smite, onHit,
    half: /half as much damage|half damage on a success|half on a success/i.test(text + ' ' + effect + ' ' + ((row && row.does) || '')),
    buff: BUFFS[n] || '', fx: pre ? pre.fx : null, from: srd ? 'srd' : row ? 'book' : 'sheet', book: row ? row.book : srd ? 'SRD' : '',
    does: row ? row.does || '' : '',
  };
}
function weaponRider(n, text, effect) {
  if (n === 'branding smite') return { dice: [6, 6], type: 'radiant', save: '', cond: '' };
  const m = new RegExp('\\+?(\\d+)d(\\d+)\\s*(' + DMG_TYPES + ')?', 'i').exec(effect || text || '');
  return m ? { dice: Array(+m[1]).fill(+m[2]), type: (m[3] || '').toLowerCase(), save: '', cond: condFromRow(effect) } : { dice: [], type: '', save: '', cond: condFromRow(effect) };
}
function damageFromRow(effect) {
  const m = new RegExp('\\+?(\\d+)d(\\d+)(?:\\s*\\+\\s*(\\d+))?\\s*\\(?(' + DMG_TYPES + ')?', 'i').exec(String(effect || '').trim());
  if (!m) return null;
  const type = (m[4] || (TYPE_RE.exec(effect) || [''])[0] || '').toLowerCase();
  return { n: +m[1], dice: Array(Math.min(40, +m[1])).fill(+m[2]), bonus: +(m[3] || 0), type };
}
function healFromRow(effect) {
  const m = /heals?\s+(\d+)d(\d+)(?:\s*\+\s*(\d+))?/i.exec(effect);
  return m ? { dice: Array(+m[1]).fill(+m[2]), bonus: +(m[3] || 0), mod: /mod/i.test(effect) ? 1 : 0 } : /heals? to full/i.test(effect) ? { dice: [], bonus: 999, mod: 0 } : null;
}
function condAfter(text, save) {
  const m = new RegExp('(strength|dexterity|constitution|intelligence|wisdom|charisma) saving throw', 'i').exec(text);
  if (!m || !save) return '';
  const after = text.slice(m.index, m.index + 260);
  if (/damage/i.test(after) && !/or be|is (knocked|pushed)|becomes?|is (\w+ed)\b/i.test(after)) return '';
  return COND_WORDS.find((w) => new RegExp('\\b' + w + '\\b', 'i').test(after)) || '';
}
const condFromRow = (effect) => COND_WORDS.find((w) => new RegExp('\\b' + w + '\\b', 'i').test(effect || '')) || '';

/** A spell's damage as words: "2d8 bludgeoning + 4d6 cold" (every part, TM1.10.1). */
export const dmgSay = (d) => [d, ...(d.more || [])].map((p) => `${diceText(p.dice).replace(/\+/g, ' + ')}${p.bonus ? ` + ${p.bonus}` : ''}${p.mod ? ' + mod' : ''} ${p.type}${p.by ? ' (more at higher levels)' : ''}`).join(' + ');
/** The step a level has reached in "1@3,2@5,3@7" (1 when there are no steps). */
export function stepAt(steps, level) {
  let n = 1;
  for (const [, k, at] of String(steps || '').matchAll(/(\d+)@(\d+)/g)) if ((level || 1) >= +at) n = +k;
  return n;
}
/** How far a spell's area reaches cast at `slot` (Fog Cloud: 20 ft more a level). */
export const areaAt = (info, slot) => (info.area ? info.area.ft + ((info.up && info.up.area) || 0) * Math.max(0, (slot || info.lvl) - info.lvl) : 0);
/** The dice a spell rolls for damage cast at `slot` by a character of `level`: { dice, bonus, type, darts }. */
export function scaledDamage(info, slot, level) {
  if (!info.dmg) return null;
  const on = info.dmg.more && info.upOn > 0 ? info.upOn - 1 : -1; // the extra dice are another of its types (Flame Strike's radiant)
  let dice = info.dmg.dice.slice();
  let darts = info.multi && info.multi.again ? info.multi.n : 1;
  if (info.scale === 'c' && info.n.toLowerCase() !== 'eldritch blast') dice = Array(cantripTier(level)).fill(0).flatMap(() => info.dmg.dice);
  if (info.dmg.by) dice = Array(stepAt(info.dmg.by, level)).fill(info.dmg.dice).flat();
  const above = Math.max(0, (slot || info.lvl) - info.lvl);
  if (on < 0) dice = dice.concat(upDice(info, slot));
  if (info.up && info.up.per === 'darts') darts += above;
  const bonus = info.dmg.bonus + (info.up && info.up.per === 'dmg' && info.up.add ? info.up.add * above : 0);
  // a second damage type (Flame Strike's radiant) is its own part; the upcast goes on the first unless the caster picks the other
  const parts = info.dmg.more && [{ dice, bonus, type: info.dmg.type }, ...info.dmg.more.map((p, i) => (i === on ? { ...p, dice: p.dice.concat(upDice(info, slot)) } : p))];
  const all = parts || [{ dice, bonus }];
  return { dice: all.flatMap((p) => p.dice).slice(0, 40), bonus: all.reduce((n, p) => n + p.bonus, 0), type: info.dmg.type, darts, ...(parts && { parts }) };
}
/** The healing a spell rolls at `slot`: { dice, bonus } (the spellcasting modifier added when the spell says so). */
export function scaledHeal(info, slot, c) {
  if (!info.heal) return null;
  let dice = info.heal.dice.slice();
  const above = Math.max(0, (slot || info.lvl) - info.lvl);
  const u = info.up && info.up.per === 'heal' ? info.up : null;
  if (u && u.dice.length) for (let i = 0; i < above; i++) dice = dice.concat(u.dice);
  const sc = c && c.sc;
  const m = info.heal.mod && c && c.ab ? mod(c.ab[(sc && sc.ab ? sc.ab : 'wis').toLowerCase()] || 10) : 0;
  return { dice: dice.slice(0, 40), bonus: info.heal.bonus + m + (u ? (u.add || 0) * above : 0), pool: !!info.heal.pool }; // TM1.10.1 (S10): Heal's +10
}
/** TM1.10.1 (S10): the extra damage dice cast at `slot` ("for every two slot levels" adds once per two). */
export function upDice(info, slot) {
  const u = info.up;
  const n = u && u.per === 'dmg' && u.dice && u.dice.length ? Math.floor(Math.max(0, (slot || info.lvl) - info.lvl) / (u.every || 1)) : 0;
  return Array(n).fill(u && u.dice).flat();
}
/** A smite spell's dice at `slot` (Branding Smite +1d6 a level), with its own damage type. */
export const scaledSmite = (info, slot) => ({ ...info.smite, dice: info.smite.dice.concat(upDice(info, slot)) });
/** How many targets at `slot` (more creatures or darts when cast higher). */
export function targetsAt(info, slot) {
  const base = info.multi ? info.multi.n : 1;
  const above = Math.max(0, (slot || info.lvl) - info.lvl);
  return info.up && (info.up.per === 'targets' || info.up.per === 'darts') ? base + above : base;
}

/** The fields every Action bar slot must have (item 10's test): a list of what's missing (empty = complete). */
export function missingFields(aslot) {
  const out = [];
  if (!aslot) return ['aslot'];
  if (!['a', 'b', 'r', 't', undefined].includes(aslot.tab)) out.push('tab');
  if (aslot.k === 'spell') {
    if (aslot.aim === undefined) out.push('aim');
    if (aslot.aim === 'area' && !(aslot.area && aslot.area.sh && aslot.area.ft)) out.push('area');
    if (aslot.aim && aslot.aim !== 'area' && !(aslot.rng >= 0)) out.push('range');
    if (aslot.conc === undefined) out.push('concentration');
    if (!aslot.info || aslot.info.dur === undefined) out.push('duration');
    if (!aslot.info || !('save' in aslot.info) || !('atk' in aslot.info)) out.push('roll');
  }
  return out;
}
/** One line for the hover card: "Self (15-ft cone) · DEX save · 3d6 thunder · concentration, 1 minute". */
export function detailRows(info) {
  if (!info) return [];
  const A = info.area;
  const many = info.multi && info.multi.n > 1;
  const where = info.aim === 'area' && A ? `${A.ft}-ft ${A.wall ? 'wall' : A.sh}${info.up && info.up.area ? ` (+${info.up.area} ft a slot level)` : ''}${A.from === 'self' ? ' from you' : ''}${info.rng ? ` · range ${info.rng} ft` : ''}`
    : info.aim === '' ? 'Self' : info.aim === 'point' ? `A point within ${info.rng} ft` : `${many ? `Up to ${info.multi.n}${info.multi.again ? ' (same one again allowed)' : ''}` : 'One'} ${(many ? ['allies', 'creatures', 'enemies'] : ['ally', 'creature', 'enemy'])[info.aim === 'ally' ? 0 : info.aim === 'any' ? 1 : 2]} within ${info.rng} ft`;
  const roll = info.atk === 'w' ? 'Your melee weapon’s attack' : info.atk ? `${info.atk === 'm' ? 'Melee' : 'Ranged'} spell attack` : info.save ? `${info.save.toUpperCase()} save${info.sure && info.dmg ? ' (the damage lands either way)' : info.half ? ' (half on a success)' : ''}` : info.dmg ? 'Hits automatically' : 'No roll';
  const wpn = info.again && info.again.wpn;
  const eff = [info.dmg ? dmgSay(info.dmg).trim() : '', wpn ? `a weapon: ${wpn.dice} ${wpn.type}${wpn.props ? ` (${wpn.props})` : ''}` : '',
    info.heal ? `heals ${info.heal.dice.length ? `${info.heal.dice.length}d${info.heal.dice[0]}` : ''}${info.heal.bonus ? (info.heal.dice.length ? ' + ' : '') + info.heal.bonus : ''}${info.heal.mod ? ' + mod' : ''}` : '',
    info.temp ? 'temporary HP' : '', info.cond ? [info.cond, ...(info.also || [])].join(' and ') : ''].filter(Boolean).join(', ');
  return [['Target', where], ['Roll', roll], ...(eff ? [['Effect', eff]] : []), ['Time', String(info.time || '—')], ['Lasts', `${info.dur || 'Instantaneous'}${info.conc ? ' (concentration)' : ''}`]];
}
export { parseDamage };
