// Who gets a reaction, with which attack and how far: the rules behind the offers the table makes.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { attacksReaching, canSee, enemies, isHostile, leftAlong, openBetween, reachOfCharacter } from '../../src/rules/combat/opportunity.js';
import { chosen, choiceOf } from '../../src/rules/blocks/choice.js';
import { canReact, leavesReach } from '../../src/rules/effects.js';
import { monsterSlots } from '../../src/rules/monsters.js';
import { newTurn, sheetState } from '../../src/rules/sheet-state.js';
import { straightWay } from '../../src/rules/space/way.js';
import { riderAt } from '../../src/rules/upcast.js';
import { useClasses, reactsTo } from '../../src/rules/class-read.js';

const C = 60;
const at = (x, y, o = {}) => ({ x: x * C + 30, y: y * C + 30, sz: 1, cond: [], ...o });

test('enemies are the party and its friends against the hostile; two monsters or two friends are not', () => {
  const [pc, foe, friend, badNpc] = [{ k: 'p' }, { k: 'm' }, { k: 'n' }, { k: 'n', foe: 1 }];
  assert.deepEqual([pc, foe, friend, badNpc].map((t) => !!isHostile(t)), [false, true, false, true]);
  assert.ok(enemies(pc, foe) && enemies(friend, foe) && enemies(pc, badNpc));
  assert.ok(!enemies(pc, friend) && !enemies(foe, badNpc));
});

test('nobody reacts to what they can’t see, unless a sense reaches it', () => {
  assert.ok(canSee(at(0, 0), at(1, 0)));
  assert.ok(!canSee(at(0, 0, { cond: ['blinded'] }), at(1, 0)));
  assert.ok(!canSee(at(0, 0), at(1, 0, { cond: ['invisible'] })));
  assert.ok(canSee(at(0, 0, { cond: ['blinded'] }), at(1, 0), 5, 'blindsight 10 ft.'));
  assert.ok(!canSee(at(0, 0, { cond: ['blinded'] }), at(4, 0), 20, 'blindsight 10 ft.'));
});

test('at 0 hit points nobody reacts, a character as little as a monster', () => {
  for (const k of ['p', 'm']) assert.ok(!canReact({ k, hp: 0, hpMax: 20, cond: [] }, 0));
  assert.ok(canReact({ k: 'p', hp: 1, hpMax: 20, cond: [] }, 0));
  assert.ok(!canReact({ k: 'p', hp: 1, hpMax: 20, cond: ['stunned'] }, 0));
});

test('no attack through a wall; past its corner there is one', () => {
  const wall = (x, y, dx) => (x === 0 && dx === 1) || (x === 1 && dx === -1); // between the first two columns
  assert.ok(!openBetween(at(0, 0), at(1, 0), C, wall));
  assert.ok(openBetween(at(0, 0), at(1, 0), C, () => false));
  const short = (x, y, dx) => y === 0 && ((x === 0 && dx === 1) || (x === 1 && dx === -1));
  assert.ok(openBetween(at(0, 0), at(1, 1), C, short), 'round the end of it');
});

test('the reach left is the distance it was at; a long weapon in hand reaches further', () => {
  const left = (from, reach) => leftAlong(at(0, 0), at(from, 0), straightWay([from * C + 30, 30], [3 * C + 30, 30]), reach, C)?.ft || 0;
  assert.equal(left(1, 5), 5);
  assert.equal(left(2, 5), 0);
  assert.equal(left(2, 10), 10);
  assert.equal(reachOfCharacter({ atk: [{ n: 'Glaive', hit: 5, notes: 'Heavy, Reach, Two-Handed' }] }), 10);
  assert.equal(reachOfCharacter({ atk: [{ n: 'Longbow', hit: 5, notes: 'Range (150/600)' }] }), 5);
});

test('the weapon that reaches comes first, a fist only when there is nothing else', () => {
  const fist = { id: 'f', k: 'atk', n: 'Unarmed Strike', hit: 2, rng: 5, unarmedStrike: 1 };
  const sword = { id: 's', k: 'atk', n: 'Longsword', hit: 5, rng: 5 };
  const glaive = { id: 'g', k: 'atk', n: 'Glaive', hit: 5, rng: 10 };
  const ids = (L, ft, off) => attacksReaching(L, ft, off).map((x) => x.id);
  assert.deepEqual(ids([fist, sword, glaive], 5), ['s', 'g']);
  assert.deepEqual(ids([fist, sword, glaive], 10), ['g']);
  assert.deepEqual(ids([fist, sword], 5, new Set(['Longsword'])), ['f'], 'the sword is put away');
});

test('the drag’s warning: a wall between them, no attack', () => {
  const path = [at(1, 0), at(4, 0)];
  const foe = (open) => [{ t: { id: 'm', ...at(0, 0) }, reach: 5, open: () => open }];
  assert.equal(leavesReach({ id: 'p', ...at(1, 0) }, path, foe(true), C).length, 1);
  assert.equal(leavesReach({ id: 'p', ...at(1, 0) }, path, foe(false), C).length, 0);
});

test('a monster’s opportunity attack is its real attack, with what comes with it', () => {
  const wolf = { n: 'Wolf', ab: [12, 15, 12, 3, 12, 6], ac2: [['Bite', 'Melee Weapon Attack: +4 to hit, reach 5 ft., one target. Hit: 7 (2d4 + 2) piercing damage. If the target is a creature, it must succeed on a DC 11 Strength saving throw or be knocked prone.']] };
  const T = monsterSlots(wolf);
  const bite = T.a.find((t) => t.n === 'Bite');
  const oa = T.r.find((t) => t.id === 'opportunity');
  assert.ok(bite.rider, 'the bite asks for a save');
  assert.deepEqual([oa.rider, oa.hit, oa.parts], [bite.rider, bite.hit, bite.parts]);
  assert.equal(oa.n, 'Opportunity attack');
});

test('what is readied is kept with the sheet, until it is used or the next turn', () => {
  assert.equal(sheetState({ rd: 'w0' }).rd, 'w0');
  assert.ok(!('rd' in sheetState({ rd: '' })));
  assert.ok(!('rd' in newTurn({ rd: 'w0', a: 1 })));
});

test('a choice between damage types that also does something of its own gives the extra dice that type, once', () => {
  const pick = choiceOf({ of: 'cold; fire', with: [{ b: 'buff', look: 'a' }, { b: 'buff', look: 'b' }] });
  assert.deepEqual(pick.map((o) => [o.n, o.type]), [['cold', 'cold'], ['fire', 'fire']]);
  const info = chosen({ pick, lvl: 1, onHit: { dice: [6], type: '', what: 'melee', n: '1@1,2@2', once: 1 } }, 1);
  assert.deepEqual(riderAt(info, 2), { dice: [6, 6], type: 'fire', what: 'melee', hit: 0, once: 1 });
});

test('Cutting Words answers an attack on a friend too', () => {
  const read = (f) => JSON.parse(readFileSync(new URL(`../../src/rules/slots/classes/${f}.slots.json`, import.meta.url)));
  useClasses([read('bard')]);
  const [x] = reactsTo({ cls: 'Bard 5', lvl: 5, feats: 'Cutting Words', acts: '', ab: { cha: 16 } }, 'attacked');
  assert.ok(x && x.trigAlly && x.trigFt === 60);
  assert.deepEqual(x.rolls, [8]);
});
