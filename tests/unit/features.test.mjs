// TM1.0.1: what a character's sheet really has (multiclass, the Features & Traits reader, superiority dice, the Traits
// tab, maneuvers and feats), gear and AC, and the DM's "Modify and show" dice. Made-up sheets only.
import '../helpers/classes.mjs'; // TM1.13.0: the class features are slots (loaded lazily in the browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readPdfFields } from '../../src/library/pdf-fields.js';
import { fromDdbFields, cleanCharacter, classesOf, profByLevel, multiclassSlots } from '../../src/rules/character.js';
import { characterSlots, resourcesOf, attacksPerAction, maneuverDC, supDie } from '../../src/rules/actions.js';
import { splitFeatures, sheetFeatures, joinBoxes, whenOf, costOf, dieOf, saveOf, superiority } from '../../src/rules/features.js';
import { acNow, itemsOf } from '../../src/rules/gear.js';
import { rollDice, forceTotal } from '../../src/rules/dice.js';
import { makePdf, BATTLE_MASTER, WIZARD_20 } from '../helpers/ddb-pdf.mjs';

const brakk = async () => fromDdbFields(await readPdfFields(makePdf(BATTLE_MASTER)));

test('TM1.0.1 B1: multiclass — Fighter 3 / Barbarian 1 gets Rage, Second Wind, Action Surge, proficiency by total level', async () => {
  const c = await brakk();
  assert.deepEqual(classesOf(c.cls), [{ k: 'fighter', lvl: 3 }, { k: 'barbarian', lvl: 1 }]);
  assert.equal(c.prof, 2);
  assert.equal(profByLevel(4), 2);
  const ids = resourcesOf(c).map((r) => r.id);
  for (const id of ['rage', 'sw', 'as', 'sup']) assert.ok(ids.includes(id), id);
  const T = characterSlots(c, []);
  assert.ok(T.b.some((t) => t.n === 'Rage'), 'Rage (the TM1.0 bug: only the first class was read)');
  assert.ok(T.b.some((t) => t.n === 'Second Wind'));
  assert.ok(T.a.some((t) => t.n === 'Action Surge'));
  assert.equal(attacksPerAction(c), 1, 'Extra Attack counts the fighter level (3), not the total');
  assert.equal(attacksPerAction(cleanCharacter({ nm: 'x', cls: 'Fighter 5 / Rogue 2', lvl: 7 })), 2);
  assert.deepEqual(multiclassSlots(classesOf('Paladin 4 / Sorcerer 3')), { 1: 4, 2: 3, 3: 2 });
});

test('TM1.0.1 B2: the features reader (cut boxes, uses, when, cost, die) and superiority dice', async () => {
  // D&D Beyond cuts its boxes between words and drops the space: it comes back; a heading at a cut starts a new line
  assert.equal(joinBoxes(['…expend one superiority', 'die to attack.']), '…expend one superiority die to attack.');
  assert.equal(joinBoxes(['…bonus action on your turn.', 'Step of the Wind\n     You can…']), '…bonus action on your turn.\nStep of the Wind\n     You can…');
  assert.equal(joinBoxes(['* Slow Fall • PHB 78', 'You can use your reaction.']), '* Slow Fall • PHB 78\nYou can use your reaction.');
  const F = splitFeatures('=== MADE-UP FEATURES ===\n\n* Storm Step • XYZ 1\nAs a reaction, expend one superiority die and roll a d10.\n\n   | 3 / Short Rest • 1 Reaction');
  assert.equal(F[0].n, 'Storm Step');
  assert.deepEqual(F[0].uses[0], { n: '', per: 'short', max: 3, tab: 'r' });
  assert.equal(whenOf(F[0].txt).tab, 'r');
  assert.deepEqual(costOf(F[0].txt), { sup: 1 });
  assert.equal(dieOf(F[0].txt), 10);
  assert.deepEqual(saveOf('must succeed on a Strength saving throw (DC 15) or'), { a: 'str', dc: 15 });
  assert.deepEqual(superiority(3), { n: 4, die: 8 });
  assert.deepEqual(superiority(10), { n: 5, die: 10 });
  assert.deepEqual(superiority(18), { n: 6, die: 12 });
  const c = await brakk();
  const sup = resourcesOf(c).find((r) => r.id === 'sup');
  assert.deepEqual(sup.dice, [8, 8, 8, 8, 6], '4d8 from Combat Superiority and a d6 from Superior Technique');
  assert.equal(supDie(c, 0), 8);
  assert.equal(supDie(c, 4), 6, 'the d6 is the last one');
  const T = characterSlots(c, []);
  const trip = T.a.find((t) => t.n === 'Trip Attack');
  assert.ok(trip && trip.fromSheet && trip.when === 'hit' && trip.save === 'str' && trip.cost.sup === 1);
  assert.ok(T.r.find((t) => t.n === 'Riposte' && t.when === 'missed'));
  assert.ok(T.r.find((t) => t.n === 'Sentinel Attack'), 'the feat’s reaction, by its sheet name');
  // the hover card shows the player's own words
  assert.match(T.r.find((t) => t.n === 'Riposte').pdf, /misses you with a melee attack/);
  // every named feature lands somewhere: a slot or a trait
  const sheet = sheetFeatures(c);
  const everywhere = new Set([...['a', 'b', 'r', 't'].flatMap((k) => T[k].map((t) => t.n))]);
  for (const n of ['Second Wind', 'Action Surge', 'Riposte', 'Trip Attack', 'Rage', 'Sentinel', 'Battle Master', 'Superior Technique', 'Unarmored Defense'])
    assert.ok(everywhere.has(n), n);
  assert.ok(sheet.feats.includes('Sentinel'));
});

test('TM1.0.1 B3/B4: the Traits tab, the maneuver DC, Shove in Bonus, and resources for a level 20 wizard', async () => {
  const c = await brakk();
  const T = characterSlots(c, []);
  const traits = T.t.map((t) => t.n);
  assert.ok(traits.includes('Sentinel') && traits.includes('Battle Master'));
  assert.ok(traits.includes(`Maneuver DC ${maneuverDC(c)}`) && maneuverDC(c) === 13);
  assert.ok(T.b.find((t) => t.n === 'Shove'));
  const w = fromDdbFields(await readPdfFields(makePdf(WIZARD_20)));
  assert.equal(Object.keys(w.slots).length, 9);
  assert.ok(resourcesOf(w).some((r) => r.id === 'ar'), 'Arcane Recovery');
});

test('TM1.0.1 B5: AC from gear — armour, shield, unarmoured, Unarmored Defense, and the "other bonuses" difference', async () => {
  const c = await brakk();
  const items = itemsOf(c, {});
  assert.deepEqual(items.filter((g) => g.kind !== 'item').map((g) => g.kind), ['armour', 'shield', 'weapon', 'weapon']);
  const start = acNow(c, {});
  assert.equal(start.ac, 16, 'the set that matches the sheet: chain mail on, the shield carried');
  assert.equal(start.other, 0);
  const shield = items.find((g) => g.kind === 'shield').i;
  assert.equal(acNow(c, { eq: [...start.eq, shield] }).ac, 18, 'shield on: +2');
  const off = acNow(c, { eq: start.eq.filter((i) => items[i].kind !== 'armour') });
  assert.equal(off.ac, 13, 'armour off: Unarmored Defense 10 + DEX + CON');
  assert.ok(off.lower);
  // Mage Armor (or a ring): the sheet's AC is higher than the app can see — kept as other bonuses while unarmoured
  const mage = cleanCharacter({ nm: 'M', cls: 'Sorcerer 6', ab: { dex: 16 }, ac: 16 });
  assert.deepEqual([acNow(mage, {}).ac, acNow(mage, {}).other], [16, 3]);
  // heavy armour without the Strength: −10 ft
  const weak = cleanCharacter({ nm: 'W', cls: 'Fighter 1', ab: { str: 10 }, ac: 16, gear: [{ n: 'Chain Mail', q: 1 }] });
  assert.equal(acNow(weak, {}).slow, true);
});

test('TM1.0.1 A9: Modify and show — dice faces that add up to the new total', () => {
  const r = rollDice({ dice: [8, 8], bonus: [{ v: 3, k: 'Slashing' }] }, () => 0.5);
  const m = forceTotal(r, 17);
  assert.equal(m.total, 17);
  assert.equal(m.res.reduce((s, v) => s + v, 0) + 3, 17);
  assert.ok(m.res.every((v, i) => v >= 1 && v <= r.dice[i]));
  assert.equal(forceTotal(r, 100).total, 19, 'the nearest it can: two 8s + 3');
  const a = rollDice({ dice: [20], bonus: [{ v: 5, k: 'to hit' }], adv: 1 }, () => 0.3);
  const b = forceTotal(a, 25);
  assert.equal(b.total, 25);
  assert.ok(b.res[b.keep] >= b.res[b.drop], 'with advantage the kept die stays the higher one');
});

test('TM1.0.1: the bar asks for the slots many times a second — every call gives the same slots', async () => {
  const c = await brakk();
  const first = characterSlots(c, []);
  const again = characterSlots(c, []);
  for (const k of ['a', 'b', 'r', 't']) assert.deepEqual(again[k].map((t) => t.n), first[k].map((t) => t.n), k);
});
