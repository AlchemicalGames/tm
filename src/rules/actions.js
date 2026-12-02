// TM1.0: what a creature can do on its turn, for the Action bar (locked design: tm1/mockups/hud-1.0-mockup.html). Pure
// functions: the tiles a character or an SRD monster has, sorted into the Action, Bonus action and Reaction tabs; class
// counters (ki, rage…); Extra Attack; distances; advantage and disadvantage from conditions; save riders in monster
// attacks; spell areas from the SRD spell text. D&D 5E 2014, SRD 5.1. Rules help, never enforce: nothing here blocks
// anything, the callers only show it.
import { mod, parseDamage, toHitOf, classKeyOf } from './character.js';

/** Tile kinds and the colour of their icon: attacks red, spells blue, class abilities orange, interactions green,
 *  combat moves yellow. */
export const KINDS = {
  atk: { n: 'Attack', c: '#ef5a50' },
  spell: { n: 'Spell', c: '#5aa9ff' },
  abil: { n: 'Ability', c: '#f39a3d' },
  int: { n: 'Interaction', c: '#5cc970' },
  mech: { n: 'Combat move', c: '#e6c84a' },
};
export const TABS = ['a', 'b', 'r'];
export const TAB_NAMES = { a: 'Action', b: 'Bonus action', r: 'Reaction' };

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

/** Attacks one Attack action makes (Extra Attack, 2014). */
export function attacksPerAction(c) {
  const k = classKeyOf(c && c.cls);
  const L = (c && c.lvl) || 1;
  // a multiclass sheet ("Fighter 5 / Rogue 2"): the first class's level is what counts for Extra Attack
  const m = /([A-Za-z]+)\s+(\d+)/.exec(String((c && c.cls) || ''));
  const lvl = m ? +m[2] : L;
  if (k === 'fighter') return lvl >= 20 ? 4 : lvl >= 11 ? 3 : lvl >= 5 ? 2 : 1;
  if (['barbarian', 'monk', 'paladin', 'ranger'].includes(k) && lvl >= 5) return 2;
  return 1;
}

/** Class counters shown as orbs beside the spell slots: [{ id, n, max, per: 'short'|'long' }]. */
export function resourcesOf(c) {
  const k = classKeyOf(c && c.cls);
  const L = (c && c.lvl) || 1;
  const out = [];
  if (k === 'monk' && L >= 2) out.push({ id: 'ki', n: 'Ki', max: L, per: 'short' });
  if (k === 'barbarian') out.push({ id: 'rage', n: 'Rage', max: L >= 20 ? 99 : L >= 17 ? 6 : L >= 12 ? 5 : L >= 6 ? 4 : L >= 3 ? 3 : 2, per: 'long' });
  if (k === 'sorcerer' && L >= 2) out.push({ id: 'sp', n: 'Sorcery', max: L, per: 'long' });
  if (k === 'bard') out.push({ id: 'bi', n: 'Inspiration', max: Math.max(1, mod((c.ab && c.ab.cha) || 10)), per: L >= 5 ? 'short' : 'long' });
  if (k === 'cleric' && L >= 2) out.push({ id: 'cd', n: 'Channel', max: L >= 18 ? 3 : L >= 6 ? 2 : 1, per: 'short' });
  if (k === 'paladin' && L >= 3) out.push({ id: 'cd', n: 'Channel', max: 1, per: 'short' });
  if (k === 'druid' && L >= 2) out.push({ id: 'ws', n: 'Wild Shape', max: 2, per: 'short' });
  if (k === 'fighter') {
    out.push({ id: 'sw', n: 'Second Wind', max: 1, per: 'short' });
    if (L >= 2) out.push({ id: 'as', n: 'Action Surge', max: L >= 17 ? 2 : 1, per: 'short' });
  }
  // the bar has room for three counters of at most nine orbs (a level 20 barbarian's unlimited rages show as nine)
  return out.slice(0, 3).map((r) => ({ ...r, max: Math.min(9, r.max) }));
}

// class features that are tiles of their own (2014 PHB / SRD wording, one line each)
function classTiles(c) {
  const k = classKeyOf(c && c.cls);
  const L = (c && c.lvl) || 1;
  const T = { a: [], b: [], r: [] };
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
    add('b', { id: 'secondwind', i: 'heal', n: 'Second Wind', m: 'Regain 1d10 + your fighter level HP. Once per short rest.', cost: { sw: 1 }, heal: [10, L] });
    if (L >= 2) add('a', { id: 'surge', i: 'surge', n: 'Action Surge', m: 'Take one more action this turn. Once per short rest.', cost: { as: 1 }, free: 1, surge: 1 });
  }
  if (k === 'barbarian') add('b', { id: 'rage', i: 'rage', n: 'Rage', m: 'Advantage on Strength checks and saves, bonus melee damage, resistance to bludgeoning, piercing and slashing. 1 minute.', cost: { rage: 1 }, self: 'raging' });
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
  return T;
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
 * Every tile a player character has: { a: [...], b: [...], r: [...] } in the order they show. `srdSpells` is the SRD
 * spell list (or [] while it loads); `bon` a check's bonus: (skill) => number.
 */
export function characterTiles(c, srdSpells = []) {
  const T = { a: [], b: [], r: [] };
  if (!c) {
    for (const s of STANDARD) T.a.push(s);
    T.r.push(OPPORTUNITY, READIED);
    return T;
  }
  const weapons = (c.atk || []).map((w, i) => weaponTile(w, i, c));
  T.a.push(...weapons);
  const byName = new Map(srdSpells.map((s) => [s.n.toLowerCase(), s]));
  const spells = (c.spells || []).map((s) => spellTile(s, byName.get(s.n.toLowerCase()), c)).filter(Boolean);
  for (const s of spells) T[s.tab].push(s);
  const ct = classTiles(c);
  T.a.push(...ct.a);
  T.a.push(...STANDARD.map((s) => ({ ...s, bon: s.chk ? (c.sk && c.sk[s.chk]) || 0 : undefined })));
  // two-weapon fighting: a bonus-action attack with the other light weapon
  const light = weapons.filter((w) => w.light && !w.ranged);
  if (light.length >= 2 || (light.length === 1 && /\b2\b|two|pair|\(x2\)/i.test((c.atk[light[0].w] || {}).n || ''))) {
    const w = light[light.length > 1 ? 1 : 0];
    const d = parseDamage(w.dmg);
    T.b.unshift({ ...w, id: 'offhand', n: 'Off-hand ' + w.n, m: 'Two-weapon fighting: after you attack with a light melee weapon, attack with the other one. No ability bonus to damage unless it’s negative.', atk: 0, offhand: 1,
      r: [['To hit', w.r[0][1]], ['Damage', d.dice.length ? d.dice.map((x) => 'd' + x).join('+').replace(/^d/, '1d') + (d.type ? ' ' + d.type : '') : w.dmg]] });
  }
  T.b.push(...ct.b);
  // Shield Master: a shove as a bonus action
  if (/shield master/i.test(c.feats || '')) T.b.push({ ...STANDARD.find((s) => s.id === 'shove'), id: 'sm-shove', n: 'Shove (Shield Master)', m: 'Shield Master: after you take the Attack action, shove with your shield as a bonus action.', atk: 0, bon: (c.sk && c.sk.athletics) || 0 });
  T.r.unshift(OPPORTUNITY);
  T.r.push(...ct.r, READIED);
  return T;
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
