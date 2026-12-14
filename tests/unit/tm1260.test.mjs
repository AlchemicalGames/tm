// TM1.26.0: smoother play: the benchmark path, the name index, the glow sprite's sizes and the soft fog edge
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BENCH, reportText, summarise } from '../../src/apps/table/speed-test.js';
import { byName } from '../../src/rules/lookup.js';

test('TM1.26.0 (B1): the benchmark path pans, zooms both ways, holds still, casts and rolls, in about 30 s', () => {
  const end = BENCH.at(-1)[0];
  assert.ok(end >= 25000 && end <= 35000, 'about 30 s: ' + end);
  const kinds = new Set(BENCH.map((s) => s[1]));
  for (const k of ['down', 'move', 'up', 'wheel', 'fx', 'dice']) assert.ok(kinds.has(k), k);
  assert.ok(BENCH.some((s) => s[1] === 'wheel' && s[2] < 0) && BENCH.some((s) => s[1] === 'wheel' && s[2] > 0));
  for (let i = 1; i < BENCH.length; i++) assert.ok(BENCH[i][0] >= BENCH[i - 1][0], 'in time order');
});

test('TM1.26.0 (B1): the report has each map\'s percentiles, frames over budget and tiles, and says what was skipped', () => {
  const frames = Array.from({ length: 100 }, (_, i) => ({ ms: i < 98 ? 5 : 40, parts: [], start: i * 16 }));
  const s = summarise(frames, [], { tiles: 7, full: 1, margins: 2 });
  assert.equal(s.p99, 40);
  const text = reportText([{ name: 'Goblin Cave', s }, { name: 'Redcliff (storm)', skip: 'not in the map list' }], { version: 'TM1.26.0', when: 'now', screen: '1920×1080' });
  assert.match(text, /Goblin Cave/);
  assert.match(text, /99th 40 ms/);
  assert.match(text, /over 16\.7 ms: 2 · over 33\.3 ms: 2/);
  assert.match(text, /tiles built: 7/);
  assert.match(text, /Redcliff \(storm\): skipped/);
});

test('TM1.26.0 (C8): a name look-up ignores case, keeps the first match and sees rows added later', () => {
  const list = [{ n: 'Fire Bolt' }, { n: 'Shield' }, { n: 'fire bolt', dup: 1 }];
  assert.equal(byName(list, 'FIRE BOLT'), list[0]);
  assert.equal(byName(list, 'Nope'), undefined);
  list.push({ n: 'Bless' });
  assert.equal(byName(list, 'bless'), list[3]);
  assert.equal(byName(null, 'x'), undefined);
  assert.equal(byName([{ name: 'Goblin' }], 'goblin', 'name').name, 'Goblin');
});
