// TM1.0.8.1: Not implemented — a slot's own tickbox (ni) when set, else whether its blocks are only a DM note.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { notImplemented, statusOf } from '../../src/rules/blocks/index.js';

test('TM1.0.8.1: Not implemented follows the blocks unless the slot says otherwise', () => {
  const words = { id: 'x.words', name: 'Words', kind: 'feat', for: 'feature', does: 'Only words.' };
  const dmg = { id: 'x.hit', name: 'Hit', kind: 'attack', for: 'monster', roll: { attack: 4 }, hit: [{ b: 'damage', dice: '1d6', type: 'slashing' }] };
  assert.equal(notImplemented(words), true, 'a DM note starts ticked');
  assert.equal(notImplemented(dmg), false);
  assert.equal(notImplemented({ ...words, ni: false }), false, 'unticked by hand');
  assert.equal(notImplemented({ ...dmg, ni: true }), true, 'ticked by hand');
  assert.equal(statusOf({ ...dmg, ni: true }), 'note', 'the coverage tool counts it as a note');
});
