// TM1.0.5: Mage Armor's AC (item 17), Guidance / Resistance / Heat Metal on rolls, Cunning Action as one slot, the
// spells' numbers (Spiritual Weapon's and Agonizing Blast's riders, the auras' upcast dice, Spike Growth's squares), Toll
// the Dead's message, the bigger interface size (item 18) and the sound defaults (item 12).
import '../helpers/classes.mjs'; // TM1.13.0: the class features are slots (loaded lazily in the browser)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { characterSlots, spellSlot } from '../../src/rules/actions.js';
import { scaledDamage } from '../../src/rules/targeting.js';
import { rollMods } from '../../src/rules/effects.js';
import { cleanCharacter } from '../../src/rules/character.js';
import { acNow } from '../../src/rules/gear.js';
import { loadSpells } from '../../src/rules/srd/load.js';
import { smoothScale } from '../../src/ui/ui-scale.js';
import { validate } from '../../src/net/schema.js';
import { PRESETS } from '../helpers/audit-truth.mjs';

const spells = await loadSpells();
const caster = { cls: 'Cleric 5', lvl: 5, ab: { str: 10, dex: 14, con: 14, int: 10, wis: 16, cha: 10 }, prof: 3, sc: { atk: 6, dc: 14, ab: 'WIS' }, atk: [], spells: [], feats: '', acts: '' };
const aslot = (n, c = caster) => {
  const s = spells.find((x) => x.n === n);
  return spellSlot({ n: s.n, lvl: s.lvl, time: s.time, range: s.range, dur: s.dur, save: '' }, s, c, { presets: PRESETS });
};

test('item 17: Mage Armor makes the base AC 13 + DEX with no armour (a shield still adds), and does nothing in armour', () => {
  const wiz = cleanCharacter({ nm: 'W', cls: 'Wizard 3', lvl: 3, ab: { dex: 16 }, ac: 13, gear: [] });
  const off = acNow(wiz, null);
  const on = acNow(wiz, null, true);
  assert.equal(on.ac, 16, '13 + 3');
  assert.match(on.how, /^Mage Armor 13 \+ 3/);
  assert.ok(on.ac >= off.ac);
  const knight = cleanCharacter({ nm: 'K', cls: 'Fighter 3', lvl: 3, ab: { dex: 10 }, ac: 18, gear: [{ n: 'Plate', q: 1 }] });
  assert.equal(acNow(knight, null, true).ac, acNow(knight, null).ac, 'armour on: Mage Armor does nothing');
});

test('item 17: Guidance on a check, Resistance on a save (a d4, used up); Heat Metal gives disadvantage on attacks', () => {
  const t = { cond: ['guided', 'resisted', 'heated'] };
  const chk = rollMods(t, 'check', 'wis');
  assert.deepEqual(chk.dice.map((d) => [d.n, d.k, d.use]), [[4, 'Guidance', 'guided']]);
  const sv = rollMods(t, 'save', 'con');
  assert.deepEqual(sv.dice.map((d) => [d.n, d.k, d.use]), [[4, 'Resistance', 'resisted']]);
  assert.ok(rollMods(t, 'atk').dis.includes('heat metal'));
  assert.equal(rollMods({ cond: [] }, 'atk').dis.length, 0);
  assert.equal(aslot('Guidance').buff, 'guided');
  assert.equal(aslot('Resistance').buff, 'resisted');
});

test('item 17: Cunning Action is one bonus-action aslot with three choices', () => {
  const rogue = cleanCharacter({ nm: 'R', cls: 'Rogue 3', lvl: 3 });
  const B = characterSlots(rogue, []).b;
  const ca = B.find((t) => t.id === 'cunning');
  assert.ok(ca, 'one aslot');
  // TM1.13.0 (on purpose): the three choices are the actions file's Dash, Disengage and Hide (a choose block)
  assert.deepEqual(ca.choose.map(([n]) => n), ['Dash', 'Disengage', 'Hide']);
  assert.ok(!B.some((t) => /^cunning-/.test(t.id)), 'the three old aslots are gone from the bar');
  assert.ok(ca.choose[0][1].dash && ca.choose[1][1].dis && ca.choose[2][1].chk === 'stealth');
});

test('item 17: the spells’ own numbers — Spiritual Weapon upcast, Heat Metal, Hold Monster, the areas', () => {
  const sw = aslot('Spiritual Weapon');
  assert.equal(sw.tab, 'b', 'a bonus action');
  assert.ok(sw.spellAtk, 'a melee spell attack');
  assert.deepEqual(scaledDamage(sw.info, 2, 5).dice, [8]);
  assert.deepEqual(scaledDamage(sw.info, 4, 5).dice, [8, 8], '+1d8 for every two slot levels above 2nd');
  const hm = aslot('Heat Metal');
  assert.deepEqual(scaledDamage(hm.info, 2, 5).dice, [8, 8]);
  assert.deepEqual(scaledDamage(hm.info, 3, 5).dice, [8, 8, 8]);
  assert.equal(aslot('Hold Monster').info.cond, 'paralyzed');
  assert.equal(aslot('Hold Person').info.cond, 'paralyzed');
  assert.equal(sw.aim, 'point', 'the weapon appears where the caster points (its attacks then go on the bar)');
  assert.ok(aslot('Spirit Guardians').area, 'an area');
  assert.ok(aslot('Moonbeam').area, 'an area');
  assert.ok(aslot('Spike Growth').area, 'an area');
});

test('item 17: Toll the Dead tells the caster’s screen which die to roll (a prompt the player accepts)', () => {
  assert.ok(validate('down', { t: 'prompt', kind: 'toll', id: 'c123abc', nm: '', d: 12 }));
  assert.ok(!validate('down', { t: 'prompt', kind: 'nope', id: 'x', nm: '' }));
});

test('item 18: the interface is about 1.35 times bigger (1.33 on a 1920 × 1080 window)', () => {
  assert.equal(smoothScale(1920, 1080), 1.33);
  assert.equal(smoothScale(1920, 970), 1.21, 'The DM’s window');
  assert.equal(smoothScale(800, 600), 1, 'phones keep their own layout');
});
