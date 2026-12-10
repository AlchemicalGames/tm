// TM1.18.0: a made-up ranger (Hunter’s Mark spelled as D&D Beyond does, a Fire Bolt row, a few items) for the tests.
export const RANGER = {
  nm: 'Test Ranger', cls: 'Ranger 5', lvl: 5, race: 'Tiefling', ab: { str: 10, dex: 18, con: 14, int: 12, wis: 14, cha: 10 }, svp: ['str', 'dex'],
  ac: 15, hp: 44, hdie: 10, speed: 30,
  atk: [
    { n: 'Longbow', hit: 7, dmg: '1d8+4 Piercing', notes: 'Ammunition, Heavy, Range (150/600), Two-Handed' },
    { n: 'Scimitar', hit: 7, dmg: '1d6+4 Slashing', notes: 'Finesse, Light' },
    { n: 'Fire Bolt', hit: 5, dmg: '1d10 Fire', notes: 'Range (120)' },
  ],
  spells: [
    { n: 'Fire Bolt', lvl: 0, time: '1A', range: '120 ft.', src: 'Tiefling' },
    { n: 'Hunter’s Mark', lvl: 1, time: '1BA', range: '90 ft.', dur: 'Concentration, up to 1 hour', src: 'Ranger' },
  ],
  slots: { 1: 4, 2: 2 }, sc: { ab: 'WIS', dc: 13, atk: 5, cls: 'Ranger' },
  gear: [{ n: 'Longbow', q: 1 }, { n: 'Arrows', q: 20 }, { n: 'Scimitar', q: 2 }, { n: 'Leather Armor', q: 1 }, { n: 'Torch', q: 3 }, { n: 'Potion of Healing', q: 1 }],
  src: 'sheet',
};
