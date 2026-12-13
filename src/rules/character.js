// Player characters (TM0.9): one shape for a character, however it arrived (a D&D Beyond PDF, the in-app sheet, or a
// file saved from the app), and the rules a character sheet needs: modifiers, roll requests with the character's real
// bonuses, damage text, death saves, rests and spell slots. Pure functions; D&D 5E 2014 rules (SRD 5.1).
//
// The DM keeps characters apart from maps and game saves (a characters list), so a character plays many maps. What
// changes during play (HP, temporary HP, slots spent, death saves, hit dice spent, this turn's action/bonus/reaction)
// lives on the party token in the game (`sheetState`), not in the character.

import { joinBoxes } from './features.js';

export const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
export const ABILITY_NAMES = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
export const SKILLS = [
  ['acrobatics', 'Acrobatics', 'dex'], ['animal', 'Animal Handling', 'wis'], ['arcana', 'Arcana', 'int'], ['athletics', 'Athletics', 'str'],
  ['deception', 'Deception', 'cha'], ['history', 'History', 'int'], ['insight', 'Insight', 'wis'], ['intimidation', 'Intimidation', 'cha'],
  ['investigation', 'Investigation', 'int'], ['medicine', 'Medicine', 'wis'], ['nature', 'Nature', 'int'], ['perception', 'Perception', 'wis'],
  ['performance', 'Performance', 'cha'], ['persuasion', 'Persuasion', 'cha'], ['religion', 'Religion', 'int'],
  ['sleight', 'Sleight of Hand', 'dex'], ['stealth', 'Stealth', 'dex'], ['survival', 'Survival', 'wis'],
];
const SKILL = Object.fromEntries(SKILLS.map(([k, n, a]) => [k, { n, a }]));
export const CLASSES = ['barbarian', 'bard', 'cleric', 'druid', 'fighter', 'monk', 'paladin', 'ranger', 'rogue', 'sorcerer', 'warlock', 'wizard'];
const HIT_DIE = { barbarian: 12, fighter: 10, paladin: 10, ranger: 10, bard: 8, cleric: 8, druid: 8, monk: 8, rogue: 8, warlock: 8, sorcerer: 6, wizard: 6 };

export const mod = (score) => Math.floor((Number(score) - 10) / 2);
export const signed = (n) => (n >= 0 ? '+' : '−') + Math.abs(n);
/** Proficiency bonus by total level (2014). */
export const profByLevel = (level) => 2 + Math.floor((Math.max(1, Math.min(20, level)) - 1) / 4);

const clampInt = (v, lo, hi, d) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d;
};
// eslint-disable-next-line no-control-regex -- control characters are what it removes
const clip = (v, max) => String(v === null || v === undefined ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max);
const num = (text) => {
  const m = /[+−-]?\s*\d+/.exec(String(text || '').replace('−', '-'));
  return m ? parseInt(m[0].replace(/\s+/g, ''), 10) : NaN;
};
/** TM1.17.0: the five coins, smallest first. */
export const COINS = ['cp', 'sp', 'ep', 'gp', 'pp'];
/** A coin box's text ("1,250", " 30 ") → a whole number ≥ 0 (missing → 0). */
const coinOf = (v) => clampInt(num(String(v || '').replace(/[,\s]/g, '')), 0, 9999999, 0);
/** Coins from anywhere (a sheet, a file, an older sheet without them): { cp, sp, ep, gp, pp }, whole numbers ≥ 0. */
export function cleanCoins(o) {
  const out = {};
  for (const k of COINS) out[k] = o && typeof o === 'object' ? clampInt(o[k], 0, 9999999, 0) : 0;
  return out;
}
const LIMITS = { atk: 24, spells: 120, feats: 24000, text: 4000, gear: 80 };

/** Total level from "Warlock 4" or "Fighter 3 / Wizard 2". */
export function levelOf(classText) {
  let total = 0;
  for (const m of String(classText || '').matchAll(/(\d+)/g)) total += +m[1];
  return Math.max(1, Math.min(20, total || 1));
}
/**
 * TM1.0.1: every class with its level, from "Fighter 3 / Barbarian 1" (or "Fighter 3 (Battle Master) / Barbarian 1"):
 * [{ k: 'fighter', lvl: 3 }, { k: 'barbarian', lvl: 1 }]. A text with one class and no level ("Wizard") is that class at
 * the character's level. Unknown class names are kept with k = '' so their levels still count.
 */
export function classesOf(classText, total = 0) {
  const out = [];
  for (const part of String(classText || '').split(/[/,;&+]|\band\b/i)) {
    const name = (/[a-z]+/i.exec(part) || [''])[0].toLowerCase();
    const lv = (/(\d+)/.exec(part) || [])[1];
    if (!name && !lv) continue;
    out.push({ k: CLASSES.includes(name) ? name : '', lvl: lv ? Math.max(1, Math.min(20, +lv)) : 0 });
  }
  if (out.length === 1 && !out[0].lvl) out[0].lvl = Math.max(1, Math.min(20, total || 1));
  return out.filter((c) => c.lvl > 0);
}
/** A class's level in a character ("Fighter 3 / Barbarian 1", 'barbarian' → 1), 0 when they have none. */
export const classLevel = (c, k) => classesOf(c && c.cls, c && c.lvl).filter((x) => x.k === k).reduce((s, x) => s + x.lvl, 0);

// multiclass spell slots (2014 PHB p.165): full casters count their levels, half casters half (rounded down), the
// Eldritch Knight and Arcane Trickster a third; warlocks keep their own pact magic
const SLOT_TABLE = [[], [2], [3], [4, 2], [4, 3], [4, 3, 2], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2],
  [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1, 1], [4, 3, 3, 3, 3, 1, 1, 1, 1], [4, 3, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 3, 2, 2, 1, 1]];
/** Spell slots for a list of classes (classesOf): { 1: 4, 2: 3, … }. One full caster gets its own table too. */
export function multiclassSlots(classes, thirds = []) {
  let L = 0;
  const casters = classes.filter((c) => ['bard', 'cleric', 'druid', 'sorcerer', 'wizard', 'paladin', 'ranger'].includes(c.k) || thirds.includes(c.k));
  for (const c of casters) L += ['paladin', 'ranger'].includes(c.k) ? (casters.length > 1 ? Math.floor(c.lvl / 2) : c.lvl >= 2 ? Math.ceil(c.lvl / 2) : 0) : thirds.includes(c.k) ? Math.floor(c.lvl / 3) : c.lvl;
  const row = SLOT_TABLE[Math.max(0, Math.min(20, L))] || [];
  return Object.fromEntries(row.map((n, i) => [i + 1, n]));
}

/** The first class's key ("Warlock 4 / Fighter 1" → "warlock"), or ''. */
export function classKeyOf(classText) {
  const m = /[a-z]+/i.exec(String(classText || ''));
  const k = m ? m[0].toLowerCase() : '';
  return CLASSES.includes(k) ? k : '';
}

/** "2 Pact OO" / "4 Slots OOOO" / "(At Will)" → { n, pact } or null. */
export function slotHeader(text) {
  const t = String(text || '');
  const m = /^\s*(\d+)/.exec(t);
  if (!m) {
    const circles = (t.match(/O/g) || []).length;
    return circles ? { n: circles, pact: /pact/i.test(t) } : null;
  }
  return { n: +m[1], pact: /pact/i.test(t) };
}
/** "=== 1st LEVEL ===" → 1, "=== CANTRIPS ===" → 0, otherwise -1. */
export function spellLevelHeader(text) {
  const t = String(text || '');
  if (/cantrip/i.test(t)) return 0;
  const m = /(\d)(st|nd|rd|th)\s+level/i.exec(t);
  return m ? +m[1] : -1;
}

/**
 * A character from a D&D Beyond PDF's form fields: `get(name)` reads a field (names as readPdfFields gives them),
 * `fields` lists them in page order (the spell list needs the order). Returns a cleaned character (or throws if it
 * doesn't look like a character sheet).
 */
export function fromDdbFields({ get, fields }) {
  const nm = clip(get('CharacterName'), 40);
  if (!nm && !get('STR')) throw new Error('This PDF doesn’t look like a D&D Beyond character sheet.');
  const ab = {};
  const sv = {};
  const svp = [];
  const ST = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
  const PROF = { str: 'StrProf', dex: 'DexProf', con: 'ConProf', int: 'IntProf', wis: 'WisProf', cha: 'ChaProf' };
  for (const a of ABILITIES) {
    ab[a] = clampInt(num(get(a.toUpperCase())), 1, 30, 10);
    const s = num(get('ST ' + ST[a]));
    sv[a] = Number.isFinite(s) ? s : mod(ab[a]);
    if (String(get(PROF[a])).trim()) svp.push(a);
  }
  const SKF = { acrobatics: 'Acrobatics', animal: 'Animal', arcana: 'Arcana', athletics: 'Athletics', deception: 'Deception', history: 'History',
    insight: 'Insight', intimidation: 'Intimidation', investigation: 'Investigation', medicine: 'Medicine', nature: 'Nature',
    perception: 'Perception', performance: 'Performance', persuasion: 'Persuasion', religion: 'Religion', sleight: 'SleightofHand',
    stealth: 'Stealth', survival: 'Survival' };
  const SKP = { animal: 'AnimalHandlingProf', sleight: 'SleightOfHandProf' };
  const sk = {};
  const skp = [];
  const ske = [];
  for (const [k, , a] of SKILLS) {
    const v = num(get(SKF[k]));
    sk[k] = Number.isFinite(v) ? v : mod(ab[a]);
    const p = String(get(SKP[k] || SKF[k] + 'Prof')).trim();
    if (p === 'E') ske.push(k);
    if (p) skp.push(k);
  }
  const cls = clip(get('CLASS LEVEL'), 60);
  const lvl = levelOf(cls);
  const atk = [];
  for (let i = 1; i <= 6; i++) {
    const n = clip(get(i === 1 ? 'Wpn Name' : 'Wpn Name ' + i), 60);
    if (!n || n === 'None') continue;
    const hit = num(get(`Wpn${i} AtkBonus`));
    const dmg = clip(get(`Wpn${i} Damage`), 60);
    atk.push({ n, hit: Number.isFinite(hit) ? hit : null, dmg: dmg === 'None' ? '' : dmg, notes: clip(get(i === 1 ? 'Wpn Notes 1' : 'Wpn Notes ' + i), 80).replace(/^None$/, '') });
  }
  // spells: headers and rows are numbered separately; their order on the page says which level a spell is
  const spells = [];
  const slots = {};
  let pact = null;
  let level = 0;
  const sc = { ab: clip(get('spellCastingAbility0'), 3).toUpperCase(), dc: num(get('spellSaveDC0')), atk: num(get('spellAtkBonus0')), cls: clip(get('spellCastingClass0'), 30) };
  for (const [name, value] of fields) {
    const h = /^spellHeader(\d+)$/.exec(name);
    if (h) {
      const L = spellLevelHeader(value);
      if (L >= 0) level = L;
      const sh = slotHeader(get('spellSlotHeader' + h[1]));
      if (sh && level > 0) {
        if (sh.pact) pact = { lvl: level, n: sh.n };
        else slots[level] = sh.n;
      }
      continue;
    }
    const r = /^spellName(\d+)$/.exec(name);
    if (!r || !clip(value, 80) || value === 'None') continue;
    const k = r[1];
    const f = (key) => clip(get(key + k), 60).replace(/^(None|--)$/, '');
    spells.push({ n: clip(value, 80), lvl: level, src: f('spellSource'), save: f('spellSaveHit'), time: f('spellCastingTime'), range: f('spellRange'),
      comp: f('spellComponents'), dur: f('spellDuration'), notes: f('spellNotes') });
  }
  // TM1.0.1: D&D Beyond cuts long text over several boxes anywhere (mid-word, mid-line): joinBoxes puts it back together
  const feats = joinBoxes(['FeaturesTraits1', 'FeaturesTraits2', 'FeaturesTraits3', 'FeaturesTraits4', 'FeaturesTraits5', 'FeaturesTraits6'].map((n) => get(n)));
  const acts = joinBoxes(['Actions1', 'Actions2', 'Actions3'].map((n) => get(n)));
  // TM1.0.1: the Equipment list (name and quantity; the same item listed twice, as the extra page does, counts once)
  const gear = [];
  for (let i = 0; i < 120 && gear.length < LIMITS.gear; i++) {
    const n = clip(get('Eq Name' + i), 60);
    if (!n || n === 'None' || gear.some((g) => g.n === n)) continue;
    const q = num(get('Eq Qty' + i));
    gear.push({ n, q: Number.isFinite(q) && q > 0 ? q : 1 });
  }
  // TM1.17.0: coins (D&D Beyond names the boxes CP, SP, EP, GP, PP; close variants too)
  const coins = {};
  for (const k of COINS) {
    const K = k.toUpperCase();
    coins[k] = coinOf([K, k, K.charAt(0) + 'p', K + ' ', K + '1', K + '0'].map((n) => get(n)).find((v) => String(v || '').trim()));
  }
  const hd = clip(get('Total'), 20);
  const hdm = /(\d+)\s*d\s*(\d+)/i.exec(hd); // the first class's die; a multiclass sheet says "3d10 + 2d6"
  const hdAll = [...hd.matchAll(/(\d+)\s*d\s*\d+/gi)].reduce((sum, m) => sum + +m[1], 0);
  const init = num(get('Init'));
  const speed = num(get('Speed'));
  return cleanCharacter({
    nm, cls, lvl, race: clip(get('RACE'), 40), bg: clip(get('BACKGROUND'), 40), align: clip(get('ALIGNMENT'), 30),
    ab, sv, svp, sk, skp, ske,
    prof: Number.isFinite(num(get('ProfBonus'))) ? num(get('ProfBonus')) : profByLevel(lvl),
    ac: num(get('AC')), hp: num(get('MaxHP')), speed: Number.isFinite(speed) ? speed : 30, spd: clip(get('Speed'), 60),
    init: Number.isFinite(init) ? init : mod(ab.dex),
    hdie: hdm ? +hdm[2] : HIT_DIE[classKeyOf(cls)] || 8, hdn: hdAll || lvl,
    pas: { per: num(get('Passive1')), ins: num(get('Passive2')), inv: num(get('Passive3')) },
    senses: clip(get('AdditionalSenses'), 200), def: clip(get('Defenses'), 300), profs: clip(get('ProficienciesLang'), 1500),
    atk, sc: Number.isFinite(sc.dc) || Number.isFinite(sc.atk) ? sc : null, spells, slots, pact,
    feats, acts, gear, coins, src: 'ddb-pdf',
  });
}

/**
 * Check and tidy a character from anywhere (a file, a player's message, storage). Returns the character, or null if it
 * isn't one. Unknown fields are dropped; text is clipped; numbers are kept in range.
 */
// TM1.18.0 (G): D&D Beyond writes “Hunter’s Mark” with a curly apostrophe; the rules data has a straight one, so the spell
// lost its rules (no slot choice, no 1d6 on hits). Names are kept with straight apostrophes.
const straight = (s) => (typeof s === 'string' ? s.replace(/[’‘`]/g, "'") : s);
/** TM1.25.0: a player's token look: { th: theme colour, ini: 1–3 letters, cic: class icon } or null (keys checked by shape). */
export function cleanLook(l) {
  if (!l || typeof l !== 'object') return null;
  const o = {};
  if (typeof l.th === 'string' && /^[a-z]{1,10}$/.test(l.th)) o.th = l.th;
  if (typeof l.ini === 'string' && /^[\p{L}\d]{1,3}$/u.test(l.ini)) o.ini = l.ini;
  if (typeof l.cic === 'string' && /^[a-z]{1,12}$/.test(l.cic)) o.cic = l.cic;
  return Object.keys(o).length ? o : null;
}
export function cleanCharacter(c) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) return null;
  const nm = clip(c.nm, 40);
  if (!nm) return null;
  const ab = {};
  const sv = {};
  const sk = {};
  for (const a of ABILITIES) ab[a] = clampInt(c.ab && c.ab[a], 1, 30, 10);
  const lvl = clampInt(c.lvl, 1, 20, levelOf(c.cls));
  const prof = clampInt(c.prof, 0, 10, profByLevel(lvl));
  const pick = (list, ok) => (Array.isArray(list) ? [...new Set(list.filter((k) => ok.includes(k)))] : []);
  const svp = pick(c.svp, ABILITIES);
  const skp = pick(c.skp, Object.keys(SKILL));
  const ske = pick(c.ske, skp);
  for (const a of ABILITIES) sv[a] = clampInt(c.sv && c.sv[a], -20, 30, mod(ab[a]) + (svp.includes(a) ? prof : 0));
  for (const [k, , a] of SKILLS) sk[k] = clampInt(c.sk && c.sk[k], -20, 30, mod(ab[a]) + (ske.includes(k) ? 2 * prof : skp.includes(k) ? prof : 0));
  const atk = (Array.isArray(c.atk) ? c.atk : []).slice(0, LIMITS.atk).map((w) => ({
    n: clip(straight(w && w.n), 60), hit: w && w.hit !== null && w.hit !== '' && Number.isFinite(+w.hit) ? clampInt(w.hit, -20, 30, 0) : null,
    dmg: clip(w && w.dmg, 60), notes: clip(w && w.notes, 80),
  })).filter((w) => w.n);
  const spells = (Array.isArray(c.spells) ? c.spells : []).slice(0, LIMITS.spells).map((s) => ({
    n: clip(straight(s && s.n), 80), lvl: clampInt(s && s.lvl, 0, 9, 0), src: clip(s && s.src, 40), save: clip(s && s.save, 20), time: clip(s && s.time, 20),
    range: clip(s && s.range, 30), comp: clip(s && s.comp, 30), dur: clip(s && s.dur, 50), notes: clip(s && s.notes, 60),
  })).filter((s) => s.n);
  const slots = {};
  for (let L = 1; L <= 9; L++) {
    const n = clampInt(c.slots && c.slots[L], 0, 9, 0);
    if (n) slots[L] = n;
  }
  const pact = c.pact && typeof c.pact === 'object' ? { lvl: clampInt(c.pact.lvl, 1, 9, 1), n: clampInt(c.pact.n, 0, 9, 0) } : null;
  const sc = c.sc && typeof c.sc === 'object'
    ? { ab: ABILITIES.includes(String(c.sc.ab).toLowerCase()) ? String(c.sc.ab).toUpperCase() : '', dc: clampInt(c.sc.dc, 0, 40, 0), atk: clampInt(c.sc.atk, -10, 30, 0), cls: clip(c.sc.cls, 30) }
    : null;
  const pas = {};
  for (const k of ['per', 'ins', 'inv']) pas[k] = clampInt(c.pas && c.pas[k], 0, 50, 10 + sk[{ per: 'perception', ins: 'insight', inv: 'investigation' }[k]]);
  const id = typeof c.id === 'string' && /^[a-z0-9-]{4,40}$/.test(c.id) ? c.id : '';
  const out = {
    v: 1, id, nm, cls: clip(c.cls, 60), lvl, race: clip(c.race, 40), bg: clip(c.bg, 40), align: clip(c.align, 30),
    ab, sv, svp, sk, skp, ske, prof,
    ac: clampInt(c.ac, 0, 40, 10), hp: clampInt(c.hp, 1, 999, 8 + mod(ab.con)), speed: clampInt(c.speed, 0, 200, 30), spd: clip(c.spd, 60),
    init: clampInt(c.init, -10, 20, mod(ab.dex)), hdie: [6, 8, 10, 12].includes(+c.hdie) ? +c.hdie : 8, hdn: clampInt(c.hdn, 1, 20, lvl),
    pas, senses: clip(c.senses, 200), def: clip(c.def, 300), profs: clip(c.profs, 1500),
    atk, sc: sc && (sc.dc || sc.atk) ? sc : null, spells, slots, pact: pact && pact.n ? pact : null,
    feats: clip(c.feats, LIMITS.feats), acts: clip(c.acts, LIMITS.text),
    gear: (Array.isArray(c.gear) ? c.gear : []).slice(0, LIMITS.gear).map((g) => ({ n: clip(g && g.n, 60), q: clampInt(g && g.q, 1, 9999, 1) })).filter((g) => g.n),
    coins: cleanCoins(c.coins),
    src: ['ddb-pdf', 'sheet', 'file', 'npc'].includes(c.src) ? c.src : 'sheet', // TM1.17.0: npc, from Add NPC
    pc: typeof c.pc === 'string' && /^#[0-9a-f]{6}$/i.test(c.pc) ? c.pc.toLowerCase() : '',
    pd: typeof c.pd === 'string' && /^[a-z]{1,12}$/.test(c.pd) ? c.pd : '',
    at: clampInt(c.at, 0, 1e13, 0),
  };
  const live = cleanLive(c.live); // TM1.18.0 (A): the play state carried between sessions and maps
  if (live) out.live = live;
  const lk = cleanLook(c.lk); // TM1.25.0: the player's token look and theme colour
  if (lk) out.lk = lk;
  if (c.enemy && out.src === 'npc') out.enemy = 1; // TM1.22.0 (D): an NPC marked Enemy (counts for Finisher Animations)
  return out;
}

/** TM1.18.0 (A): the lasting conditions a character keeps between maps (not spell markers someone concentrates on). */
export const LIVE_CONDS = ['blinded', 'charmed', 'deafened', 'exhaustion', 'frightened', 'grappled', 'incapacitated', 'invisible', 'paralyzed', 'petrified', 'poisoned', 'prone', 'restrained', 'stunned', 'unconscious', 'dead'];
const TURN_KEYS = ['a', 'b', 'r', 'ft', 'x', 'dsh'];
/**
 * TM1.18.0 (A): a character's play state, { hp, thp, cond, sh, at }: HP and temporary HP, its lasting conditions and the
 * sheet state (slots, hit dice, uses, coins, items) with this turn's counters left out. null when there is none.
 */
export function cleanLive(l) {
  if (!l || typeof l !== 'object' || Array.isArray(l)) return null;
  const sh = sheetState(l.sh);
  for (const k of TURN_KEYS) delete sh[k];
  return {
    hp: clampInt(l.hp, 0, 999, 0), thp: clampInt(l.thp, 0, 999, 0),
    cond: Array.isArray(l.cond) ? [...new Set(l.cond.filter((k) => LIVE_CONDS.includes(k)))] : [],
    sh, at: clampInt(l.at, 0, 1e13, 0),
  };
}
/** TM1.18.0 (A): what a token carries over: { hp, thp, cond, sh } (not yet stamped with a time). */
export const liveOfToken = (t) => cleanLive({ hp: t.hp, thp: t.thp || 0, cond: t.cond || [], sh: t.sh });
/** TM1.18.0 (A): the same play state? (the time it was taken doesn't count) */
export const sameLive = (a, b) => !!a && !!b && JSON.stringify({ ...a, at: 0 }) === JSON.stringify({ ...b, at: 0 });
/**
 * TM1.18.0 (A): a token takes its character's play state. keep: the token's own sheet state whose turn counters stay
 * (a reload in the middle of a turn). Spell markers on the token (blessed, marked…) stay; lasting conditions come from
 * the character. HP never goes over the character's max.
 */
export function liveToToken(t, c, keep = null) {
  const L = c && c.live;
  if (!L) return false;
  t.hpMax = c.hp;
  t.hp = Math.min(c.hp, L.hp);
  t.thp = L.thp;
  t.cond = [...(t.cond || []).filter((k) => !LIVE_CONDS.includes(k)), ...L.cond];
  const turn = keep ? sheetState(keep) : {};
  t.sh = sheetState({ ...L.sh, ...Object.fromEntries(TURN_KEYS.map((k) => [k, turn[k] || 0])) });
  return true;
}
/**
 * TM1.18.0 (C1): a level-up. The sheet comes from the new PDF; the items added at the table, coins, equipped gear,
 * items used and slots added from the + catalogue stay; everything else is fresh (full HP at the new max, every slot,
 * hit die and use back, no conditions). Returns the character to keep (its id, colour and dice pattern are the old one's).
 */
export function levelUp(old, fresh, now = Date.now()) {
  const s = sheetState(old.live && old.live.sh);
  const keep = {};
  for (const k of ['gx', 'eq', 'iu', 'ax', 'qn']) if (s[k] !== undefined) keep[k] = s[k];
  keep.coins = s.coins || old.coins;
  return cleanCharacter({ ...fresh, id: old.id, pc: old.pc || fresh.pc, pd: old.pd || fresh.pd, lk: old.lk || fresh.lk, at: now, live: { hp: fresh.hp, thp: 0, cond: [], sh: keep, at: now } });
}

/** A blank character for the in-app sheet. */
export function blankCharacter(nm = 'New character') {
  return cleanCharacter({ nm, cls: 'Fighter 1', lvl: 1, ab: { str: 15, dex: 13, con: 14, int: 10, wis: 12, cha: 8 }, svp: ['str', 'con'], ac: 16, hp: 12, hdie: 10, src: 'sheet' });
}

/** The in-app sheet recomputes what follows from the scores (saves, skills, passives) when the player edits it. */
export function recompute(c) {
  const out = { ...c, sv: {}, sk: {}, pas: {} };
  out.prof = profByLevel(c.lvl);
  for (const a of ABILITIES) out.sv[a] = mod(c.ab[a]) + (c.svp.includes(a) ? out.prof : 0);
  for (const [k, , a] of SKILLS) out.sk[k] = mod(c.ab[a]) + (c.ske.includes(k) ? 2 * out.prof : c.skp.includes(k) ? out.prof : 0);
  out.pas = { per: 10 + out.sk.perception, ins: 10 + out.sk.insight, inv: 10 + out.sk.investigation };
  out.init = mod(c.ab.dex);
  return cleanCharacter(out);
}

/** "1d6+5 Piercing" → { dice: [6], bonus: 5, type: 'piercing' };  "2d6 + 1d8 fire" too;  "0 Bludgeoning" → no dice. */
export function parseDamage(text) {
  const t = String(text || '').replace(/−/g, '-');
  const dice = [];
  let bonus = 0;
  const leftover = t.replace(/(\d*)\s*d\s*(\d+)/gi, (all, n, sides) => {
    const s = +sides;
    for (let k = 0; k < Math.min(40, +(n || 1)); k++) if ([4, 6, 8, 10, 12, 20, 100].includes(s)) dice.push(s);
    return ' ';
  });
  for (const m of leftover.matchAll(/([+-]?)\s*(\d+)/g)) bonus += (m[1] === '-' ? -1 : 1) * +m[2];
  const type = (/(acid|bludgeoning|cold|fire|force|lightning|necrotic|piercing|poison|psychic|radiant|slashing|thunder)/i.exec(t) || ['', ''])[1].toLowerCase();
  return { dice, bonus, type };
}

/** A to-hit text from a monster's action ("Melee Weapon Attack: +4 to hit") → 4, or null. */
export function toHitOf(text) {
  const m = /([+-]\d+)\s*to hit/i.exec(String(text || '').replace(/−/g, '-'));
  return m ? +m[1] : null;
}
/** Every damage in a monster's action ("Hit: 5 (1d6 + 2) slashing damage plus 7 (2d6) fire damage") → [{ dice, bonus, type }]. */
export function monsterDamage(text) {
  const out = [];
  for (const m of String(text || '').replace(/−/g, '-').matchAll(/(\d+)\s*\(([^)]*d[^)]*)\)\s*([a-z]+)?\s*damage/gi)) {
    const d = parseDamage(m[2]);
    d.type = (m[3] || '').toLowerCase();
    out.push(d);
  }
  return out;
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
/**
 * What to roll, with the character's real bonuses. what: { k: 'check', a } | { k: 'save', a } | { k: 'skill', s } |
 * { k: 'init' } | { k: 'atk', i } | { k: 'dmg', i, crit } | { k: 'spellAtk' } | { k: 'hd' } | { k: 'death' } | { k: 'dice', dice, label }.
 * Returns { dice, bonus: [{ v, k }], label } (rules/dice.js cleans it).
 */
export function rollRequest(c, what) {
  const b = (v, k) => (v ? [{ v, k }] : []);
  switch (what.k) {
    case 'check':
      return { dice: [20], bonus: b(mod(c.ab[what.a]), ABILITY_NAMES[what.a].slice(0, 3)), label: `${ABILITY_NAMES[what.a]} check` };
    case 'save':
      return { dice: [20], bonus: b(c.sv[what.a], 'Save'), label: `${ABILITY_NAMES[what.a]} saving throw` };
    case 'skill':
      return { dice: [20], bonus: b(c.sk[what.s], SKILL[what.s].n), label: `${SKILL[what.s].n} check` };
    case 'init':
      return { dice: [20], bonus: b(c.init, 'Initiative'), label: 'Initiative' };
    case 'spellAtk':
      return { dice: [20], bonus: b(c.sc ? c.sc.atk : 0, 'Spell attack'), label: 'Spell attack' };
    case 'atk': {
      const w = c.atk[what.i];
      return { dice: [20], bonus: b(w.hit || 0, 'to hit'), label: `${w.n}: attack` };
    }
    case 'dmg': {
      const w = c.atk[what.i];
      const d = parseDamage(w.dmg);
      const dice = what.crit ? d.dice.concat(d.dice) : d.dice;
      return { dice: dice.length ? dice : [4], bonus: dice.length ? b(d.bonus, d.type ? cap(d.type) : 'damage') : [], label: `${w.n}: ${what.crit ? 'critical ' : ''}damage` };
    }
    case 'hd':
      return { dice: [c.hdie], bonus: b(mod(c.ab.con), 'Con'), label: 'Hit Die' };
    case 'death':
      return { dice: [20], bonus: [], label: 'Death saving throw' };
    default:
      return { dice: what.dice || [20], bonus: [], label: what.label || 'Roll' };
  }
}

// ---- what changes in play (kept on the party token as `sh`; HP on the token as hp / hpMax, temporary HP as thp)

/** The per-game sheet state, cleaned: { a, b, r: action/bonus/reaction used, ft: feet moved this turn, sl: { level: spent },
 *  ps: pact slots spent, ds: [successes, failures], hd: hit dice spent, rs: { counter: used } (TM1.0: ki, rage…),
 *  x: attacks made in this turn's Attack action (TM1.0: Extra Attack), dsh: Dashes this turn (TM1.0) }. */
export function sheetState(s) {
  const o = s && typeof s === 'object' ? s : {};
  const sl = {};
  for (let L = 1; L <= 9; L++) {
    const n = clampInt(o.sl && o.sl[L], 0, 9, 0);
    if (n) sl[L] = n;
  }
  const ds = Array.isArray(o.ds) ? [clampInt(o.ds[0], 0, 3, 0), clampInt(o.ds[1], 0, 3, 0)] : [0, 0];
  const rs = {};
  // TM1.0.1: more counters (features read from the sheet have ids like "f3k9"), up to 24
  if (o.rs && typeof o.rs === 'object') for (const k of Object.keys(o.rs).slice(0, 24)) if (/^[a-z0-9]{1,8}$/.test(k)) {
    const n = clampInt(o.rs[k], 0, 100, 0);
    if (n) rs[k] = n;
  }
  const out = { a: o.a ? 1 : 0, b: o.b ? 1 : 0, r: o.r ? 1 : 0, ft: clampInt(o.ft, 0, 9999, 0), sl, ps: clampInt(o.ps, 0, 9, 0), ds, hd: clampInt(o.hd, 0, 20, 0), rs, x: clampInt(o.x, 0, 8, 0), dsh: clampInt(o.dsh, 0, 4, 0) };
  // TM1.0.1 (gear): which of the character's items are equipped (indexes into its gear, then the added ones); unset =
  // the set that matches the sheet's AC (rules/gear.js). gx: items the player added by hand.
  if (Array.isArray(o.eq)) out.eq = [...new Set(o.eq.filter((i) => Number.isInteger(i) && i >= 0 && i < 100))].slice(0, 100);
  if (Array.isArray(o.gx)) out.gx = o.gx.map((g) => clip(g, 40)).filter(Boolean).slice(0, 40);
  // TM1.9.0: slots added from the + catalogue (slot ids: spell.shield, book.alert, custom.x and so on)
  if (Array.isArray(o.ax)) out.ax = [...new Set(o.ax.filter((i) => typeof i === 'string' && i.length > 0 && i.length <= 80))].slice(0, 30);
  // TM1.21.0 (E): the ones of those a weapon item put there (removing the weapon takes its attack off again)
  if (Array.isArray(o.axw)) out.axw = [...new Set(o.axw.filter((i) => typeof i === 'string' && i.length > 0 && i.length <= 80))].slice(0, 30);
  // TM1.12.0: items used up (item slot ids, "ammo.arrow"…): how many of each
  if (o.iu && typeof o.iu === 'object') {
    const iu = {};
    for (const k of Object.keys(o.iu).slice(0, 16)) if (/^[a-z0-9.-]{1,40}$/.test(k) && clampInt(o.iu[k], 0, 999, 0)) iu[k] = clampInt(o.iu[k], 0, 999, 0);
    if (Object.keys(iu).length) out.iu = iu;
  }
  // TM1.18.0 (H4): item counts set by hand on the Items tab (item key → how many; 0 = gone)
  if (o.qn && typeof o.qn === 'object') {
    const qn = {};
    for (const k of Object.keys(o.qn).slice(0, 80)) if (k.length <= 60) qn[k] = clampInt(o.qn[k], 0, 9999, 0);
    if (Object.keys(qn).length) out.qn = qn;
  }
  // TM1.19.0 (A5): ammunition and thrown weapons spent since the last Recover ammo (item key → how many)
  if (o.as && typeof o.as === 'object') {
    const as = {};
    for (const k of Object.keys(o.as).slice(0, 12)) if (k.length <= 60 && clampInt(o.as[k], 0, 999, 0)) as[k] = clampInt(o.as[k], 0, 999, 0);
    if (Object.keys(as).length) out.as = as;
  }
  // TM1.17.0: the coins now (a full replacement for the sheet's, once anything changes them at the table)
  if (o.coins && typeof o.coins === 'object') out.coins = cleanCoins(o.coins);
  return out;
}

/** A new turn: the action, bonus action, reaction and movement come back. */
export const newTurn = (s) => ({ ...sheetState(s), a: 0, b: 0, r: 0, ft: 0, x: 0, dsh: 0 });

/**
 * A death saving throw's d20 (2014): 10 or more succeeds, 1 counts as two failures, 20 brings the creature back with 1 HP.
 * Returns { ds, outcome: 'up' | 'stable' | 'dead' | '' }.
 */
export function deathSave(ds, d20) {
  let [s, f] = Array.isArray(ds) ? ds : [0, 0];
  if (d20 === 20) return { ds: [0, 0], outcome: 'up' };
  if (d20 === 1) f += 2;
  else if (d20 >= 10) s += 1;
  else f += 1;
  s = Math.min(3, s);
  f = Math.min(3, f);
  if (f >= 3) return { ds: [s, 3], outcome: 'dead' };
  if (s >= 3) return { ds: [3, f], outcome: 'stable' };
  return { ds: [s, f], outcome: '' };
}

/**
 * A rest (2014). Short: pact magic slots come back. Long: HP to full, temporary HP gone, every slot back, death saves
 * cleared, and half the character's hit dice (at least one) back. Returns { hp, thp, sh }.
 */
export function rest(c, { hp, thp, sh }, kind, shortIds = null) {
  const s = sheetState(sh);
  // TM1.0: class counters come back too (ki, Channel Divinity… on a short rest; everything on a long one). TM1.0.1: the
  // caller passes the counters a short rest gives back (rules/actions.js resourcesOf knows the ones read from the sheet)
  const shortOnes = new Set(shortIds || resourcesOfShort(c));
  if (kind === 'short') return { hp, thp, sh: { ...s, ps: 0, rs: Object.fromEntries(Object.entries(s.rs).filter(([k]) => !shortOnes.has(k))) } };
  return { hp: c.hp, thp: 0, sh: { ...s, sl: {}, ps: 0, ds: [0, 0], rs: {}, hd: Math.max(0, s.hd - Math.max(1, Math.floor(c.hdn / 2))) } };
}

// the class counters a short rest gives back (rules/actions.js resourcesOf lists them all; kept apart so this file has
// no import cycle)
function resourcesOfShort(c) {
  const k = classKeyOf(c && c.cls);
  const L = (c && c.lvl) || 1;
  return { monk: ['ki'], cleric: ['cd'], paladin: ['cd'], druid: ['ws'], fighter: ['sw', 'as'], bard: L >= 5 ? ['bi'] : [] }[k] || [];
}

/** Slots left at each level: [{ lvl, n, used, pact }]. */
export function slotsLeft(c, sh) {
  const s = sheetState(sh);
  const out = [];
  for (let L = 1; L <= 9; L++) if (c.slots[L]) out.push({ lvl: L, n: c.slots[L], used: Math.min(c.slots[L], s.sl[L] || 0), pact: false });
  if (c.pact) out.push({ lvl: c.pact.lvl, n: c.pact.n, used: Math.min(c.pact.n, s.ps), pact: true });
  return out.sort((a, b) => a.lvl - b.lvl);
}

/** Damage to a creature with temporary HP: temporary HP goes first. Healing never goes over max. Returns { hp, thp }. */
export function applyHp({ hp, hpMax, thp = 0 }, amount) {
  if (amount >= 0) return { hp: Math.min(hpMax, hp + amount), thp };
  let dmg = -amount;
  const fromTemp = Math.min(thp, dmg);
  dmg -= fromTemp;
  return { hp: Math.max(0, hp - dmg), thp: thp - fromTemp };
}

/** The small card a joining player sees: "Warlock 4 · AC 15 · HP 31". */
export const summaryLine = (c) => [c.cls || `Level ${c.lvl}`, `AC ${c.ac}`, `HP ${c.hp}`].join(' · ');
