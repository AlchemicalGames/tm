// TM1.11.0: the Lab's sample party (made up, SRD 5.1 only): four 5th-level characters whose sheets give each one a
// sample action bar on the Lab's table (lab-mode.js). The same shape a D&D Beyond PDF gives (rules/character.js).
const SK = ['acrobatics', 'animal', 'arcana', 'athletics', 'deception', 'history', 'insight', 'intimidation', 'investigation', 'medicine', 'nature', 'perception', 'performance', 'persuasion', 'religion', 'sleight', 'stealth', 'survival'];
const SK_AB = { acrobatics: 'dex', animal: 'wis', arcana: 'int', athletics: 'str', deception: 'cha', history: 'int', insight: 'wis', intimidation: 'cha', investigation: 'int', medicine: 'wis', nature: 'int', perception: 'wis', performance: 'cha', persuasion: 'cha', religion: 'int', sleight: 'dex', stealth: 'dex', survival: 'wis' };
const mod = (n) => Math.floor((n - 10) / 2);
const spell = (n, lvl, save = '') => ({ n, lvl, src: '', save, time: '', range: '', comp: '', dur: '', notes: '' });

function sheet({ lvl = 5, nm, cls, ab, svp, skp, ske = [], hp, ac, speed = 30, hdie, atk, sc = null, spells = [], slots = {}, feats, acts = '', gear = [], pc }) {
  const prof = 2 + Math.floor((lvl - 1) / 4);
  const sv = Object.fromEntries(Object.entries(ab).map(([k, v]) => [k, mod(v) + (svp.includes(k) ? prof : 0)]));
  const sk = Object.fromEntries(SK.map((k) => [k, mod(ab[SK_AB[k]]) + (ske.includes(k) ? 2 * prof : skp.includes(k) ? prof : 0)]));
  return { v: 1, id: '', nm, cls, lvl, race: 'Human', bg: '', align: '', ab, sv, svp, sk, skp, ske, prof, ac, hp, speed, spd: `${speed} ft. (Walking)`, init: mod(ab.dex), hdie, hdn: lvl,
    pas: { per: 10 + sk.perception, ins: 10 + sk.insight, inv: 10 + sk.investigation }, senses: '', def: '', profs: '', atk, sc, spells, slots, pact: null, feats, acts, gear, src: 'lab', pc, pd: '', at: 0 };
}

/** The four sample characters, by the Lab's token ids. */
export const PARTY = {
  F: sheet({
    nm: 'Fighter', cls: 'Fighter 5', ab: { str: 17, dex: 13, con: 16, int: 10, wis: 12, cha: 8 }, svp: ['str', 'con'], skp: ['athletics', 'perception'], hp: 49, ac: 18, hdie: 10, pc: '#3f7fd8',
    atk: [{ n: 'Longsword', hit: 6, dmg: '1d8+3 Slashing', notes: 'Martial, Versatile' }, { n: 'Javelin', hit: 6, dmg: '1d6+3 Piercing', notes: 'Simple, Thrown, Range (30/120)' }, { n: 'Heavy Crossbow', hit: 4, dmg: '1d10+1 Piercing', notes: 'Martial, Heavy, Loading, Range (100/400)' }],
    feats: '=== FIGHTER FEATURES ===\n\n* Fighting Style • SRD\nDefense: +1 AC while wearing armour.\n\n* Second Wind • SRD\nOnce per short rest, as a bonus action, regain 1d10 + 5 HP.\n\n   | 1 / Short Rest • 1 Bonus Action\n\n* Action Surge • SRD\nTake one more action this turn.\n\n   | 1 / Short Rest • Special\n\n* Martial Archetype • SRD\n\n   | Champion\n\n* Improved Critical • SRD\nYour weapon attacks score a critical hit on a roll of 19 or 20.\n\n* Extra Attack • SRD\nAttack twice when you take the Attack action.',
    gear: [{ n: 'Chain Mail', q: 1 }, { n: 'Shield', q: 1 }, { n: 'Longsword', q: 1 }, { n: 'Javelin', q: 4 }, { n: 'Heavy Crossbow', q: 1 }, { n: 'Crossbow bolts', q: 20 }, { n: 'Potion of Healing', q: 2 }, { n: 'Potion of Giant Strength (Hill)', q: 1 }],
  }),
  C: sheet({
    nm: 'Cleric', cls: 'Cleric 5', ab: { str: 14, dex: 10, con: 14, int: 10, wis: 17, cha: 12 }, svp: ['wis', 'cha'], skp: ['insight', 'medicine', 'religion'], hp: 38, ac: 18, hdie: 8, pc: '#d9a930',
    atk: [{ n: 'Mace', hit: 5, dmg: '1d6+2 Bludgeoning', notes: 'Simple' }],
    sc: { ab: 'WIS', dc: 14, atk: 6, cls: 'Cleric' },
    spells: [spell('Sacred Flame', 0, 'DEX 14'), spell('Guidance', 0), spell('Spare the Dying', 0), spell('Bless', 1), spell('Cure Wounds', 1), spell('Healing Word', 1), spell('Guiding Bolt', 1), spell('Inflict Wounds', 1),
      spell('Hold Person', 2, 'WIS 14'), spell('Spiritual Weapon', 2), spell('Lesser Restoration', 2), spell('Spirit Guardians', 3, 'WIS 14'), spell('Mass Healing Word', 3), spell('Revivify', 3)],
    slots: { 1: 4, 2: 3, 3: 2 },
    feats: '=== CLERIC FEATURES ===\n\n* Spellcasting • SRD\n\n* Divine Domain • SRD\n\n   | Life Domain\n\n* Disciple of Life • SRD\nHealing spells of 1st level or higher heal an extra 2 + the spell’s level.\n\n* Channel Divinity • SRD\n\n   | 1 / Short Rest • 1 Action\n\n* Channel Divinity: Turn Undead • SRD\nEach undead within 30 ft that can see or hear you makes a WIS save or is turned for 1 minute.\n\n   | 1 Action\n\n* Channel Divinity: Preserve Life • SRD\nRestore up to 25 HP, split among creatures within 30 ft.\n\n   | 1 Action\n\n* Destroy Undead • SRD\nUndead of CR 1/2 or lower that fail the save against Turn Undead are destroyed.',
    gear: [{ n: 'Chain Mail', q: 1 }, { n: 'Shield', q: 1 }, { n: 'Mace', q: 1 }, { n: 'Holy Symbol', q: 1 }, { n: 'Healer’s Kit', q: 1 }, { n: 'Holy Water', q: 2 }],
  }),
  W: sheet({
    nm: 'Wizard', cls: 'Wizard 5', ab: { str: 8, dex: 14, con: 14, int: 17, wis: 12, cha: 10 }, svp: ['int', 'wis'], skp: ['arcana', 'investigation'], hp: 32, ac: 12, hdie: 6, pc: '#8a5ad8',
    atk: [{ n: 'Dagger', hit: 5, dmg: '1d4+2 Piercing', notes: 'Simple, Finesse, Light, Thrown, Range (20/60)' }],
    sc: { ab: 'INT', dc: 14, atk: 6, cls: 'Wizard' },
    spells: [spell('Fire Bolt', 0), spell('Ray of Frost', 0), spell('Shocking Grasp', 0), spell('Mage Hand', 0), spell('Magic Missile', 1), spell('Shield', 1), spell('Burning Hands', 1, 'DEX 14'), spell('Sleep', 1), spell('Mage Armor', 1),
      spell('Scorching Ray', 2), spell('Misty Step', 2), spell('Hold Person', 2, 'WIS 14'), spell('Web', 2, 'DEX 14'), spell('Fireball', 3, 'DEX 14'), spell('Lightning Bolt', 3, 'DEX 14'), spell('Counterspell', 3)],
    slots: { 1: 4, 2: 3, 3: 2 },
    feats: '=== WIZARD FEATURES ===\n\n* Spellcasting • SRD\n\n* Arcane Recovery • SRD\nOnce a day, after a short rest, recover spell slots adding up to 3 levels.\n\n   | 1 / Long Rest • Special\n\n* Arcane Tradition • SRD\n\n   | School of Evocation\n\n* Sculpt Spells • SRD\nChoose up to 1 + the spell’s level creatures to be safe from your evocation spells.',
    gear: [{ n: 'Dagger', q: 1 }, { n: 'Arcane Focus', q: 1 }, { n: 'Spellbook', q: 1 }, { n: 'Potion of Resistance', q: 1 }, { n: 'Alchemist’s Fire', q: 1 }],
  }),
  R: sheet({
    nm: 'Rogue', cls: 'Rogue 5', ab: { str: 10, dex: 17, con: 14, int: 12, wis: 12, cha: 12 }, svp: ['dex', 'int'], skp: ['acrobatics', 'deception', 'perception', 'sleight'], ske: ['stealth', 'investigation'], hp: 38, ac: 15, hdie: 8, pc: '#3fa87a',
    atk: [{ n: 'Shortsword', hit: 6, dmg: '1d6+3 Piercing', notes: 'Martial, Finesse, Light' }, { n: 'Shortbow', hit: 6, dmg: '1d6+3 Piercing', notes: 'Simple, Range (80/320)' }, { n: 'Dagger', hit: 6, dmg: '1d4+3 Piercing', notes: 'Simple, Finesse, Light, Thrown, Range (20/60)' }],
    feats: '=== ROGUE FEATURES ===\n\n* Expertise • SRD\n\n* Sneak Attack • SRD\nOnce per turn, 3d6 extra damage on a hit with a finesse or ranged weapon when you have advantage or an ally is next to the target.\n\n* Cunning Action • SRD\nDash, Disengage or Hide as a bonus action.\n\n   | 1 Bonus Action\n\n* Roguish Archetype • SRD\n\n   | Thief\n\n* Fast Hands • SRD\nUse an object or Sleight of Hand as a bonus action.\n\n* Uncanny Dodge • SRD\nWhen an attacker you can see hits you, halve the damage.\n\n   | 1 Reaction',
    gear: [{ n: 'Leather Armor', q: 1 }, { n: 'Shortsword', q: 1 }, { n: 'Shortbow', q: 1 }, { n: 'Dagger', q: 2 }, { n: 'Thieves’ Tools', q: 1 }, { n: 'Arrows', q: 20 }, { n: 'Potion of Climbing', q: 1 }, { n: 'Caltrops', q: 1 }],
  }),
};

// ---- TM1.13.0: a character of any SRD class at any level (the Lab's class and level picker), made up from the class
// file: its features (with the SRD subclass and every option named, so all of them show), a weapon or two, and the
// spells and slots a caster of that level has. Not a real build: enough to see each feature on the bar.
const C = {
  barbarian: { ab: [16, 14, 16, 8, 12, 10], sv: ['str', 'con'], hd: 12, ac: (a) => 10 + mod(a.dex) + mod(a.con), w: ['Greataxe', 'Handaxe'] },
  bard: { ab: [8, 14, 14, 12, 10, 16], sv: ['dex', 'cha'], hd: 8, ac: (a) => 11 + mod(a.dex), w: ['Rapier'], cast: 'cha', full: 1 },
  cleric: { ab: [14, 10, 14, 10, 16, 12], sv: ['wis', 'cha'], hd: 8, ac: () => 18, w: ['Mace'], cast: 'wis', full: 1 },
  druid: { ab: [10, 14, 14, 12, 16, 8], sv: ['int', 'wis'], hd: 8, ac: (a) => 13 + mod(a.dex), w: ['Quarterstaff'], cast: 'wis', full: 1 },
  fighter: { ab: [16, 14, 16, 10, 12, 8], sv: ['str', 'con'], hd: 10, ac: () => 18, w: ['Longsword', 'Heavy Crossbow'] },
  monk: { ab: [10, 16, 14, 10, 16, 8], sv: ['str', 'dex'], hd: 8, ac: (a) => 10 + mod(a.dex) + mod(a.wis), w: ['Shortsword'] },
  paladin: { ab: [16, 10, 14, 8, 10, 16], sv: ['wis', 'cha'], hd: 10, ac: () => 18, w: ['Longsword', 'Javelin'], cast: 'cha', half: 1 },
  ranger: { ab: [12, 16, 14, 10, 14, 8], sv: ['str', 'dex'], hd: 10, ac: (a) => 14 + Math.min(2, mod(a.dex)), w: ['Longbow', 'Shortsword'], cast: 'wis', half: 1 },
  rogue: { ab: [10, 16, 14, 12, 12, 12], sv: ['dex', 'int'], hd: 8, ac: (a) => 11 + mod(a.dex), w: ['Shortsword', 'Shortbow', 'Dagger'] },
  sorcerer: { ab: [8, 14, 14, 10, 12, 16], sv: ['con', 'cha'], hd: 6, ac: (a) => 13 + mod(a.dex), w: ['Dagger'], cast: 'cha', full: 1 },
  warlock: { ab: [8, 14, 14, 10, 12, 16], sv: ['wis', 'cha'], hd: 8, ac: (a) => 11 + mod(a.dex), w: ['Dagger'], cast: 'cha', pact: 1 },
  wizard: { ab: [8, 14, 14, 16, 12, 10], sv: ['int', 'wis'], hd: 6, ac: (a) => 10 + mod(a.dex), w: ['Dagger'], cast: 'int', full: 1 },
};
const W = {
  Greataxe: ['1d12', 'Slashing', 'Martial, Heavy, Two-Handed', 'str'], Handaxe: ['1d6', 'Slashing', 'Simple, Light, Thrown, Range (20/60)', 'str'],
  Rapier: ['1d8', 'Piercing', 'Martial, Finesse', 'dex'], Mace: ['1d6', 'Bludgeoning', 'Simple', 'str'], Quarterstaff: ['1d6', 'Bludgeoning', 'Simple, Versatile', 'str'],
  Longsword: ['1d8', 'Slashing', 'Martial, Versatile', 'str'], 'Heavy Crossbow': ['1d10', 'Piercing', 'Martial, Heavy, Loading, Range (100/400)', 'dex'],
  Shortsword: ['1d6', 'Piercing', 'Martial, Finesse, Light', 'dex'], Javelin: ['1d6', 'Piercing', 'Simple, Thrown, Range (30/120)', 'str'],
  Longbow: ['1d8', 'Piercing', 'Martial, Heavy, Two-Handed, Range (150/600)', 'dex'], Shortbow: ['1d6', 'Piercing', 'Simple, Range (80/320)', 'dex'],
  Dagger: ['1d4', 'Piercing', 'Simple, Finesse, Light, Thrown, Range (20/60)', 'dex'],
};
// a few SRD spells each class knows, by spell level (cantrips first), with the ability their save uses
const SP = {
  bard: [['Vicious Mockery'], ['Healing Word', 'Thunderwave'], ['Hold Person'], ['Hypnotic Pattern'], ['Polymorph'], ['Mass Cure Wounds']],
  cleric: [['Sacred Flame'], ['Bless', 'Cure Wounds', 'Guiding Bolt'], ['Spiritual Weapon', 'Hold Person'], ['Spirit Guardians'], ['Guardian of Faith'], ['Flame Strike']],
  druid: [['Produce Flame'], ['Entangle', 'Healing Word'], ['Moonbeam'], ['Call Lightning'], ['Ice Storm'], ['Insect Plague']],
  paladin: [[], ['Bless', 'Cure Wounds'], ['Branding Smite'], ['Revivify'], ['Death Ward'], ['Destructive Wave']],
  ranger: [[], ['Hunter’s Mark', 'Cure Wounds'], ['Spike Growth'], ['Lightning Arrow'], ['Freedom of Movement'], ['Swift Quiver']],
  sorcerer: [['Fire Bolt', 'Ray of Frost'], ['Magic Missile', 'Shield'], ['Scorching Ray', 'Hold Person'], ['Fireball'], ['Ice Storm'], ['Cone of Cold']],
  warlock: [['Eldritch Blast'], ['Hex', 'Armor of Agathys'], ['Misty Step'], ['Hunger of Hadar'], ['Blight'], ['Hold Monster']],
  wizard: [['Fire Bolt', 'Shocking Grasp'], ['Magic Missile', 'Shield', 'Burning Hands'], ['Scorching Ray', 'Web'], ['Fireball', 'Counterspell'], ['Ice Storm'], ['Cone of Cold']],
};
const SAVE = { 'Vicious Mockery': 'wis', Thunderwave: 'con', 'Hold Person': 'wis', 'Hypnotic Pattern': 'wis', 'Sacred Flame': 'dex', 'Spirit Guardians': 'wis', 'Guardian of Faith': 'dex', 'Flame Strike': 'dex',
  Entangle: 'str', Moonbeam: 'con', 'Call Lightning': 'dex', 'Ice Storm': 'dex', 'Insect Plague': 'con', 'Destructive Wave': 'con', 'Spike Growth': 'dex', 'Lightning Arrow': 'dex', 'Burning Hands': 'dex',
  Web: 'dex', Fireball: 'dex', 'Cone of Cold': 'con', 'Hunger of Hadar': 'dex', Blight: 'con', 'Hold Monster': 'wis' };
const FULL = [[], [2], [3], [4, 2], [4, 3], [4, 3, 2], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1, 1], [4, 3, 3, 3, 3, 1, 1, 1, 1], [4, 3, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 3, 2, 2, 1, 1]];
const AB = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

/** A made-up sheet for class k at level L; file is { slots, subName } (that class's slots, for its features). */
export function labSheet(k, L, file) {
  const D = C[k];
  const main = D.cast || (D.ab[1] > D.ab[0] ? 'dex' : 'str');
  const ab = Object.fromEntries(AB.map((a, i) => [a, Math.min(20, D.ab[i] + (a === main ? 2 * Math.min(2, Math.floor(L / 4)) : 0))])); // improvements to the main ability
  const prof = 2 + Math.floor((L - 1) / 4);
  const atk = D.w.map((n) => {
    const [d, t, notes, a] = W[n];
    const m = mod(ab[/Finesse/.test(notes) && ab.dex > ab.str ? 'dex' : a]);
    return { n, hit: m + prof, dmg: `${d}+${m} ${t}`, notes };
  });
  let slots = {};
  let pact = null;
  if (D.full) slots = Object.fromEntries(FULL[L].map((n, i) => [i + 1, n]));
  if (D.half && L >= 2) slots = Object.fromEntries(FULL[Math.ceil(L / 2)].map((n, i) => [i + 1, n]));
  if (D.pact) pact = { lvl: Math.min(5, Math.ceil(L / 2)), n: L >= 17 ? 4 : L >= 11 ? 3 : L >= 2 ? 2 : 1 };
  const top = D.pact ? pact.lvl : Object.keys(slots).length;
  const dc = D.cast ? 8 + prof + mod(ab[D.cast]) : 0;
  const spells = D.cast ? (SP[k] || []).flatMap((names, lv) => (lv <= top ? names.map((n) => spell(n, lv, SAVE[n] ? `${SAVE[n].toUpperCase()} ${dc}` : '')) : [])) : [];
  const own = file.slots.filter((s) => s.lvl <= L);
  // TM1.14.0: book features picked in the Lab (a subclass's, feats), named like a sheet names them
  const more = (file.extra || []).map((s) => `* ${s.name} • ${s.src || 'BOOK'}\n${String(s.does || '').replace(/\{\w+\}/g, '')}`);
  const feats = [`=== ${k.toUpperCase()} FEATURES ===`, `* ${file.subName} • SRD`, ...own.map((s) => `* ${s.name} • SRD\n${String(s.does || '').replace(/\{\w+\}/g, '')}`), ...more].join('\n\n');
  const hp = D.hd + mod(ab.con) + (L - 1) * (D.hd / 2 + 1 + mod(ab.con));
  const nm = k[0].toUpperCase() + k.slice(1);
  const c = sheet({ lvl: L, nm, cls: `${nm} ${L}`, ab, svp: D.sv, skp: ['perception', 'athletics', 'stealth'], hp, ac: D.ac(ab), hdie: D.hd, atk, spells, slots, feats,
    sc: D.cast ? { ab: D.cast.toUpperCase(), dc, atk: prof + mod(ab[D.cast]), cls: nm } : null, gear: [...D.w.map((n) => ({ n, q: 1 })), { n: 'Potion of Healing', q: 1 }], pc: '#3f7fd8' });
  c.pact = pact;
  return c;
}
