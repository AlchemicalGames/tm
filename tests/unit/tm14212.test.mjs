// TM1.42.12: the TV's animals stay the same objects from frame to frame, so the pictures kept for them are found again.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WL } from '../../src/plugins/wildlife/wildlife.js';
import { wlTvList } from '../../src/plugins/wildlife/wildlife-frame.js';

test('an animal the TV shows is one object for as long as it is shown, moved on each frame', () => {
  WL.rx.clear();
  WL.rx.set(1, { id: 1, k: 'duck', x: 0, y: 0, a: 0, ph: 0, px: 0, py: 0, pa: 0, pph: 0, tx: 100, ty: 0, ta: 0, tph: 0, t0: 1000 });
  WL.rxAt = 1000;
  const [a] = wlTvList(1000);
  assert.equal(a.x, 0);
  const [b] = wlTvList(1095);
  assert.equal(b, a, 'the same object');
  assert.equal(b.x, 100, 'where it is now');
  WL.rx.clear();
});
