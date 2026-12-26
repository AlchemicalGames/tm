// Nothing lost, turns right: the turn order's rounds, its dead, its hidden and its corrected numbers; a sheet changed on
// two screens at once keeps both changes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { changeSheet, mergeEdit, sheetChange } from '../../src/rules/sheet-merge.js';
import { transition } from '../../src/game/transition.js';
import { noCombat } from '../../src/game/turns.js';

const dice = { roll: () => 10, tie: () => 0.5 };
const who = (id, more = {}) => ({ id, party: /^p/.test(id), dead: false, here: true, seen: true, ...more });
/** A fight under way: [[id, initiative]…], the one whose turn it is, the round. */
const fight = (list, pos = 0, round = 1) => ({ tokens: [], turns: { ...noCombat(), on: true, started: true, round, pos, ord: list.map(([id, init]) => ({ id, init, tb: 0.5 })) } });
const run = (s, c) => transition(s, c, dice).state;
const now = (s) => [s.turns.round, (s.turns.ord[s.turns.pos] || {}).id];
const order = (s) => s.turns.ord.map((e) => e.id);

test('the last in the order dies on its own turn: a new round begins (FF4)', () => {
  const s = run(fight([['p1', 18], ['m1', 5]], 1), { type: 'syncTurns', fighters: [who('p1'), who('m1', { dead: true })] });
  assert.deepEqual(now(s), [2, 'p1']);
});
test('one in the middle dies on its own turn: the next one goes, in the same round', () => {
  const s = run(fight([['p1', 18], ['m1', 9], ['p2', 5]], 1), { type: 'syncTurns', fighters: [who('p1'), who('m1', { dead: true }), who('p2')] });
  assert.deepEqual(now(s), [1, 'p2']);
});
test('a dead character is skipped, keeps its place, and has turns again once revived (FF7)', () => {
  let s = fight([['p1', 18], ['p2', 12], ['m1', 5]]);
  s = run(s, { type: 'nextTurn', out: ['p2'] });
  assert.deepEqual(now(s), [1, 'm1']);
  assert.deepEqual(order(s), ['p1', 'p2', 'm1']);
  s = run(run(s, { type: 'nextTurn', out: [] }), { type: 'nextTurn', out: [] });
  assert.deepEqual(now(s), [2, 'p2']);
});
test('a round is counted when the last ones are dead, and a dead whole order never hangs', () => {
  assert.deepEqual(now(run(fight([['p1', 18], ['p2', 5]]), { type: 'nextTurn', out: ['p2'] })), [2, 'p1']);
  assert.equal(run(fight([['p1', 18], ['p2', 5]]), { type: 'nextTurn', out: ['p1', 'p2'] }).turns.ord.length, 2);
});
test('a monster hidden again waits with its number, and comes back where it belongs (DP17)', () => {
  let s = fight([['p1', 18], ['m1', 9], ['p2', 5]], 2);
  s = run(s, { type: 'syncTurns', fighters: [who('p1'), who('m1', { hidden: true, seen: false }), who('p2')] });
  assert.deepEqual(order(s), ['p1', 'p2']);
  assert.deepEqual(s.turns.wait.map((e) => [e.id, e.init]), [['m1', 9]]);
  assert.deepEqual(now(s), [1, 'p2']);
  s = run(s, { type: 'syncTurns', fighters: [who('p1'), who('m1'), who('p2')] });
  assert.deepEqual(order(s), ['p1', 'm1', 'p2']);
  assert.deepEqual(now(s), [1, 'p2']);
});
test('one merely out of sight (another level on the DM’s screen, fog) stays in the order', () => {
  const s = run(fight([['p1', 18], ['m1', 9]]), { type: 'syncTurns', fighters: [who('p1'), who('m1', { seen: false })] });
  assert.deepEqual(order(s), ['p1', 'm1']);
});
test('a typed initiative can be put right; whoever’s turn it is keeps it (coreM19)', () => {
  const s = run(fight([['p1', 18], ['m1', 9], ['p2', 5]], 1), { type: 'changeInitiative', tokenId: 'p2', value: 15 });
  assert.deepEqual(order(s), ['p1', 'p2', 'm1']);
  assert.deepEqual(now(s), [1, 'm1']);
});
test('a lower number on your own turn is a delay: the next one goes, and you follow at the new number', () => {
  let s = run(fight([['p1', 18], ['m1', 9], ['p2', 5]]), { type: 'changeInitiative', tokenId: 'p1', value: 7 });
  assert.deepEqual(order(s), ['m1', 'p1', 'p2']);
  assert.deepEqual(now(s), [1, 'm1']);
  s = run(s, { type: 'nextTurn' });
  assert.deepEqual(now(s), [1, 'p1']);
});
test('a higher number on your own turn: nobody goes twice, and the new place counts from the next round', () => {
  let s = run(fight([['p1', 18], ['m1', 9], ['p2', 5], ['m2', 2]], 2), { type: 'changeInitiative', tokenId: 'p2', value: 15 });
  assert.deepEqual(now(s), [1, 'p2']);
  s = run(s, { type: 'nextTurn' });
  assert.deepEqual(now(s), [1, 'm2']);
  s = run(s, { type: 'nextTurn' });
  assert.deepEqual([...now(s), ...order(s)], [2, 'p1', 'p1', 'p2', 'm1', 'm2']);
});
test('the number of one still hidden can be changed, and nonsense changes nothing', () => {
  const s = fight([['p1', 18]]);
  s.turns.wait = [{ id: 'm1', init: 4, tb: 0.5 }];
  assert.equal(run(s, { type: 'changeInitiative', tokenId: 'm1', value: 20 }).turns.wait[0].init, 20);
  for (const c of [{ tokenId: 'p1', value: 'x' }, { tokenId: 'p1', value: '' }, { tokenId: 'nobody', value: 3 }]) assert.equal(run(s, { type: 'changeInitiative', ...c }), s);
});

// ---- one sheet, two screens
const S = (o = {}) => ({ sl: { 1: 2, 3: 1 }, rs: { ki: 3 }, a: 1, ...o });
const both = (base, mine, theirs, o) => changeSheet(theirs, sheetChange(base, mine, o), o);
test('a slot given back counts, whatever the DM changed in between (DP16, CF13)', () => {
  const { sh } = both(S(), S({ sl: { 1: 1 }, rs: { ki: 3, ar: 1 } }), S({ sl: { 1: 3, 3: 1 }, b: 1 }));
  assert.deepEqual([sh.sl, sh.rs, sh.b, sh.a], [{ 1: 2 }, { ki: 3, ar: 1 }, 1, 1]);
});
test('two spends at once are two spends', () => {
  assert.equal(both(S(), S({ sl: { 1: 3, 3: 1 } }), S({ sl: { 1: 3, 3: 1 } })).sh.sl[1], 4);
});
test('ammunition recovered is gone from the list, and what was shot since stays on it (G20)', () => {
  assert.equal(both(S({ as: { arrow: 5 } }), S({ as: {} }), S({ as: { arrow: 5 }, b: 1 })).sh.as, undefined);
  assert.deepEqual(both(S({ as: { arrow: 5 } }), S({ as: {} }), S({ as: { arrow: 6 } })).sh.as, { arrow: 1 });
});
test('Action Surge gives the action back even from a page that never heard it was spent', () => {
  const { sh } = both(S({ a: 0 }), S({ a: 0, x: 0 }), S({ a: 1, x: 2 }), { given: ['a', 'x'] });
  assert.deepEqual([sh.a, sh.x], [0, 0]);
});
test('coins changed and coins given meet; what isn’t there any more isn’t spent (R2T5)', () => {
  const purse = { gp: 10 };
  const coins = (cp, sp, ep, gp, pp) => ({ cp, sp, ep, gp, pp });
  assert.deepEqual(both({}, { coins: coins(0, 50, 0, 5, 0) }, { coins: coins(0, 0, 0, 17, 0) }, { purse }).sh.coins, coins(0, 50, 0, 12, 0));
  const poor = both({}, { coins: coins(0, 50, 0, 5, 0) }, { coins: coins(0, 0, 0, 2, 0) }, { purse });
  assert.deepEqual([poor.short, poor.sh.coins], [true, coins(0, 0, 0, 2, 0)]);
});
test('items: one put on here and one given there; a count set by hand and one cleared', () => {
  const { sh } = both(S({ gx: ['Rope', 'Rope'], qn: { a: 3, b: 2 } }), S({ gx: ['Rope', 'Torch'], qn: { a: 2, c: 0 } }), S({ gx: ['Rope', 'Rope', 'Wand'], qn: { a: 3, b: 2 } }));
  assert.deepEqual([sh.gx, sh.qn], [['Rope', 'Wand', 'Torch'], { a: 2, c: 0 }]);
  assert.deepEqual(sheetChange(S(), S()), {}, 'nothing changed, nothing sent');
});
test('an edited sheet changes only what was edited (R2T4)', () => {
  const opened = { nm: 'Sela', ac: 14, ab: { str: 10, dex: 12 }, notes: 'x', hp: 30 };
  const today = { ...opened, hp: 34, ab: { str: 10, dex: 14 }, live: 1 };
  assert.deepEqual(mergeEdit(opened, { nm: 'Sela', ac: 15, ab: { str: 11, dex: 12 }, hp: 30 }, today), { nm: 'Sela', ac: 15, ab: { str: 11, dex: 14 }, hp: 34, live: 1 });
});
