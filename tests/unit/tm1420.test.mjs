// Damage by type and with no dice, what an attack rider asks of a hit, and the words the players may read.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { afterReactions, cutDamage, suggestDamage } from '../../src/rules/combat/outcome.js';
import { creatureFacts } from '../../src/rules/combat/facts.js';
import { halfParts, lessParts, partsOf, sumOf, typedRoll } from '../../src/rules/combat/parts.js';
import { outOfIt } from '../../src/rules/combat/read.js';
import { cleanRequest, forceTotal, rollDice, worthRolling } from '../../src/rules/dice.js';
import { forPlayers } from '../../src/rules/game-log.js';
import { playerWords, saidTo } from '../../src/rules/player-words.js';
import { playerView, withOwn } from '../../src/net/player-view.js';

const SWORD = typedRoll('slashing', [{ n: 8 }, { n: 6, ty: 'fire' }, { n: 6, ty: 'fire' }], [{ v: 4, k: 'Strength' }, { v: 1, k: 'Flame', ty: 'fire' }]);
const facts = (monster) => creatureFacts({ monster });

test('one roll of several types says which die and which bonus is which', () => {
  assert.deepEqual(SWORD, { dice: [8, 6, 6], bonus: [{ v: 4, k: 'Strength' }, { v: 1, k: 'Flame', t: 1 }], types: ['slashing', 'fire'], dt: [0, 1, 1] });
  const roll = { ...SWORD, res: [5, 2, 3], total: 15 };
  assert.deepEqual(partsOf(roll), [{ type: 'slashing', n: 9 }, { type: 'fire', n: 6 }]);
  assert.deepEqual(partsOf(roll, 17), [{ type: 'slashing', n: 11 }, { type: 'fire', n: 6 }], 'a change by the DM is on the attack’s own type');
  assert.deepEqual(partsOf(roll, 4), [{ type: 'slashing', n: 0 }, { type: 'fire', n: 4 }]);
  assert.equal(partsOf({ dice: [6], res: [3], total: 3 }), null);
  assert.deepEqual(typedRoll('', [{ n: 6 }], []), { dice: [6], bonus: [] });
});

test('the types stay with their dice through advantage, a second set and the network’s cleaning', () => {
  const twice = rollDice({ ...SWORD, adv: 1, aa: 1, label: 'x' });
  assert.deepEqual(twice.dt, [0, 1, 1, 0, 1, 1]);
  assert.equal(sumOf(partsOf(twice)), twice.total);
  assert.deepEqual(cleanRequest({ ...SWORD, label: 'x', dt: [0, 9, 1] }).dt, undefined, 'a die of a type that isn’t there');
  assert.equal(cleanRequest({ ...SWORD, label: 'x', how: 'm' }).how, 'm');
  assert.equal(cleanRequest({ ...SWORD, label: 'x', how: 'zz' }).how, undefined);
});

test('damage with no dice is damage; an empty roll isn’t a roll', () => {
  const flat = cleanRequest({ dice: [], bonus: [{ v: 20, k: 'Radiant' }], label: 'x', pend: 1 });
  assert.ok(worthRolling(flat));
  const roll = rollDice(flat);
  assert.deepEqual([roll.total, forceTotal(roll, 12).total], [20, 12]);
  assert.ok(!worthRolling(cleanRequest({ dice: [], bonus: [{ v: 20, k: 'x' }], label: 'x' })), 'nobody waits for it');
  assert.ok(!worthRolling(cleanRequest({ dice: [], label: 'x', pend: 1 })));
});

test('each type is judged by itself, and one button is enough when they agree', () => {
  const parts = [{ type: 'slashing', n: 9 }, { type: 'fire', n: 6 }];
  const each = suggestDamage(parts, facts({ im: 'fire' }));
  assert.deepEqual([each.v, each.n], ['each', 9]);
  assert.match(each.why, /9 slashing \+ 6 fire \(immune to fire\)/);
  assert.equal(suggestDamage(parts, facts({ vu: 'slashing', re: 'fire' })).n, 21);
  assert.equal(suggestDamage(parts, facts({ re: 'slashing, fire' })).v, 'half');
  assert.equal(suggestDamage(parts, facts({ im: 'cold' })).v, 'apply');
  assert.equal(suggestDamage([parts[0], { type: 'fire', n: 0 }], facts({ im: 'fire' })).v, 'apply', 'nothing of it was fire');
});

test('what comes off first comes off once, whatever the types', () => {
  assert.deepEqual(lessParts([{ type: 'a', n: 3 }, { type: 'b', n: 5 }], 4), [{ type: 'a', n: 0 }, { type: 'b', n: 4 }]);
  assert.equal(sumOf(halfParts([{ type: 'a', n: 5 }, { type: 'b', n: 5 }])), 5, 'halved once, not each rounded down');
  assert.equal(sumOf(afterReactions([{ type: 'a', n: 9 }, { type: 'b', n: 6 }], { reduce: 4, halve: true })), 5);
  assert.equal(cutDamage([{ type: 'slashing', n: 9 }], facts({}), {}).cut, 0);
});

test('who is out of a fight doesn’t threaten anyone', () => {
  for (const c of ['dead', 'unconscious', 'paralyzed', 'stunned', 'incapacitated', 'petrified']) assert.ok(outOfIt({ cond: [c] }), c);
  assert.ok(!outOfIt({ cond: ['prone'] }));
});

const TABLE = [{ nm: 'Sela', k: 'p' }, { nm: 'Goblin 2', seen: 1 }, { nm: 'Goblin' }, { nm: 'Zorblax the Pale' }, { nm: 'Zorblax' }, { nm: 'Twin', seen: 1 }, { nm: 'Twin' }];
const say = playerWords(TABLE, (t) => t.k === 'p' || !!t.seen);

test('names the players can’t know become “a creature”, and only those', () => {
  assert.equal(say('Zorblax the Pale: Bite'), 'A creature: Bite');
  assert.equal(say('Sela is poisoned (Zorblax)'), 'Sela is poisoned (a creature)');
  assert.equal(say('Goblin 2 and Goblin'), 'Goblin 2 and a creature');
  assert.equal(say('Zorblaxian wine'), 'Zorblaxian wine', 'whole words');
  assert.equal(say('Twin'), 'Twin', 'one of that name is in plain sight');
  assert.equal(say('Zorblax’s Fire Breath (Recharge 5–6)'), 'A creature’s Fire Breath');
  assert.equal(say('Wing Attack (Costs 2 Actions)'), 'Wing Attack');
  assert.equal(say('Fire Bolt (3 level slot)'), 'Fire Bolt (3 level slot)');
  assert.equal(playerWords([{ nm: 'A.C (x)' }], () => false)('A.C (x) hits'), 'A creature hits');
});

test('every text of a message goes through it; ids and kinds don’t', () => {
  const m = { t: 'roll', r: { id: 'Zorblax', who: { id: 'g1', nm: 'Zorblax', k: 'm' }, label: 'Zorblax: Bite', bonus: [{ v: 2, k: 'Zorblax' }], fx: 'm', dice: [20], res: [4] } };
  const got = saidTo(m, say).r;
  assert.deepEqual([got.id, got.who, got.label, got.bonus, got.res], ['Zorblax', { id: 'g1', nm: 'A creature', k: 'm' }, 'A creature: Bite', [{ v: 2, k: 'A creature' }], [4]]);
  assert.equal(m.r.label, 'Zorblax: Bite', 'the DM’s own is left as it is');
  assert.deepEqual(saidTo({ text: [['Zorblax', 1], [' hit ']] }, say).text, [['A creature', 1], [' hit ']]);
});

test('the log gives players their own words for a line, and no trace of the DM’s', () => {
  const list = [{ id: 'a', secret: true }, { id: 'b', text: [['Zorblax', 1]], pl: { text: [['A creature', 1]] } }, { id: 'c', text: [['Sela', 1]] }];
  assert.deepEqual(forPlayers(list), [{ id: 'b', text: [['A creature', 1]] }, { id: 'c', text: [['Sela', 1]] }]);
});

test('the scene too: an area’s and a repeat save’s words, and secret death saves', () => {
  const S = { tokens: [{ id: 'p1', k: 'p', nm: 'Sela', x: 0, y: 0, lv: 0, sh: { ds: [1, 2], a: 1 }, rsv: { c: 'poisoned', dc: 13, why: 'Zorblax: Stench' } }], tpls: [{ id: 'T', lv: 0, sh: 'sphere', x: 0, y: 0, ft: 10, nm: 'Reek', by: 'Zorblax' }] };
  const v = playerView(S, { index: new Map(), level: 0, tokensSeen: new Set(), tplsSeen: new Set(['T']), bloodied: new Set(), say });
  assert.equal(v.tpls[0].by, 'A creature');
  assert.deepEqual(v.tokens[0].rsv, { c: 'poisoned', why: 'A creature: Stench' });
  assert.deepEqual(withOwn(v, S.tokens[0], false).tokens[0].sh, { ds: [0, 0], a: 1 });
  assert.deepEqual(withOwn(v, S.tokens[0], true).tokens[0].sh.ds, [1, 2]);
});
