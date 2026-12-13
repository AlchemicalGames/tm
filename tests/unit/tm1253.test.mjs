// TM1.25.3 (tm-maps project-docs/tm1/tm1.25.3-plan.md): Adv. / Dis. on any roll (a roll with no d20 is rolled as two
// sets, the better or worse total kept), the Creatures sidebar's stat preview lines, initials without brackets, the
// look message's dice colour and pattern, and the house rule that asks to end combat on the last kill.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanRequest, rollDice, dropped, breakdown, forceTotal } from '../../src/rules/dice.js';
import { actionGist, statPreviewHtml } from '../../src/ui/stat-block.js';
import { initials } from '../../src/rules/players.js';
import { validate } from '../../src/net/schema.js';

/** A random source that gives these faces in turn (for dice of `sides`). */
const faces = (list, sides) => {
  let i = 0;
  return () => (list[i++ % list.length] - 1) / sides[(i - 1) % sides.length] + 1e-9;
};

test('advantage without a d20 needs aa; with it the whole set is rolled twice', () => {
  assert.equal(cleanRequest({ dice: [6], adv: 1 }).adv, 0, 'old callers: no d20, no advantage');
  const q = cleanRequest({ dice: [6, 6], adv: 1, aa: 1, bonus: [{ v: 3, k: 'Str' }] });
  assert.equal(q.adv, 1);
  assert.equal(q.aa, 1);
  // first set 1 + 2 = 3, second set 5 + 6 = 11: advantage keeps the second
  const r = rollDice(q, faces([1, 2, 5, 6], [6, 6, 6, 6]));
  assert.deepEqual(r.dice, [6, 6, 6, 6]);
  assert.deepEqual(r.res, [1, 2, 5, 6]);
  assert.deepEqual(r.ds, [0, 1]);
  assert.equal(r.natural, 11);
  assert.equal(r.total, 14);
  assert.ok(dropped(r, 0) && dropped(r, 1) && !dropped(r, 2) && !dropped(r, 3));
  assert.match(breakdown(r), /d6 1 \(dropped\), d6 2 \(dropped\), d6 5, d6 6/);
  // disadvantage keeps the lower total
  const d = rollDice({ dice: [6, 6], adv: -1, aa: 1 }, faces([1, 2, 5, 6], [6, 6, 6, 6]));
  assert.deepEqual(d.ds, [2, 3]);
  assert.equal(d.natural, 3);
  // a single d8
  const e = rollDice({ dice: [8], adv: 1, aa: 1 }, faces([7, 3], [8, 8]));
  assert.equal(e.natural, 7);
  assert.equal(e.keep, 0);
  // the DM's Modify and show keeps the dropped set out of the total
  assert.equal(forceTotal(r, 9).total, 9);
});

test('advantage on a d20 still doubles just the d20', () => {
  const r = rollDice({ dice: [20, 4], adv: 1, aa: 1 }, faces([3, 2, 17], [20, 20, 4]));
  assert.equal(r.aa, undefined, 'aa is for rolls with no d20');
  assert.deepEqual(r.dice, [20, 20, 4]);
  assert.equal(r.ds, undefined);
});

test('the stat preview gives one line per action', () => {
  assert.equal(actionGist('Melee Weapon Attack: +12 to hit, reach 10 ft., one target. Hit: 18 (2d10 + 7) piercing damage plus 5 (1d10) lightning damage.'), '+12 · reach 10 ft · 2d10+7 piercing + 1d10 lightning');
  assert.equal(actionGist('Each creature in that line must make a DC 19 Dexterity saving throw, taking 66 (12d10) lightning damage on a failed save.'), 'DC 19 Dex save · 12d10 lightning');
  assert.equal(actionGist('Ranged Weapon Attack: +4 to hit, range 80/320 ft., one target. Hit: 5 (1d6 + 2) piercing damage.'), '+4 · range 80/320 ft · 1d6+2 piercing');
  const h = statPreviewHtml({ n: 'Goblin', z: 'S', t: 'humanoid', ac: '15 (leather armor, shield)', hp: 7, hd: '2d6', sp: '30 ft.', ab: [8, 14, 10, 10, 8, 8], cr: '1/4', tr: [['Nimble Escape', 'Disengage or Hide as a bonus action.']], ac2: [['Scimitar', 'Melee Weapon Attack: +4 to hit, reach 5 ft., one target. Hit: 5 (1d6 + 2) slashing damage.']] }, 3);
  assert.match(h, /Goblin/);
  assert.match(h, /<b>AC<\/b> 15</);
  assert.match(h, /3 \/ 7 \(2d6\)/);
  assert.match(h, /Scimitar<\/b><span>\+4 · reach 5 ft · 1d6\+2 slashing/);
  assert.match(h, /title="Disengage or Hide as a bonus action\.">Nimble Escape/);
});

test('initials never take a bracket', () => {
  assert.equal(initials('Maus (Jerbeen)'), 'MJ');
  assert.equal(initials('Goblin 3'), 'G3');
  assert.equal(initials('Ri'), 'Ri');
});

test('the look message carries a dice colour and pattern', () => {
  assert.ok(validate('up', { t: 'look', dc: '#5fa8f0', dp: 'stars' }));
  assert.ok(!validate('up', { t: 'look', dc: 'blue' }));
  assert.ok(!validate('up', { t: 'look', dp: 'Stars!' }));
});
