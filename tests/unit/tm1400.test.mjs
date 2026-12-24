// The free common actions (Take Cover, Search, Object Interaction) and what cover does: AC and Dexterity saves while it lasts.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STANDARD, ACTION_SLOTS, actionSlot } from '../../src/rules/actions.js';
import { acMods, rollMods } from '../../src/rules/effects.js';
import { COVERS, coverOf, withoutCover, leftPlace } from '../../src/rules/cover.js';
import { CONDMAP } from '../../src/apps/table/tokens/kinds.js';
import { MARKER_WORDS } from '../../src/rules/effect-info.js';
import { validate } from '../../src/net/schema.js';

test('Take Cover, Search and Object Interaction are free and come last; the others still cost the action', () => {
  assert.deepEqual(STANDARD.slice(-3).map((t) => [t.id, t.n, t.free]), [['cover', 'Take Cover', 1], ['search', 'Search', 1], ['object', 'Object Interaction', 1]]);
  for (const t of STANDARD.slice(0, -3)) assert.equal(t.free, undefined, t.id);
  const o = STANDARD.find((t) => t.id === 'object');
  assert.deepEqual([o.pick, o.potion, o.nomech, o.ann], [undefined, undefined, undefined, 'interacts with an object'], 'it only says so');
  assert.equal(ACTION_SLOTS.some((s) => s.name === 'Use an object'), false);
  const item = actionSlot('item'); // Fast Hands still uses a carried item
  assert.deepEqual([item.pick, item.free, STANDARD.some((t) => t.id === 'item')], ['items', undefined, false]);
});

test('half cover +2, three-quarters +5: AC and Dexterity saves only; full cover has no number', () => {
  for (const [c, n] of [['coverhalf', 2], ['coverthree', 5], ['coverfull', 0]]) {
    const t = { cond: [c] };
    assert.equal(acMods(t).v, n, c);
    assert.equal(rollMods(t, 'save', 'dex').bonus.reduce((s, b) => s + b.v, 0), n, c + ' dex');
    assert.equal(rollMods(t, 'save', 'wis').bonus.length, 0, c + ' wis');
    assert.equal(rollMods(t, 'atk').bonus.length, 0, c + ' attack');
    assert.equal(rollMods(t, 'check', 'stealth').bonus.length, 0, c + ' check');
  }
  assert.equal(acMods({ cond: ['coverhalf', 'shielded'] }).v, 7, 'with the Shield spell');
});

test('the markers have names and words; one attack can leave cover out; leaving the place', () => {
  for (const c of Object.keys(COVERS)) assert.ok(CONDMAP[c] && MARKER_WORDS[c], c);
  const t = { x: 100, y: 100, lv: 0, cond: ['prone', 'coverthree'] };
  assert.equal(coverOf(t), 'coverthree');
  assert.deepEqual(withoutCover(t).cond, ['prone']);
  assert.equal(coverOf(t), 'coverthree', 'the creature itself keeps it');
  assert.equal(leftPlace({ ...t, x: 110 }, t, 60), false, 'a nudge');
  assert.equal(leftPlace({ ...t, x: 160 }, t, 60), true);
  assert.equal(leftPlace({ ...t, lv: 1 }, t, 60), true, 'another level');
  assert.equal(validate('up', { t: 'act', k: 'cover' }), true);
});
