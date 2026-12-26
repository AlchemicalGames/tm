// Class and book features read by their exact name, features that used to spend and give nothing, companions, spells whose
// numbers were wrong at a higher slot. The book features here are made up.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CLASS_FILES } from '../helpers/classes.mjs';
import { attacksOf, barSlots, destroysTo, steadyOf, useBooks, useClasses } from '../../src/rules/class-read.js';
import { onSheet, sheetNames } from '../../src/rules/sheet-names.js';
import { bonusFor, cleanCharacter, rest } from '../../src/rules/character.js';
import { spellSlot } from '../../src/rules/actions.js';
import { slotSet } from '../../src/rules/slots.js';
import { checkBlocks } from '../../src/rules/blocks/index.js';

const feat = (id, name, o) => ({ id: 'book.' + id, name, src: 'Test', kind: 'ability', for: 'feature', when: 'action', does: 'A made-up test feature.', ...o });
const BOOK = [
  feat('q-kennel', 'Clay Hound', { cls: 'artificer', sub: 'potter', lvl: 3, when: 'free', always: [{ b: 'summon', what: 'your hound', list: 'Mastiff', n: 1, own: true, hpLvl: 5, hpPlus: 2, hpAb: 'int' }] }),
  feat('q-bite', 'Clay Hound: Bite', { cls: 'artificer', sub: 'potter', lvl: 3, when: 'bonus', by: 'Mastiff', aim: 'foe', range: { ft: 5 }, roll: { attack: 'm', ab: 'int', spell: true, nomod: true }, hit: [{ b: 'damage', dice: '1d8', type: 'force', prof: true }] }),
  feat('q-drum', 'War Drum', { cls: 'artificer', sub: 'potter', lvl: 3, when: 'bonus', by: 'Mastiff', scale: { n: '1@3,2@9' }, always: [{ b: 'tempHP', dice: '1d8', n: '@n', ab: 'int', each: 30, ft: 10 }] }),
  feat('q-twice', 'Extra Attack', { cls: 'artificer', sub: 'potter', lvl: 5, when: 'passive', scale: { attacks: '2@5' }, always: [] }),
  feat('q-mend', 'Soft Hands', { cls: 'monk', lvl: 3, aim: 'ally', scale: { die: '4@3,6@5,8@11' }, always: [{ b: 'heal', dice: '1d4', die: '@die', ab: 'wis' }] }),
  feat('q-bolt', 'Lens Shot', { aim: 'foe', when: 'bonus', always: [{ b: 'steady', close: true }, { b: 'attack', kind: 'ranged', of: 'hand crossbow' }] }),
  feat('q-eye', 'Long Eye', { when: 'passive', always: [{ b: 'steady', long: true }] }),
];
useClasses(CLASS_FILES);
useBooks(BOOK);
const pc = (cls, feats = '', o = {}) => cleanCharacter({ nm: 'Test', cls, lvl: [...cls.matchAll(/\d+/g)].reduce((n, m) => n + +m[0], 0), prof: 3, hp: 40, ab: { str: 16, dex: 14, con: 14, int: 18, wis: 16, cha: 18 }, feats, ...o });
const on = (c, name) => { const T = barSlots(c); return [...T.a, ...T.b, ...T.r].find((t) => t.n === name); };

test('the made-up features pass the block checks', () => { for (const s of BOOK) assert.deepEqual(checkBlocks(s), [], s.id); });

test('a feature is read by its own name, not by the same words inside another one', () => {
  const c = pc('Fighter 5', 'Lucky Charm of Alertness\nA story in which the Sentinel fell');
  assert.ok(sheetNames(c));
  assert.equal(!!onSheet(c, ['Lucky']), false);
  assert.equal(!!onSheet(c, ['Sentinel']), false);
  assert.equal(!!onSheet(pc('Fighter 5', 'Sentinel'), ['Sentinel']), true);
});

test('an artificer is a class: its level, a second attack from its subclass', () => {
  assert.equal(attacksOf(pc('Artificer 5 (Potter)')), 2);
  assert.equal(attacksOf(pc('Artificer 4 (Potter)')), 1);
  assert.equal(attacksOf(pc('Artificer 5 (Baker)')), 1);
});

test('a companion’s own actions say whose they are, with its maker’s numbers', () => {
  const c = pc('Artificer 9 (Potter)');
  const bite = on(c, 'Clay Hound: Bite');
  assert.equal(bite.by, 'Mastiff');
  assert.match(bite.dmg, /^1d8 ?\+ ?3 force/, 'the proficiency bonus, not the ability modifier');
  const drum = on(c, 'War Drum');
  assert.deepEqual([drum.tempDice, drum.temp, drum.partyFt], [[8, 8], 4, 10]);
});

test('healing with a die that grows, and a feat that names its weapon', () => {
  assert.deepEqual(on(pc('Monk 11', 'Soft Hands'), 'Soft Hands').heal.slice(0, 2), [8, 3]);
  assert.deepEqual(on(pc('Monk 5', 'Soft Hands'), 'Soft Hands').heal.slice(0, 2), [6, 3]);
  assert.equal(on(pc('Fighter 5', 'Lens Shot'), 'Lens Shot').wpnOf, 'hand crossbow');
  assert.deepEqual(steadyOf(pc('Fighter 5', 'Lens Shot\nLong Eye')), { long: true, close: true });
  assert.deepEqual(steadyOf(pc('Fighter 5')), { long: false, close: false });
});

test('Destroy Undead reaches a higher challenge rating with the cleric’s level', () => {
  assert.deepEqual([4, 5, 8, 11, 14, 17].map((n) => destroysTo(pc(`Cleric ${n}`))), [0, 0.5, 1, 2, 3, 4]);
});

test('a group roll starts from the sheet’s own bonus', () => {
  const c = pc('Rogue 5', '', { sv: { dex: 5 }, sk: { perception: 6, sleight: 8 } });
  assert.equal(bonusFor(c, 'Dexterity saving throw'), 5);
  assert.equal(bonusFor(c, 'Perception check'), 6);
  assert.equal(bonusFor(c, 'Strength check'), 3);
  assert.equal(bonusFor(c, 'Who opens the door'), null);
});

test('Song of Rest helps again after the next rest', () => {
  assert.equal('sg' in rest(pc('Bard 5'), { hp: 10, thp: 0, sh: { sg: 1 } }, 'short').sh, false);
});

test('spells: one more beast a slot, words that silence stops, a reach that is miles', () => {
  const MAIN = JSON.parse(readFileSync(new URL('../../src/rules/slots/main.slots.json', import.meta.url), 'utf8'));
  const set = slotSet(MAIN);
  const wiz = { cls: 'Wizard', lvl: 11, ab: { int: 18, wis: 12 }, sc: { atk: 7, dc: 15, ab: 'INT' } };
  const of = (n) => { const s = MAIN.slots.find((x) => x.name === n); return spellSlot({ n, lvl: s.level }, { n, lvl: s.level, time: s.cast, range: s.range.say, comp: s.components, dur: s.dur, text: '' }, wiz, { aslots: set }); };
  assert.deepEqual(of('Animal Friendship').info.up, { dice: [], per: 'targets', from: 1 });
  assert.equal(of('Fireball').verbal, 1);
  assert.equal(of('Hypnotic Pattern').verbal, undefined, 'no words in it');
  assert.ok(of('Sending').rng > 5280);
  assert.equal(of('Harm').info.dmg.low, 1);
  assert.ok(of('Harm').info.drains);
  assert.ok(of('Flame Strike').info.up.either);
});
