// TM1.42.11: fewer lag spikes. The animals' roof mask in numbers, and the Speed test naming the work between frames.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { between, summarise } from '../../src/apps/table/speed-test.js';
import { markBox } from '../../src/plugins/wildlife/shelter.js';

const rows = (bit, W) => Array.from({ length: bit.length / W }, (_, y) => [...bit.slice(y * W, y * W + W)].join(''));

test('markBox marks the pixels a box covers, turned or not, and stays inside the mask', () => {
  const box = (...a) => {
    const bit = new Uint8Array(36);
    markBox(bit, 6, 6, ...a);
    return rows(bit, 6);
  };
  assert.deepEqual(box(3, 3, 4, 2), ['000000', '000000', '011110', '011110', '000000', '000000']);
  assert.deepEqual(box(3, 3, 4, 2, 90), ['000000', '001100', '001100', '001100', '001100', '000000']);
  assert.deepEqual(box(0, 0, 4, 4), ['110000', '110000', '000000', '000000', '000000', '000000'], 'cut at the edge');
  assert.equal(box(20, 20, 4, 4).join('').includes('1'), false, 'outside: nothing');
});

test('the Speed test names what the page did between frames, else blames the graphics card as before', () => {
  const f = { ms: 5, start: 1000, gpu: 80, parts: [['still', 3]] };
  assert.equal(between(f, [{ name: 'map tiles', start: 1010, ms: 70 }]), 'map tiles');
  assert.equal(between(f, [{ name: 'map tiles', start: 1010, ms: 6 }]), '', 'too little to be the cause');
  assert.equal(between(f, [{ name: 'map tiles', start: 2000, ms: 70 }]), '', 'another time');
  assert.equal(between(f, [{ name: 'other work on the page', start: 1008, ms: 75 }]), 'other work on the page');
  assert.equal(summarise([f], [], {}, [], [{ name: 'preparing zoom steps', start: 1010, ms: 70 }]).spikes[0].cause, 'preparing zoom steps');
  assert.notEqual(summarise([f], [], {}).spikes[0].cause, 'preparing zoom steps');
});
