// TM1.0.4: the quick tooltips read a button's title into a name, its key and the rest.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseTip } from '../../src/ui/tip.js';

test('a title splits into name, key and the rest', () => {
  assert.deepEqual(parseTip('Ruler: measure in feet (M)', 'Ruler'), { name: 'Ruler', key: 'M', more: 'Measure in feet' });
  assert.deepEqual(parseTip('Grid on/off (G)', 'Grid'), { name: 'Grid', key: 'G', more: 'On/off' });
  assert.deepEqual(parseTip('Save to your map library or your computer (Ctrl+S)', 'Save'), { name: 'Save', key: 'Ctrl+S', more: 'To your map library or your computer' });
  assert.deepEqual(parseTip('Ping a spot on the players’ screen (P, or Alt+click)', 'Ping'), { name: 'Ping', key: 'P, or Alt+click', more: 'A spot on the players’ screen' });
  assert.deepEqual(parseTip('Fit map to screen (0)', 'Fit map to screen'), { name: 'Fit map to screen', key: '0', more: '' });
});

test('words in brackets that are not a key stay in the text', () => {
  const t = parseTip('Map rules (DM only): party start, half-dark known areas (6)', 'Map rules');
  assert.equal(t.key, '6');
  assert.match(t.more, /\(DM only\)/);
});

test('with no label, the name is the title up to its first colon or full stop', () => {
  assert.deepEqual(parseTip('Sound: volume and on/off for each kind of sound'), { name: 'Sound', key: '', more: 'Volume and on/off for each kind of sound' });
  assert.deepEqual(parseTip('Change colour'), { name: 'Change colour', key: '', more: '' });
});
