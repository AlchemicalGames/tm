// TM1.17.0: the data behind the DM's quick NPC maker (npc-make.js): the SRD 5.1 races and classes as a made-up NPC
// needs them (ability bonuses, starting armour and weapons, skill picks, the class features by level with the SRD
// subclass, a short list of SRD spells per class). Our own short words; SRD 5.1 only. Also the weapon and spell-slot
// tables the Lab's sample party uses (apps/table/lab-party.js).

/** Full casters' spell slots by class level: FULL[L] = [1st, 2nd, …]. Half casters use FULL[ceil(L / 2)]. */
export const FULL = [[], [2], [3], [4, 2], [4, 3], [4, 3, 2], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1, 1], [4, 3, 3, 3, 3, 1, 1, 1, 1], [4, 3, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 3, 2, 2, 1, 1]];

/** SRD weapons: name → [damage die, type, properties as a sheet prints them, the ability it uses]. */
export const W = {
  Greataxe: ['1d12', 'Slashing', 'Martial, Heavy, Two-Handed', 'str'], Handaxe: ['1d6', 'Slashing', 'Simple, Light, Thrown, Range (20/60)', 'str'],
  Rapier: ['1d8', 'Piercing', 'Martial, Finesse', 'dex'], Mace: ['1d6', 'Bludgeoning', 'Simple', 'str'], Quarterstaff: ['1d6', 'Bludgeoning', 'Simple, Versatile', 'str'],
  Longsword: ['1d8', 'Slashing', 'Martial, Versatile', 'str'], 'Heavy Crossbow': ['1d10', 'Piercing', 'Martial, Heavy, Loading, Range (100/400)', 'dex'],
  Shortsword: ['1d6', 'Piercing', 'Martial, Finesse, Light', 'dex'], Javelin: ['1d6', 'Piercing', 'Simple, Thrown, Range (30/120)', 'str'],
  Longbow: ['1d8', 'Piercing', 'Martial, Heavy, Two-Handed, Range (150/600)', 'dex'], Shortbow: ['1d6', 'Piercing', 'Simple, Range (80/320)', 'dex'],
  Dagger: ['1d4', 'Piercing', 'Simple, Finesse, Light, Thrown, Range (20/60)', 'dex'],
  // TM1.17.0: more for the NPC maker
  Club: ['1d4', 'Bludgeoning', 'Simple, Light', 'str'], 'Light Crossbow': ['1d8', 'Piercing', 'Simple, Loading, Two-Handed, Range (80/320)', 'dex'],
  Scimitar: ['1d6', 'Slashing', 'Martial, Finesse, Light', 'dex'], Dart: ['1d4', 'Piercing', 'Simple, Finesse, Thrown, Range (20/60)', 'dex'],
};
/** Ammunition a ranged weapon needs, and how much an NPC carries. */
export const AMMO = { 'Light Crossbow': ['Crossbow bolts', 20], 'Heavy Crossbow': ['Crossbow bolts', 20], Longbow: ['Arrows', 20], Shortbow: ['Arrows', 20] };

/** Armour: base AC, the most Dex it adds (null: all of it). */
export const ARMOUR = { 'Leather Armor': [11, null], 'Scale Mail': [14, 2], 'Chain Mail': [16, 0] };

// A trait: [name, our short words, a use line ("1 / Short Rest • 1 Action") or ''].
/** The nine SRD races. `ab`: ability bonuses (`any: 2`: the Half-Elf's +1 to the two best others), `dv`: darkvision in feet. */
export const NPC_RACES = [
  { k: 'dwarf', n: 'Dwarf (Hill)', ab: { con: 2, wis: 1 }, size: 'Medium', speed: 25, dv: 60, hpLvl: 1, def: 'Resistances: Poison', lang: 'Common, Dwarvish',
    weapons: 'Battleaxe, Handaxe, Light Hammer, Warhammer', traits: [
      ['Darkvision', 'See in dim light within 60 ft. as if bright, and in darkness as if dim.'],
      ['Dwarven Resilience', 'Advantage on saves against poison; resistance to poison damage.'],
      ['Dwarven Combat Training', 'Proficient with battleaxe, handaxe, light hammer and warhammer.'],
      ['Stonecunning', 'Double proficiency on History checks about stonework.'],
      ['Dwarven Toughness', '+1 hit point per level.']] },
  { k: 'elf', n: 'Elf (High)', ab: { dex: 2, int: 1 }, size: 'Medium', speed: 30, dv: 60, skills: ['perception'], lang: 'Common, Elvish, Draconic',
    weapons: 'Longsword, Shortsword, Shortbow, Longbow', traits: [
      ['Darkvision', 'See in dim light within 60 ft. as if bright, and in darkness as if dim.'],
      ['Keen Senses', 'Proficient in Perception.'],
      ['Fey Ancestry', 'Advantage on saves against being charmed; magic can’t put you to sleep.'],
      ['Trance', 'Four hours of meditation give the rest of a long rest.'],
      ['Elf Weapon Training', 'Proficient with longsword, shortsword, shortbow and longbow.'],
      ['Cantrip', 'One wizard cantrip (Prestidigitation), cast with Intelligence.']] },
  { k: 'halfling', n: 'Halfling (Lightfoot)', ab: { dex: 2, cha: 1 }, size: 'Small', speed: 25, dv: 0, lang: 'Common, Halfling', traits: [
    ['Lucky', 'Reroll a 1 on an attack roll, ability check or saving throw; use the new roll.'],
    ['Brave', 'Advantage on saves against being frightened.'],
    ['Halfling Nimbleness', 'Move through the space of any creature larger than you.'],
    ['Naturally Stealthy', 'Hide even when only obscured by a creature at least one size larger.']] },
  { k: 'human', n: 'Human', ab: { str: 1, dex: 1, con: 1, int: 1, wis: 1, cha: 1 }, size: 'Medium', speed: 30, dv: 0, lang: 'Common, Dwarvish', traits: [
    ['Ability Score Increase', '+1 to every ability score.']] },
  { k: 'dragonborn', n: 'Dragonborn', ab: { str: 2, cha: 1 }, size: 'Medium', speed: 30, dv: 0, def: 'Resistances: Fire', lang: 'Common, Draconic', traits: [
    ['Draconic Ancestry', 'Red dragon: fire.'],
    ['Breath Weapon', 'Exhale fire in a 15 ft. cone: {breath} fire damage, DEX save (DC {bdc}) for half.', '1 / Short Rest • 1 Action'],
    ['Damage Resistance', 'Resistance to fire damage.']] },
  { k: 'gnome', n: 'Gnome (Rock)', ab: { int: 2, con: 1 }, size: 'Small', speed: 25, dv: 60, lang: 'Common, Gnomish', traits: [
    ['Darkvision', 'See in dim light within 60 ft. as if bright, and in darkness as if dim.'],
    ['Gnome Cunning', 'Advantage on Intelligence, Wisdom and Charisma saves against magic.'],
    ['Artificer’s Lore', 'Double proficiency on History checks about magic items, alchemy or technology.'],
    ['Tinker', 'Build tiny clockwork devices with tinker’s tools.']] },
  { k: 'half-elf', n: 'Half-Elf', ab: { cha: 2 }, any: 2, size: 'Medium', speed: 30, dv: 60, skills: 2, lang: 'Common, Elvish, Dwarvish', traits: [
    ['Darkvision', 'See in dim light within 60 ft. as if bright, and in darkness as if dim.'],
    ['Fey Ancestry', 'Advantage on saves against being charmed; magic can’t put you to sleep.'],
    ['Skill Versatility', 'Proficient in two skills of your choice.']] },
  { k: 'half-orc', n: 'Half-Orc', ab: { str: 2, con: 1 }, size: 'Medium', speed: 30, dv: 60, skills: ['intimidation'], lang: 'Common, Orc', traits: [
    ['Darkvision', 'See in dim light within 60 ft. as if bright, and in darkness as if dim.'],
    ['Menacing', 'Proficient in Intimidation.'],
    ['Relentless Endurance', 'When dropped to 0 HP but not killed outright, drop to 1 HP instead.', '1 / Long Rest • Special'],
    ['Savage Attacks', 'On a melee weapon critical hit, roll one of the weapon’s damage dice once more and add it.']] },
  { k: 'tiefling', n: 'Tiefling', ab: { int: 1, cha: 2 }, size: 'Medium', speed: 30, dv: 60, def: 'Resistances: Fire', lang: 'Common, Infernal', traits: [
    ['Darkvision', 'See in dim light within 60 ft. as if bright, and in darkness as if dim.'],
    ['Hellish Resistance', 'Resistance to fire damage.'],
    ['Infernal Legacy', 'Thaumaturgy cantrip; Hellish Rebuke as a 2nd-level spell once a day from 3rd level; Darkness once a day from 5th level. Charisma casts them.']] },
];

// The class features by level, as a sheet lists them: "level:Name" or "level:Name|what was picked" (a subclass, a
// fighting style…). Names match the class slot files (slots/classes/*.slots.json) so the bar finds them; options are
// named only when picked. Ability Score Improvements are added by level (ASI).
const F = {
  barbarian: '1:Rage;1:Unarmored Defense;2:Reckless Attack;2:Danger Sense;3:Primal Path|Path of the Berserker;3:Frenzy;5:Extra Attack;5:Fast Movement;6:Mindless Rage;7:Feral Instinct;9:Brutal Critical;10:Intimidating Presence;11:Relentless Rage;14:Retaliation;15:Persistent Rage;18:Indomitable Might;20:Primal Champion',
  bard: '1:Spellcasting;1:Bardic Inspiration;2:Jack of All Trades;2:Song of Rest;3:Bard College|College of Lore;3:Bonus Proficiencies;3:Cutting Words;3:Expertise;5:Font of Inspiration;6:Countercharm;6:Additional Magical Secrets;10:Expertise;10:Magical Secrets;14:Peerless Skill;20:Superior Inspiration',
  cleric: '1:Spellcasting;1:Divine Domain|Life Domain;1:Bonus Proficiency;1:Disciple of Life;2:Channel Divinity;2:Channel Divinity: Turn Undead;2:Channel Divinity: Preserve Life;5:Destroy Undead;6:Blessed Healer;8:Divine Strike;10:Divine Intervention;17:Supreme Healing',
  druid: '1:Druidic;1:Spellcasting;2:Wild Shape;2:Druid Circle|Circle of the Land;2:Bonus Cantrip;2:Natural Recovery;3:Circle Spells|Forest;6:Land’s Stride;10:Nature’s Ward;14:Nature’s Sanctuary;18:Timeless Body;18:Beast Spells;20:Archdruid',
  fighter: '1:Fighting Style|Dueling;1:Second Wind;2:Action Surge;3:Martial Archetype|Champion;3:Improved Critical;5:Extra Attack;7:Remarkable Athlete;9:Indomitable;10:Additional Fighting Style|Defense;11:Extra Attack (2);15:Superior Critical;18:Survivor;20:Extra Attack (3)',
  monk: '1:Unarmored Defense;1:Martial Arts;2:Ki;2:Flurry of Blows;2:Patient Defense;2:Step of the Wind;2:Unarmored Movement;3:Monastic Tradition|Way of the Open Hand;3:Open Hand Technique;3:Deflect Missiles;4:Slow Fall;5:Extra Attack;5:Stunning Strike;6:Ki-Empowered Strikes;6:Wholeness of Body;7:Evasion;7:Stillness of Mind;10:Purity of Body;11:Tranquility;13:Tongue of the Sun and Moon;14:Diamond Soul;15:Timeless Body;17:Quivering Palm;18:Empty Body;20:Perfect Self',
  paladin: '1:Divine Sense;1:Lay on Hands;2:Fighting Style|Dueling;2:Spellcasting;2:Divine Smite;3:Divine Health;3:Sacred Oath|Oath of Devotion;3:Channel Divinity;3:Channel Divinity: Sacred Weapon;3:Channel Divinity: Turn the Unholy;5:Extra Attack;6:Aura of Protection;7:Aura of Devotion;10:Aura of Courage;11:Improved Divine Smite;14:Cleansing Touch;15:Purity of Spirit;20:Holy Nimbus',
  // (Superior Hunter's Defense is named by its pick alone: its name would also name the Defense fighting style)
  ranger: '1:Favored Enemy|Beasts;1:Natural Explorer|Forest;2:Fighting Style|Archery;2:Spellcasting;3:Ranger Archetype|Hunter;3:Primeval Awareness;3:Hunter’s Prey|Colossus Slayer;5:Extra Attack;7:Defensive Tactics|Escape the Horde;8:Land’s Stride;10:Hide in Plain Sight;11:Multiattack|Volley;14:Vanish;15:Stand Against the Tide;18:Feral Senses;20:Foe Slayer',
  rogue: '1:Expertise;1:Sneak Attack;1:Thieves’ Cant;2:Cunning Action;3:Roguish Archetype|Thief;3:Fast Hands;3:Second-Story Work;5:Uncanny Dodge;6:Expertise;7:Evasion;9:Supreme Sneak;11:Reliable Talent;13:Use Magic Device;14:Blindsense;15:Slippery Mind;17:Thief’s Reflexes;18:Elusive;20:Stroke of Luck',
  sorcerer: '1:Spellcasting;1:Sorcerous Origin|Draconic Bloodline;1:Dragon Ancestor|Red (Fire);1:Draconic Resilience;2:Font of Magic;2:Flexible Casting;3:Metamagic;3:Metamagic: Quickened Spell;3:Metamagic: Twinned Spell;6:Elemental Affinity;10:Metamagic: Careful Spell;14:Dragon Wings;17:Metamagic: Empowered Spell;18:Draconic Presence;20:Sorcerous Restoration',
  warlock: '1:Otherworldly Patron|The Fiend;1:Pact Magic;1:Dark One’s Blessing;2:Eldritch Invocations;2:Eldritch Invocations: Agonizing Blast;2:Eldritch Invocations: Armor of Shadows;3:Pact Boon|Pact of the Blade;5:Eldritch Invocations: Devil’s Sight;6:Dark One’s Own Luck;7:Eldritch Invocations: Repelling Blast;9:Eldritch Invocations: Thirsting Blade;10:Fiendish Resilience;11:Mystic Arcanum;12:Eldritch Invocations: Lifedrinker;14:Hurl Through Hell;15:Eldritch Invocations: Eldritch Sight;18:Eldritch Invocations: Mask of Many Faces;20:Eldritch Master',
  wizard: '1:Spellcasting;1:Arcane Recovery;2:Arcane Tradition|School of Evocation;2:Evocation Savant;2:Sculpt Spells;6:Potent Cantrip;10:Empowered Evocation;14:Overchannel;18:Spell Mastery;20:Signature Spells',
};
const ASI = [4, 8, 12, 16, 19];

// A few SRD spells each caster prepares, by spell level (cantrips first), most wanted first.
const SPELLS = {
  bard: ['Vicious Mockery, Minor Illusion, Mage Hand, Prestidigitation', 'Healing Word, Thunderwave, Charm Person, Hideous Laughter, Cure Wounds', 'Hold Person, Shatter, Invisibility, Suggestion',
    'Hypnotic Pattern, Dispel Magic, Fear, Stinking Cloud', 'Polymorph, Dimension Door, Greater Invisibility, Confusion', 'Mass Cure Wounds, Hold Monster, Greater Restoration, Dominate Person',
    'Mass Suggestion, Eyebite, True Seeing', 'Etherealness, Regenerate, Teleport', 'Power Word Stun, Feeblemind, Dominate Monster', 'Power Word Kill, Foresight, True Polymorph'],
  cleric: ['Sacred Flame, Guidance, Spare the Dying, Thaumaturgy, Light', 'Bless, Cure Wounds, Guiding Bolt, Healing Word, Shield of Faith, Command', 'Spiritual Weapon, Hold Person, Lesser Restoration, Aid, Prayer of Healing',
    'Spirit Guardians, Revivify, Mass Healing Word, Dispel Magic, Beacon of Hope', 'Guardian of Faith, Death Ward, Banishment, Freedom of Movement', 'Flame Strike, Mass Cure Wounds, Greater Restoration, Raise Dead',
    'Heal, Harm, Blade Barrier', 'Fire Storm, Divine Word, Regenerate', 'Holy Aura, Earthquake, Antimagic Field', 'Mass Heal, Gate, True Resurrection'],
  druid: ['Produce Flame, Shillelagh, Guidance, Poison Spray', 'Entangle, Healing Word, Faerie Fire, Thunderwave, Cure Wounds, Goodberry', 'Moonbeam, Flaming Sphere, Barkskin, Hold Person, Spike Growth',
    'Call Lightning, Sleet Storm, Dispel Magic, Conjure Animals, Wind Wall', 'Ice Storm, Blight, Polymorph, Wall of Fire', 'Insect Plague, Mass Cure Wounds, Wall of Stone, Contagion',
    'Sunbeam, Heal, Wall of Thorns', 'Fire Storm, Reverse Gravity, Regenerate', 'Sunburst, Earthquake, Feeblemind', 'Storm of Vengeance, Shapechange, Foresight'],
  paladin: ['', 'Bless, Cure Wounds, Divine Favor, Shield of Faith, Command, Heroism', 'Branding Smite, Aid, Lesser Restoration, Magic Weapon', 'Revivify, Dispel Magic, Magic Circle, Remove Curse',
    'Death Ward, Banishment, Locate Creature', 'Dispel Evil and Good, Raise Dead, Geas'],
  ranger: ['', 'Hunter\'s Mark, Cure Wounds, Goodberry, Fog Cloud, Longstrider', 'Spike Growth, Pass Without Trace, Barkskin, Silence, Lesser Restoration', 'Conjure Animals, Wind Wall, Protection From Energy, Plant Growth',
    'Freedom of Movement, Stoneskin, Conjure Woodland Beings', 'Commune With Nature, Tree Stride'],
  sorcerer: ['Fire Bolt, Ray of Frost, Shocking Grasp, Mage Hand, Prestidigitation, Light', 'Magic Missile, Shield, Burning Hands, Sleep, Thunderwave', 'Scorching Ray, Hold Person, Misty Step, Web',
    'Fireball, Counterspell, Haste, Lightning Bolt', 'Ice Storm, Polymorph, Wall of Fire, Greater Invisibility', 'Cone of Cold, Hold Monster, Telekinesis', 'Chain Lightning, Disintegrate, Globe of Invulnerability',
    'Delayed Blast Fireball, Finger of Death, Teleport', 'Sunburst, Power Word Stun, Incendiary Cloud', 'Meteor Swarm, Wish, Time Stop'],
  warlock: ['Eldritch Blast, Chill Touch, Mage Hand, Minor Illusion', 'Hellish Rebuke, Charm Person, Protection from Evil and Good, Expeditious Retreat', 'Misty Step, Hold Person, Darkness, Shatter, Mirror Image',
    'Counterspell, Fear, Vampiric Touch, Hypnotic Pattern, Fly', 'Blight, Dimension Door, Banishment', 'Hold Monster, Scrying, Dream', 'Circle of Death', 'Finger of Death', 'Power Word Stun', 'Power Word Kill'],
  wizard: ['Fire Bolt, Shocking Grasp, Mage Hand, Ray of Frost, Light', 'Magic Missile, Shield, Burning Hands, Mage Armor, Sleep, Thunderwave', 'Scorching Ray, Web, Misty Step, Hold Person, Shatter',
    'Fireball, Counterspell, Lightning Bolt, Haste, Fly', 'Ice Storm, Polymorph, Wall of Fire, Greater Invisibility', 'Cone of Cold, Wall of Force, Hold Monster, Telekinesis', 'Chain Lightning, Disintegrate, Globe of Invulnerability',
    'Delayed Blast Fireball, Finger of Death, Teleport', 'Sunburst, Power Word Stun, Maze', 'Meteor Swarm, Wish, Time Stop'],
};
/** The save each listed spell asks for (as the SRD spell list has it). */
export const NPC_SAVE = Object.fromEntries(Object.entries({
  str: 'Entangle, Wind Wall',
  dex: 'Light, Sacred Flame, Guardian of Faith, Flame Strike, Blade Barrier, Fire Storm, Faerie Fire, Ice Storm, Wall of Fire, Wall of Thorns, Reverse Gravity, Burning Hands, Fireball, Lightning Bolt, Chain Lightning, Disintegrate, Delayed Blast Fireball, Incendiary Cloud, Meteor Swarm, Hellish Rebuke',
  con: 'Thunderwave, Shatter, Stinking Cloud, Harm, Poison Spray, Moonbeam, Blight, Insect Plague, Contagion, Sunbeam, Sunburst, Storm of Vengeance, Cone of Cold, Finger of Death, Circle of Death',
  int: 'Feeblemind',
  wis: 'Vicious Mockery, Charm Person, Hideous Laughter, Hold Person, Suggestion, Hypnotic Pattern, Fear, Polymorph, Confusion, Hold Monster, Dominate Person, Mass Suggestion, Eyebite, Dominate Monster, Command, Geas, Scrying, Dream',
  cha: 'Banishment, Divine Word, Magic Circle, Dispel Evil and Good',
}).flatMap(([a, names]) => names.split(', ').map((n) => [n, a])));

// Spells known (bard, sorcerer, warlock, ranger) by class level; cantrips known at levels 1, 4 and 10.
const KNOWN = {
  bard: [4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 15, 15, 16, 18, 19, 19, 20, 22, 22, 22],
  sorcerer: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 12, 13, 13, 14, 14, 15, 15, 15, 15],
  warlock: [2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 11, 11, 12, 12, 13, 13, 14, 14, 15, 15],
  ranger: [0, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11],
};
const CANTRIPS = { bard: [2, 3, 4], cleric: [3, 4, 5], druid: [2, 3, 4], sorcerer: [4, 5, 6], warlock: [2, 3, 4], wizard: [3, 4, 5] };

// Each class: hit die, save proficiencies, skills (ordered, `nsk` picked), the standard array as str dex con int wis
// cha, ability improvements in this order, armour, weapons [name, how many], spellcasting (`cast` ability, `kind`
// full / half / pact), the level its subclass comes at.
const cls = (n, hd, sv, sk, nsk, ab, asi, arm, w, more = {}) => ({ n, hd, sv: sv ? sv.split(' ') : [], sk: sk ? sk.split(' ') : [], nsk, ab, asi: asi.split(' '), arm, w, ...more });
/** The 12 SRD classes and the commoner. */
export const NPC_CLASSES = {
  barbarian: cls('Barbarian', 12, 'str con', 'athletics perception intimidation survival', 2, [15, 13, 14, 8, 12, 10], 'str con dex', { un: 'con' }, [['Greataxe', 1], ['Handaxe', 2]], { sub: 3 }),
  bard: cls('Bard', 8, 'dex cha', 'performance persuasion deception insight history arcana stealth acrobatics', 3, [8, 14, 13, 10, 12, 15], 'cha dex con', { armour: 'Leather Armor' }, [['Rapier', 1], ['Dagger', 1]], { cast: 'cha', kind: 'full', sub: 3, exp: [[3, 2], [10, 2]] }),
  cleric: cls('Cleric', 8, 'wis cha', 'insight medicine religion history persuasion', 2, [14, 10, 13, 8, 15, 12], 'wis con str', { armour: 'Scale Mail', shield: 1 }, [['Mace', 1], ['Light Crossbow', 1]], { cast: 'wis', kind: 'full', sub: 1 }),
  druid: cls('Druid', 8, 'int wis', 'nature perception insight medicine survival animal', 2, [8, 14, 13, 12, 15, 10], 'wis con dex', { armour: 'Leather Armor', shield: 1 }, [['Scimitar', 1]], { cast: 'wis', kind: 'full', sub: 2 }),
  fighter: cls('Fighter', 10, 'str con', 'athletics perception intimidation survival', 2, [15, 13, 14, 8, 12, 10], 'str con dex', { armour: 'Chain Mail', shield: 1 }, [['Longsword', 1], ['Handaxe', 2], ['Light Crossbow', 1]], { sub: 3, asiMore: [6, 14] }),
  monk: cls('Monk', 8, 'str dex', 'acrobatics insight athletics stealth religion', 2, [10, 15, 13, 8, 14, 12], 'dex wis con', { un: 'wis' }, [['Shortsword', 1], ['Dart', 10]], { sub: 3 }),
  paladin: cls('Paladin', 10, 'wis cha', 'athletics persuasion insight intimidation religion', 2, [15, 8, 13, 10, 12, 14], 'str cha con', { armour: 'Chain Mail', shield: 1 }, [['Longsword', 1], ['Javelin', 5]], { cast: 'cha', kind: 'half', sub: 3 }),
  ranger: cls('Ranger', 10, 'str dex', 'perception stealth survival athletics nature insight', 3, [12, 15, 13, 8, 14, 10], 'dex wis con', { armour: 'Leather Armor' }, [['Longbow', 1], ['Shortsword', 2]], { cast: 'wis', kind: 'half', sub: 3 }),
  rogue: cls('Rogue', 8, 'dex int', 'stealth perception acrobatics investigation deception insight sleight athletics', 4, [8, 15, 14, 12, 13, 10], 'dex con wis', { armour: 'Leather Armor' }, [['Rapier', 1], ['Shortbow', 1], ['Dagger', 2]], { sub: 3, asiMore: [10], exp: [[1, 2], [6, 2]] }),
  sorcerer: cls('Sorcerer', 6, 'con cha', 'arcana persuasion insight deception intimidation', 2, [8, 14, 13, 10, 12, 15], 'cha con dex', { draconic: 1 }, [['Light Crossbow', 1], ['Dagger', 2]], { cast: 'cha', kind: 'full', sub: 1 }),
  warlock: cls('Warlock', 8, 'wis cha', 'deception intimidation arcana investigation history', 2, [8, 14, 13, 12, 10, 15], 'cha con dex', { armour: 'Leather Armor' }, [['Light Crossbow', 1], ['Dagger', 2]], { cast: 'cha', kind: 'pact', sub: 1 }),
  wizard: cls('Wizard', 6, 'int wis', 'arcana history investigation insight medicine', 2, [8, 14, 13, 15, 12, 10], 'int con dex', {}, [['Quarterstaff', 1], ['Dagger', 1]], { cast: 'int', kind: 'full', sub: 2 }),
  commoner: cls('Commoner', 8, '', '', 0, [10, 10, 10, 10, 10, 10], 'con', {}, [['Club', 1]], { commoner: 1 }),
};
for (const [k, c] of Object.entries(NPC_CLASSES)) {
  c.feats = (F[k] || '').split(';').filter(Boolean).map((e) => {
    const [, lv, name, pick] = /^(\d+):([^|]+)\|?(.*)$/.exec(e);
    return { lvl: +lv, name, pick };
  });
  if (!c.commoner) for (const lv of [...ASI, ...(c.asiMore || [])]) c.feats.push({ lvl: lv, name: 'Ability Score Improvement', pick: '' });
  c.feats.sort((a, b) => a.lvl - b.lvl);
  c.spells = (SPELLS[k] || []).map((s) => (s ? s.split(', ') : []));
  c.known = KNOWN[k] || null;
  c.cantrips = CANTRIPS[k] || null;
}

/** What each class is trained with, for the sheet's proficiencies box. */
export const NPC_PROFS = {
  barbarian: ['Light Armor, Medium Armor, Shields', 'Simple Weapons, Martial Weapons', ''],
  bard: ['Light Armor', 'Simple Weapons, Hand Crossbow, Longsword, Rapier, Shortsword', 'Lute, Flute, Drum'],
  cleric: ['Light Armor, Medium Armor, Heavy Armor, Shields', 'Simple Weapons', ''],
  druid: ['Light Armor, Medium Armor, Shields (not metal)', 'Club, Dagger, Dart, Javelin, Mace, Quarterstaff, Scimitar, Sickle, Sling, Spear', 'Herbalism Kit'],
  fighter: ['All Armor, Shields', 'Simple Weapons, Martial Weapons', ''],
  monk: ['', 'Simple Weapons, Shortsword', 'Brewer’s Supplies'],
  paladin: ['All Armor, Shields', 'Simple Weapons, Martial Weapons', ''],
  ranger: ['Light Armor, Medium Armor, Shields', 'Simple Weapons, Martial Weapons', ''],
  rogue: ['Light Armor', 'Simple Weapons, Hand Crossbow, Longsword, Rapier, Shortsword', 'Thieves’ Tools'],
  sorcerer: ['', 'Dagger, Dart, Sling, Quarterstaff, Light Crossbow', ''],
  warlock: ['Light Armor', 'Simple Weapons', ''],
  wizard: ['', 'Dagger, Dart, Sling, Quarterstaff, Light Crossbow', ''],
  commoner: ['', 'Simple Weapons', ''],
};
