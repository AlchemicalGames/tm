// TM1.0: what a creature can do on its turn, for the Action bar (locked design: tm1/mockups/hud-1.0-mockup.html). Pure
// functions: the tiles a character or an SRD monster has, sorted into the Action, Bonus action and Reaction tabs; class
// counters (ki, rage…); Extra Attack; distances; advantage and disadvantage from conditions; save riders in monster
// attacks; spell areas from the SRD spell text. D&D 5E 2014, SRD 5.1. Rules help, never enforce: nothing here blocks
// anything, the callers only show it.
import { mod, parseDamage, toHitOf, classesOf } from './character.js';
import { sheetFeatures, norm, MANEUVERS, FEATS, superiority } from './features.js';

/** Tile kinds and the colour of their icon: attacks red, spells blue, class abilities orange, interactions green,
 *  combat moves yellow. */
export const KINDS = {
  atk: { n: 'Attack', c: '#ef5a50' },
  spell: { n: 'Spell', c: '#5aa9ff' },
  abil: { n: 'Ability', c: '#f39a3d' },
  int: { n: 'Interaction', c: '#5cc970' },
  mech: { n: 'Combat move', c: '#e6c84a' },
  trait: { n: 'Trait', c: '#d8d2c2' },
};
export const TABS = ['a', 'b', 'r', 't'];
export const TAB_NAMES = { a: 'Action', b: 'Bonus action', r: 'Reaction', t: 'Traits' };

// The standard actions everyone has (2014 PHB chapter 9 / SRD "Actions in Combat"). `chk` rolls a check at once.
const STANDARD = [
  { id: 'dash', i: 'dash', k: 'mech', n: 'Dash', m: 'Extra movement equal to your speed, for this turn.', dash: 1 },
  { id: 'disengage', i: 'dis', k: 'mech', n: 'Disengage', m: 'Your movement doesn’t provoke opportunity attacks for the rest of this turn.' },
  { id: 'dodge', i: 'dodge', k: 'mech', n: 'Dodge', m: 'Until your next turn, attacks against you have disadvantage (if you can see the attacker) and you make Dexterity saves with advantage.' },
  { id: 'grapple', i: 'grap', k: 'mech', n: 'Grapple', m: 'Replaces one attack. Athletics against the target’s Athletics or Acrobatics; on a win its speed is 0. The target can be at most one size larger.', aim: 'foe', rng: 5, chk: 'athletics', atk: 1 },
  { id: 'shove', i: 'shove', k: 'mech', n: 'Shove', m: 'Replaces one attack. Athletics against the target’s Athletics or Acrobatics; on a win push it 5 ft away or knock it prone.', aim: 'foe', rng: 5, chk: 'athletics', atk: 1 },
  { id: 'escape', i: 'esc', k: 'mech', n: 'Escape a grapple', m: 'Athletics or Acrobatics against the grappler’s Athletics.', chk: 'acrobatics' },
  { id: 'ready', i: 'ready', k: 'mech', n: 'Ready', m: 'Pick a trigger and an action (or a spell); when the trigger happens you can use your reaction to do it.' },
  { id: 'help', i: 'help', k: 'int', n: 'Help', m: 'An ally gets advantage on their next check for a task, or on their next attack against a creature within 5 ft of you.', aim: 'ally', rng: 5 },
  { id: 'hide', i: 'hide', k: 'int', n: 'Hide', m: 'A Dexterity (Stealth) check, when you’re out of sight.', chk: 'stealth' },
  { id: 'search', i: 'search', k: 'int', n: 'Search', m: 'A Wisdom (Perception) or Intelligence (Investigation) check to find something.', chk: 'perception' },
  { id: 'object', i: 'use', k: 'int', n: 'Use an object', m: 'Drink a potion, light a torch, pull a lever, open a chest — anything that needs your action.' },
];
const OPPORTUNITY = { id: 'opportunity', i: 'opp', k: 'atk', n: 'Opportunity attack', m: 'When a creature you can see leaves your reach, one melee attack against it.', aim: 'foe', rng: 5 };
const READIED = { id: 'readied', i: 'ready', k: 'mech', n: 'Readied action', m: 'When the trigger you picked with Ready happens, do the readied action.' };
const LIGHT = /\b(dagger|shortsword|short sword|handaxe|scimitar|light hammer|sickle|club)\b|\blight\b/i;

/** Attacks one Attack action makes (Extra Attack, 2014). TM1.0.1: each class by its own level (multiclass). */
export function attacksPerAction(c) {
  let n = 1;
  for (const { k, lvl } of classesOf(c && c.cls, c && c.lvl)) {
    if (k === 'fighter') n = Math.max(n, lvl >= 20 ? 4 : lvl >= 11 ? 3 : lvl >= 5 ? 2 : 1);
    if (['barbarian', 'monk', 'paladin', 'ranger'].includes(k) && lvl >= 5) n = Math.max(n, 2);
  }
  return n;
}

/**
 * Counters shown in the Resources column: [{ id, n, max, per: 'short' | 'long', kind: 'g' (gold counter) | 'rd' (red
 * limited use), dice: [sides] (superiority dice), die }]. TM1.0.1: from every class by its own level (multiclass), then
 * what the sheet itself says (its numbers win; counters only the sheet knows are added).
 */
export function resourcesOf(c) {
  const out = new Map();
  const put = (r) => out.set(r.id, { kind: 'g', dice: [], ...r });
  for (const { k, lvl: L } of classesOf(c && c.cls, c && c.lvl)) {
    if (k === 'monk' && L >= 2) put({ id: 'ki', n: 'Ki', max: L, per: 'short' });
    if (k === 'barbarian') put({ id: 'rage', n: 'Rage', max: L >= 20 ? 99 : L >= 17 ? 6 : L >= 12 ? 5 : L >= 6 ? 4 : L >= 3 ? 3 : 2, per: 'long', kind: 'rd' });
    if (k === 'sorcerer' && L >= 2) put({ id: 'sp', n: 'Sorcery', max: L, per: 'long' });
    if (k === 'bard') put({ id: 'bi', n: 'Inspiration', max: Math.max(1, mod((c.ab && c.ab.cha) || 10)), per: L >= 5 ? 'short' : 'long' });
    if (k === 'cleric' && L >= 2) put({ id: 'cd', n: 'Channel', max: L >= 18 ? 3 : L >= 6 ? 2 : 1, per: 'short' });
    if (k === 'paladin' && L >= 3) put({ id: 'cd', n: 'Channel', max: 1, per: 'short' });
    if (k === 'druid' && L >= 2) put({ id: 'ws', n: 'Wild Shape', max: 2, per: 'short', kind: 'rd' });
    if (k === 'wizard') put({ id: 'ar', n: 'Arcane Rec.', max: 1, per: 'long' });
    if (k === 'fighter') {
      put({ id: 'sw', n: 'Second Wind', max: 1, per: 'short', kind: 'rd' });
      if (L >= 2) put({ id: 'as', n: 'Action Surge', max: L >= 17 ? 2 : 1, per: 'short', kind: 'rd' });
      // a Battle Master the sheet names but doesn't count dice for
      if (/battle master|combat superiority/i.test((c && c.feats) || '') && L >= 3) {
        const s = superiority(L);
        put({ id: 'sup', n: 'Superiority', max: s.n, per: 'short', dice: Array(s.n).fill(s.die) });
      }
    }
  }
  // spells a feat lets them cast once a day without a slot ("1/LR" in the spell's notes)
  for (const [i, sp] of ((c && c.spells) || []).entries()) if (/\b1\s*\/\s*LR\b/i.test(sp.notes || '')) put({ id: 'fr' + i, n: sp.n.replace(/^zzz_\s*/i, ''), max: 1, per: 'long', kind: 'rd', free: 1 });
  for (const r of sheetOf(c).res) {
    const was = out.get(r.id);
    out.set(r.id, { ...(was || {}), ...r, n: was ? was.n : r.n, kind: was ? was.kind : r.kind, dice: r.dice.length ? r.dice : (was && was.dice) || [] });
  }
  return [...out.values()].map((r) => ({ ...r, max: Math.min(40, r.max), die: r.dice && r.dice.length ? r.dice[0] : 0 }));
}
/** The superiority die to roll next (the bigger ones go first), from how many are spent: sides or 0. */
export function supDie(c, used) {
  const r = resourcesOf(c).find((x) => x.id === 'sup');
  if (!r || !r.dice.length) return 0;
  const left = r.dice.slice().sort((a, b) => b - a).slice(used || 0);
  return left[0] || r.dice[r.dice.length - 1];
}
/** Maneuver save DC: 8 + proficiency + Strength or Dexterity (the higher). */
export const maneuverDC = (c) => 8 + ((c && c.prof) || 2) + Math.max(mod((c && c.ab && c.ab.str) || 10), mod((c && c.ab && c.ab.dex) || 10));

// the sheet, read once per character text (the bar asks many times a second)
let sheetMemo = { key: '', v: null };
function sheetOf(c) {
  const key = c ? (c.feats || '') + '\u0000' + (c.acts || '') : '';
  if (sheetMemo.key !== key) sheetMemo = { key, v: c ? sheetFeatures(c) : { res: [], acts: [], traits: [], feats: [] } };
  return sheetMemo.v;
}
export { sheetOf as readSheet };

// class features that are tiles of their own (2014 PHB / SRD wording, one line each)
function classTiles(c) {
  const T = { a: [], b: [], r: [] };
  for (const { k, lvl } of classesOf(c && c.cls, c && c.lvl)) oneClass(T, c, k, lvl);
  return T;
}
function oneClass(T, c, k, L) {
  const add = (tab, t) => T[tab].push({ k: 'abil', ...t });
  if (k === 'monk') {
    add('b', { id: 'martial', i: 'fist', k: 'atk', n: 'Martial Arts', m: 'After you take the Attack action with an unarmed strike or a monk weapon: one unarmed strike.', aim: 'foe', rng: 5, unarmed: 1 });
    if (L >= 2) {
      add('b', { id: 'flurry', i: 'flurry', n: 'Flurry of Blows', m: '1 ki: right after the Attack action, two unarmed strikes.', cost: { ki: 1 }, aim: 'foe', rng: 5, unarmed: 1 });
      add('b', { id: 'patient', i: 'dodge', n: 'Patient Defense', m: '1 ki: take the Dodge action.', cost: { ki: 1 } });
      add('b', { id: 'stepwind', i: 'dash', n: 'Step of the Wind', m: '1 ki: Disengage or Dash, and your jump distance doubles this turn.', cost: { ki: 1 }, dash: 1 });
    }
    if (L >= 5) add('a', { id: 'stun', i: 'stun', n: 'Stunning Strike', m: 'When you hit with a melee weapon attack, 1 ki: the target makes a Constitution save or is stunned until the end of your next turn.', cost: { ki: 1 }, aim: 'foe', rng: 5, free: 1, save: 'con', cond: 'stunned', dcKi: 1 });
    if (L >= 3) add('r', { id: 'deflect', i: 'catch', n: 'Deflect Missiles', m: 'When a ranged weapon attack hits you: reduce the damage by 1d10 + Dex + level; at 0 you can catch it and throw it back for 1 ki.' });
    if (L >= 4) add('r', { id: 'slowfall', i: 'fall', n: 'Slow Fall', m: 'When you fall: reduce the falling damage by five times your monk level.' });
  }
  if (k === 'fighter') {
    add('b', { id: 'secondwind', i: 'heal', n: 'Second Wind', m: 'Regain 1d10 + your fighter level HP. Once per short rest.', cost: { sw: 1 }, heal: [10, L], ann: 1 });
    if (L >= 2) add('a', { id: 'surge', i: 'surge', n: 'Action Surge', m: 'Take one more action this turn. Once per short rest.', cost: { as: 1 }, free: 1, surge: 1, ann: 1 });
  }
  if (k === 'barbarian') add('b', { id: 'rage', i: 'rage', n: 'Rage', m: 'Advantage on Strength checks and saves, bonus melee damage, resistance to bludgeoning, piercing and slashing. 1 minute.', cost: { rage: 1 }, self: 'raging', ann: 1 });
  if (k === 'rogue' && L >= 2) {
    add('b', { id: 'cunning-dash', i: 'dash', n: 'Cunning Action: Dash', m: 'Dash as a bonus action.', dash: 1 });
    add('b', { id: 'cunning-dis', i: 'dis', n: 'Cunning Action: Disengage', m: 'Disengage as a bonus action.' });
    add('b', { id: 'cunning-hide', i: 'hide', n: 'Cunning Action: Hide', m: 'Hide as a bonus action.', chk: 'stealth' });
  }
  if (k === 'rogue' && L >= 5) add('r', { id: 'uncanny', i: 'dodge', n: 'Uncanny Dodge', m: 'When an attacker you can see hits you: halve the damage.' });
  if (k === 'bard') add('b', { id: 'binsp', i: 'star', n: 'Bardic Inspiration', m: 'A creature within 60 ft that can hear you gets an inspiration die to add to one roll.', cost: { bi: 1 }, aim: 'ally', rng: 60, mark: 'inspired' });
  if (k === 'cleric' && L >= 2) add('a', { id: 'turn', i: 'sun', n: 'Turn Undead', m: 'Channel Divinity: each undead within 30 ft makes a Wisdom save or is turned for 1 minute.', cost: { cd: 1 } });
  if (k === 'paladin') add('a', { id: 'layon', i: 'heal', n: 'Lay on Hands', m: 'Touch a creature and restore HP from your pool (5 × paladin level).', aim: 'ally', rng: 5 });
  if (k === 'druid' && L >= 2) add('a', { id: 'wild', i: 'paw', n: 'Wild Shape', m: 'Turn into a beast you have seen.', cost: { ws: 1 } });
  if (k === 'ranger' && L >= 3) add('a', { id: 'primeval', i: 'aware', n: 'Primeval Awareness', m: 'Spend a spell slot: for 1 minute per slot level, sense certain creature types within 1 mile.', cost: { slot: 1 } });
}

/** "Range (80/320)" or "80/320 ft." in a weapon's notes or a monster's attack → { rng, lng }; melee → reach. */
export function rangeOf(text) {
  const t = String(text || '');
  const r = /(?:range\s*\(?\s*)?(\d+)\s*\/\s*(\d+)/i.exec(t);
  if (r && /range|ranged|thrown|ammunition|\//i.test(t)) return { rng: +r[1], lng: +r[2], ranged: !/melee/i.test(t) || /ranged/i.test(t) };
  const reach = /reach\s*(\d+)/i.exec(t);
  return { rng: reach ? +reach[1] : /\breach\b/i.test(t) ? 10 : 5, lng: 0, ranged: false };
}

/** A spell's area from its SRD text: { sh: sphere|cone|cube|line|cylinder|emanation, ft, w } or null. */
export function areaOf(spell) {
  const t = String((spell && spell.text) || '');
  let m = /(\d+)-foot[- ]radius sphere/i.exec(t) || /sphere with a (\d+)-foot radius/i.exec(t) || /(\d+)-foot[- ]radius/i.exec(t);
  if (m && /cylinder/i.test(t.slice(m.index, m.index + 60))) return { sh: 'cylinder', ft: +m[1], w: 5 };
  if (m && /centered on you|around you|from you/i.test(t.slice(Math.max(0, m.index - 80), m.index + 80))) return { sh: 'emanation', ft: +m[1], w: 5 };
  if (m) return { sh: 'sphere', ft: +m[1], w: 5 };
  m = /(\d+)-foot cone/i.exec(t);
  if (m) return { sh: 'cone', ft: +m[1], w: 5 };
  m = /(\d+)-foot cube/i.exec(t);
  if (m) return { sh: 'cube', ft: +m[1], w: 5 };
  m = /line (\d+) feet long and (\d+) feet wide/i.exec(t) || /(\d+) feet long and (\d+) feet wide/i.exec(t);
  if (m) return { sh: 'line', ft: +m[1], w: +m[2] };
  m = /(\d+)-foot square/i.exec(t);
  if (m) return { sh: 'square', ft: +m[1], w: 5 };
  return null;
}
const ABIL = { STR: 'str', DEX: 'dex', CON: 'con', INT: 'int', WIS: 'wis', CHA: 'cha', strength: 'str', dexterity: 'dex', constitution: 'con', intelligence: 'int', wisdom: 'wis', charisma: 'cha' };
const COND_WORDS = ['prone', 'grappled', 'restrained', 'poisoned', 'paralyzed', 'stunned', 'frightened', 'charmed', 'blinded', 'deafened', 'incapacitated', 'unconscious', 'petrified'];
/** A save in an attack or feature's text ("must succeed on a DC 11 Strength saving throw or be knocked prone") →
 *  { dc, a: 'str', cond: 'prone' | '', dmg: [{ dice, bonus, type }] (damage on a failed save), half }, or null. */
export function saveRider(text) {
  const t = String(text || '').replace(/−/g, '-');
  const m = /DC\s*(\d+)\s+(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma)\s+saving throw/i.exec(t);
  if (!m) return null;
  const after = t.slice(m.index + m[0].length, m.index + m[0].length + 220);
  const cond = COND_WORDS.find((w) => new RegExp('\\b' + w + '\\b', 'i').test(after)) || '';
  const dmg = [];
  for (const d of after.matchAll(/(\d+)\s*\(([^)]*d[^)]*)\)\s*([a-z]+)?\s*damage/gi)) dmg.push({ ...parseDamage(d[2]), type: (d[3] || '').toLowerCase() });
  const dur = /for 1 minute/i.test(after) ? 60 : /for 1 hour/i.test(after) ? 3600 : /until the end of/i.test(after) ? 6 : 0;
  return { dc: +m[1], a: ABIL[m[2].toLowerCase()], cond, dmg, half: /half as much/i.test(after), dur };
}

// a weapon from a character's sheet
function weaponTile(w, i, c) {
  const r = rangeOf(w.notes + ' ' + w.n);
  const thrown = /thrown/i.test(w.notes);
  const ranged = r.ranged && !thrown;
  const d = parseDamage(w.dmg);
  return {
    id: 'w' + i, i: ranged ? 'bow' : /unarmed|fist/i.test(w.n) ? 'fist' : 'sword', k: 'atk', n: w.n,
    m: `${ranged ? 'Ranged' : 'Melee'} weapon attack · ${r.lng ? `${r.rng} ft (${r.lng} ft at disadvantage)` : `reach ${r.rng} ft`}${w.notes ? ' · ' + w.notes : ''}`,
    r: [['To hit', w.hit === null ? '—' : (w.hit >= 0 ? '+' : '') + w.hit], ['Damage', w.dmg || '—']],
    f: attacksPerAction(c) > 1 ? `Extra Attack: ${attacksPerAction(c)} attacks per Action` : '',
    aim: 'foe', rng: r.rng, lng: r.lng, ranged, hit: w.hit, dmg: w.dmg, w: i, atk: 1, light: LIGHT.test(w.n + ' ' + w.notes), dice: d.dice,
  };
}
const tabOfTime = (time) => {
  const t = String(time || '').toLowerCase();
  if (/bonus|\bba\b|^1ba$/.test(t)) return 'b';
  if (/reaction|^1r$|\br\b/.test(t)) return 'r';
  if (/action|^1a$|\ba\b/.test(t)) return 'a';
  return '';
};
const rangeFt = (r) => {
  const t = String(r || '').toLowerCase();
  if (/touch/.test(t)) return 5;
  if (/self/.test(t)) return 0;
  const m = /(\d+)\s*(feet|ft|foot)/.exec(t);
  if (m) return +m[1];
  const mi = /(\d+)\s*mile/.exec(t);
  return mi ? +mi[1] * 5280 : 0;
};
/** A spell on a character's sheet, with the SRD spell (if there is one) for its time, range, save and area. */
export function spellTile(s, srd, c) {
  const time = (srd && srd.time) || s.time;
  const tab = tabOfTime(time);
  if (!tab) return null; // 1 minute, 10 minutes… — not a combat tile
  const save = (srd && srd.save ? ABIL[srd.save] : '') || (ABIL[(/^(STR|DEX|CON|INT|WIS|CHA)/i.exec(s.save || '') || [''])[0].toUpperCase()] || '');
  const atk = (srd && srd.atk) || (/^[+-]?\d+$/.test(String(s.save || '').trim()) ? 'spell' : '');
  const area = srd ? areaOf(srd) : null;
  const rng = rangeFt((srd && srd.range) || s.range);
  const text = String((srd && srd.text) || '');
  const heal = /regains? (a number of )?hit points equal to (\d+)d(\d+)/i.exec(text);
  const self = rng === 0 && !area;
  const sc = c && c.sc;
  return {
    id: 's:' + s.n, i: area ? 'burst' : heal ? 'heal' : atk ? 'bolt' : 'spell', k: 'spell', n: s.n, lv: s.lvl || 0, tab,
    m: `${s.lvl ? ordinal(s.lvl) + '-level spell' : 'Cantrip'} · ${(srd && srd.range) || s.range || '—'}${(srd && srd.conc) || /concentration/i.test(s.dur) ? ' · concentration' : ''}`,
    r: [
      ...(atk ? [['Spell attack', sc ? (sc.atk >= 0 ? '+' : '') + sc.atk : '—']] : []),
      ...(save ? [['Save', save.toUpperCase()]] : []),
      ...(area ? [['Area', `${area.ft} ft ${area.sh}`]] : []),
      ...(heal ? [['Heals', `${heal[2]}d${heal[3]} + mod`]] : []),
    ],
    f: srd ? text.slice(0, 220) + (text.length > 220 ? '…' : '') : '',
    aim: area ? 'area' : self ? '' : heal ? 'ally' : 'foe', rng: rng || 5, area, save, spellAtk: atk ? 1 : 0, conc: !!((srd && srd.conc) || /concentration/i.test(s.dur)),
    cost: s.lvl ? { slot: s.lvl } : null, heal: heal ? [+heal[3], sc && c.ab ? mod(c.ab[(sc.ab || 'wis').toLowerCase()] || 10) : 0, +heal[2]] : null,
    dmgText: (/(\d+d\d+)\s+([a-z]+)\s+damage/i.exec(text) || [])[0] || '',
    mark: /hunter's mark/i.test(s.n) ? 'marked' : /^hex$/i.test(s.n) ? 'hexed' : /^bless$/i.test(s.n) ? 'blessed' : '',
  };
}
const ordinal = (n) => n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th');

/**
 * Every tile a player character has: { a: [...], b: [...], r: [...], t: [...traits] } in the order they show. `srdSpells`
 * is the SRD spell list (or [] while it loads). TM1.0.1: what the character's own sheet says comes in too (features,
 * feats, maneuvers: `fromSheet` tiles, whose hover card shows the player's own words), Shove is a bonus action for
 * everyone (the table's rule), and the Traits tab lists what is always on.
 */
export function characterTiles(c, srdSpells = []) {
  const T = { a: [], b: [], r: [], t: [] };
  const SHOVE_B = { ...STANDARD.find((s) => s.id === 'shove'), id: 'shove-b', m: 'Push a creature 5 ft away or knock it prone: Athletics against its Athletics or Acrobatics.', atk: 0,
    f: 'Normally needs Shield Master; at this table everyone can.', ann: 1 };
  if (!c) {
    for (const s of STANDARD) T.a.push(s);
    T.b.push(SHOVE_B);
    T.r.push(OPPORTUNITY, READIED);
    return T;
  }
  const sheet = sheetOf(c);
  const act = new Map(sheet.acts.map((a) => [norm(a.n), a]));
  const done = new Set(); // (the sheet's reading is shared between calls: never mark it)
  // the sheet's attack rows (the same row twice counts once); a row named like one of the sheet's bonus actions or
  // reactions ("Flurry of Blows", "Deflect Missiles Attack") goes in that tab, with that feature's cost
  const rows = [];
  for (const [i, w] of (c.atk || []).entries()) if (!rows.some(([, x]) => x.n === w.n && x.hit === w.hit && x.dmg === w.dmg)) rows.push([i, w]);
  const weapons = [];
  const moved = { b: [], r: [] };
  for (const [i, w] of rows) {
    const tile = weaponTile(w, i, c);
    const a = act.get(norm(w.n));
    if (a && (a.tab === 'b' || a.tab === 'r') && !/^unarmed strike/i.test(w.n)) {
      moved[a.tab].push({ ...tile, cost: a.cost, pdf: a.txt, fromSheet: 1, atk: 0 });
      done.add(a);
    } else weapons.push(tile);
  }
  const known = new Set();
  const push = (tab, t) => {
    const k = norm(t.n);
    if (known.has(tab + k)) return;
    known.add(tab + k);
    T[tab].push(t);
  };
  for (const w of weapons) push('a', w);
  const byName = new Map(srdSpells.map((s) => [s.n.toLowerCase(), s]));
  const spells = (c.spells || []).map((s, i) => {
    const name = s.n.replace(/^zzz_\s*/i, '').trim(); // D&D Beyond lists some swapped spells with a "zzz_" in front
    const t = spellTile({ ...s, n: name }, byName.get(name.toLowerCase()), c);
    // a spell a feat lets them cast once without a slot ("1/LR" in its notes: Shadow Touched…)
    if (t && /\b1\s*\/\s*LR\b/i.test(s.notes || '')) t.alt = { ['fr' + i]: 1 };
    return t;
  }).filter(Boolean);
  const rowNames = new Set(rows.map(([, w]) => norm(w.n)));
  for (const s of spells) if (!rowNames.has(norm(s.n))) push(s.tab, s); // a cantrip with its own attack row (Fire Bolt) shows once
  const ct = classTiles(c);
  // a built-in class tile the sheet also names keeps its rules, and shows the player's words
  const fromPdf = (t) => {
    const a = act.get(norm(t.n));
    if (!a) return t;
    done.add(a);
    return { ...t, pdf: a.txt, cost: t.cost || (a.use ? { [a.use]: 1 } : null), fromSheet: 1 };
  };
  const unarmed = rows.map(([, w]) => w).filter((w) => /^unarmed strike/i.test(w.n)).sort((x, y) => (y.hit || 0) - (x.hit || 0))[0];
  for (const t of ct.a) push('a', fromPdf(t));
  // what only the sheet knows: maneuvers, features, feats' actions
  const extra = { a: [], b: [], r: [] };
  for (const a of sheet.acts) {
    if (done.has(a) || !extra[a.tab]) continue;
    if (/^unarmed strike/i.test(a.n) && ct.b.some((t) => t.id === 'martial')) continue; // the monk's Martial Arts tile is it
    extra[a.tab].push(sheetTile(a, c));
  }
  for (const t of extra.a) push('a', t);
  T.a.push(...STANDARD.map((s) => ({ ...s, bon: s.chk ? (c.sk && c.sk[s.chk]) || 0 : undefined })));
  // two-weapon fighting: a bonus-action attack with the other light weapon
  const light = weapons.filter((w) => w.light && !w.ranged);
  if (light.length >= 2 || (light.length === 1 && /\b2\b|two|pair|\(x2\)/i.test((c.atk[light[0].w] || {}).n || ''))) {
    const w = light[light.length > 1 ? 1 : 0];
    const d = parseDamage(w.dmg);
    T.b.unshift({ ...w, id: 'offhand', n: 'Off-hand ' + w.n, m: 'Two-weapon fighting: after you attack with a light melee weapon, attack with the other one. No ability bonus to damage unless it’s negative.', atk: 0, offhand: 1,
      r: [['To hit', w.r[0][1]], ['Damage', d.dice.length ? d.dice.map((x) => 'd' + x).join('+').replace(/^d/, '1d') + (d.type ? ' ' + d.type : '') : w.dmg]] });
  }
  for (const t of moved.b) push('b', t);
  for (const t of ct.b) {
    const m = t.id === 'martial' && unarmed ? { ...t, hit: unarmed.hit, dmg: unarmed.dmg, r: [['To hit', (unarmed.hit >= 0 ? '+' : '') + unarmed.hit], ['Damage', unarmed.dmg]] } : t;
    push('b', fromPdf(m));
  }
  for (const t of extra.b) push('b', t);
  // feats the app knows: Polearm Master's butt-end attack
  const feats = new Set(sheet.feats.map((f) => norm(f).replace(/ (strength|dexterity|constitution|intelligence|wisdom|charisma)$/, '')));
  if (/polearm master/i.test(c.feats || '')) feats.add('polearm master');
  if (/\bsentinel\b/i.test(c.feats || '')) feats.add('sentinel');
  if (feats.has('polearm master')) {
    const pole = weapons.find((w) => /glaive|halberd|quarterstaff|spear|pike/i.test(w.n)) || weapons[0];
    if (pole) push('b', { ...pole, id: 'butt', n: 'Butt end', m: 'Polearm Master: after you attack with a glaive, halberd, quarterstaff or spear, a bonus-action attack with the other end (d4 bludgeoning).', dmg: '1d4 bludgeoning', atk: 0, i: 'sword' });
  }
  // Shove: a bonus action for everyone (the DM's table rule)
  push('b', { ...SHOVE_B, bon: (c.sk && c.sk.athletics) || 0 });
  push('r', OPPORTUNITY);
  for (const t of moved.r) push('r', t);
  for (const t of ct.r) push('r', fromPdf(t));
  for (const t of extra.r) push('r', t);
  if (feats.has('sentinel') && !T.r.some((t) => /sentinel/i.test(t.n))) {
    const melee = weapons.find((w) => !w.ranged);
    push('r', { ...(melee || {}), id: 'sentinel', i: 'sent', k: melee ? 'atk' : 'abil', n: 'Sentinel strike', m: 'Sentinel: when a creature within 5 ft attacks someone else, attack it.', aim: 'foe', rng: 5, atk: 0 });
  }
  push('r', READIED);
  // the Traits tab: what is always on (their own words on hover), and the maneuver DC
  for (const t of sheet.traits) T.t.push({ id: 't:' + norm(t.n), i: traitIcon(t), k: 'trait', n: t.n, sub: t.sub, m: FEATS[t.feat] ? FEATS[t.feat].m : '', pdf: t.txt, fromSheet: 1 });
  if (resourcesOf(c).some((r) => r.id === 'sup')) T.t.push({ id: 't:mdc', i: 'eye', k: 'trait', n: `Maneuver DC ${maneuverDC(c)}`, sub: 'battle master', m: '8 + proficiency + Strength or Dexterity: what targets save against (in play only the DM sees it).' });
  return T;
}
const traitIcon = (t) => (/sentinel|defen|armou?r|shield/i.test(t.n) ? 'sent' : /sight|vision|eye/i.test(t.n) ? 'eye' : /style|weapon|warrior|attack/i.test(t.n) ? 'sword' : t.sub === 'feat' ? 'star' : 'book');

// a tile for something the sheet names that the app doesn't know by name (or a maneuver it does)
function sheetTile(a, c) {
  const man = a.man ? MANEUVERS[a.man] : null;
  const ab = (k) => mod((c.ab && c.ab[k]) || 10);
  const t = {
    id: 'x:' + a.id, i: a.i || 'star', k: 'abil', n: a.n, m: man ? man.m : '', pdf: a.txt, fromSheet: 1, cost: a.cost || (a.use ? { [a.use]: 1 } : null),
    r: [...(a.cost && a.cost.sup ? [['Costs', '1 superiority die']] : []), ...(a.die && !a.cost ? [['Rolls', 'd' + a.die]] : [])], ann: 1,
  };
  if (a.free) t.free = 1;
  if (man) {
    t.man = a.man;
    t.when = man.when;
    t.supDie = 1;
    if (man.save) t.save = man.save;
    if (man.cond) t.cond = man.cond;
    if (man.dur) t.dur = man.dur;
    if (man.ally) Object.assign(t, { aim: 'ally', rng: 60 });
    if (man.alsoB) t.alsoB = 1;
    if (man.when === 'hit' || man.when === 'atk') t.r.push(['Offered', man.when === 'hit' ? 'after the DM says Hit' : 'while the DM decides']);
    if (man.when === 'missed' || man.when === 'dmg') t.r.push(['Offered', man.when === 'missed' ? 'when a melee attack on you misses' : 'when you take melee damage']);
    return t;
  }
  // a save in the sheet's words: the DC comes from the sheet (Stunning Strike's "DC 13") and goes to the DM, hidden
  if (a.save) Object.assign(t, { save: a.save.a, dc: a.save.dc });
  if (a.rng) Object.assign(t, { aim: 'foe', rng: a.rng });
  if (a.onHit) Object.assign(t, { aim: 'foe', rng: 5 });
  if (/stunned/i.test(a.txt)) t.cond = 'stunned';
  // a heal it rolls ("regain 1d10 + 3 HP")
  const heal = /regain\s+(\d*)d(\d+)\s*\+?\s*(\d+)?/i.exec(a.txt);
  if (heal) t.heal = [+heal[2], +(heal[3] || 0), +(heal[1] || 1)];
  void ab;
  return t;
}

/** An SRD monster's tiles (its attacks and abilities from its stat block, then the standard actions). */
export function monsterTiles(m) {
  const T = { a: [], b: [], r: [] };
  if (!m) return T;
  const bon = (k) => {
    const sk = new RegExp(k + '\\s*([+-]\\d+)', 'i').exec(m.sk || '');
    if (sk) return +sk[1];
    const ab = { athletics: 0, acrobatics: 1, stealth: 1, perception: 4 }[k];
    return Math.floor(((m.ab && m.ab[ab]) || 10) / 2) - 5;
  };
  for (const [n, text] of m.ac2 || []) {
    const hit = toHitOf(text);
    const r = rangeOf(text);
    const rider = saveRider(text);
    if (/^multiattack/i.test(n)) {
      T.a.push({ id: 'multi', i: 'multi', k: 'abil', n: 'Multiattack', m: text, r: [], multi: 1 });
      continue;
    }
    const dmg = (/Hit:\s*\d+\s*\(([^)]+)\)\s*([a-z]+)\s*damage/i.exec(text) || []);
    T.a.push({
      id: 'm:' + n, i: hit === null ? (rider ? 'burst' : 'abil') : r.ranged ? 'bow' : /bite|claw|tusk|horn|talon|sting/i.test(n) ? 'bite' : 'sword',
      k: hit === null ? 'abil' : 'atk', n, m: text, r: hit === null ? [] : [['To hit', (hit >= 0 ? '+' : '') + hit], ['Damage', dmg[1] ? `${dmg[1]} ${dmg[2] || ''}` : '—']],
      aim: hit === null ? (rider ? 'foe' : '') : 'foe', rng: r.rng, lng: r.lng, ranged: r.ranged, hit, dmg: dmg[1] ? `${dmg[1]} ${dmg[2] || ''}` : '', rider,
    });
  }
  for (const s of STANDARD) T.a.push({ ...s, bon: s.chk ? bon(s.chk) : undefined });
  for (const [n, text] of m.tr || []) {
    if (!/as a bonus action/i.test(text)) continue;
    if (/Disengage or Hide/i.test(text)) {
      T.b.push({ id: 'ne-dis', i: 'dis', k: 'abil', n: `${n}: Disengage`, m: text, r: [] });
      T.b.push({ id: 'ne-hide', i: 'hide', k: 'abil', n: `${n}: Hide`, m: text, r: [], chk: 'stealth', bon: bon('stealth') });
    } else if (/Dash/i.test(text)) T.b.push({ id: 'b:' + n, i: 'dash', k: 'abil', n, m: text, r: [], dash: 1 });
    else T.b.push({ id: 'b:' + n, i: 'abil', k: 'abil', n, m: text, r: [] });
  }
  const melee = T.a.find((t) => t.k === 'atk' && !t.ranged);
  T.r.push({ ...OPPORTUNITY, hit: melee ? melee.hit : null, dmg: melee ? melee.dmg : '', r: melee ? [['Uses', `${melee.n} ${melee.r[0][1]}`]] : [] });
  for (const [n, text] of m.tr || []) if (/\breaction\b/i.test(text)) T.r.push({ id: 'r:' + n, i: 'dodge', k: 'abil', n, m: text, r: [] });
  T.r.push(READIED);
  return T;
}

/** Feet between two tokens on the grid (5-ft squares, diagonals count 5 ft; their sizes count), 0 when touching. */
export function feetBetween(a, b, cell) {
  const ra = ((a.sz || 1) * cell) / 2;
  const rb = ((b.sz || 1) * cell) / 2;
  const dx = Math.max(0, Math.abs(a.x - b.x) - ra - rb);
  const dy = Math.max(0, Math.abs(a.y - b.y) - ra - rb);
  return (Math.round(Math.max(dx, dy) / cell) + 1) * 5;
}

const has = (t, c) => !!(t && Array.isArray(t.cond) && t.cond.includes(c));
/**
 * Advantage or disadvantage on an attack from the 2014 conditions and range: { adv: 1 | -1 | 0, why: [...], crit }.
 * `ft` is the distance, `tile` the attack (ranged, rng, lng).
 */
export function attackMods(attacker, target, tile, ft) {
  const plus = [];
  const minus = [];
  if (has(attacker, 'invisible')) plus.push('you are invisible');
  if (has(attacker, 'poisoned')) minus.push('you are poisoned');
  if (has(attacker, 'blinded')) minus.push('you are blinded');
  if (has(attacker, 'prone')) minus.push('you are prone');
  if (has(attacker, 'restrained')) minus.push('you are restrained');
  if (has(attacker, 'frightened')) minus.push('you are frightened');
  if (has(target, 'invisible')) minus.push('target invisible');
  if (has(target, 'dodging')) minus.push('target is dodging');
  if (has(target, 'blinded')) plus.push('target blinded');
  if (has(target, 'restrained')) plus.push('target restrained');
  for (const c of ['paralyzed', 'stunned', 'unconscious', 'petrified']) if (has(target, c)) plus.push('target ' + c);
  if (has(target, 'prone')) (ft <= 5 ? plus : minus).push(ft <= 5 ? 'target prone' : 'target prone (ranged)');
  if (tile && tile.lng && ft > tile.rng && ft <= tile.lng) minus.push('long range');
  if (tile && tile.ranged && attacker && attacker.near) minus.push('enemy within 5 ft');
  const adv = plus.length && !minus.length ? 1 : minus.length && !plus.length ? -1 : 0;
  const crit = ft <= 5 && (has(target, 'paralyzed') || has(target, 'unconscious'));
  const why = adv === 1 ? plus : adv === -1 ? minus : plus.length ? [...plus, ...minus] : [];
  return { adv, why, crit };
}

/** Whether a tile can be paid for now (slots, class counters), and the reason when it can't. */
export function canPay(tile, { slots = [], res = {}, max = {} } = {}) {
  const cost = tile && tile.cost;
  if (!cost) return { ok: true };
  if (cost.slot) {
    const free = slots.filter((s) => s.lvl >= cost.slot && s.used < s.n);
    return free.length ? { ok: true, lvl: free[0].lvl, pact: !!free[0].pact } : { ok: false, why: `No ${ordinal(cost.slot)}-level slots left` };
  }
  for (const k in cost) {
    if (!(k in max)) return { ok: false, why: 'Not available' };
    if ((res[k] || 0) + cost[k] > max[k]) return { ok: false, why: `Not enough ${k === 'ki' ? 'ki' : 'uses'} left` };
  }
  return { ok: true };
}

/** Conditions that set speed to 0 (the movement lock asks before moving) and those that only slow you. */
export const SPEED_ZERO = ['grappled', 'restrained', 'paralyzed', 'stunned', 'petrified', 'unconscious'];

/** Durations the DM can pick for a condition, in seconds (6 s = 1 turn); 0 = until removed. */
export const DURATIONS = [[0, 'Until removed'], [6, '1 turn'], [60, '1 minute'], [600, '10 minutes'], [3600, '1 hour'], [28800, '8 hours']];
