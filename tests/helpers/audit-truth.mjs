// TM1.0.2: the mechanics audit (tm1/tm1.0.2-mechanics-audit.md) as part of the test run — what the SRD 5.1 text says
// each spell does (with the hand-checked overrides), checked against the app's own tiles in tests/unit/tm102.test.mjs.
// SRD 5.1 by Wizards of the Coast LLC, CC BY 4.0 (names only; the rules text comes from the app's own SRD data).
export const PRESETS = [
  ['Fireball', 'sphere', 20, 5, 'fire'], ['Burning Hands', 'cone', 15, 5, 'fire'], ['Thunderwave', 'cube', 15, 5, 'thunder'], ['Lightning Bolt', 'line', 100, 5, 'lightning'],
  ['Cone of Cold', 'cone', 60, 5, 'cold'], ['Shatter', 'sphere', 10, 5, 'thunder'], ['Spirit Guardians', 'emanation', 15, 5, 'radiant'], ['Breath weapon (cone)', 'cone', 15, 5, 'fire'],
  ['Breath weapon (line)', 'line', 30, 5, 'acid'], ['Entangle', 'square', 20, 5, 'other', 'entangle'], ['Spike Growth', 'sphere', 20, 5, 'other', 'spikes'], ['Grease', 'square', 10, 5, 'other', 'grease'],
  ['Web', 'square', 20, 5, 'other', 'web'], ['Sleet Storm', 'cylinder', 40, 5, 'cold', 'sleet'], ["Evard's Black Tentacles", 'square', 20, 5, 'other', 'tentacles'], ['Fog Cloud', 'sphere', 20, 5, 'other', 'fog'],
  ['Stinking Cloud', 'sphere', 20, 5, 'poison', 'stinking'], ['Cloudkill', 'sphere', 20, 5, 'poison', 'cloudkill'], ['Darkness', 'sphere', 15, 5, 'other', 'darkness'], ['Hunger of Hadar', 'sphere', 20, 5, 'cold', 'hunger'],
  ['Silence', 'sphere', 20, 5, 'other', 'silence'], ['Wall of Fire', 'line', 60, 5, 'fire', 'wallfire'], ['Wall of Fire (ring)', 'ring', 10, 5, 'fire', 'wallfire'], ['Wall of Ice', 'line', 50, 5, 'cold', 'wallice'],
  ['Wall of Stone', 'line', 50, 5, 'other', 'wallstone'], ['Wall of Thorns', 'line', 60, 5, 'other', 'wallthorns'], ['Moonbeam', 'cylinder', 5, 5, 'radiant', 'moonbeam'], ['Flaming Sphere', 'square', 5, 5, 'fire', 'flamesphere'],
  ['Spiritual Weapon', 'square', 5, 5, 'force', 'spiritweapon'], ['Cloud of Daggers', 'square', 5, 5, 'other', 'daggers'],
];
const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 };
const COND = ['prone', 'grappled', 'restrained', 'poisoned', 'paralyzed', 'stunned', 'frightened', 'charmed', 'blinded', 'deafened', 'incapacitated', 'unconscious', 'petrified', 'invisible'];

export function truthOf(s) {
  const t = s.text.replace(/\n/g, ' ');
  const lt = t.toLowerCase();
  const T = { area: null, kind: '', count: 1, roll: '', save: '', dmg: '', dmgType: '', heal: '', scale: '', cond: '', notes: [] };
  let m;
  const selfRange = /^self/i.test(s.range);
  if ((m = /(\d+)-foot[- ]radius,? (?:\d+-foot[- ]high )?cylinder/i.exec(t))) T.area = { sh: 'cylinder', ft: +m[1] };
  else if ((m = /(\d+)-foot[- ]radius sphere/i.exec(t)) || (m = /sphere with a (\d+)-foot radius/i.exec(t))) T.area = { sh: 'sphere', ft: +m[1] };
  else if ((m = /(\d+)-foot cone/i.exec(t))) T.area = { sh: 'cone', ft: +m[1], from: 'caster' };
  else if ((m = /(\d+)-foot cube/i.exec(t))) T.area = { sh: 'cube', ft: +m[1], from: /originating from you|from you/i.test(t) || selfRange ? 'caster' : 'point' };
  else if ((m = /line (\d+) feet long and (\d+) feet wide/i.exec(t))) T.area = { sh: 'line', ft: +m[1], w: +m[2], from: selfRange ? 'caster' : 'point' };
  else if ((m = /(\d+)-foot[- ]square/i.exec(t))) T.area = { sh: 'square', ft: +m[1] };
  else if (/\bwall\b/i.test(s.n) && (m = /up to (\d+) feet long/i.exec(t))) T.area = { sh: 'wall', ft: +m[1] };
  else if ((m = /line of [\w ]+? (\d+) feet long and (\d+) feet wide/i.exec(t))) T.area = { sh: 'line', ft: +m[1], w: +m[2], from: 'caster' };
  else if ((m = /(\d+)-foot[- ]radius/i.exec(t)) && !/light in a$/i.test(t.slice(Math.max(0, m.index - 12), m.index).trim()) && /(each|every|any) creature|creatures? (in|within)|area|barrier/i.test(t)) T.area = { sh: /centered on you|around you|from you/i.test(t.slice(Math.max(0, m.index - 80), m.index + 80)) ? 'emanation' : 'sphere', ft: +m[1] };
  else if ((m = /to a distance of (\d+) feet/i.exec(t))) T.area = { sh: 'emanation', ft: +m[1] };
  else if ((m = /(?:creatures?|each creature) within (\d+) feet of a point/i.exec(t))) T.area = { sh: 'sphere', ft: +m[1] };
  else if (selfRange && (m = /each (?:creature|\w+) (?:of your choice )?(?:that you can see )?within (\d+) feet of you/i.exec(t))) T.area = { sh: 'emanation', ft: +m[1] };
  const multi = /up to (\w+) (?:willing )?creatures|(\w+) glowing darts|(\w+) rays of|any number of (?:willing )?creatures|a number of creatures equal|create (\w+) (?:beams|rays)|more than one beam/i.exec(t);
  const willing = /willing creature|willing creatures/i.test(t);
  T.heal = (/regains? (?:a number of )?hit points equal to (\d+d\d+(?: \+ [\w ]+modifier)?)/i.exec(t) || [])[1] || '';
  const real = /(?:must|can|to) (?:succeed on|make) an? (strength|dexterity|constitution|intelligence|wisdom|charisma) saving throw|(strength|dexterity|constitution|intelligence|wisdom|charisma) saving throw or/i.exec(t);
  const buff = !real && !s.save && (willing || T.heal || /(?:creature|target)s? (?:you touch )?(?:gains?|has|have) (?:a \+|advantage|resistance|temporary hit points)|bonus to (?:ac|attack|its ac)|add the number rolled|gains? a \+\d|can't be reduced|restores? |ends? (?:one|the) (?:disease|condition|curse)|immune to/i.test(t));
  if (/melee spell attack/i.test(t)) T.roll = 'melee spell attack';
  else if (/ranged spell attack/i.test(t)) T.roll = 'ranged spell attack';
  const sv = s.save || (real && (real[1] || real[2]));
  if (sv) T.save = String(sv).slice(0, 3).toUpperCase();
  if (!T.roll && T.save) T.roll = T.save + ' save';
  if (!T.roll && /automatically hits|darts? (?:all )?strike|each dart hits/i.test(t)) T.roll = 'auto-hit';
  if ((m = /(\d+d\d+(?: \+ \d+)?) (acid|bludgeoning|cold|fire|force|lightning|necrotic|piercing|poison|psychic|radiant|slashing|thunder) damage/i.exec(t))) { T.dmg = m[1]; T.dmgType = m[2].toLowerCase(); }
  if (s.lvl === 0 && /damage increases by|increases by \d+d\d+ when you reach/i.test(t)) T.scale = 'cantrip: grows at 5th/11th/17th level';
  else if (s.lvl === 0 && /more than one beam|two beams at 5th/i.test(t)) T.scale = 'cantrip: more beams at 5th/11th/17th level';
  else if (/increases by|additional (creature|target|dart|ray)|one more (dart|ray)|for each slot level above/i.test(s.higher || '')) T.scale = 'upcast: ' + (/creature|target/i.test(s.higher) && !/damage/i.test(s.higher) ? 'more targets' : /dart|ray/i.test(s.higher) ? 'more darts/rays' : /hit points|healing/i.test(s.higher) ? 'more healing' : 'more damage');
  const cm = new RegExp('\\b(' + COND.join('|') + ')\\b', 'i').exec(t);
  if (cm && (T.save || /becomes? |is |be /i.test(t))) T.cond = cm[1].toLowerCase();
  if (T.area) T.kind = T.area.sh === 'emanation' ? 'area around caster' : 'area';
  else if (selfRange) T.kind = 'self';
  else if (multi) {
    const w = (multi[1] || multi[2] || multi[3] || multi[4] || '').toLowerCase();
    T.count = NUM[w] || (multi[0].includes('beam') ? '1–4 (level)' : 'many');
    T.kind = buff ? 'several allies' : 'several creatures';
  } else if (buff) T.kind = /touch/i.test(s.range) ? 'one ally (touch)' : 'one ally';
  else if (T.roll || T.dmg || T.cond) T.kind = 'one creature';
  else if (/object|point you choose|point within range|location|spot|surface|door|lock/i.test(lt) && !/creature you can see/i.test(lt)) T.kind = 'point / object';
  else T.kind = 'one creature (utility)';
  return T;
}
export const OVERRIDE = {
  'Magic Missile': { kind: 'several creatures', count: 3, roll: 'auto-hit', dmg: '1d4 + 1', dmgType: 'force', scale: 'upcast: more darts/rays' },
  'Scorching Ray': { kind: 'several creatures', count: 3, roll: 'ranged spell attack' },
  'Eldritch Blast': { kind: 'several creatures', count: '1–4 (level)' },
  'Sleep': { kind: 'area', area: { sh: 'sphere', ft: 20 }, roll: 'no roll (5d8 HP pool)', cond: 'unconscious' },
  'Color Spray': { kind: 'area', area: { sh: 'cone', ft: 15, from: 'caster' }, roll: 'no roll (6d10 HP pool)', cond: 'blinded' },
  'Spirit Guardians': { kind: 'area around caster', area: { sh: 'emanation', ft: 15 }, save: 'WIS', roll: 'WIS save', dmg: '3d8', dmgType: 'radiant' },
  'Bless': { kind: 'several allies', count: 3 }, 'Bane': { kind: 'several creatures', count: 3 }, 'Shield': { kind: 'self' },
  'Mage Armor': { kind: 'one ally (touch)' }, 'Shield of Faith': { kind: 'one ally' }, 'Aid': { kind: 'several allies', count: 3 },
  'Heroism': { kind: 'one ally (touch)' }, 'Mass Cure Wounds': { kind: 'area', count: 6, area: { sh: 'sphere', ft: 30 } },
  'Mass Healing Word': { kind: 'several allies', count: 6 }, 'Prayer of Healing': { kind: 'several allies', count: 6 },
  'Faerie Fire': { kind: 'area', area: { sh: 'cube', ft: 20, from: 'point' } },
  "Hunter's Mark": { kind: 'one creature', roll: 'no roll (+1d6 on your weapon hits)', dmg: '', dmgType: '' }, 'Hex': { kind: 'one creature' },
  'Hold Person': { kind: 'one creature', cond: 'paralyzed' }, 'Hold Monster': { kind: 'one creature', cond: 'paralyzed' },
  'Fireball': { area: { sh: 'sphere', ft: 20 } }, 'Thunderwave': { area: { sh: 'cube', ft: 15, from: 'caster' } },
  'Healing Word': { kind: 'one ally' }, 'Cure Wounds': { kind: 'one ally (touch)' },
  'Spiritual Weapon': { kind: 'point / object', roll: 'melee spell attack', dmg: '1d8', dmgType: 'force' },
  'Flaming Sphere': { kind: 'area', area: { sh: 'sphere (5-ft ball)', ft: 5 } }, 'Moonbeam': { area: { sh: 'cylinder', ft: 5 } },
  'Darkness': { kind: 'area', area: { sh: 'sphere', ft: 15 } }, 'Silence': { kind: 'area', area: { sh: 'sphere', ft: 20 } }, 'Fog Cloud': { kind: 'area', area: { sh: 'sphere', ft: 20 } },
  'Grease': { kind: 'area', area: { sh: 'square', ft: 10 }, cond: 'prone' }, 'Entangle': { kind: 'area', area: { sh: 'square', ft: 20 }, cond: 'restrained' },
  'Cloudkill': { area: { sh: 'sphere', ft: 20 } }, 'Stinking Cloud': { area: { sh: 'sphere', ft: 20 } }, 'Sleet Storm': { area: { sh: 'cylinder', ft: 40 } },
  'Ice Storm': { area: { sh: 'cylinder', ft: 20 } }, 'Flame Strike': { area: { sh: 'cylinder', ft: 10 } }, 'Shatter': { area: { sh: 'sphere', ft: 10 } },
  'Cone of Cold': { area: { sh: 'cone', ft: 60, from: 'caster' } }, 'Lightning Bolt': { area: { sh: 'line', ft: 100, w: 5, from: 'caster' } }, 'Burning Hands': { area: { sh: 'cone', ft: 15, from: 'caster' } },
  'Sacred Flame': { kind: 'one creature' }, 'Vicious Mockery': { kind: 'one creature' }, 'Antilife Shell': { kind: 'area around caster', area: { sh: 'emanation', ft: 10 } },
  'Gust of Wind': { kind: 'area', area: { sh: 'line', ft: 60, w: 10, from: 'caster' } },
  'Branding Smite': { kind: 'self', roll: 'no roll (adds 2d6 radiant to your next weapon hit)' }, 'Flame Blade': { kind: 'self', roll: 'no roll (then melee spell attacks with the blade)' },
  'Light': { kind: 'point / object' }, 'Dancing Lights': { kind: 'point / object' }, 'Produce Flame': { kind: 'one creature', area: null, roll: 'ranged spell attack' },
  'Heal': { kind: 'one ally', heal: '70 HP (flat)' }, 'Longstrider': { kind: 'one ally (touch)' }, 'Lesser Restoration': { kind: 'one ally (touch)' }, 'Greater Restoration': { kind: 'one ally (touch)' },
  'Remove Curse': { kind: 'one ally (touch)' }, 'Revivify': { kind: 'one ally (touch)' }, 'Raise Dead': { kind: 'one ally (touch)' },
  'Sanctuary': { kind: 'one ally', save: '', roll: 'no roll (attackers make a WIS save)' }, 'Dimension Door': { kind: 'self', count: 1, dmg: '', dmgType: '' },
  'Divine Favor': { dmg: '', dmgType: '', roll: 'no roll (+1d4 radiant on your weapon hits)' }, 'Wish': { dmg: '', dmgType: '' }, 'Meld Into Stone': { dmg: '', dmgType: '' },
  'Teleport': { kind: 'several allies', count: 8, area: null, dmg: '', dmgType: '' }, 'Sunbeam': { kind: 'area', area: { sh: 'line', ft: 60, w: 5, from: 'caster' } },
  'Fire Shield': { kind: 'self', area: null }, 'Holy Aura': { kind: 'area around caster', area: { sh: 'emanation', ft: 30 }, save: '', roll: '' },
  'Web': { kind: 'area', area: { sh: 'cube', ft: 20, from: 'point' }, cond: 'restrained', dmg: '', dmgType: '' },
  'Wall of Force': { kind: 'area', area: { sh: 'wall', ft: 100 } }, 'Wall of Stone': { kind: 'area', area: { sh: 'wall', ft: 100 } }, 'Wall of Ice': { kind: 'area', area: { sh: 'wall', ft: 100 } },
  'Blade Barrier': { kind: 'area', area: { sh: 'wall', ft: 100 } }, 'Wind Wall': { kind: 'area', area: { sh: 'wall', ft: 50 } }, 'Prismatic Wall': { kind: 'area', area: { sh: 'wall', ft: 90 } },
  'Storm of Vengeance': { kind: 'area', area: { sh: 'cylinder', ft: 360 } }, 'Chain Lightning': { kind: 'several creatures', count: 4 }, 'Control Water': { kind: 'area', area: { sh: 'cube', ft: 100, from: 'point' } },
  'Bestow Curse': { dmg: '', dmgType: '' }, 'Heat Metal': { roll: 'no roll (damage each turn)' }, 'Divine Word': { kind: 'area around caster', area: { sh: 'emanation', ft: 30 } },
  'Mass Suggestion': { kind: 'several creatures', count: 12 }, 'Seeming': { kind: 'several creatures', count: 'many' },
  'Polymorph': { kind: 'one creature' }, 'True Polymorph': { kind: 'one creature' }, 'Suggestion': { kind: 'one creature' }, 'Irresistible Dance': { kind: 'one creature' }, 'Levitate': { kind: 'one creature' },
  'Resilient Sphere': { kind: 'one creature' }, 'Haste': { kind: 'one ally', save: '', roll: '' }, 'Beacon of Hope': { kind: 'several allies', count: 'many', save: '', roll: '' },
  'Detect Thoughts': { save: '' }, 'Telekinesis': {}, 'Spike Growth': { roll: 'no roll (2d4 per 5 ft moved)' },
  'Power Word Stun': { kind: 'one creature', roll: 'no roll (CON save only to end it)', save: '' },
  'Death Ward': { kind: 'one ally (touch)' }, 'Jump': { kind: 'one ally (touch)' }, 'Spare the Dying': { kind: 'one ally (touch)' }, 'Tongues': { kind: 'one ally (touch)' },
  'Feather Fall': { kind: 'several allies', count: 5 }, 'Shillelagh': { kind: 'self' },
  'Conjure Animals': { kind: 'point / object' }, 'Conjure Woodland Beings': { kind: 'point / object' }, 'Giant Insect': { kind: 'point / object' }, 'Guardian of Faith': { kind: 'point / object' },
  'Arcane Eye': { kind: 'point / object' }, 'Floating Disk': { kind: 'point / object' }, 'Unseen Servant': { kind: 'point / object' }, 'Secret Chest': { kind: 'point / object' },
  'Create Food and Water': { kind: 'point / object' }, 'Faithful Hound': { kind: 'point / object' }, 'Arcane Sword': { kind: 'point / object' }, 'Gentle Repose': { kind: 'point / object' }, 'Rope Trick': { kind: 'point / object' },
  'Enlarge/Reduce': { kind: 'one creature' }, 'Earthquake': { roll: 'DEX/CON saves (complex)' },
};
export const NOSAVE_COND = { 'Invisibility': 'invisible', 'Greater Invisibility': 'invisible', 'Sleep': 'unconscious', 'Color Spray': 'blinded', 'Power Word Stun': 'stunned', 'Power Word Kill': 'dead (100 HP or fewer)' };

