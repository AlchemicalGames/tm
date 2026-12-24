// TM1.0: the Action bar's rules (src/rules/actions.js): slots per character and monster, Extra Attack, class counters,
// spell areas and save riders from the SRD text, distances, and advantage/disadvantage from conditions.
import '../helpers/classes.mjs'; // TM1.13.0: the class features are slots (loaded lazily in the browser)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { areaOf, attackMods, attacksPerAction, canPay, characterSlots, feetBetween, rangeOf, resourcesOf } from '../../src/rules/actions.js';
import { saveRider } from '../../src/rules/mon-fx.js';
import { monsterSlots } from '../../src/rules/monsters.js';
import { cleanCharacter } from '../../src/rules/character.js';

const ranger = cleanCharacter({ nm: 'Mira', cls: 'Ranger 5', lvl: 5, ab: { str: 10, dex: 18, con: 14, int: 10, wis: 14, cha: 8 },
  atk: [{ n: 'Longbow', hit: 7, dmg: '1d8+4 Piercing', notes: 'Ammunition, Heavy, Range (150/600)' }, { n: 'Shortsword', hit: 7, dmg: '1d6+4', notes: 'Finesse, Light' }, { n: 'Dagger', hit: 7, dmg: '1d4+4', notes: 'Finesse, Light, Thrown, Range (20/60)' }],
  spells: [{ n: 'Cure Wounds', lvl: 1, time: '1A' }, { n: "Hunter's Mark", lvl: 1, time: '1BA' }, { n: 'Alarm', lvl: 1, time: '1 Minute' }], slots: { 1: 4 } });
const SRD = [
  { n: 'Fireball', lvl: 3, time: '1 action', range: '150 feet', text: 'A bright streak … each creature in a 20-foot-radius sphere centered on that point must make a Dexterity saving throw. A target takes 8d6 fire damage on a failed save, or half as much damage on a successful one.', save: 'DEX', atk: '', conc: 0 },
  { n: "Hunter's Mark", lvl: 1, time: '1 bonus action', range: '90 feet', text: 'You choose a creature…', save: '', atk: '', conc: 1 },
  { n: 'Cure Wounds', lvl: 1, time: '1 action', range: 'Touch', text: 'A creature you touch regains a number of hit points equal to 1d8 + your spellcasting ability modifier.', save: '', atk: '', conc: 0 },
];

test('TM1.0: a character\'s slots — weapons, spells by casting time, class features and every standard action', () => {
  const T = characterSlots(ranger, SRD);
  const names = (k) => T[k].map((t) => t.n);
  assert.deepEqual(names('a').slice(0, 3), ['Longbow', 'Shortsword', 'Dagger']);
  assert.ok(names('a').includes('Cure Wounds') && names('b').includes("Hunter's Mark"), 'spells sorted by casting time');
  assert.ok(!names('a').includes('Alarm') && !names('b').includes('Alarm'), 'a 1-minute spell is not a combat slot');
  for (const n of ['Dash', 'Disengage', 'Dodge', 'Grapple', 'Shove', 'Escape a grapple', 'Ready', 'Help', 'Hide', 'Search', 'Take Cover', 'Object Interaction', 'Primeval Awareness']) assert.ok(names('a').includes(n), n);
  assert.match(names('b')[0], /^Off-hand /, 'two light melee weapons: two-weapon fighting');
  assert.deepEqual(names('r'), ['Opportunity attack', 'Readied action']);
  const bow = T.a[0];
  assert.deepEqual([bow.rng, bow.lng, bow.ranged, bow.hit], [150, 600, true, 7]);
  assert.equal(T.b[0].atk, 0, 'the off-hand attack doesn\'t count towards Extra Attack');
  assert.equal(attacksPerAction(ranger), 2);
  assert.equal(attacksPerAction(cleanCharacter({ nm: 'F', cls: 'Fighter 11', lvl: 11 })), 3);
  const plain = characterSlots(null);
  assert.ok(plain.a.some((t) => t.n === 'Dash') && !plain.a.some((t) => t.k === 'spell'), '"Just a name": the standard actions');
});

test('TM1.0: class counters, paying for slots, and Shove as a bonus action (TM1.0.1: for everyone)', () => {
  const monk = cleanCharacter({ nm: 'Kai', cls: 'Monk 5', lvl: 5, ab: { wis: 16 } });
  assert.deepEqual(resourcesOf(monk).map((r) => [r.id, r.max]), [['ki', 5]]);
  const T = characterSlots(monk, []);
  const flurry = T.b.find((t) => t.n === 'Flurry of Blows');
  assert.deepEqual(flurry.cost, { ki: 1 });
  assert.equal(canPay(flurry, { res: { ki: 4 }, max: { ki: 5 } }).ok, true);
  assert.equal(canPay(flurry, { res: { ki: 5 }, max: { ki: 5 } }).ok, false);
  const spell = characterSlots(ranger, SRD).a.find((t) => t.n === 'Cure Wounds');
  assert.equal(canPay(spell, { slots: [{ lvl: 1, n: 4, used: 4 }] }).ok, false, 'no slots left');
  assert.deepEqual(canPay(spell, { slots: [{ lvl: 1, n: 4, used: 4 }, { lvl: 2, n: 2, used: 0 }] }), { ok: true, lvl: 2, pact: false }, 'a higher slot does');
  // changed on purpose in TM1.0.1: Shove is in Bonus for every character (the DM's table rule), not only Shield Master
  const anyone = cleanCharacter({ nm: 'S', cls: 'Wizard 4', lvl: 4 });
  const shove = characterSlots(anyone, []).b.find((t) => t.n === 'Shove');
  assert.ok(shove && /Shield Master; at this table everyone can/.test(shove.f));
  // changed on purpose in TM1.0.1: the Resources column shows a big count as "n/max" instead of capping it at nine orbs
  assert.ok(resourcesOf(cleanCharacter({ nm: 'B', cls: 'Barbarian 20', lvl: 20 }))[0].max >= 20, 'unlimited rages');
});

test('TM1.0: monsters — SRD attacks, save riders, bonus actions from traits', () => {
  const wolf = { n: 'Wolf', ab: [12, 15, 12, 3, 12, 6], sk: 'Perception +3, Stealth +4', sp: '40 ft.',
    ac2: [['Bite', 'Melee Weapon Attack: +4 to hit, reach 5 ft., one target. Hit: 7 (2d4 + 2) piercing damage. If the target is a creature, it must succeed on a DC 11 Strength saving throw or be knocked prone.']] };
  const T = monsterSlots(wolf);
  const bite = T.a[0];
  assert.equal(bite.hit, 4);
  assert.deepEqual([bite.rider.dc, bite.rider.a, bite.rider.cond], [11, 'str', 'prone']);
  assert.ok(T.a.find((t) => t.n === 'Hide').bon === 4, 'checks use the monster\'s skills');
  const goblin = { n: 'Goblin', ab: [8, 14, 10, 10, 8, 8], tr: [['Nimble Escape', 'The goblin can take the Disengage or Hide action as a bonus action on each of its turns.']], ac2: [['Shortbow', 'Ranged Weapon Attack: +4 to hit, range 80/320 ft., one target. Hit: 5 (1d6 + 2) piercing damage.']] };
  const G = monsterSlots(goblin);
  assert.deepEqual(G.b.map((t) => t.n), ['Shove', 'Nimble Escape: Disengage', 'Nimble Escape: Hide'], 'TM1.10.1 (S20): Shove is a bonus action for monsters too');
  assert.deepEqual([G.a[0].rng, G.a[0].lng, G.a[0].ranged], [80, 320, true]);
  const spider = saveRider('Hit: 7 (1d8 + 3) piercing damage, and the target must make a DC 11 Constitution saving throw, taking 9 (2d8) poison damage on a failed save, or half as much damage on a successful one.');
  assert.deepEqual([spider.dc, spider.a, spider.half, spider.dmg[0].dice], [11, 'con', true, [8, 8]]);
  assert.equal(saveRider('must succeed on a DC 10 Constitution saving throw or be paralyzed for 1 minute').dur, 60);
});

test('TM1.0: spell areas, ranges, distances and advantage from conditions', () => {
  // TM1.0.2 (changed on purpose): an area also says where it starts (`from`: the caster or a point)
  assert.deepEqual(areaOf(SRD[0]), { sh: 'sphere', ft: 20, w: 5, from: 'point' });
  assert.deepEqual(areaOf({ text: 'A line of strong wind 60 feet long and 10 feet wide blasts from you', range: 'Self (60-foot line)' }), { sh: 'line', ft: 60, w: 10, from: 'self' });
  assert.deepEqual(areaOf({ text: 'each creature in a 15-foot cone must make' }), { sh: 'cone', ft: 15, w: 5, from: 'self' });
  assert.deepEqual(rangeOf('Finesse, Light'), { rng: 5, lng: 0, ranged: false });
  assert.equal(rangeOf('Heavy, Reach, Two-Handed').rng, 10);
  const a = { x: 30, y: 30, sz: 1 };
  assert.equal(feetBetween(a, { x: 90, y: 30, sz: 1 }, 60), 5, 'next to each other: 5 ft');
  assert.equal(feetBetween(a, { x: 210, y: 90, sz: 1 }, 60), 15);
  const bow = { ranged: true, rng: 150, lng: 600 };
  assert.deepEqual(attackMods({ cond: [] }, { cond: ['prone'] }, bow, 30).adv, -1, 'a ranged attack at a prone target');
  assert.deepEqual(attackMods({ cond: [] }, { cond: ['prone'] }, { rng: 5 }, 5).adv, 1, 'melee: advantage');
  assert.equal(attackMods({ cond: ['poisoned'] }, { cond: ['restrained'] }, { rng: 5 }, 5).adv, 0, 'both cancel out');
  assert.equal(attackMods({ cond: [] }, { cond: [] }, bow, 200).adv, -1, 'long range');
  assert.equal(attackMods({ cond: [] }, { cond: ['unconscious'] }, { rng: 5 }, 5).crit, true, 'a hit within 5 ft is a critical hit');
});
