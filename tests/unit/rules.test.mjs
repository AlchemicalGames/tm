// TM0.8: the game clock, dice, group rolls, the game log and player colours (src/rules/). Pure functions.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { seededRandom } from '../../src/core/random.js';
import {
  BLEND, DAY, START, clockFrom, clockText, creatureActed, dayOf, dayText, lightAt, lightStep, newClock, nextPeriodText,
  passTime, periodAt, settle, spent, untilHour,
} from '../../src/rules/clock.js';
import { breakdown, cleanRequest, d20Of, diceText, rollDice } from '../../src/rules/dice.js';
import { LOG_MAX, addEntry, filterLog, forPlayers, groupByRound, makeEntry } from '../../src/rules/game-log.js';
import { canRoll, groupResult, includedCount, leaveOut, lockGroup, markRolling, newGroup, rolledCount } from '../../src/rules/group-roll.js';
import { DICE_PATTERNS, PLAYER_COLOURS, firstFree, initials, inkOn, isDicePattern, isPlayerColour, shade } from '../../src/rules/players.js';
import { PROTOCOL, validate } from '../../src/net/schema.js';

const at = (h, m = 0, day = 1) => (day - 1) * DAY + h * 3600 + m * 60;

test('clock: periods, text and days', () => {
  assert.equal(periodAt(at(4, 59)).k, 'Night');
  assert.equal(periodAt(at(5)).k, 'Dawn');
  assert.equal(periodAt(at(7)).k, 'Morning');
  assert.equal(periodAt(at(11)).k, 'Midday');
  assert.equal(periodAt(at(14)).k, 'Afternoon');
  assert.equal(periodAt(at(18)).k, 'Dusk');
  assert.equal(periodAt(at(21)).k, 'Night');
  assert.equal(periodAt(at(23, 59)).k, 'Night');
  assert.equal(clockText(at(15, 42)), '3:42 pm');
  assert.equal(clockText(at(0, 5)), '12:05 am');
  assert.equal(clockText(at(12)), '12:00 pm');
  assert.equal(dayText(at(15, 42, 3)), 'Day 3 · 3:42 pm');
  assert.equal(dayOf(START), 1);
  assert.equal(nextPeriodText(at(15, 42)), 'Dusk in 2 h 18 min');
  assert.equal(nextPeriodText(at(23)), 'Dawn in 6 h 0 min');
  assert.equal(untilHour(at(22), 5.5), 7.5 * 3600);
  assert.equal(untilHour(at(5, 30), 5.5), 0);
});

test('clock: combat rounds and passing time settle what creatures did', () => {
  const c = newClock(at(10));
  passTime(c, 6);
  assert.equal(c.s, at(10) + 6);
  creatureActed(c, 'a', { ft: 30 });
  passTime(c, 6 * 3);
  assert.equal(c.s, at(10) + 6 + 6 + 18, 'what was done stays; the next pass adds to it');
  assert.deepEqual(c.busy, {});
  assert.equal(clockFrom({ s: -5 }).s, 0);
  assert.equal(clockFrom(null).s, START);
  assert.equal(clockFrom({ s: 'x' }).s, START);
});

test('clock: out of combat it follows whoever has done the most (30 ft or one action = 6 s)', () => {
  const c = newClock(1000);
  assert.equal(creatureActed(c, 'riza', { ft: 30 }), true);
  assert.equal(c.s, 1006);
  creatureActed(c, 'bram', { ft: 25 });
  assert.equal(c.s, 1006, 'Bram has done less than Riza: the clock stays');
  creatureActed(c, 'riza', { actions: 1 });
  assert.equal(c.s, 1006, 'moving 30 ft and one action fit in the same 6 s');
  creatureActed(c, 'riza', { actions: 1 });
  assert.equal(c.s, 1012, 'a second action needs another 6 s');
  creatureActed(c, 'bram', { ft: 65 });
  assert.equal(c.s, 1018, 'Bram has now done the most: 65 ft is three turns begun');
  settle(c);
  creatureActed(c, 'riza', { ft: 5 });
  assert.equal(c.s, 1024);
  assert.equal(spent({ ft: 0, act: 0 }), 0);
  assert.equal(spent({ ft: 60, act: 1 }), 12);
});

test('clock: the light follows the time of day, blending between periods; weather moods stay by day', () => {
  assert.deepEqual(lightAt(at(12, 30)), { type: 'none', strength: 0 });
  assert.equal(lightAt(at(23)).type, 'night');
  assert.equal(lightAt(at(15)).type, 'warm');
  assert.equal(lightAt(at(19, 30)).type, 'dusk');
  // the blend at 9 pm: dusk fades out, then night fades in
  const start = lightAt(at(21));
  assert.equal(start.type, 'dusk');
  assert.ok(start.strength > 0.8);
  assert.equal(lightAt(at(21) + BLEND * 0.25).type, 'dusk');
  assert.ok(lightAt(at(21) + BLEND * 0.25).strength < start.strength);
  assert.equal(lightAt(at(21) + BLEND * 0.75).type, 'night');
  assert.ok(lightAt(at(21) + BLEND * 0.75).strength < lightAt(at(21) + BLEND).strength);
  // overcast and winter maps keep their own look by day, but still go dark at night
  assert.deepEqual(lightAt(at(12, 30), { type: 'overcast', strength: 0.7 }), { type: 'overcast', strength: 0.7 });
  assert.equal(lightAt(at(23), { type: 'winter', strength: 1 }).type, 'night');
  // rounded to a few steps so the map is redrawn only a few times in a blend
  assert.deepEqual(lightStep({ type: 'night', strength: 0.47 }), { type: 'night', strength: 0.4 });
  assert.deepEqual(lightStep({ type: 'warm', strength: 0.05 }), { type: 'none', strength: 0 });
});

test('dice: requests are cleaned, results decided once, advantage keeps the better d20', () => {
  const q = cleanRequest({ dice: [20, 7, 6, '6', 100], bonus: [{ v: 3.4, k: 'Athletics' }, { v: 'x' }], adv: 5, label: '  Athletics   check ' });
  assert.deepEqual(q, { dice: [20, 6, 6, 100], bonus: [{ v: 3, k: 'Athletics' }], adv: 0, label: 'Athletics check' });
  assert.equal(cleanRequest({ dice: [6], adv: 1 }).adv, 0, 'advantage needs a d20');
  assert.equal(cleanRequest({ dice: Array(60).fill(6) }).dice.length, 40);
  const r = rollDice({ dice: [6, 6, 20], bonus: [{ v: 2, k: 'Str' }] }, seededRandom(4));
  assert.equal(r.res.length, 3);
  assert.equal(r.natural, r.res[0] + r.res[1] + r.res[2]);
  assert.equal(r.total, r.natural + 2);
  for (let seed = 1; seed < 40; seed++) {
    const a = rollDice({ dice: [20], adv: 1, bonus: [{ v: 5, k: 'Dex' }] }, seededRandom(seed));
    assert.deepEqual(a.dice, [20, 20]);
    assert.equal(a.res[a.keep], Math.max(...a.res));
    assert.equal(a.total, Math.max(...a.res) + 5);
    assert.notEqual(a.keep, a.drop);
    const d = rollDice({ dice: [20, 8], adv: -1 }, seededRandom(seed));
    assert.deepEqual(d.dice, [20, 20, 8]);
    assert.equal(d.res[d.keep], Math.min(d.res[0], d.res[1]));
    assert.equal(d.natural, d.res[d.keep] + d.res[2]);
    for (const [i, n] of d.dice.entries()) assert.ok(d.res[i] >= 1 && d.res[i] <= n);
  }
  assert.equal(d20Of({ dice: [6, 20], res: [3, 17], keep: -1 }), 17);
  assert.equal(diceText([6, 20, 6, 6]), '3d6 + d20');
  assert.equal(breakdown({ label: 'Athletics', dice: [20], res: [18], drop: -1, bonus: [{ v: 3, k: 'Athletics' }], total: 21 }), 'Athletics: d20 18, +3 Athletics = 21');
});

test('group rolls: no DC, totals only; locking in leaves out whoever has not rolled', () => {
  const G = newGroup('g1', 'Dexterity saving throw', [{ id: 'a', nm: 'Riza' }, { id: 'b', nm: 'Bram' }, { id: 'c', nm: 'Aldric' }]);
  assert.equal(G.dc, undefined);
  assert.ok(canRoll(G, 'a'));
  assert.equal(canRoll(G, 'zz'), false, 'only those in the group');
  markRolling(G, 'a');
  assert.equal(canRoll(G, 'a'), false, 'one roll each');
  assert.ok(groupResult(G, 'a', 20, 14, 18));
  assert.equal(rolledCount(G), 1);
  markRolling(G, 'b');
  leaveOut(G);
  assert.deepEqual(G.out, { c: 1 }, 'Bram is mid-roll, so only Aldric is left out');
  assert.equal(includedCount(G), 2);
  lockGroup(G);
  assert.deepEqual(G.out, { b: 1, c: 1 });
  assert.equal(groupResult(G, 'b', 20, 9, 10), false, 'nothing changes once locked in');
  assert.equal(canRoll(G, 'b'), false);
});

test('game log: what players see, filters, rounds newest first, a size limit', () => {
  const who = (id, k) => ({ id, nm: id, k, col: '#9b7cf0' });
  const list = [];
  addEntry(list, makeEntry({ id: 1, kind: 'roll', who: who('riza', 'p'), text: [['Riza', 1], [' rolled']], res: 18, round: 0 }));
  addEntry(list, makeEntry({ id: 2, kind: 'roll', who: who('dm', 'dm'), text: [['DM rolled']], res: 4, secret: true, round: 1 }));
  addEntry(list, makeEntry({ id: 3, kind: 'move', who: who('g1', 'm'), text: [['Goblin moved']], round: 1 }));
  addEntry(list, makeEntry({ id: 3, kind: 'move', who: who('g1', 'm'), text: [['Goblin moved 30 ft']], round: 1 }));
  assert.equal(list.length, 3, 'the same id replaces (a move growing)');
  assert.deepEqual(forPlayers(list).map((e) => e.id), ['1', '3'], 'secret DM rolls never reach players');
  assert.deepEqual(filterLog(list, { kind: 'roll' }).map((e) => e.id), ['1', '2']);
  assert.deepEqual(filterLog(list, { who: 'me', me: 'riza' }).map((e) => e.id), ['1']);
  assert.deepEqual(filterLog(list, { who: 'enemy' }).map((e) => e.id), ['3']);
  assert.deepEqual(filterLog(list, { who: 'dm' }).map((e) => e.id), ['2']);
  assert.deepEqual(groupByRound(list).map((g) => [g.round, g.items.map((e) => e.id)]), [[1, ['3', '2']], [0, ['1']]]);
  for (let i = 0; i < LOG_MAX + 10; i++) addEntry(list, makeEntry({ id: 'x' + i, who: who('a', 'p'), text: [['x']] }));
  assert.equal(list.length, LOG_MAX);
  assert.equal(makeEntry({ id: 9, who: who('a', 'p'), text: [['<b>', 0]] }).text[0][0], '<b>', 'kept as text: the screens escape it');
});

test('player colours and initials', () => {
  assert.equal(PLAYER_COLOURS.length, 10);
  assert.ok(isPlayerColour('#9b7cf0'));
  assert.equal(isPlayerColour('red'), false);
  assert.equal(firstFree(['#9b7cf0']), '#5fd08a');
  assert.equal(firstFree(PLAYER_COLOURS.map(([c]) => c)), null);
  assert.equal(shade('#ffffff', 0.5), '#808080');
  assert.equal(shade('not a colour'), '#3a3222');
  assert.equal(initials('Goblin 1'), 'G1');
  assert.equal(initials('Riza'), 'Ri');
  assert.equal(initials('Old Tom'), 'OT');
  assert.equal(initials('DM'), 'DM');
});

test('schema: TM0.8 rolls and log messages are checked', () => {
  assert.equal(PROTOCOL, 6); // TM1.0.2: contests, more reactions, several targets, timed damage numbers (5 in TM1.0.1: verdicts, private DM rolls, hits, announcements (4 in TM1.0, 3 in TM0.9, 2 in TM0.8)
  const r = { id: 'r1', who: { id: 'a', nm: 'Riza', k: 'p', col: '#9b7cf0' }, dice: [20, 20], res: [3, 17], keep: 1, drop: 0, natural: 17, total: 20, label: 'Attack', bonus: [{ v: 3, k: 'Dex' }], g: '' };
  assert.ok(validate('down', { t: 'roll', r }));
  assert.equal(validate('down', { t: 'roll', r: { ...r, res: [3] } }), false, 'a result for every die');
  assert.equal(validate('down', { t: 'roll', r: { ...r, dice: [7, 20] } }), false, 'only real dice');
  assert.equal(validate('down', { t: 'roll', r: { ...r, who: { ...r.who, col: 'url(x)' } } }), false);
  assert.ok(validate('up', { t: 'roll', rid: 'p1', dice: [20], label: 'Stealth', bonus: [{ v: 6, k: 'Stealth' }], adv: 1, insp: 1 }));
  assert.equal(validate('up', { t: 'roll', rid: 'p1', dice: Array(41).fill(6), label: 'x' }), false);
  assert.equal(validate('up', { t: 'roll', rid: 'p1', dice: [20], label: 'x', adv: 2 }), false);
  const e = makeEntry({ id: 'e1', kind: 'roll', who: r.who, text: [['Riza', 1], [' rolled']], res: 20 });
  assert.ok(validate('down', { t: 'log', add: [e] }));
  assert.ok(validate('down', { t: 'log', all: [e, e] }));
  assert.equal(validate('down', { t: 'log', add: [{ ...e, text: 'x' }] }), false);
  assert.ok(validate('up', { t: 'join', pid: 'abcdefghijklmnop', ver: 'TM0.8', col: '#5fd08a' }));
  assert.equal(validate('up', { t: 'join', pid: 'abcdefghijklmnop', ver: 'TM0.8', col: 'javascript:x' }), false);
  assert.ok(validate('down', { t: 'roster', list: [], taken: ['#5fd08a'] }));
});

test('dice numbers: dark on light colours, white on dark ones; dice patterns', () => {
  for (const [c] of PLAYER_COLOURS) assert.equal(inkOn(c), '#1a1408', c + ' is light: a dark number');
  assert.equal(inkOn('#cc3333'), '#ffffff');
  assert.equal(inkOn('#1d2550'), '#ffffff');
  assert.equal(inkOn('#ffffff'), '#1a1408');
  assert.equal(inkOn('nope'), '#ffffff');
  assert.ok(DICE_PATTERNS.length >= 6 && DICE_PATTERNS[0][0] === 'plain');
  assert.ok(isDicePattern('marble'));
  assert.equal(isDicePattern('<svg>'), false);
  assert.ok(validate('up', { t: 'join', pid: 'abcdefghijklmnop', ver: 'TM0.8.2', col: '#5fd08a', pat: 'stars' }));
  assert.equal(validate('up', { t: 'join', pid: 'abcdefghijklmnop', ver: 'TM0.8.2', pat: 'url(x)' }), false);
  const r = { id: 'r1', who: { id: 'a', nm: 'A', k: 'p', col: '#9b7cf0', pat: 'gem' }, dice: [6], res: [3], keep: -1, drop: -1, natural: 3, total: 3, label: 'x', bonus: [], g: '' };
  assert.ok(validate('down', { t: 'roll', r }));
  assert.equal(validate('down', { t: 'roll', r: { ...r, who: { ...r.who, pat: '"><x' } } }), false);
});
