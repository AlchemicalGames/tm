// TM1.11.0: the Lab's sample party (made up, SRD 5.1 only): four 5th-level characters whose sheets give each one a
// sample action bar on the Lab's table (lab-mode.js). The same shape a D&D Beyond PDF gives (rules/character.js).
const SK = ['acrobatics', 'animal', 'arcana', 'athletics', 'deception', 'history', 'insight', 'intimidation', 'investigation', 'medicine', 'nature', 'perception', 'performance', 'persuasion', 'religion', 'sleight', 'stealth', 'survival'];
const SK_AB = { acrobatics: 'dex', animal: 'wis', arcana: 'int', athletics: 'str', deception: 'cha', history: 'int', insight: 'wis', intimidation: 'cha', investigation: 'int', medicine: 'wis', nature: 'int', perception: 'wis', performance: 'cha', persuasion: 'cha', religion: 'int', sleight: 'dex', stealth: 'dex', survival: 'wis' };
const mod = (n) => Math.floor((n - 10) / 2);
const spell = (n, lvl, save = '') => ({ n, lvl, src: '', save, time: '', range: '', comp: '', dur: '', notes: '' });

function sheet({ nm, cls, ab, svp, skp, ske = [], hp, ac, speed = 30, hdie, atk, sc = null, spells = [], slots = {}, feats, acts = '', gear = [], pc }) {
  const prof = 3;
  const sv = Object.fromEntries(Object.entries(ab).map(([k, v]) => [k, mod(v) + (svp.includes(k) ? prof : 0)]));
  const sk = Object.fromEntries(SK.map((k) => [k, mod(ab[SK_AB[k]]) + (ske.includes(k) ? 2 * prof : skp.includes(k) ? prof : 0)]));
  return { v: 1, id: '', nm, cls, lvl: 5, race: 'Human', bg: '', align: '', ab, sv, svp, sk, skp, ske, prof, ac, hp, speed, spd: `${speed} ft. (Walking)`, init: mod(ab.dex), hdie, hdn: 5,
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
